const defaultLoanRepository = require('../repositories/LoanRepository');
const defaultBookRepository = require('../repositories/BookRepository');
const defaultUserRepository = require('../repositories/UserRepository');
const defaultReservationRepository = require('../repositories/ReservationRepository');
const defaultReservationService = require('./ReservationService');
const defaultNotificationService = require('./NotificationService');
const AppError = require('../utils/AppError');
const { isValidStackLoanDays } = require('../utils/validators');

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const ERRORS = Object.freeze({
  BORROWING_LIMIT_REACHED:
    'You have reached your borrowing limit. Please return a book before borrowing another.',
  BOOK_UNAVAILABLE: 'This book is currently unavailable. Would you like to reserve it?',
});

// -----------------------------------------------------------------------------
// Strategy Pattern: Interchangeable Due Date Strategies (Design 5.3.3 & 5.6)
// -----------------------------------------------------------------------------

class DueDateStrategy {
  calculateDueDate(_borrowDate) {
    throw new Error('DueDateStrategy.calculateDueDate must be implemented by subclass.');
  }
}

class StandardLoanStrategy extends DueDateStrategy {
  constructor(hours = Number(process.env.STANDARD_LOAN_HOURS) || 2) {
    super();
    this.hours = hours;
  }

  calculateDueDate(borrowDate = new Date()) {
    const base = borrowDate instanceof Date ? borrowDate : new Date(borrowDate);
    return new Date(base.getTime() + this.hours * HOUR_MS);
  }
}

class StackLoanStrategy extends DueDateStrategy {
  constructor(days = Number(process.env.STACK_LOAN_DEFAULT_DAYS) || 15) {
    super();
    if (!isValidStackLoanDays(days)) {
      throw new AppError(
        'Stack loan duration must be an integer between 15 and 30 days.',
        400,
        'INVALID_STACK_DAYS'
      );
    }
    this.days = days;
  }

  calculateDueDate(borrowDate = new Date()) {
    const base = borrowDate instanceof Date ? borrowDate : new Date(borrowDate);
    return new Date(base.getTime() + this.days * DAY_MS);
  }
}

function getDueDateStrategy(borrowingType, stackDays) {
  if (borrowingType === 'Standard') {
    return new StandardLoanStrategy();
  }
  if (borrowingType === 'Stack') {
    const days =
      stackDays !== undefined && stackDays !== null
        ? Number(stackDays)
        : Number(process.env.STACK_LOAN_DEFAULT_DAYS) || 15;
    return new StackLoanStrategy(days);
  }
  throw new AppError(
    "Invalid borrowing type. Allowed values: 'Standard', 'Stack'.",
    400,
    'INVALID_BORROWING_TYPE'
  );
}

