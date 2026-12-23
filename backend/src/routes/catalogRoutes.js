const express = require('express');
const catalogController = require('../controllers/catalogController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

// All catalog routes require authentication
router.use(authMiddleware);

// Accessible to all authenticated roles (student, staff, librarian, admin)
router.get('/search', catalogController.searchBooks);
router.get('/:id', catalogController.getBookById);

// Catalog mutation endpoints restricted to librarian & admin
router.post('/', roleMiddleware('librarian', 'admin'), catalogController.addBook);
router.put('/:id', roleMiddleware('librarian', 'admin'), catalogController.updateBookDetails);
router.patch(
  '/:id/status',
  roleMiddleware('librarian', 'admin'),
  catalogController.updateBookStatus
);

module.exports = router;
