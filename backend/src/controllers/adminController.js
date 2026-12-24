const adminService = require('../services/AdminService');

const listUsers = async (_req, res, next) => {
  try {
    const users = await adminService.listStaffAndAdmins();
    return res.status(200).json({ users });
  } catch (err) {
    return next(err);
  }
};

const createUser = async (req, res, next) => {
  try {
    const user = await adminService.createStaffOrAdmin(req.body || {});
    return res.status(201).json({
      message: 'Account created successfully.',
      user,
    });
  } catch (err) {
    return next(err);
  }
};

const updateUser = async (req, res, next) => {
  try {
    const user = await adminService.updateStaffOrAdmin(req.params.id, req.body || {});
    return res.status(200).json({
      message: 'Account updated successfully.',
      user,
    });
  } catch (err) {
    return next(err);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const deleted = await adminService.deleteStaffOrAdmin(req.params.id, req.user.userId);
    return res.status(200).json({
      message: 'Account deleted successfully.',
      deleted,
    });
  } catch (err) {
    return next(err);
  }
};

const getConfig = async (_req, res, next) => {
  try {
    const config = await adminService.getConfig();
    return res.status(200).json({ config });
  } catch (err) {
    return next(err);
  }
};

const updateConfig = async (req, res, next) => {
  try {
    const config = await adminService.updateConfig(req.body || {}, req.user.userId);
    return res.status(200).json({
      message: 'System configuration updated successfully.',
      config,
    });
  } catch (err) {
    return next(err);
  }
};

const listBackups = async (_req, res, next) => {
  try {
    const backups = await adminService.listBackups();
    return res.status(200).json({ backups });
  } catch (err) {
    return next(err);
  }
};

const triggerBackup = async (req, res, next) => {
  try {
    const backup = await adminService.triggerBackup(req.user.userId);
    return res.status(201).json({
      message: 'Backup snapshot created successfully.',
      backup,
    });
  } catch (err) {
    return next(err);
  }
};

const getLogs = async (req, res, next) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const data = await adminService.getSystemLogs(limit);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getConfig,
  updateConfig,
  listBackups,
  triggerBackup,
  getLogs,
};
