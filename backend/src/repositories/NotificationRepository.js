const db = require('../config/db');

class NotificationRepository {
  async createNotification(
    {
      userId = null,
      memberId = null,
      recipientEmail,
      notificationType,
      subject,
      message,
      relatedBookId = null,
      relatedLoanId = null,
      relatedReservationId = null,
      channel = 'EMAIL',
    },
    client = db
  ) {
    const result = await client.query(
      `INSERT INTO notifications (
         user_id,
         member_id,
         recipient_email,
         notification_type,
         subject,
         message,
         related_book_id,
         related_loan_id,
         related_reservation_id,
         channel
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        userId,
        memberId,
        recipientEmail,
        notificationType,
        subject,
        message,
        relatedBookId,
        relatedLoanId,
        relatedReservationId,
        channel,
      ]
    );
    return result.rows[0];
  }

  async findByMemberId(memberId) {
    const result = await db.query(
      `SELECT *
       FROM notifications
       WHERE member_id = $1
       ORDER BY sent_at DESC, notification_id DESC`,
      [memberId]
    );
    return result.rows;
  }

  async findByUserId(userId) {
    const result = await db.query(
      `SELECT *
       FROM notifications
       WHERE user_id = $1
       ORDER BY sent_at DESC, notification_id DESC`,
      [userId]
    );
    return result.rows;
  }
}

module.exports = new NotificationRepository();
module.exports.NotificationRepository = NotificationRepository;
