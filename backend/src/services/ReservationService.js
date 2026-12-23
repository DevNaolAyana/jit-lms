const defaultReservationRepository = require('../repositories/ReservationRepository');
const defaultBookRepository = require('../repositories/BookRepository');
const defaultUserRepository = require('../repositories/UserRepository');
const defaultNotificationService = require('./NotificationService');
const AppError = require('../utils/AppError');

const DEFAULT_HOLD_HOURS = () => Number(process.env.RESERVATION_HOLD_HOURS) || 24;

const formatReservation = (row) => {
  if (!row) return null;
  return {
    reservationId: row.reservation_id,
    memberId: row.member_id,
    memberName: row.member_name,
    universityId: row.university_id,
    bookId: row.book_id,
    bookTitle: row.book_title,
    bookAuthor: row.book_author,
    bookStatus: row.book_status,
    accessionNumber: row.accession_number,
    reservationDate: row.reservation_date,
    status: row.status,
    queuePosition: row.queue_position,
    expiresAt: row.hold_expires_at,
    notifiedAt: row.notified_at,
    updatedAt: row.updated_at,
  };
};

/**
 * ReservationService — Observer Pattern Subject (Design Sections 5.3.4 & 5.6)
 * Manages FIFO reservation queues, 24-hour holds, expiration, and notifies
 * registered observers (NotificationService by default).
 */
class ReservationService {
  constructor({
    reservationRepository = defaultReservationRepository,
    bookRepository = defaultBookRepository,
    userRepository = defaultUserRepository,
    notificationService = defaultNotificationService,
    holdHours = DEFAULT_HOLD_HOURS(),
  } = {}) {
    this.reservationRepository = reservationRepository;
    this.bookRepository = bookRepository;
    this.userRepository = userRepository;
    this.holdHours = holdHours;
    this.observers = [];

    if (notificationService) {
      this.attach(notificationService);
    }
  }

  attach(observer) {
    if (observer && typeof observer.update === 'function' && !this.observers.includes(observer)) {
      this.observers.push(observer);
    }
  }

  detach(observer) {
    this.observers = this.observers.filter((o) => o !== observer);
  }

  async notifyObservers(event) {
    await Promise.all(this.observers.map((observer) => observer.update(event)));
  }

  async placeReservation(memberID, bookID) {
    const member = await this.userRepository.findMemberById(memberID);
    if (!member) {
      throw new AppError('Member account not found.', 404, 'MEMBER_NOT_FOUND');
    }

    if (member.account_status !== 'Active') {
      throw new AppError(
        `Only Active members can place reservations. Current status: ${member.account_status}.`,
        403,
        'MEMBER_NOT_ACTIVE'
      );
    }

    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }

    if (book.status === 'Available') {
      throw new AppError(
        'This book is currently available. Please borrow it directly instead of reserving.',
        409,
        'BOOK_AVAILABLE'
      );
    }

    if (book.status === 'UnderMaintenance') {
      throw new AppError(
        'This book is currently under maintenance and cannot be reserved.',
        409,
        'BOOK_UNDER_MAINTENANCE'
      );
    }

    const duplicate = await this.reservationRepository.findOpenByMemberAndBook(
      memberID,
      bookID
    );
    if (duplicate) {
      throw new AppError(
        'You already have an active or pending reservation for this book.',
        409,
        'DUPLICATE_RESERVATION'
      );
    }

    const created = await this.reservationRepository.create(memberID, bookID);
    return formatReservation(created);
  }

  async notifyNext(bookID, now = new Date()) {
    const nextPending = await this.reservationRepository.getNextPending(bookID);
    if (!nextPending) {
      return null;
    }

    const expiresAt = new Date(now.getTime() + this.holdHours * 60 * 60 * 1000);
    const activated = await this.reservationRepository.activateHold(
      nextPending.reservation_id,
      bookID,
      expiresAt
    );

    if (!activated) {
      return null;
    }

    await this.notifyObservers({
      type: 'RESERVATION_AVAILABLE',
      reservationId: activated.reservation_id,
      expiresAt,
      member: {
        userId: activated.user_id,
        memberId: activated.member_id,
        fullName: activated.member_name,
        email: activated.member_email,
      },
      book: {
        bookId: activated.book_id,
        title: activated.book_title,
      },
    });

    return formatReservation(activated);
  }

  async cancelReservation(reservationID, requester = null) {
    const existing = await this.reservationRepository.findById(reservationID);
    if (!existing) {
      throw new AppError('Reservation not found.', 404, 'RESERVATION_NOT_FOUND');
    }

    if (requester && (requester.role === 'student' || requester.role === 'staff')) {
      if (existing.member_id !== requester.memberId) {
        throw new AppError(
          'Access denied. You can only cancel your own reservations.',
          403,
          'FORBIDDEN'
        );
      }
    }

    if (existing.status !== 'Pending' && existing.status !== 'Active') {
      throw new AppError(
        `Reservation with status '${existing.status}' cannot be cancelled.`,
        409,
        'INVALID_STATE_TRANSITION'
      );
    }

    const closed = await this.reservationRepository.closeAndRenumberQueue(
      reservationID,
      'Cancelled'
    );

    let promoted = null;
    if (closed.previousStatus === 'Active') {
      if (closed.remainingPendingCount > 0) {
        promoted = await this.notifyNext(existing.book_id);
      } else {
        const book = await this.bookRepository.findById(existing.book_id);
        if (book && book.status === 'Reserved') {
          await this.bookRepository.updateStatus(existing.book_id, 'Available');
        }
      }
    }

    return {
      reservation: formatReservation(closed.reservation),
      promotedReservation: promoted,
    };
  }

  async expireHolds(asOfDate = new Date()) {
    const expiredHolds = await this.reservationRepository.findExpiredActiveHolds(asOfDate);
    const results = [];

    for (const hold of expiredHolds) {
      const closed = await this.reservationRepository.closeAndRenumberQueue(
        hold.reservation_id,
        'Expired'
      );
      if (!closed) continue;

      await this.notifyObservers({
        type: 'RESERVATION_EXPIRED',
        reservationId: hold.reservation_id,
        member: {
          userId: hold.user_id,
          memberId: hold.member_id,
          fullName: hold.member_name,
          email: hold.member_email,
        },
        book: {
          bookId: hold.book_id,
          title: hold.book_title,
        },
      });

      let promoted = null;
      if (closed.remainingPendingCount > 0) {
        promoted = await this.notifyNext(hold.book_id, asOfDate);
      } else {
        const book = await this.bookRepository.findById(hold.book_id);
        if (book && book.status === 'Reserved') {
          await this.bookRepository.updateStatus(hold.book_id, 'Available');
        }
      }

      results.push({
        expired: formatReservation(closed.reservation),
        promoted,
      });
    }

    return results;
  }

  async getMyReservations(memberID) {
    const rows = await this.reservationRepository.findByMember(memberID);
    return rows.map(formatReservation);
  }

  async getBookQueue(bookID) {
    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }
    const rows = await this.reservationRepository.findByBook(bookID, { openOnly: true });
    return rows.map(formatReservation);
  }
}

module.exports = new ReservationService();
module.exports.ReservationService = ReservationService;
module.exports.formatReservation = formatReservation;
