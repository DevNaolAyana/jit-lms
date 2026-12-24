const db = require('../config/db');
const { OPEN_LOAN_STATUSES } = require('./LoanRepository');

class ReportRepository {
  async aggregateCirculation(startDate, endDate) {
    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;

    const periodResult = await db.query(
      `SELECT
         COUNT(*) FILTER (
           WHERE ($1::timestamptz IS NULL OR borrow_date >= $1)
             AND ($2::timestamptz IS NULL OR borrow_date <= $2)
         )::INTEGER AS total_borrows,
         COUNT(*) FILTER (
           WHERE return_date IS NOT NULL
             AND ($1::timestamptz IS NULL OR return_date >= $1)
             AND ($2::timestamptz IS NULL OR return_date <= $2)
         )::INTEGER AS total_returns,
         COUNT(*) FILTER (
           WHERE borrow_date::date = CURRENT_DATE
         )::INTEGER AS todays_borrows,
         COUNT(*) FILTER (
           WHERE return_date IS NULL
             AND status = ANY($3::loan_status[])
         )::INTEGER AS active_loans,
         COUNT(*) FILTER (
           WHERE return_date IS NULL
             AND status = ANY($3::loan_status[])
             AND due_date < NOW()
         )::INTEGER AS overdue_count
       FROM loans`,
      [start, end, OPEN_LOAN_STATUSES]
    );

    const pendingResult = await db.query(
      `SELECT COUNT(*)::INTEGER AS pending_activations
       FROM library_users
       WHERE account_status = 'PendingActivation'`
    );

    const dailyResult = await db.query(
      `SELECT
         borrow_date::date AS day,
         COUNT(*)::INTEGER AS borrows,
         COUNT(*) FILTER (WHERE return_date IS NOT NULL)::INTEGER AS returns
       FROM loans
       WHERE ($1::timestamptz IS NULL OR borrow_date >= $1)
         AND ($2::timestamptz IS NULL OR borrow_date <= $2)
       GROUP BY borrow_date::date
       ORDER BY day ASC`,
      [start, end]
    );

    const stats = periodResult.rows[0];
    return {
      totalBorrows: stats.total_borrows,
      totalReturns: stats.total_returns,
      todaysBorrows: stats.todays_borrows,
      activeLoans: stats.active_loans,
      overdueCount: stats.overdue_count,
      pendingActivations: pendingResult.rows[0].pending_activations,
      dailyBreakdown: dailyResult.rows.map((r) => ({
        date: r.day,
        borrows: r.borrows,
        returns: r.returns,
      })),
    };
  }

  async getTopBooks(limit = 10) {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 100);
    const result = await db.query(
      `SELECT
         b.book_id,
         b.title,
         b.author,
         b.isbn,
         b.accession_number,
         b.status,
         b.borrowing_type,
         COUNT(l.loan_id)::INTEGER AS borrow_count
       FROM books b
       LEFT JOIN loans l ON l.book_id = b.book_id
       GROUP BY b.book_id
       ORDER BY borrow_count DESC, b.title ASC
       LIMIT $1`,
      [safeLimit]
    );
    return result.rows.map((r) => ({
      bookId: r.book_id,
      title: r.title,
      author: r.author,
      isbn: r.isbn,
      accessionNumber: r.accession_number,
      status: r.status,
      borrowingType: r.borrowing_type,
      borrowCount: r.borrow_count,
    }));
  }

  async getOverdueLoans() {
    const result = await db.query(
      `SELECT
         l.loan_id,
         l.member_id,
         lu.university_id,
         lu.full_name AS member_name,
         u.email AS member_email,
         l.book_id,
         b.title AS book_title,
         b.accession_number,
         l.borrowing_type,
         l.status,
         l.borrow_date,
         l.due_date,
         GREATEST(0, EXTRACT(EPOCH FROM (NOW() - l.due_date)) / 86400)::NUMERIC(10,1) AS days_overdue
       FROM loans l
       INNER JOIN library_users lu ON lu.member_id = l.member_id
       INNER JOIN users u ON u.user_id = lu.user_id
       INNER JOIN books b ON b.book_id = l.book_id
       WHERE l.return_date IS NULL
         AND l.status = ANY($1::loan_status[])
         AND l.due_date < NOW()
       ORDER BY l.due_date ASC`,
      [OPEN_LOAN_STATUSES]
    );

    return result.rows.map((r) => ({
      loanId: r.loan_id,
      memberId: r.member_id,
      universityId: r.university_id,
      memberName: r.member_name,
      memberEmail: r.member_email,
      bookId: r.book_id,
      bookTitle: r.book_title,
      accessionNumber: r.accession_number,
      borrowingType: r.borrowing_type,
      status: r.status,
      borrowDate: r.borrow_date,
      dueDate: r.due_date,
      daysOverdue: Number(r.days_overdue),
    }));
  }

  async getMemberActivity(memberId) {
    const memberRes = await db.query(
      `SELECT lu.member_id, lu.university_id, lu.full_name, lu.account_status, u.email
       FROM library_users lu
       INNER JOIN users u ON u.user_id = lu.user_id
       WHERE lu.member_id = $1`,
      [memberId]
    );
    if (memberRes.rowCount === 0) return null;

    const loansRes = await db.query(
      `SELECT
         l.loan_id,
         l.book_id,
         b.title AS book_title,
         b.accession_number,
         l.borrowing_type,
         l.status,
         l.borrow_date,
         l.due_date,
         l.return_date,
         l.renewal_count
       FROM loans l
       INNER JOIN books b ON b.book_id = l.book_id
       WHERE l.member_id = $1
       ORDER BY l.borrow_date DESC`,
      [memberId]
    );

    const reservationsRes = await db.query(
      `SELECT
         r.reservation_id,
         r.book_id,
         b.title AS book_title,
         b.accession_number,
         r.status,
         r.queue_position,
         r.reservation_date,
         r.hold_expires_at
       FROM reservations r
       INNER JOIN books b ON b.book_id = r.book_id
       WHERE r.member_id = $1
       ORDER BY r.reservation_date DESC`,
      [memberId]
    );

    const currentLoans = loansRes.rows.filter((l) => l.return_date === null);

    return {
      member: {
        memberId: memberRes.rows[0].member_id,
        universityId: memberRes.rows[0].university_id,
        fullName: memberRes.rows[0].full_name,
        accountStatus: memberRes.rows[0].account_status,
        email: memberRes.rows[0].email,
      },
      currentLoans,
      loanHistory: loansRes.rows,
      reservations: reservationsRes.rows,
    };
  }
}

module.exports = new ReportRepository();
module.exports.ReportRepository = ReportRepository;
