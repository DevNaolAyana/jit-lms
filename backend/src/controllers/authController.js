const authService = require('../services/AuthService');

const register = async (req, res, next) => {
  try {
    const body = req.body || {};
    const universityID = body.universityID ?? body.universityId ?? body.university_id;
    const result = await authService.register(universityID, {
      username: body.username,
      password: body.password,
      email: body.email,
      fullName: body.fullName ?? body.full_name,
      phoneNumber: body.phoneNumber ?? body.phone_number ?? null,
      role: body.role || 'student',
    });

    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    const result = await authService.login(username, password);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
};

const me = async (req, res, next) => {
  try {
    const user = await authService.getCurrentUser(req.user.userId);
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  register,
  login,
  me,
};
