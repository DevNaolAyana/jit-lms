const loanService = require('../services/LoanService');
const AppError = require('../utils/AppError');

const borrowBook = async (req, res, next) => {
  try {
    const body = req.body || {};
    const memberID = body.memberId ?? body.memberID ?? body.member_id;
    const bookID = body.bookId ?? body.bookID ?? body.book_id;
    const borrowingType = body.borrowingType ?? body.borrowing_type;
    const stackDays = body.stackDays ?? body.stack_days;

    if (!memberID || !bookID) {
      throw new AppError('memberId and bookId are required.', 400, 'MISSING_FIELDS');
    }

    const loan = await loanService.processBorrow(
      memberID,
      bookID,
      borrowingType,
      stackDays
    );

    return res.status(201).json({
      message: 'Book borrowed successfully.',
      loan,
    });
  } catch (err) {
    return next(err);
  }
};

const returnBook = async (req, res, next) => {
  try {
    const body = req.body || {};
    const bookID = body.bookId ?? body.bookID ?? body.book_id;
    const accessionNumber = body.accessionNumber ?? body.accession_number;

    if (!bookID && !accessionNumber) {
      throw new AppError(
        'Either bookId or accessionNumber is required to return a book.',
        400,
        'MISSING_FIELDS'
      );
    }

    const result = bookID
      ? await loanService.processReturn(bookID)
      : await loanService.processReturnByAccession(accessionNumber);

    return res.status(200).json({
      message: result.notifiedReservation
        ? 'Book returned. Next member in reservation queue has been notified.'
        : 'Book returned successfully.',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
};

const renewLoan = async (req, res, next) => {
  try {
    const stackDays = req.body?.stackDays ?? req.body?.stack_days;
    const loan = await loanService.requestRenewal(req.params.id, req.user, stackDays);
    return res.status(200).json({
      message: 'Loan renewed successfully.',
      loan,
    });
  } catch (err) {
    return next(err);
  }
};

const getMyLoans = async (req, res, next) => {
  try {
    if (!req.user.memberId) {
      throw new AppError('Member profile not found for this account.', 400);
    }
    const activeOnly = req.query.activeOnly === 'true';
    const loans = await loanService.getMyLoans(req.user.memberId, { activeOnly });
    return res.status(200).json({ loans });
  } catch (err) {
    return next(err);
  }
};

const getActiveLoans = async (_req, res, next) => {
  try {
    const loans = await loanService.getActiveLoans();
    return res.status(200).json({ loans });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  borrowBook,
  returnBook,
  renewLoan,
  getMyLoans,
  getActiveLoans,
};
