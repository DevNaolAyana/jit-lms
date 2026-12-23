const request = require('supertest');

const app = require('../../src/app');
const db = require('../../src/config/db');
const loanService = require('../../src/services/LoanService');
const loanRepository = require('../../src/repositories/LoanRepository');
const reservationService = require('../../src/services/ReservationService');
const notificationRepository = require('../../src/repositories/NotificationRepository');

const TEST_UNI_IDS = ['JU/8001/26', 'JU/8002/26', 'JU/8003/26'];
const TEST_USERNAMES = ['st_member_a', 'st_member_b', 'st_member_c'];
const TEST_ISBNS = ['9780134092669', '9780321356680', '9780136042594', '9780262033848'];
const TEST_ACCESSIONS = ['ACC-ST-0001', 'ACC-ST-0002', 'ACC-ST-0003', 'ACC-ST-0004'];

async function cleanupTestData() {
  const usersRes = await db.query(
    `SELECT u.user_id, lu.member_id
     FROM users u
     LEFT JOIN library_users lu ON lu.user_id = u.user_id
     WHERE u.username = ANY($1::text[])
        OR lu.university_id = ANY($2::text[])`,
    [TEST_USERNAMES, TEST_UNI_IDS]
  );
  const booksRes = await db.query(
    `SELECT book_id FROM books
     WHERE isbn = ANY($1::text[])
        OR accession_number = ANY($2::text[])`,
    [TEST_ISBNS, TEST_ACCESSIONS]
  );

  const userIds = usersRes.rows.map((r) => r.user_id);
  const memberIds = usersRes.rows.map((r) => r.member_id).filter(Boolean);
  const bookIds = booksRes.rows.map((r) => r.book_id);

  if (memberIds.length > 0) {
    await db.query('DELETE FROM notifications WHERE member_id = ANY($1::text[])', [
      memberIds,
    ]);
    await db.query('DELETE FROM reservations WHERE member_id = ANY($1::text[])', [
      memberIds,
    ]);
    await db.query('DELETE FROM loans WHERE member_id = ANY($1::text[])', [memberIds]);
  }
  if (bookIds.length > 0) {
    await db.query('DELETE FROM notifications WHERE related_book_id = ANY($1::text[])', [
      bookIds,
    ]);
    await db.query('DELETE FROM reservations WHERE book_id = ANY($1::text[])', [bookIds]);
    await db.query('DELETE FROM loans WHERE book_id = ANY($1::text[])', [bookIds]);
    await db.query('DELETE FROM books WHERE book_id = ANY($1::text[])', [bookIds]);
  }
  if (userIds.length > 0) {
    await db.query('DELETE FROM notifications WHERE user_id = ANY($1::text[])', [userIds]);
    await db.query('DELETE FROM users WHERE user_id = ANY($1::text[])', [userIds]);
  }
}

