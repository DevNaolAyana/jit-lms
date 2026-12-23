const db = require('../config/db');

const OPEN_LOAN_STATUSES = Object.freeze([
  'Created',
  'Active',
  'Renewed',
  'Overdue',
  'GracePeriod',
  'ExtendedOverdue',
]);

const LOAN_WITH_DETAILS_SELECT = `
  SELECT
    l.loan_id,
    l.member_id,
    l.book_id,
    l.borrow_date,
    l.due_date,
    l.return_date,
    l.borrowing_type,
    l.status,
    l.renewal_count,
    l.created_at,
    l.updated_at,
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
  FROM loans l
  INNER JOIN library_users lu ON lu.member_id = l.member_id
  INNER JOIN users u ON u.user_id = lu.user_id
  INNER JOIN books b ON b.book_id = l.book_id
`;

const padId = (prefix, num, width) => `${prefix}${String(num).padStart(width, '0')}`;

async function generateNextLoanId(client) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [1006]);
  const prefix = 'LN';
  const width = 6;
  const startIndex = prefix.length + 1;
  const result = await client.query(
    `SELECT COALESCE(MAX(SUBSTRING(loan_id FROM $1::INTEGER)::INTEGER), 0) AS max_num
     FROM loans
     WHERE loan_id ~ $2`,
    [startIndex, `^${prefix}[0-9]{${width}}$`]
  );
  const nextNum = Number(result.rows[0].max_num) + 1;
  return padId(prefix, nextNum, width);
}

class LoanRepository {
  async findById(loanId, client = db) {
    const result = await client.query(
      `${LOAN_WITH_DETAILS_SELECT} WHERE l.loan_id = $1`,
      [loanId]
    );
    return result.rows[0] || null;
  }

  async findByMember(memberId, { activeOnly = false } = {}) {
    if (activeOnly) {
      const result = await db.query(
        `${LOAN_WITH_DETAILS_SELECT}
         WHERE l.member_id = $1
           AND l.return_date IS NULL
           AND l.status = ANY($2::loan_status[])
         ORDER BY l.due_date ASC, l.loan_id ASC`,
        [memberId, OPEN_LOAN_STATUSES]
      );
      return result.rows;
    }

    const result = await db.query(
      `${LOAN_WITH_DETAILS_SELECT}
       WHERE l.member_id = $1
       ORDER BY l.borrow_date DESC, l.loan_id DESC`,
      [memberId]
    );
    return result.rows;
  }

  async findActiveByBook(bookId, client = db) {
    const result = await client.query(
      `${LOAN_WITH_DETAILS_SELECT}
       WHERE l.book_id = $1
         AND l.return_date IS NULL
         AND l.status = ANY($2::loan_status[])
       ORDER BY l.borrow_date DESC
       LIMIT 1`,
      [bookId, OPEN_LOAN_STATUSES]
    );
    return result.rows[0] || null;
  }

  async findAllActive() {
    const result = await db.query(
      `${LOAN_WITH_DETAILS_SELECT}
       WHERE l.return_date IS NULL
         AND l.status = ANY($1::loan_status[])
       ORDER BY l.due_date ASC, l.loan_id ASC`,
      [OPEN_LOAN_STATUSES]
    );
    return result.rows;
  }

  async countActiveByMember(memberId, client = db) {
    const result = await client.query(
      `SELECT COUNT(*)::INTEGER AS active_count
       FROM loans
       WHERE member_id = $1
         AND return_date IS NULL
         AND status = ANY($2::loan_status[])`,
      [memberId, OPEN_LOAN_STATUSES]
    );
    return result.rows[0].active_count;
  }

  /**
   * ACID borrow transaction (Design Section 5.5 Step 7):
   *   1. INSERT INTO loans (status = 'Active')
   *   2. UPDATE books SET status = 'Borrowed'
   *   3. If fulfilling a reservation, mark it 'Fulfilled' and shift queue down by 1
   * Rolls back all writes if any step fails.
   */
  async createBorrowTransaction({
    memberId,
    bookId,
    borrowDate,
    dueDate,
    borrowingType,
    fulfillReservationId = null,
    fulfillQueuePosition = null,
  }) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      const loanId = await generateNextLoanId(client);

      await client.query(
        `INSERT INTO loans (
           loan_id,
           member_id,
           book_id,
           borrow_date,
           due_date,
           return_date,
           borrowing_type,
           status,
           renewal_count
         )
         VALUES ($1, $2, $3, $4, $5, NULL, $6, 'Active', 0)`,
        [loanId, memberId, bookId, borrowDate, dueDate, borrowingType]
      );

