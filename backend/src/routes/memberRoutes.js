const express = require('express');
const memberController = require('../controllers/memberController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(authMiddleware, roleMiddleware('librarian', 'admin'));

router.get('/', memberController.listMembers);
router.get('/:id', memberController.getMember);
router.patch('/:id/activate', memberController.activateMember);
router.patch('/:id/reject', memberController.rejectMember);
router.patch('/:id/suspend', memberController.suspendMember);
router.patch('/:id/deactivate', memberController.deactivateMember);

module.exports = router;
