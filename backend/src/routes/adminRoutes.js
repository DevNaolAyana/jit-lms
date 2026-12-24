const express = require('express');
const adminController = require('../controllers/adminController');
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

const router = express.Router();

// Strictly admin-only (UC-12, UC-13, UC-14, UC-15)
router.use(authMiddleware, roleMiddleware('admin'));

// User management (UC-13)
router.get('/users', adminController.listUsers);
router.post('/users', adminController.createUser);
router.put('/users/:id', adminController.updateUser);
router.delete('/users/:id', adminController.deleteUser);

// System configuration (UC-12)
router.get('/config', adminController.getConfig);
router.put('/config', adminController.updateConfig);

// Backup & recovery metadata (UC-14)
router.get('/backups', adminController.listBackups);
router.post('/backups/trigger', adminController.triggerBackup);

// Monitoring & logs (UC-15)
router.get('/logs', adminController.getLogs);

module.exports = router;
