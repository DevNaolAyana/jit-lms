const authService = require('../services/AuthService');
const AppError = require('../utils/AppError');

const authMiddleware = (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication token is required.', 401, 'TOKEN_REQUIRED'));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new AppError('Authentication token is required.', 401, 'TOKEN_REQUIRED'));
  }

  try {
    req.user = authService.validateToken(token);
    req.token = token;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = authMiddleware;
