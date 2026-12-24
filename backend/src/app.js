const express = require('express');
const cors = require('cors');

const adminRoutes = require('./routes/adminRoutes');
const authRoutes = require('./routes/authRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const loanRoutes = require('./routes/loanRoutes');
const memberRoutes = require('./routes/memberRoutes');
const reportRoutes = require('./routes/reportRoutes');
const reservationRoutes = require('./routes/reservationRoutes');
const AppError = require('./utils/AppError');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'jit-lms-api' });
});

app.use('/api/admin', adminRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reservations', reservationRoutes);

app.use((_req, _res, next) => {
  next(new AppError('Route not found.', 404, 'NOT_FOUND'));
});

app.use((err, _req, res, _next) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
  }

  // PostgreSQL unique constraint violation
  if (err.code === '23505') {
    return res.status(409).json({
      error: 'A record with the provided unique value already exists.',
      code: 'UNIQUE_VIOLATION',
    });
  }

  // PostgreSQL check / foreign key constraint violation
  if (err.code === '23514' || err.code === '22P02') {
    return res.status(400).json({
      error: 'Invalid input data violates database constraints.',
      code: 'VALIDATION_ERROR',
    });
  }

  console.error('Unhandled server error:', err);
  return res.status(500).json({
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  });
});

module.exports = app;