      const bookUpdate = await client.query(
        `UPDATE books
         SET status = 'Borrowed',
             updated_at = NOW()
         WHERE book_id = $1
           AND status IN ('Available', 'Reserved')
         RETURNING book_id`,
        [bookId]
      );
      if (bookUpdate.rowCount === 0) {
        throw new Error(`Book ${bookId} could not be transitioned to Borrowed.`);
      }

      if (fulfillReservationId) {
        const resUpdate = await client.query(
          `UPDATE reservations
           SET status = 'Fulfilled',
               updated_at = NOW()
           WHERE reservation_id = $1
             AND status = 'Active'
           RETURNING queue_position`,
          [fulfillReservationId]
        );

        const removedPos =
          resUpdate.rowCount > 0
            ? resUpdate.rows[0].queue_position
            : fulfillQueuePosition;

        if (removedPos !== null && removedPos !== undefined) {
          await client.query(
            `UPDATE reservations
             SET queue_position = queue_position - 1,
                 updated_at = NOW()
             WHERE book_id = $1
               AND status IN ('Pending', 'Active')
               AND queue_position > $2`,
            [bookId, removedPos]
          );
        }
      }

      const created = await client.query(
        `${LOAN_WITH_DETAILS_SELECT} WHERE l.loan_id = $1`,
        [loanId]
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
   * ACID return transaction (Design Section 5.5 & SRS State Chart 3):
   *   1. SET return_date = NOW(), status = 'Returned'
   *   2. Transition status = 'Closed'
   *   3. Check pending reservations for the book:
   *      - if pending reservations exist -> books.status = 'Reserved'
   *      - otherwise                     -> books.status = 'Available'
   */
  async processReturnTransaction(loanId, bookId) {
    const client = await db.getClient();
    try {
      await client.query('BEGIN');

      // Step 1: mark loan Returned
      const returnedStep = await client.query(
        `UPDATE loans
         SET return_date = NOW(),
             status = 'Returned',
             updated_at = NOW()
         WHERE loan_id = $1
           AND return_date IS NULL
           AND status = ANY($2::loan_status[])
         RETURNING loan_id, return_date`,
        [loanId, OPEN_LOAN_STATUSES]
      );
      if (returnedStep.rowCount === 0) {
        throw new Error(`Active loan ${loanId} could not be returned.`);
      }

      // Step 2: transition Returned -> Closed
      await client.query(
        `UPDATE loans
         SET status = 'Closed',
             updated_at = NOW()
         WHERE loan_id = $1
           AND status = 'Returned'`,
        [loanId]
      );

      // Step 3: determine next book state based on pending FIFO reservations
      const pendingCheck = await client.query(
        `SELECT COUNT(*)::INTEGER AS pending_count
         FROM reservations
         WHERE book_id = $1
           AND status = 'Pending'`,
        [bookId]
      );
      const hasPendingReservations = pendingCheck.rows[0].pending_count > 0;
      const nextBookStatus = hasPendingReservations ? 'Reserved' : 'Available';

      await client.query(
        `UPDATE books
         SET status = $1,
             updated_at = NOW()
         WHERE book_id = $2`,
        [nextBookStatus, bookId]
      );

      const finalized = await client.query(
        `${LOAN_WITH_DETAILS_SELECT} WHERE l.loan_id = $1`,
        [loanId]
      );

      await client.query('COMMIT');
      return {
        loan: finalized.rows[0],
        hasPendingReservations,
        nextBookStatus,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async updateRenewal(loanId, newDueDate) {
    const result = await db.query(
      `UPDATE loans
       SET due_date = $1,
           renewal_count = renewal_count + 1,
           status = 'Renewed',
           updated_at = NOW()
       WHERE loan_id = $2
         AND status = 'Active'
       RETURNING loan_id`,
      [newDueDate, loanId]
    );
    if (result.rowCount === 0) {
      return null;
    }
    return this.findById(loanId);
  }

  async updateStatus(loanId, status, client = db) {
    const result = await client.query(
      `UPDATE loans
       SET status = $1,
           updated_at = NOW()
       WHERE loan_id = $2
       RETURNING loan_id`,
      [status, loanId]
    );
    if (result.rowCount === 0) {
      return null;
    }
    return this.findById(loanId, client);
  }

  async findPastDueLoans(asOfDate = new Date()) {
    const result = await db.query(
      `${LOAN_WITH_DETAILS_SELECT}
       WHERE l.return_date IS NULL
         AND l.status IN ('Active', 'Renewed', 'Overdue', 'GracePeriod')
         AND l.due_date < $1
       ORDER BY l.due_date ASC`,
      [asOfDate]
    );
    return result.rows;
  }
}

module.exports = new LoanRepository();
module.exports.LoanRepository = LoanRepository;
module.exports.OPEN_LOAN_STATUSES = OPEN_LOAN_STATUSES;
