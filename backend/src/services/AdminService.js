const db = require('../config/db');
const defaultUserRepository = require('../repositories/UserRepository');
const authService = require('./AuthService');
const AppError = require('../utils/AppError');
const { isValidEmail } = require('../utils/validators');

const CONFIG_KEYS = Object.freeze([
  'max_borrowing_limit',
  'stack_loan_default_days',
  'reservation_hold_hours',
  'overdue_grace_period_days',
  'standard_loan_hours',
  'min_stack_loan_days',
  'max_stack_loan_days',
]);

// Store logical backup snapshot metadata inside system_configs or an in-memory/DB log
// so backups survive restarts without modifying the core 9-table schema.
const BACKUP_CONFIG_PREFIX = 'backup_snapshot_';

class AdminService {
  constructor(userRepository = defaultUserRepository) {
    this.userRepository = userRepository;
  }

  async listStaffAndAdmins() {
    const result = await db.query(
      `SELECT
         u.user_id,
         u.username,
         u.email,
         u.role,
         u.registration_date,
         lib.staff_id,
         lib.department,
         lib.employment_date,
         adm.admin_id,
         adm.access_level
       FROM users u
       LEFT JOIN librarians lib ON lib.user_id = u.user_id
       LEFT JOIN system_admins adm ON adm.user_id = u.user_id
       WHERE u.role IN ('librarian', 'admin')
       ORDER BY u.role ASC, u.username ASC`
    );

    return result.rows.map((r) => ({
      userId: r.user_id,
      username: r.username,
      email: r.email,
      role: r.role,
      registrationDate: r.registration_date,
      ...(r.staff_id
        ? {
            staffId: r.staff_id,
            department: r.department,
            employmentDate: r.employment_date,
          }
        : {}),
      ...(r.admin_id
        ? {
            adminId: r.admin_id,
            accessLevel: r.access_level,
          }
        : {}),
    }));
  }

  async createStaffOrAdmin(payload = {}) {
    const {
      role,
      username,
      password,
      email,
      department,
      employmentDate,
      accessLevel = 'Full',
    } = payload;

    if (role !== 'librarian' && role !== 'admin') {
      throw new AppError("Role must be 'librarian' or 'admin'.", 400, 'INVALID_ROLE');
    }
    if (!username || username.trim().length < 3) {
      throw new AppError('Username must be at least 3 characters long.', 400);
    }
    if (!password || password.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }
    if (!isValidEmail(email)) {
      throw new AppError('Invalid email address format.', 400);
    }
    if (role === 'librarian' && (!department || !employmentDate)) {
      throw new AppError(
        'Librarian accounts require department and employmentDate.',
        400
      );
    }
    if (role === 'admin' && accessLevel !== 'Full' && accessLevel !== 'Limited') {
      throw new AppError("accessLevel must be 'Full' or 'Limited'.", 400);
    }

    const passwordHash = await authService.hashPassword(password);
    const created = await this.userRepository.manageStaffOrAdmin('create', {
      role,
      username: username.trim(),
      passwordHash,
      email,
      department: department?.trim(),
      employmentDate,
      accessLevel,
    });

    return {
      userId: created.user_id,
      username: created.username,
      email: created.email,
      role: created.role,
      staffId: created.staff_id || undefined,
      department: created.department || undefined,
      employmentDate: created.employment_date || undefined,
      adminId: created.admin_id || undefined,
      accessLevel: created.access_level || undefined,
    };
  }

  async updateStaffOrAdmin(userId, payload = {}) {
    if (payload.email !== undefined && !isValidEmail(payload.email)) {
      throw new AppError('Invalid email address format.', 400);
    }
    if (
      payload.accessLevel !== undefined &&
      payload.accessLevel !== 'Full' &&
      payload.accessLevel !== 'Limited'
    ) {
      throw new AppError("accessLevel must be 'Full' or 'Limited'.", 400);
    }

    const updated = await this.userRepository.manageStaffOrAdmin('update', {
      userId,
      username: payload.username,
      email: payload.email,
      department: payload.department,
      employmentDate: payload.employmentDate,
      accessLevel: payload.accessLevel,
    });

    return {
      userId: updated.user_id,
      username: updated.username,
      email: updated.email,
      role: updated.role,
      staffId: updated.staff_id || undefined,
      department: updated.department || undefined,
      employmentDate: updated.employment_date || undefined,
      adminId: updated.admin_id || undefined,
      accessLevel: updated.access_level || undefined,
    };
  }

  async deleteStaffOrAdmin(userId, requesterUserId) {
    if (userId === requesterUserId) {
      throw new AppError('You cannot delete your own admin account.', 409);
    }
    return this.userRepository.manageStaffOrAdmin('delete', { userId });
  }

  async getConfig() {
    const result = await db.query(
      `SELECT config_key, config_value, description, updated_by, updated_at
       FROM system_configs
       WHERE config_key = ANY($1::text[])
       ORDER BY config_key ASC`,
      [CONFIG_KEYS]
    );
    return result.rows.map((r) => ({
      key: r.config_key,
      value: r.config_value,
      description: r.description,
      updatedBy: r.updated_by,
      updatedAt: r.updated_at,
    }));
  }

