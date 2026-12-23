const defaultNotificationRepository = require('../repositories/NotificationRepository');

/**
 * NotificationService — Observer (Design Sections 5.3.4, 5.3.6 & 5.6)
 * Persists all outbound notification alerts deterministically in PostgreSQL.
 */
class NotificationService {
  constructor(notificationRepository = defaultNotificationRepository) {
    this.notificationRepository = notificationRepository;
  }

  /**
   * Observer interface callback invoked by Subjects (e.g., ReservationService).
   */
  async update(event = {}) {
    switch (event.type) {
      case 'RESERVATION_AVAILABLE':
        return this.sendReservationAlert(event.member, event.book, event.expiresAt, {
          reservationId: event.reservationId,
        });
      case 'RESERVATION_EXPIRED':
        return this.notificationRepository.createNotification({
          userId: event.member?.userId ?? event.member?.user_id ?? null,
          memberId: event.member?.memberId ?? event.member?.member_id ?? null,
          recipientEmail: event.member?.email ?? event.member?.member_email,
          notificationType: 'RESERVATION_EXPIRED',
          subject: `Reservation Hold Expired: ${event.book?.title ?? event.book?.book_title}`,
          message: `Your 24-hour hold for "${event.book?.title ?? event.book?.book_title}" has expired and passed to the next member in queue.`,
          relatedBookId: event.book?.bookId ?? event.book?.book_id ?? null,
          relatedReservationId: event.reservationId ?? null,
        });
      case 'OVERDUE_ALERT':
        return this.sendOverdueNotice(event.member, event.book, event.loan);
      default:
        return null;
    }
  }

  async sendReservationAlert(member, book, expiresAt, meta = {}) {
    const memberName = member.fullName ?? member.full_name ?? member.member_name;
    const memberId = member.memberId ?? member.member_id;
    const userId = member.userId ?? member.user_id ?? null;
    const email = member.email ?? member.member_email;
    const bookId = book.bookId ?? book.book_id;
    const bookTitle = book.title ?? book.book_title;
    const expiryIso = expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt);

    return this.notificationRepository.createNotification({
      userId,
      memberId,
      recipientEmail: email,
      notificationType: 'RESERVATION_AVAILABLE',
      subject: `Reserved Book Available: ${bookTitle}`,
      message: `Hello ${memberName}, your reserved book "${bookTitle}" is now available for pickup. It is held for 24 hours until ${expiryIso}.`,
      relatedBookId: bookId,
      relatedReservationId: meta.reservationId ?? null,
    });
  }

  async sendOverdueNotice(member, book, loan) {
    const memberName = member.fullName ?? member.full_name ?? member.member_name;
    const memberId = member.memberId ?? member.member_id;
    const userId = member.userId ?? member.user_id ?? null;
    const email = member.email ?? member.member_email;
    const bookId = book.bookId ?? book.book_id;
    const bookTitle = book.title ?? book.book_title;
    const loanId = loan.loanId ?? loan.loan_id;
    const loanStatus = loan.status;
    const dueDate = loan.dueDate ?? loan.due_date;
    const dueIso = dueDate instanceof Date ? dueDate.toISOString() : String(dueDate);

    return this.notificationRepository.createNotification({
      userId,
      memberId,
      recipientEmail: email,
      notificationType: 'OVERDUE_ALERT',
      subject: `Overdue Loan Notice (${loanStatus}): ${bookTitle}`,
      message: `Hello ${memberName}, your loan (${loanId}) for "${bookTitle}" was due on ${dueIso} and is currently marked ${loanStatus}. Please return it promptly.`,
      relatedBookId: bookId,
      relatedLoanId: loanId,
    });
  }
}

module.exports = new NotificationService();
module.exports.NotificationService = NotificationService;
