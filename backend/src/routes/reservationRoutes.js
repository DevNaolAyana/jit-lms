const express = require('express');
const reservationController = require('../controllers/reservationController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware);

router.post(
  '/',
  roleMiddleware('student', 'staff', 'librarian', 'admin'),
  reservationController.placeReservation
);
router.get(
  '/my',
  roleMiddleware('student', 'staff'),
  reservationController.getMyReservations
);
router.get(
  '/book/:bookId',
  roleMiddleware('librarian', 'admin'),
  reservationController.getBookQueue
);
router.delete(
  '/:id',
  roleMiddleware('student', 'staff', 'librarian', 'admin'),
  reservationController.cancelReservation
);

module.exports = router;
