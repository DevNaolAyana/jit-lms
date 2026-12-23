const request = require('supertest');

const app = require('../../src/app');
const db = require('../../src/config/db');

const TEST_ISBNS = ['9780135957059', '9780596517748'];
const TEST_ACCESSIONS = ['ACC-IT-0001', 'ACC-IT-0002'];

async function cleanupTestBooks() {
  await db.query(
    `DELETE FROM books
     WHERE isbn = ANY($1::text[])
        OR accession_number = ANY($2::text[])`,
    [TEST_ISBNS, TEST_ACCESSIONS]
  );
}

describe('Catalog API integration tests (UC-01, UC-08, UC-09, RBAC)', () => {
  let librarianToken;
  let adminToken;
  let studentToken;
  let createdBookId;

  beforeAll(async () => {
    await cleanupTestBooks();

    const libLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'librarian', password: 'Librarian@123!' });
    expect(libLogin.status).toBe(200);
    librarianToken = libLogin.body.token;

    const admLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'Admin@123!' });
    expect(admLogin.status).toBe(200);
    adminToken = admLogin.body.token;

    const stuLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'alazar.student', password: 'Student@123!' });
    expect(stuLogin.status).toBe(200);
    studentToken = stuLogin.body.token;
  });

  afterAll(async () => {
    await cleanupTestBooks();
    await db.closePool();
  });

  describe('UC-01 Unified Catalog Search & Real-Time Availability', () => {
    test('rejects unauthenticated catalog access with 401', async () => {
      const res = await request(app).get('/api/catalog/search?title=Clean');
      expect(res.status).toBe(401);
    });

    test('searches across all 5 fields (title, author, subject, accessionNumber, publicationYear)', async () => {
      const byTitle = await request(app)
        .get('/api/catalog/search?title=Clean%20Code')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(byTitle.status).toBe(200);
      expect(byTitle.body.books.some((b) => b.bookId === 'BK000002')).toBe(true);
      expect(byTitle.body.pagination.total).toBeGreaterThanOrEqual(1);

      const byAuthor = await request(app)
        .get('/api/catalog/search?author=Joshua%20Bloch')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(byAuthor.status).toBe(200);
      expect(byAuthor.body.books.some((b) => b.bookId === 'BK000001')).toBe(true);

      // subject keyword match across title/author/publisher/subject
      const bySubject = await request(app)
        .get('/api/catalog/search?subject=Addison-Wesley')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(bySubject.status).toBe(200);
      expect(bySubject.body.books.length).toBeGreaterThanOrEqual(1);

      const byAccession = await request(app)
        .get('/api/catalog/search?accessionNumber=ACC-2026-0003')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(byAccession.status).toBe(200);
      expect(byAccession.body.books).toHaveLength(1);
      expect(byAccession.body.books[0].bookId).toBe('BK000003');

      const byYear = await request(app)
        .get('/api/catalog/search?publicationYear=1994')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(byYear.status).toBe(200);
      expect(byYear.body.books.some((b) => b.bookId === 'BK000003')).toBe(true);
    });

    test('supports status filter, field/query syntax, and pagination', async () => {
      const res = await request(app)
        .get('/api/catalog/search?field=author&query=Robert%20C.%20Martin&status=Available&page=1&limit=1')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(res.status).toBe(200);
      expect(res.body.books).toHaveLength(1);
      expect(res.body.books[0].status).toBe('Available');
      expect(res.body.pagination.limit).toBe(1);
    });

    test('GET /api/catalog/:id returns full metadata and real-time availability', async () => {
      const availableRes = await request(app)
        .get('/api/catalog/BK000001')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(availableRes.status).toBe(200);
      expect(availableRes.body.book.bookId).toBe('BK000001');
      expect(availableRes.body.availability).toEqual({
        bookId: 'BK000001',
        status: 'Available',
        isAvailable: true,
      });

      const borrowedRes = await request(app)
        .get('/api/catalog/BK000004')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(borrowedRes.status).toBe(200);
      expect(borrowedRes.body.availability).toEqual({
        bookId: 'BK000004',
        status: 'Borrowed',
        isAvailable: false,
      });
    });
  });

  describe('RBAC Protection', () => {
    test('blocks students from adding, updating, or changing status of catalog records (403)', async () => {
      const postRes = await request(app)
        .post('/api/catalog')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({
          isbn: '9780596517748',
          title: 'JavaScript: The Good Parts',
          author: 'Douglas Crockford',
          publicationYear: 2008,
          accessionNumber: 'ACC-IT-0002',
          borrowingType: 'Stack',
        });
      expect(postRes.status).toBe(403);

      const putRes = await request(app)
        .put('/api/catalog/BK000001')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ location: 'Unauthorized Shelf' });
      expect(putRes.status).toBe(403);

      const patchRes = await request(app)
        .patch('/api/catalog/BK000001/status')
        .set('Authorization', `Bearer ${studentToken}`)
        .send({ status: 'UnderMaintenance' });
      expect(patchRes.status).toBe(403);
    });
  });

  describe('UC-08 Add New Book & Duplicate Rejection', () => {
    test('librarian adds a new book with sequential BKXXXXXX ID', async () => {
      const res = await request(app)
        .post('/api/catalog')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          isbn: '9780135957059',
          title: 'The Pragmatic Programmer',
          author: 'David Thomas, Andrew Hunt',
          subject: 'Software Engineering',
          publisher: 'Addison-Wesley',
          publicationYear: 2019,
          accessionNumber: 'ACC-IT-0001',
          location: 'Main Library - Shelf D1',
          borrowingType: 'Stack',
        });

      expect(res.status).toBe(201);
      expect(res.body.book.bookId).toMatch(/^BK\d{6}$/);
      expect(res.body.book.status).toBe('Available');
      createdBookId = res.body.book.bookId;
    });

    test('rejects duplicate ISBN and duplicate accessionNumber with 409', async () => {
      const dupIsbn = await request(app)
        .post('/api/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          isbn: '9780135957059',
          title: 'Duplicate ISBN Book',
          author: 'Someone',
          publicationYear: 2020,
          accessionNumber: 'ACC-IT-0002',
          borrowingType: 'Stack',
        });
      expect(dupIsbn.status).toBe(409);

      const dupAcc = await request(app)
        .post('/api/catalog')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          isbn: '9780596517748',
          title: 'Duplicate Accession Book',
          author: 'Someone',
          publicationYear: 2020,
          accessionNumber: 'ACC-IT-0001',
          borrowingType: 'Stack',
        });
      expect(dupAcc.status).toBe(409);
    });
  });

  describe('UC-09 Update Book Metadata & Maintenance Status Transitions', () => {
    test('updates book metadata via PUT /api/catalog/:id', async () => {
      const res = await request(app)
        .put(`/api/catalog/${createdBookId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          location: 'Main Library - Shelf D9',
          publisher: 'Addison-Wesley Professional',
        });

      expect(res.status).toBe(200);
      expect(res.body.book.location).toBe('Main Library - Shelf D9');
      expect(res.body.book.publisher).toBe('Addison-Wesley Professional');
    });

    test('toggles Available -> UnderMaintenance -> Available', async () => {
      const toMaint = await request(app)
        .patch(`/api/catalog/${createdBookId}/status`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ status: 'UnderMaintenance' });
      expect(toMaint.status).toBe(200);
      expect(toMaint.body.book.status).toBe('UnderMaintenance');

      const toAvail = await request(app)
        .patch(`/api/catalog/${createdBookId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'Available' });
      expect(toAvail.status).toBe(200);
      expect(toAvail.body.book.status).toBe('Available');
    });

    test('blocks marking a Borrowed book (BK000004) directly as Available with 409', async () => {
      const res = await request(app)
        .patch('/api/catalog/BK000004/status')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ status: 'Available' });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe('INVALID_STATE_TRANSITION');
    });
  });
});
