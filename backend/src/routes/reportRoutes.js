const express = require('express');
const reportController = require('../controllers/reportController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware, roleMiddleware('librarian', 'admin'));

router.get('/circulation', reportController.getCirculationStats);
router.get('/popular-books', reportController.getPopularBooks);
router.get('/overdue', reportController.getOverdueItems);
router.get('/user-activity/:memberId', reportController.getUserActivity);
router.get('/export/csv', reportController.exportCsv);

module.exports = router;
