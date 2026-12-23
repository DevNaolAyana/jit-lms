const authService = require('../services/AuthService');

const listMembers = async (req, res, next) => {
  try {
    const status = req.query.status || null;
    const members = await authService.listMembers(status);
    return res.status(200).json({ members });
  } catch (err) {
    return next(err);
  }
};

const getMember = async (req, res, next) => {
  try {
    const member = await authService.getMemberById(req.params.id);
    return res.status(200).json({ member });
  } catch (err) {
    return next(err);
  }
};

const activateMember = async (req, res, next) => {
  try {
    const member = await authService.activateMember(req.params.id);
    return res.status(200).json({
      message: 'Member activated successfully.',
      member,
    });
  } catch (err) {
    return next(err);
  }
};

const rejectMember = async (req, res, next) => {
  try {
    const rejectionReason =
      req.body?.rejectionReason ?? req.body?.reason ?? null;
    const member = await authService.rejectMember(req.params.id, rejectionReason);
    return res.status(200).json({
      message: 'Member registration rejected.',
      member,
    });
  } catch (err) {
    return next(err);
  }
};

const suspendMember = async (req, res, next) => {
  try {
    const member = await authService.suspendMember(req.params.id);
    return res.status(200).json({
      message: 'Member account suspended.',
      member,
    });
  } catch (err) {
    return next(err);
  }
};

const deactivateMember = async (req, res, next) => {
  try {
    const member = await authService.deactivateMember(req.params.id);
    return res.status(200).json({
      message: 'Member account deactivated.',
      member,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  listMembers,
  getMember,
  activateMember,
  rejectMember,
  suspendMember,
  deactivateMember,
};