describe('State Transition & ACID Integration Tests (Book, Member, Loan, FIFO Reservations)', () => {
  let librarianToken;
  let memberA;
  let memberB;
  let memberC;
  let tokenA;
  let tokenB;
  let tokenC;
  let books = [];

  beforeAll(async () => {
    await cleanupTestData();

    const libLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'librarian', password: 'Librarian@123!' });
    expect(libLogin.status).toBe(200);
    librarianToken = libLogin.body.token;

    // Register 3 isolated test students
    const createStudent = async (uniId, username, email, fullName) => {
      const reg = await request(app).post('/api/auth/register').send({
        universityID: uniId,
        username,
        password: 'Password@123',
        email,
        fullName,
      });
      expect(reg.status).toBe(201);
      return reg.body.user;
    };

    memberA = await createStudent('JU/8001/26', 'st_member_a', 'sta@jit.ju.edu.et', 'State Member A');
    memberB = await createStudent('JU/8002/26', 'st_member_b', 'stb@jit.ju.edu.et', 'State Member B');
    memberC = await createStudent('JU/8003/26', 'st_member_c', 'stc@jit.ju.edu.et', 'State Member C');

    // Login before activation so we verify PendingActivation is blocked from borrowing
    const loginA = await request(app)
      .post('/api/auth/login')
      .send({ username: 'st_member_a', password: 'Password@123' });
    tokenA = loginA.body.token;

    const loginB = await request(app)
      .post('/api/auth/login')
      .send({ username: 'st_member_b', password: 'Password@123' });
    tokenB = loginB.body.token;

    const loginC = await request(app)
      .post('/api/auth/login')
      .send({ username: 'st_member_c', password: 'Password@123' });
    tokenC = loginC.body.token;

    // Add 4 synthetic test books
    const bookSpecs = [
      { isbn: '9780134092669', title: 'State Test Book 1', accessionNumber: 'ACC-ST-0001' },
      { isbn: '9780321356680', title: 'State Test Book 2', accessionNumber: 'ACC-ST-0002' },
      { isbn: '9780136042594', title: 'State Test Book 3', accessionNumber: 'ACC-ST-0003' },
      { isbn: '9780262033848', title: 'State Test Book 4', accessionNumber: 'ACC-ST-0004' },
    ];
    for (const spec of bookSpecs) {
      const res = await request(app)
        .post('/api/catalog')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          ...spec,
          author: 'Test Author',
          publicationYear: 2020,
          borrowingType: 'Stack',
        });
      expect(res.status).toBe(201);
      books.push(res.body.book);
    }
  }, 20000);

  afterAll(async () => {
    await cleanupTestData();
    await db.closePool();
  }, 15000);

  test('blocks PendingActivation member from borrowing and reserving', async () => {
    const borrowAttempt = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({
        memberId: memberA.memberId,
        bookId: books[0].bookId,
        borrowingType: 'Stack',
      });
    expect(borrowAttempt.status).toBe(403);

    // Activate all 3 members
    for (const m of [memberA, memberB, memberC]) {
      const act = await request(app)
        .patch(`/api/members/${m.memberId}/activate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(act.status).toBe(200);
      expect(act.body.member.accountStatus).toBe('Active');
    }
  });

  test('enforces borrowing limit of 3 books with exact Design 4.9 message', async () => {
    const borrow1 = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberA.memberId, bookId: books[0].bookId, borrowingType: 'Stack' });
    expect(borrow1.status).toBe(201);
    expect(borrow1.body.loan.loanId).toMatch(/^LN\d{6}$/);
    expect(borrow1.body.loan.status).toBe('Active');

    const borrow2 = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberA.memberId, bookId: books[1].bookId, borrowingType: 'Standard' });
    expect(borrow2.status).toBe(201);

    const borrow3 = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberA.memberId, bookId: books[2].bookId, borrowingType: 'Stack', stackDays: 20 });
    expect(borrow3.status).toBe(201);

    // 4th borrow must fail with 409 and exact borrowing limit message
    const borrow4 = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberA.memberId, bookId: books[3].bookId, borrowingType: 'Stack' });
    expect(borrow4.status).toBe(409);
    expect(borrow4.body.error).toBe(
      'You have reached your borrowing limit. Please return a book before borrowing another.'
    );
  });

  test('blocks reservation on Available book and runs full FIFO return -> promote -> expire -> fulfill cycle', async () => {
    // Book 3 is still Available -> cannot reserve
    const reserveAvail = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ bookId: books[3].bookId });
    expect(reserveAvail.status).toBe(409);

    // Member B reserves borrowed Book 0 -> queuePosition 1
    const resB = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ bookId: books[0].bookId });
    expect(resB.status).toBe(201);
    expect(resB.body.reservation.reservationId).toMatch(/^RSV-\d{5}$/);
    expect(resB.body.reservation.queuePosition).toBe(1);
    expect(resB.body.reservation.status).toBe('Pending');

    // Duplicate reservation by Member B -> 409
    const dupB = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ bookId: books[0].bookId });
    expect(dupB.status).toBe(409);

    // Member C reserves borrowed Book 0 -> queuePosition 2
    const resC = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${tokenC}`)
      .send({ bookId: books[0].bookId });
    expect(resC.status).toBe(201);
    expect(resC.body.reservation.queuePosition).toBe(2);

    // Member A tries to renew Book 0 while reservations exist -> blocked with 409
    const myLoansA = await request(app)
      .get('/api/loans/my?activeOnly=true')
      .set('Authorization', `Bearer ${tokenA}`);
    const loan0 = myLoansA.body.loans.find((l) => l.bookId === books[0].bookId);
    const blockedRenew = await request(app)
      .put(`/api/loans/${loan0.loanId}/renew`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(blockedRenew.status).toBe(409);
    expect(blockedRenew.body.code).toBe('BOOK_HAS_RESERVATIONS');

    // Member A returns Book 0 -> loan Closed, book Reserved, Member B promoted to Active (24h hold)
    const ret0 = await request(app)
      .put('/api/loans/return')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ bookId: books[0].bookId });
    expect(ret0.status).toBe(200);
    expect(ret0.body.loan.status).toBe('Closed');
    expect(ret0.body.bookStatus).toBe('Reserved');
    expect(ret0.body.notifiedReservation.memberId).toBe(memberB.memberId);
    expect(ret0.body.notifiedReservation.status).toBe('Active');
    expect(ret0.body.notifiedReservation.expiresAt).toBeTruthy();

    // Observer persisted RESERVATION_AVAILABLE notification for Member B
    const notifsB = await notificationRepository.findByMemberId(memberB.memberId);
    expect(
      notifsB.some(
        (n) =>
          n.notification_type === 'RESERVATION_AVAILABLE' &&
          n.related_book_id === books[0].bookId
      )
    ).toBe(true);

    // Member C cannot borrow Book 0 while Member B holds the Active reservation
    const blockedBorrowC = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberC.memberId, bookId: books[0].bookId, borrowingType: 'Stack' });
    expect(blockedBorrowC.status).toBe(409);

    // Simulate Member B's 24-hour hold expiring in DB
    await db.query(
      `UPDATE reservations SET hold_expires_at = NOW() - INTERVAL '1 minute' WHERE reservation_id = $1`,
      [resB.body.reservation.reservationId]
    );
    const expiryResults = await reservationService.expireHolds();
    expect(expiryResults.length).toBeGreaterThanOrEqual(1);

    const queueAfterExpiry = await request(app)
      .get(`/api/reservations/book/${books[0].bookId}`)
      .set('Authorization', `Bearer ${librarianToken}`);
    expect(queueAfterExpiry.status).toBe(200);
    expect(queueAfterExpiry.body.queue).toHaveLength(1);
    expect(queueAfterExpiry.body.queue[0].memberId).toBe(memberC.memberId);
    expect(queueAfterExpiry.body.queue[0].status).toBe('Active');
    expect(queueAfterExpiry.body.queue[0].queuePosition).toBe(1);

    // Now Member C can borrow the reserved book -> reservation Fulfilled, book Borrowed
    const borrowC = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ memberId: memberC.memberId, bookId: books[0].bookId, borrowingType: 'Stack' });
    expect(borrowC.status).toBe(201);

    const resCRow = await db.query(
      'SELECT status FROM reservations WHERE reservation_id = $1',
      [resC.body.reservation.reservationId]
    );
    expect(resCRow.rows[0].status).toBe('Fulfilled');

    const book0Row = await db.query('SELECT status FROM books WHERE book_id = $1', [
      books[0].bookId,
    ]);
    expect(book0Row.rows[0].status).toBe('Borrowed');
  });

  test('supports Loan renewal, Overdue -> ExtendedOverdue transitions, and Return by accessionNumber', async () => {
    const loansA = await request(app)
      .get('/api/loans/my?activeOnly=true')
      .set('Authorization', `Bearer ${tokenA}`);
    const loan1 = loansA.body.loans.find((l) => l.bookId === books[1].bookId);
    const loan2 = loansA.body.loans.find((l) => l.bookId === books[2].bookId);

    // Active -> Renewed (no reservations on Book 1)
    const renewRes = await request(app)
      .put(`/api/loans/${loan1.loanId}/renew`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(renewRes.status).toBe(200);
    expect(renewRes.body.loan.status).toBe('Renewed');
    expect(renewRes.body.loan.renewalCount).toBe(1);

    // Renewed -> Renewed blocked (only Active loans can be renewed)
    const secondRenew = await request(app)
      .put(`/api/loans/${loan1.loanId}/renew`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(secondRenew.status).toBe(409);

    // Backdate loan2 by 3 days -> Overdue
    await db.query(
      `UPDATE loans SET borrow_date = NOW() - INTERVAL '20 days', due_date = NOW() - INTERVAL '3 days' WHERE loan_id = $1`,
      [loan2.loanId]
    );
    await loanService.checkOverdue();
    const overdueRow = await loanRepository.findById(loan2.loanId);
    expect(overdueRow.status).toBe('Overdue');

    // Backdate loan2 to 10 days past due -> ExtendedOverdue
    await db.query(
      `UPDATE loans SET due_date = NOW() - INTERVAL '10 days' WHERE loan_id = $1`,
      [loan2.loanId]
    );
    await loanService.checkOverdue();
    const extRow = await loanRepository.findById(loan2.loanId);
    expect(extRow.status).toBe('ExtendedOverdue');

    // Return Book 1 by accessionNumber -> Closed, Book Available
    const retByAcc = await request(app)
      .put('/api/loans/return')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ accessionNumber: books[1].accessionNumber });
    expect(retByAcc.status).toBe(200);
    expect(retByAcc.body.loan.status).toBe('Closed');
    expect(retByAcc.body.bookStatus).toBe('Available');
  });

  test('ACID rollback leaves loans and books untouched when borrow transaction fails mid-flight', async () => {
    const loansBefore = await db.query(
      'SELECT COUNT(*)::INTEGER AS cnt FROM loans WHERE book_id = $1',
      [books[3].bookId]
    );
    expect(loansBefore.rows[0].cnt).toBe(0);

    const realGetClient = db.getClient;
    const spy = jest.spyOn(db, 'getClient').mockImplementation(async () => {
      const client = await realGetClient();
      const origQuery = client.query.bind(client);
      const origRelease = client.release.bind(client);

      client.query = (...args) => {
        const text = args[0];
        if (typeof text === 'string' && text.includes("SET status = 'Borrowed'")) {
          return Promise.reject(
            new Error('Simulated DB failure during book status update')
          );
        }
        return origQuery(...args);
      };

      client.release = (...args) => {
        client.query = origQuery;
        client.release = origRelease;
        return origRelease(...args);
      };

      return client;
    });

    await expect(
      loanRepository.createBorrowTransaction({
        memberId: memberB.memberId,
        bookId: books[3].bookId,
        borrowDate: new Date(),
        dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        borrowingType: 'Stack',
      })
    ).rejects.toThrow('Simulated DB failure');

    spy.mockRestore();

    const loansAfter = await db.query(
      'SELECT COUNT(*)::INTEGER AS cnt FROM loans WHERE book_id = $1',
      [books[3].bookId]
    );
    const bookAfter = await db.query('SELECT status FROM books WHERE book_id = $1', [
      books[3].bookId,
    ]);

    expect(loansAfter.rows[0].cnt).toBe(0);
    expect(bookAfter.rows[0].status).toBe('Available');
  });
});