  async updateConfig(updates = {}, adminUserId = null) {
    const allowedEditable = new Set([
      'max_borrowing_limit',
      'stack_loan_default_days',
      'reservation_hold_hours',
      'overdue_grace_period_days',
    ]);

    const entries = Object.entries(updates).filter(([key]) => allowedEditable.has(key));
    if (entries.length === 0) {
      throw new AppError('No valid configuration keys provided.', 400);
    }

    for (const [key, val] of entries) {
      const num = Number(val);
      if (!Number.isInteger(num) || num < 1) {
        throw new AppError(`${key} must be a positive integer.`, 400);
      }
      if (key === 'stack_loan_default_days' && (num < 15 || num > 30)) {
        throw new AppError('stack_loan_default_days must be between 15 and 30.', 400);
      }
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      for (const [key, val] of entries) {
        await client.query(
          `INSERT INTO system_configs (config_key, config_value, updated_by, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (config_key) DO UPDATE
             SET config_value = EXCLUDED.config_value,
                 updated_by = EXCLUDED.updated_by,
                 updated_at = NOW()`,
          [key, String(val), adminUserId]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return this.getConfig();
  }

  async listBackups() {
    const result = await db.query(
      `SELECT config_key, config_value, updated_by, updated_at
       FROM system_configs
       WHERE config_key LIKE $1
       ORDER BY updated_at DESC`,
      [`${BACKUP_CONFIG_PREFIX}%`]
    );

    return result.rows.map((r) => {
      let metadata = {};
      try {
        metadata = JSON.parse(r.config_value);
      } catch (_err) {
        metadata = { raw: r.config_value };
      }
      return {
        backupId: r.config_key.replace(BACKUP_CONFIG_PREFIX, ''),
        createdAt: r.updated_at,
        triggeredBy: r.updated_by,
        ...metadata,
      };
    });
  }

  async triggerBackup(adminUserId = null) {
    const countsResult = await db.query(
      `SELECT
         (SELECT COUNT(*)::INTEGER FROM users) AS users,
         (SELECT COUNT(*)::INTEGER FROM library_users) AS members,
         (SELECT COUNT(*)::INTEGER FROM books) AS books,
         (SELECT COUNT(*)::INTEGER FROM loans) AS loans,
         (SELECT COUNT(*)::INTEGER FROM reservations) AS reservations,
         (SELECT COUNT(*)::INTEGER FROM notifications) AS notifications`
    );

    const timestamp = new Date().toISOString();
    const compactTs = timestamp.replace(/[:.]/g, '-');
    const backupId = `BKP-${compactTs}`;
    const metadata = {
      filename: `jit-lms-snapshot-${compactTs}.json`,
      format: 'JSON-METADATA',
      status: 'COMPLETED',
      recordCounts: countsResult.rows[0],
      createdAt: timestamp,
    };

    await db.query(
      `INSERT INTO system_configs (config_key, config_value, description, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, NOW())`,
      [
        `${BACKUP_CONFIG_PREFIX}${backupId}`,
        JSON.stringify(metadata),
        'Manual logical backup snapshot metadata (UC-14)',
        adminUserId,
      ]
    );

    return {
      backupId,
      triggeredBy: adminUserId,
      ...metadata,
    };
  }

  async getSystemLogs(limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
    const logsResult = await db.query(
      `SELECT
         notification_id,
         user_id,
         member_id,
         recipient_email,
         notification_type,
         subject,
         message,
         related_book_id,
         related_loan_id,
         related_reservation_id,
         channel,
         sent_at
       FROM notifications
       ORDER BY sent_at DESC, notification_id DESC
       LIMIT $1`,
      [safeLimit]
    );

    const healthResult = await db.query(
      `SELECT
         current_database() AS database,
         NOW() AS db_time,
         (SELECT COUNT(*)::INTEGER FROM users) AS total_users,
         (SELECT COUNT(*)::INTEGER FROM books) AS total_books,
         (SELECT COUNT(*)::INTEGER FROM loans WHERE return_date IS NULL) AS open_loans,
         (SELECT COUNT(*)::INTEGER FROM notifications) AS total_notifications`
    );

    return {
      health: {
        status: 'healthy',
        uptimeSeconds: Math.floor(process.uptime()),
        memoryRssMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
        ...healthResult.rows[0],
      },
      logs: logsResult.rows.map((r) => ({
        id: r.notification_id,
        userId: r.user_id,
        memberId: r.member_id,
        recipientEmail: r.recipient_email,
        type: r.notification_type,
        subject: r.subject,
        message: r.message,
        relatedBookId: r.related_book_id,
        relatedLoanId: r.related_loan_id,
        relatedReservationId: r.related_reservation_id,
        channel: r.channel,
        sentAt: r.sent_at,
      })),
    };
  }
}

module.exports = new AdminService();
module.exports.AdminService = AdminService;
