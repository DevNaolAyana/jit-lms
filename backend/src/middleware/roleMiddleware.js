const AppError = require('../utils/AppError');

const roleMiddleware = (...allowedRoles) => {
  const roles = allowedRoles.flat();
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication token is required.', 401, 'TOKEN_REQUIRED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(
        new AppError('Access denied. Insufficient permissions.', 403, 'FORBIDDEN')
      );
    }

    return next();
  };
};

module.exports = roleMiddleware;
