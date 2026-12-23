const reservationService = require('../services/ReservationService');
const AppError = require('../utils/AppError');

const placeReservation = async (req, res, next) => {
  try {
    const body = req.body || {};
    const bookID = body.bookId ?? body.bookID ?? body.book_id;
    const isStaffRole = req.user.role === 'librarian' || req.user.role === 'admin';
    const memberID = isStaffRole
      ? body.memberId ?? body.memberID ?? body.member_id
      : req.user.memberId;

    if (!memberID || !bookID) {
      throw new AppError('memberId and bookId are required.', 400, 'MISSING_FIELDS');
    }

    const reservation = await reservationService.placeReservation(memberID, bookID);
    return res.status(201).json({
      message: `Reservation placed successfully. Queue position: ${reservation.queuePosition}.`,
      reservation,
    });
  } catch (err) {
    return next(err);
  }
};

const getMyReservations = async (req, res, next) => {
  try {
    if (!req.user.memberId) {
      throw new AppError('Member profile not found for this account.', 400);
    }
    const reservations = await reservationService.getMyReservations(req.user.memberId);
    return res.status(200).json({ reservations });
  } catch (err) {
    return next(err);
  }
};

const getBookQueue = async (req, res, next) => {
  try {
    const queue = await reservationService.getBookQueue(req.params.bookId);
    return res.status(200).json({ queue });
  } catch (err) {
    return next(err);
  }
};

const cancelReservation = async (req, res, next) => {
  try {
    const result = await reservationService.cancelReservation(req.params.id, req.user);
    return res.status(200).json({
      message: 'Reservation cancelled successfully.',
      ...result,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  placeReservation,
  getMyReservations,
  getBookQueue,
  cancelReservation,
};
