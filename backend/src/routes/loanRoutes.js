const express = require('express');
const loanController = require('../controllers/loanController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Circulation desk operations (UC-06 / UC-07 — librarian & admin)
router.post('/borrow', roleMiddleware('librarian', 'admin'), loanController.borrowBook);
router.put('/return', roleMiddleware('librarian', 'admin'), loanController.returnBook);
router.get('/active', roleMiddleware('librarian', 'admin'), loanController.getActiveLoans);

// Member self-service loan views (student & staff)
router.get('/my', roleMiddleware('student', 'staff'), loanController.getMyLoans);

// Renewal (UC-04 — member owns loan, or librarian/admin)
router.put(
  '/:id/renew',
  roleMiddleware('student', 'staff', 'librarian', 'admin'),
  loanController.renewLoan
);

module.exports = router;
