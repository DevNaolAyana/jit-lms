const db = require('../config/db');

const RESERVATION_WITH_DETAILS_SELECT = `
  SELECT
    r.reservation_id,
    r.member_id,
    r.book_id,
    r.reservation_date,
    r.status,
    r.queue_position,
    r.hold_expires_at,
    r.notified_at,
    r.updated_at,
    lu.full_name AS member_name,
    lu.university_id,
    lu.account_status,
    u.user_id,
    u.email AS member_email,
    b.title AS book_title,
    b.author AS book_author,
    b.isbn AS book_isbn,
    b.accession_number,
    b.status AS book_status
  FROM reservations r
  INNER JOIN library_users lu ON lu.member_id = r.member_id
  INNER JOIN users u ON u.user_id = lu.user_id
  INNER JOIN books b ON b.book_id = r.book_id
`;

const padId = (prefix, num, width) => `${prefix}${String(num).padStart(width, '0')}`;

async function generateNextReservationId(client) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [1007]);
  const prefix = 'RSV-';
  const width = 5;
  const startIndex = prefix.length + 1;
  const result = await client.query(
    `SELECT COALESCE(MAX(SUBSTRING(reservation_id FROM $1::INTEGER)::INTEGER), 0) AS max_num
     FROM reservations
     WHERE reservation_id ~ $2`,
    [startIndex, `^${prefix}[0-9]{${width}}$`]
  );
  const nextNum = Number(result.rows[0].max_num) + 1;
  return padId(prefix, nextNum, width);
}

class ReservationRepository {
  async findById(reservationId, client = db) {
    const result = await client.query(
      `${RESERVATION_WITH_DETAILS_SELECT} WHERE r.reservation_id = $1`,
      [reservationId]
    );
    return result.rows[0] || null;
  }

