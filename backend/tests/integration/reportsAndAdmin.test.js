const request = require('supertest');

const app = require('../../src/app');
const db = require('../../src/config/db');

describe('Reports & Admin API integration tests (UC-12, UC-13, UC-14, UC-15, RBAC)', () => {
  let adminToken;
  let librarianToken;
  let studentToken;
  let createdLibrarianUserId;
  let createdBackupId;
  let originalMaxLimit;

  beforeAll(async () => {
    await db.query("DELETE FROM users WHERE username = 'it_admin_created_lib'");

    const adm = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'Admin@123!' });
    expect(adm.status).toBe(200);
    adminToken = adm.body.token;

    const lib = await request(app)
      .post('/api/auth/login')
      .send({ username: 'librarian', password: 'Librarian@123!' });
    expect(lib.status).toBe(200);
    librarianToken = lib.body.token;

    const stu = await request(app)
      .post('/api/auth/login')
      .send({ username: 'alazar.student', password: 'Student@123!' });
    expect(stu.status).toBe(200);
    studentToken = stu.body.token;

    const cfgRes = await db.query(
      "SELECT config_value FROM system_configs WHERE config_key = 'max_borrowing_limit'"
    );
    originalMaxLimit = cfgRes.rows[0]?.config_value || '3';
  });

  afterAll(async () => {
    if (createdLibrarianUserId) {
      await db.query('DELETE FROM users WHERE user_id = $1', [createdLibrarianUserId]);
    }
    if (createdBackupId) {
      await db.query('DELETE FROM system_configs WHERE config_key = $1', [
        `backup_snapshot_${createdBackupId}`,
      ]);
    }
    await db.query(
      "UPDATE system_configs SET config_value = $1 WHERE config_key = 'max_borrowing_limit'",
      [originalMaxLimit]
    );
    await db.closePool();
  });

  describe('RBAC Protection', () => {
    test('blocks students from /api/reports with 403', async () => {
      const res = await request(app)
        .get('/api/reports/circulation')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(res.status).toBe(403);
    });

    test('blocks both students and librarians from /api/admin with 403', async () => {
      for (const token of [studentToken, librarianToken]) {
        const usersRes = await request(app)
          .get('/api/admin/users')
          .set('Authorization', `Bearer ${token}`);
        expect(usersRes.status).toBe(403);

        const cfgRes = await request(app)
          .get('/api/admin/config')
          .set('Authorization', `Bearer ${token}`);
        expect(cfgRes.status).toBe(403);

        const logsRes = await request(app)
          .get('/api/admin/logs')
          .set('Authorization', `Bearer ${token}`);
        expect(logsRes.status).toBe(403);
      }
    });
  });

  describe('Reports Endpoints (UC-12 / Design 5.3.5)', () => {
    test('returns circulation stats, popular books, overdue items, and user activity', async () => {
      const circ = await request(app)
        .get('/api/reports/circulation')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(circ.status).toBe(200);
      expect(circ.body.stats).toHaveProperty('totalBorrows');
      expect(circ.body.stats).toHaveProperty('activeLoans');
      expect(circ.body.stats).toHaveProperty('pendingActivations');

      const pop = await request(app)
        .get('/api/reports/popular-books?limit=5')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(pop.status).toBe(200);
      expect(Array.isArray(pop.body.books)).toBe(true);

      const overdue = await request(app)
        .get('/api/reports/overdue')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(overdue.status).toBe(200);
      expect(Array.isArray(overdue.body.items)).toBe(true);

      const activity = await request(app)
        .get('/api/reports/user-activity/MEM00001')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(activity.status).toBe(200);
      expect(activity.body.activity.member.memberId).toBe('MEM00001');
      expect(Array.isArray(activity.body.activity.loanHistory)).toBe(true);
    });

    test('exports RFC-4180 CSV reports', async () => {
      const res = await request(app)
        .get('/api/reports/export/csv?type=popular-books')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text).toContain('Book ID,Title,Author,ISBN');
    });
  });

  describe('Admin Endpoints (UC-12, UC-13, UC-14, UC-15)', () => {
    test('creates, updates, lists, and deletes a librarian account (UC-13)', async () => {
      const createRes = await request(app)
        .post('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          role: 'librarian',
          username: 'it_admin_created_lib',
          password: 'Password@123',
          email: 'it.lib@jit.ju.edu.et',
          department: 'Digital Services',
          employmentDate: '2026-01-15',
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.user.staffId).toMatch(/^LIB-\d{4}$/);
      createdLibrarianUserId = createRes.body.user.userId;

      const listRes = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.users.some((u) => u.userId === createdLibrarianUserId)).toBe(true);

      const updateRes = await request(app)
        .put(`/api/admin/users/${createdLibrarianUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ department: 'Archives & Special Collections' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.user.department).toBe('Archives & Special Collections');

      const delRes = await request(app)
        .delete(`/api/admin/users/${createdLibrarianUserId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);
      createdLibrarianUserId = null;
    });

    test('reads and updates system configuration with validation (UC-12)', async () => {
      const badRes = await request(app)
        .put('/api/admin/config')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ stack_loan_default_days: 45 });
      expect(badRes.status).toBe(400);

      const putRes = await request(app)
        .put('/api/admin/config')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ max_borrowing_limit: 4 });
      expect(putRes.status).toBe(200);
      expect(
        putRes.body.config.find((c) => c.key === 'max_borrowing_limit').value
      ).toBe('4');
    });

    test('triggers and lists backup snapshot metadata (UC-14) and fetches monitoring logs (UC-15)', async () => {
      const triggerRes = await request(app)
        .post('/api/admin/backups/trigger')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(triggerRes.status).toBe(201);
      expect(triggerRes.body.backup.status).toBe('COMPLETED');
      createdBackupId = triggerRes.body.backup.backupId;

      const listRes = await request(app)
        .get('/api/admin/backups')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.backups.some((b) => b.backupId === createdBackupId)).toBe(true);

      const logsRes = await request(app)
        .get('/api/admin/logs?limit=20')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(logsRes.status).toBe(200);
      expect(logsRes.body.health.status).toBe('healthy');
      expect(Array.isArray(logsRes.body.logs)).toBe(true);
    });
  });
});