const formatLoan = (row) => {
  if (!row) return null;
  return {
    loanId: row.loan_id,
    memberId: row.member_id,
    memberName: row.member_name,
    universityId: row.university_id,
    bookId: row.book_id,
    bookTitle: row.book_title,
    bookAuthor: row.book_author,
    accessionNumber: row.accession_number,
    bookStatus: row.book_status,
    borrowDate: row.borrow_date,
    dueDate: row.due_date,
    returnDate: row.return_date,
    borrowingType: row.borrowing_type,
    status: row.status,
    renewalCount: row.renewal_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

class LoanService {
  constructor({
    loanRepository = defaultLoanRepository,
    bookRepository = defaultBookRepository,
    userRepository = defaultUserRepository,
    reservationRepository = defaultReservationRepository,
    reservationService = defaultReservationService,
    notificationService = defaultNotificationService,
    maxBorrowingLimit = Number(process.env.MAX_BORROWING_LIMIT) || 3,
    gracePeriodDays = Number(process.env.OVERDUE_GRACE_PERIOD_DAYS) || 7,
  } = {}) {
    this.loanRepository = loanRepository;
    this.bookRepository = bookRepository;
    this.userRepository = userRepository;
    this.reservationRepository = reservationRepository;
    this.reservationService = reservationService;
    this.notificationService = notificationService;
    this.maxBorrowingLimit = maxBorrowingLimit;
    this.gracePeriodDays = gracePeriodDays;
  }

  calculateDueDate(borrowDate, borrowingType, stackDays) {
    const strategy = getDueDateStrategy(borrowingType, stackDays);
    return strategy.calculateDueDate(borrowDate);
  }

  async checkBorrowingLimit(memberID) {
    const activeCount = await this.loanRepository.countActiveByMember(memberID);
    return activeCount < this.maxBorrowingLimit;
  }

  async processBorrow(memberID, bookID, borrowingType, stackDays) {
    const member = await this.userRepository.findMemberById(memberID);
    if (!member) {
      throw new AppError('Member account not found.', 404, 'MEMBER_NOT_FOUND');
    }

    if (member.account_status !== 'Active') {
      throw new AppError(
        `Member account must be Active to borrow books. Current status: ${member.account_status}.`,
        403,
        'MEMBER_NOT_ACTIVE'
      );
    }

    const canBorrow = await this.checkBorrowingLimit(memberID);
    if (!canBorrow) {
      throw new AppError(
        ERRORS.BORROWING_LIMIT_REACHED,
        409,
        'BORROWING_LIMIT_REACHED'
      );
    }

    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }

    let fulfillReservationId = null;
    let fulfillQueuePosition = null;

    if (book.status === 'Reserved') {
      const activeHold = await this.reservationRepository.findActiveHoldByBook(bookID);
      if (!activeHold || activeHold.member_id !== memberID) {
        throw new AppError(ERRORS.BOOK_UNAVAILABLE, 409, 'BOOK_RESERVED_FOR_OTHER');
      }
      fulfillReservationId = activeHold.reservation_id;
      fulfillQueuePosition = activeHold.queue_position;
    } else if (book.status !== 'Available') {
      throw new AppError(ERRORS.BOOK_UNAVAILABLE, 409, 'BOOK_UNAVAILABLE');
    }

    const effectiveType = borrowingType || book.borrowing_type;
    const borrowDate = new Date();
    const dueDate = this.calculateDueDate(borrowDate, effectiveType, stackDays);

    const createdLoan = await this.loanRepository.createBorrowTransaction({
      memberId: memberID,
      bookId: bookID,
      borrowDate,
      dueDate,
      borrowingType: effectiveType,
      fulfillReservationId,
      fulfillQueuePosition,
    });

    return formatLoan(createdLoan);
  }

  async processReturn(bookID) {
    const book = await this.bookRepository.findById(bookID);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }

    const activeLoan = await this.loanRepository.findActiveByBook(bookID);
    if (!activeLoan) {
      throw new AppError(
        'No active loan found for this book.',
        409,
        'NO_ACTIVE_LOAN'
      );
    }

    const { loan, hasPendingReservations, nextBookStatus } =
      await this.loanRepository.processReturnTransaction(activeLoan.loan_id, bookID);

    let notifiedReservation = null;
    if (hasPendingReservations) {
      notifiedReservation = await this.reservationService.notifyNext(bookID);
    }

    return {
      loan: formatLoan(loan),
      bookStatus: nextBookStatus,
      notifiedReservation,
    };
  }

  async processReturnByAccession(accessionNumber) {
    const book = await this.bookRepository.findByAccessionNumber(accessionNumber);
    if (!book) {
      throw new AppError('Book not found.', 404, 'BOOK_NOT_FOUND');
    }
    return this.processReturn(book.book_id);
  }

  async requestRenewal(loanID, requester = null, stackDays) {
    const loan = await this.loanRepository.findById(loanID);
    if (!loan) {
      throw new AppError('Loan record not found.', 404, 'LOAN_NOT_FOUND');
    }

    if (requester && (requester.role === 'student' || requester.role === 'staff')) {
      if (loan.member_id !== requester.memberId) {
        throw new AppError(
          'Access denied. You can only renew your own loans.',
          403,
          'FORBIDDEN'
        );
      }
    }

    if (loan.status !== 'Active') {
      throw new AppError(
        `Only Active loans can be renewed. Current status: ${loan.status}.`,
        409,
        'INVALID_STATE_TRANSITION'
      );
    }

    const now = new Date();
    const currentDueDate = new Date(loan.due_date);
    if (currentDueDate <= now) {
      throw new AppError(
        'Cannot renew an overdue loan. Please return the book.',
        409,
        'LOAN_OVERDUE'
      );
    }

    const openReservations = await this.reservationRepository.countOpenByBook(loan.book_id);
    if (openReservations > 0) {
      throw new AppError(
        'Cannot renew this book because there are pending or active reservations.',
        409,
        'BOOK_HAS_RESERVATIONS'
      );
    }

    const newDueDate = this.calculateDueDate(currentDueDate, loan.borrowing_type, stackDays);
    const updated = await this.loanRepository.updateRenewal(loanID, newDueDate);
    if (!updated) {
      throw new AppError('Loan could not be renewed.', 409, 'INVALID_STATE_TRANSITION');
    }
    return formatLoan(updated);
  }

  /**
   * Transitions past-due loans per SRS State Chart 3:
   *  - Active / Renewed past due (<= gracePeriodDays) -> Overdue (alert sent)
   *  - Overdue / GracePeriod / Active / Renewed (> gracePeriodDays) -> ExtendedOverdue (alert sent)
   */
  async checkOverdue(asOfDate = new Date()) {
    const pastDueLoans = await this.loanRepository.findPastDueLoans(asOfDate);
    const updatedLoans = [];

    for (const loan of pastDueLoans) {
      const daysOverdue = (asOfDate.getTime() - new Date(loan.due_date).getTime()) / DAY_MS;
      let targetStatus = null;

      if (daysOverdue > this.gracePeriodDays) {
        if (loan.status !== 'ExtendedOverdue') {
          targetStatus = 'ExtendedOverdue';
        }
      } else if (loan.status === 'Active' || loan.status === 'Renewed') {
        targetStatus = 'Overdue';
      }

      if (!targetStatus) continue;

      const updated = await this.loanRepository.updateStatus(loan.loan_id, targetStatus);
      if (!updated) continue;

      await this.notificationService.sendOverdueNotice(
        {
          userId: updated.user_id,
          memberId: updated.member_id,
          fullName: updated.member_name,
          email: updated.member_email,
        },
        {
          bookId: updated.book_id,
          title: updated.book_title,
        },
        updated
      );

      updatedLoans.push(formatLoan(updated));
    }

    return updatedLoans;
  }

  async getMyLoans(memberID, { activeOnly = false } = {}) {
    const rows = await this.loanRepository.findByMember(memberID, { activeOnly });
    return rows.map(formatLoan);
  }

  async getActiveLoans() {
    const rows = await this.loanRepository.findAllActive();
    return rows.map(formatLoan);
  }
}

module.exports = new LoanService();
module.exports.LoanService = LoanService;
module.exports.DueDateStrategy = DueDateStrategy;
module.exports.StandardLoanStrategy = StandardLoanStrategy;
module.exports.StackLoanStrategy = StackLoanStrategy;
module.exports.getDueDateStrategy = getDueDateStrategy;
module.exports.ERRORS = ERRORS;
module.exports.formatLoan = formatLoan;
