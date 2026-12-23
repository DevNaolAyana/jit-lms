const db = require('../config/db');
const AppError = require('../utils/AppError');

const USER_WITH_PROFILE_SELECT = `
  SELECT
    u.user_id,
    u.username,
    u.password,
    u.email,
    u.registration_date,
    u.role,
    u.created_at,
    u.updated_at,
    lu.member_id,
    lu.full_name,
    lu.university_id,
    lu.phone_number,
    lu.account_status,
    lu.rejection_reason,
    lu.activated_at,
    lib.staff_id,
    lib.department,
    lib.employment_date,
    adm.admin_id,
    adm.access_level
  FROM users u
  LEFT JOIN library_users lu ON lu.user_id = u.user_id
  LEFT JOIN librarians lib ON lib.user_id = u.user_id
  LEFT JOIN system_admins adm ON adm.user_id = u.user_id
`;

const MEMBER_WITH_USER_SELECT = `
  SELECT
    lu.member_id,
    lu.user_id,
    u.username,
    u.email,
    u.role,
    u.registration_date,
    lu.full_name,
    lu.university_id,
    lu.phone_number,
    lu.account_status,
    lu.rejection_reason,
    lu.activated_at,
    lu.created_at,
    lu.updated_at
  FROM library_users lu
  INNER JOIN users u ON u.user_id = lu.user_id
`;

const padId = (prefix, num, width) => `${prefix}${String(num).padStart(width, '0')}`;

async function generateNextId(client, table, column, prefix, width, lockKey) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [lockKey]);
  const startIndex = prefix.length + 1;
  const result = await client.query(
    `SELECT COALESCE(MAX(SUBSTRING(${column} FROM $1::INTEGER)::INTEGER), 0) AS max_num
     FROM ${table}
     WHERE ${column} ~ $2`,
    [startIndex, `^${prefix}[0-9]{${width}}$`]
  );
  const nextNum = Number(result.rows[0].max_num) + 1;
  return padId(prefix, nextNum, width);
}

class UserRepository {
  async findById(userId) {
    const result = await db.query(
      `${USER_WITH_PROFILE_SELECT} WHERE u.user_id = $1`,
      [userId]
    );
    return result.rows[0] || null;
  }

  async findByUsername(username) {
    const result = await db.query(
      `${USER_WITH_PROFILE_SELECT} WHERE u.username = $1`,
      [username]
    );
    return result.rows[0] || null;
  }

  async findByEmail(email) {
    const result = await db.query(
      `${USER_WITH_PROFILE_SELECT} WHERE LOWER(u.email) = LOWER($1)`,
      [email]
    );
    return result.rows[0] || null;
  }

  async findByUniversityId(universityId) {
    const result = await db.query(
      `${MEMBER_WITH_USER_SELECT} WHERE lu.university_id = $1`,
      [universityId]
    );
    return result.rows[0] || null;
  }

  async findMemberById(memberId) {
    const result = await db.query(
      `${MEMBER_WITH_USER_SELECT} WHERE lu.member_id = $1`,
      [memberId]
    );
    return result.rows[0] || null;
  }

  async createStudentOrStaff({
    username,
    passwordHash,
    email,
    role = 'student',
    fullName,
    universityId,
    phoneNumber = null,
  }) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const userId = await generateNextId(client, 'users', 'user_id', 'USR', 5, 1001);
      const memberId = await generateNextId(
        client,
        'library_users',
        'member_id',
        'MEM',
        5,
        1002
      );

      await client.query(
        `INSERT INTO users (user_id, username, password, email, registration_date, role)
         VALUES ($1, $2, $3, $4, CURRENT_DATE, $5)`,
        [userId, username, passwordHash, email, role]
      );

      await client.query(
        `INSERT INTO library_users (
           member_id,
           user_id,
           full_name,
           university_id,
           phone_number,
           account_status
         )
         VALUES ($1, $2, $3, $4, $5, 'PendingActivation')`,
        [memberId, userId, fullName, universityId, phoneNumber]
      );

      const created = await client.query(
        `${MEMBER_WITH_USER_SELECT} WHERE lu.member_id = $1`,
        [memberId]
      );

      await client.query('COMMIT');
      return created.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async listMembersByStatus(status = null) {
    if (status) {
      const result = await db.query(
        `${MEMBER_WITH_USER_SELECT}
         WHERE lu.account_status = $1
         ORDER BY lu.created_at DESC, lu.member_id ASC`,
        [status]
      );
      return result.rows;
    }

    const result = await db.query(
      `${MEMBER_WITH_USER_SELECT}
       ORDER BY lu.created_at DESC, lu.member_id ASC`
    );
    return result.rows;
  }