  async findByMember(memberId) {
    const result = await db.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.member_id = $1
       ORDER BY r.reservation_date DESC, r.reservation_id DESC`,
      [memberId]
    );
    return result.rows;
  }

  async findByBook(bookId, { openOnly = false } = {}) {
    if (openOnly) {
      const result = await db.query(
        `${RESERVATION_WITH_DETAILS_SELECT}
         WHERE r.book_id = $1
           AND r.status IN ('Pending', 'Active')
         ORDER BY r.queue_position ASC, r.reservation_date ASC`,
        [bookId]
      );
      return result.rows;
    }

    const result = await db.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.book_id = $1
       ORDER BY r.queue_position ASC, r.reservation_date ASC`,
      [bookId]
    );
    return result.rows;
  }

  async findOpenByMemberAndBook(memberId, bookId, client = db) {
    const result = await client.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.member_id = $1
         AND r.book_id = $2
         AND r.status IN ('Pending', 'Active')
       LIMIT 1`,
      [memberId, bookId]
    );
    return result.rows[0] || null;
  }

  async findActiveHoldByBook(bookId, client = db) {
    const result = await client.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.book_id = $1
         AND r.status = 'Active'
       ORDER BY r.queue_position ASC, r.reservation_date ASC
       LIMIT 1`,
      [bookId]
    );
    return result.rows[0] || null;
  }

  async getQueue(bookId, client = db) {
    const result = await client.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.book_id = $1
         AND r.status IN ('Pending', 'Active')
       ORDER BY r.queue_position ASC, r.reservation_date ASC`,
      [bookId]
    );
    return result.rows;
  }

  async countOpenByBook(bookId, client = db) {
    const result = await client.query(
      `SELECT COUNT(*)::INTEGER AS open_count
       FROM reservations
       WHERE book_id = $1
         AND status IN ('Pending', 'Active')`,
      [bookId]
    );
    return result.rows[0].open_count;
  }

  async getNextPending(bookId, client = db) {
    const result = await client.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.book_id = $1
         AND r.status = 'Pending'
       ORDER BY r.queue_position ASC, r.reservation_date ASC
       LIMIT 1`,
      [bookId]
    );
    return result.rows[0] || null;
  }

  async findExpiredActiveHolds(asOfDate = new Date()) {
    const result = await db.query(
      `${RESERVATION_WITH_DETAILS_SELECT}
       WHERE r.status = 'Active'
         AND r.hold_expires_at IS NOT NULL
         AND r.hold_expires_at <= $1
       ORDER BY r.hold_expires_at ASC, r.queue_position ASC`,
      [asOfDate]
    );
    return result.rows;
  }

  /**
   * Creates a new Pending reservation at the back of the FIFO queue.
   */
  async create(memberId, bookId) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [1008]);

      const reservationId = await generateNextReservationId(client);
      const posResult = await client.query(
        `SELECT COALESCE(MAX(queue_position), 0)::INTEGER AS max_pos
         FROM reservations
         WHERE book_id = $1
           AND status IN ('Pending', 'Active')`,
        [bookId]
      );
      const queuePosition = posResult.rows[0].max_pos + 1;

      await client.query(
        `INSERT INTO reservations (
           reservation_id,
           member_id,
           book_id,
           reservation_date,
           status,
           queue_position
         )
         VALUES ($1, $2, $3, NOW(), 'Pending', $4)`,
        [reservationId, memberId, bookId, queuePosition]
      );

      const created = await client.query(
        `${RESERVATION_WITH_DETAILS_SELECT} WHERE r.reservation_id = $1`,
        [reservationId]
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

  /**
   * Promotes a Pending reservation to Active with a hold expiration window,
   * and ensures books.status = 'Reserved' atomically.
   */
  async activateHold(reservationId, bookId, expiresAt) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const resUpdate = await client.query(
        `UPDATE reservations
         SET status = 'Active',
             hold_expires_at = $1,
             notified_at = NOW(),
             updated_at = NOW()
         WHERE reservation_id = $2
           AND status = 'Pending'
         RETURNING reservation_id`,
        [expiresAt, reservationId]
      );
      if (resUpdate.rowCount === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      await client.query(
        `UPDATE books
         SET status = 'Reserved',
             updated_at = NOW()
         WHERE book_id = $1
           AND status IN ('Available', 'Reserved')`,
        [bookId]
      );

      const updated = await client.query(
        `${RESERVATION_WITH_DETAILS_SELECT} WHERE r.reservation_id = $1`,
        [reservationId]
      );

      await client.query('COMMIT');
      return updated.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Atomically transitions a reservation to Cancelled, Expired, or Fulfilled
   * and shifts subsequent Pending/Active queue positions down by 1.
   */
  async closeAndRenumberQueue(reservationId, nextStatus) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const target = await client.query(
        `SELECT reservation_id, book_id, status, queue_position
         FROM reservations
         WHERE reservation_id = $1
         FOR UPDATE`,
        [reservationId]
      );

      if (target.rowCount === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const row = target.rows[0];
      await client.query(
        `UPDATE reservations
         SET status = $1,
             updated_at = NOW()
         WHERE reservation_id = $2`,
        [nextStatus, reservationId]
      );

      if (row.status === 'Pending' || row.status === 'Active') {
        await client.query(
          `UPDATE reservations
           SET queue_position = queue_position - 1,
               updated_at = NOW()
           WHERE book_id = $1
             AND status IN ('Pending', 'Active')
             AND queue_position > $2`,
          [row.book_id, row.queue_position]
        );
      }

      const pendingResult = await client.query(
        `SELECT COUNT(*)::INTEGER AS pending_count
         FROM reservations
         WHERE book_id = $1
           AND status = 'Pending'`,
        [row.book_id]
      );

      const updated = await client.query(
        `${RESERVATION_WITH_DETAILS_SELECT} WHERE r.reservation_id = $1`,
        [reservationId]
      );

      await client.query('COMMIT');
      return {
        reservation: updated.rows[0],
        previousStatus: row.status,
        remainingPendingCount: pendingResult.rows[0].pending_count,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateStatus(reservationId, status, client = db) {
    const result = await client.query(
      `UPDATE reservations
       SET status = $1,
           updated_at = NOW()
       WHERE reservation_id = $2
       RETURNING reservation_id`,
      [status, reservationId]
    );
    if (result.rowCount === 0) {
      return null;
    }
    return this.findById(reservationId, client);
  }
}

module.exports = new ReservationRepository();
module.exports.ReservationRepository = ReservationRepository;