  async updateAccountStatus(memberId, status, { rejectionReason = null } = {}) {
    const isActivating = status === 'Active';
    const isRejecting = status === 'Rejected';

    const result = await db.query(
      `UPDATE library_users
       SET account_status = $1,
           rejection_reason = CASE
             WHEN $2::boolean THEN $3
             WHEN $4::boolean THEN NULL
             ELSE rejection_reason
           END,
           activated_at = CASE
             WHEN $4::boolean THEN NOW()
             ELSE activated_at
           END,
           updated_at = NOW()
       WHERE member_id = $5
       RETURNING member_id`,
      [status, isRejecting, rejectionReason, isActivating, memberId]
    );

    if (result.rowCount === 0) {
      return null;
    }

    return this.findMemberById(memberId);
  }

  /**
   * UC-13: Create, update, or delete librarian and system admin accounts.
   * action: 'create' | 'update' | 'delete'
   */
  async manageStaffOrAdmin(action, payload = {}) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      if (action === 'create') {
        const {
          role,
          username,
          passwordHash,
          email,
          department,
          employmentDate,
          accessLevel = 'Full',
        } = payload;

        if (role !== 'librarian' && role !== 'admin') {
          throw new AppError("Role must be 'librarian' or 'admin'.", 400);
        }

        const userId = await generateNextId(client, 'users', 'user_id', 'USR', 5, 1001);

        await client.query(
          `INSERT INTO users (user_id, username, password, email, registration_date, role)
           VALUES ($1, $2, $3, $4, CURRENT_DATE, $5)`,
          [userId, username, passwordHash, email, role]
        );

        if (role === 'librarian') {
          const staffId = await generateNextId(
            client,
            'librarians',
            'staff_id',
            'LIB-',
            4,
            1003
          );
          await client.query(
            `INSERT INTO librarians (staff_id, user_id, department, employment_date)
             VALUES ($1, $2, $3, $4)`,
            [staffId, userId, department, employmentDate]
          );
        } else {
          const adminId = await generateNextId(
            client,
            'system_admins',
            'admin_id',
            'ADM-',
            3,
            1004
          );
          await client.query(
            `INSERT INTO system_admins (admin_id, user_id, access_level)
             VALUES ($1, $2, $3)`,
            [adminId, userId, accessLevel]
          );
        }

        const created = await client.query(
          `${USER_WITH_PROFILE_SELECT} WHERE u.user_id = $1`,
          [userId]
        );
        await client.query('COMMIT');
        const row = created.rows[0];
        delete row.password;
        return row;
      }

      if (action === 'update') {
        const { userId, username, email, department, employmentDate, accessLevel } = payload;
        if (!userId) {
          throw new AppError('userId is required to update staff/admin account.', 400);
        }

        const existing = await client.query(
          'SELECT user_id, role FROM users WHERE user_id = $1',
          [userId]
        );
        if (existing.rowCount === 0) {
          throw new AppError('Staff or admin account not found.', 404);
        }

        const role = existing.rows[0].role;
        if (role !== 'librarian' && role !== 'admin') {
          throw new AppError('Target account is not a librarian or admin.', 400);
        }

        if (username !== undefined || email !== undefined) {
          await client.query(
            `UPDATE users
             SET username = COALESCE($1, username),
                 email = COALESCE($2, email),
                 updated_at = NOW()
             WHERE user_id = $3`,
            [username ?? null, email ?? null, userId]
          );
        }

        if (role === 'librarian' && (department !== undefined || employmentDate !== undefined)) {
          await client.query(
            `UPDATE librarians
             SET department = COALESCE($1, department),
                 employment_date = COALESCE($2, employment_date),
                 updated_at = NOW()
             WHERE user_id = $3`,
            [department ?? null, employmentDate ?? null, userId]
          );
        }

        if (role === 'admin' && accessLevel !== undefined) {
          await client.query(
            `UPDATE system_admins
             SET access_level = $1,
                 updated_at = NOW()
             WHERE user_id = $2`,
            [accessLevel, userId]
          );
        }

        const updated = await client.query(
          `${USER_WITH_PROFILE_SELECT} WHERE u.user_id = $1`,
          [userId]
        );
        await client.query('COMMIT');
        const row = updated.rows[0];
        delete row.password;
        return row;
      }

      if (action === 'delete') {
        const { userId } = payload;
        if (!userId) {
          throw new AppError('userId is required to delete staff/admin account.', 400);
        }

        const deleted = await client.query(
          `DELETE FROM users
           WHERE user_id = $1 AND role IN ('librarian', 'admin')
           RETURNING user_id, username, role`,
          [userId]
        );
        if (deleted.rowCount === 0) {
          throw new AppError('Staff or admin account not found.', 404);
        }

        await client.query('COMMIT');
        return deleted.rows[0];
      }

      throw new AppError(`Unsupported manageStaffOrAdmin action: ${action}`, 400);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = new UserRepository();
module.exports.UserRepository = UserRepository;
