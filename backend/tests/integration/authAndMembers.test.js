const request = require('supertest');
const jwt = require('jsonwebtoken');

const app = require('../../src/app');
const db = require('../../src/config/db');
const authService = require('../../src/services/AuthService');
const notificationRepository = require('../../src/repositories/NotificationRepository');

const TEST_UNI_IDS = ['JU/9001/26', 'JU/9002/26'];
const TEST_USERNAMES = ['it_student_one', 'it_student_two'];

async function cleanupTestUsers() {
  const existingUsers = await db.query(
    `SELECT u.user_id, lu.member_id
     FROM users u
     LEFT JOIN library_users lu ON lu.user_id = u.user_id
     WHERE u.username = ANY($1::text[])
        OR lu.university_id = ANY($2::text[])`,
    [TEST_USERNAMES, TEST_UNI_IDS]
  );

  if (existingUsers.rowCount === 0) return;

  const userIds = existingUsers.rows.map((r) => r.user_id);
  const memberIds = existingUsers.rows.map((r) => r.member_id).filter(Boolean);

  if (memberIds.length > 0) {
    await db.query('DELETE FROM notifications WHERE member_id = ANY($1::text[])', [
      memberIds,
    ]);
  }
  await db.query('DELETE FROM notifications WHERE user_id = ANY($1::text[])', [userIds]);
  await db.query('DELETE FROM users WHERE user_id = ANY($1::text[])', [userIds]);
}

describe('Auth & Members API integration tests (UC-03, UC-10, UC-11, RBAC)', () => {
  let librarianToken;
  let adminToken;
  let studentToken;
  let registeredMemberOneId;
  let registeredMemberTwoId;

  beforeAll(async () => {
    await cleanupTestUsers();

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
    await cleanupTestUsers();
    await db.closePool();
  });

  describe('Authentication & JWT Claims', () => {
    test('rejects invalid credentials with 401 and exact Design 4.9 message', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ username: 'librarian', password: 'WrongPassword!' });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Incorrect username or password. Please try again.');
    });

    test('login JWT includes userId, role, role-specific ID, and accountStatus', () => {
      const decodedLib = jwt.decode(librarianToken);
      expect(decodedLib).toMatchObject({
        role: 'librarian',
        staffId: 'LIB-0001',
      });
      expect(decodedLib.userId).toBeTruthy();

      const decodedAdm = jwt.decode(adminToken);
      expect(decodedAdm).toMatchObject({
        role: 'admin',
        adminId: 'ADM-001',
      });

      const decodedStu = jwt.decode(studentToken);
      expect(decodedStu).toMatchObject({
        role: 'student',
        memberId: 'MEM00001',
        accountStatus: 'Active',
      });
    });

    test('GET /api/auth/me enforces auth and returns current user without password', async () => {
      const noToken = await request(app).get('/api/auth/me');
      expect(noToken.status).toBe(401);

      const badToken = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(badToken.status).toBe(403);

      const okRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.user.username).toBe('alazar.student');
      expect(okRes.body.user.memberId).toBe('MEM00001');
      expect(okRes.body.user.password).toBeUndefined();
    });
  });

  describe('UC-03 Self-Registration', () => {
    test('rejects invalid University ID format with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        universityID: 'RU/9001/26',
        username: 'it_bad_id',
        password: 'Password@123',
        email: 'badid@jit.ju.edu.et',
        fullName: 'Bad ID User',
      });
      expect(res.status).toBe(400);
    });

    test('registers student in PendingActivation state and persists notification', async () => {
      const res = await request(app).post('/api/auth/register').send({
        universityID: 'JU/9001/26',
        username: 'it_student_one',
        password: 'Password@123',
        email: 'it.student.one@jit.ju.edu.et',
        fullName: 'Integration Student One',
        phoneNumber: '+251911900126',
      });

      expect(res.status).toBe(201);
      expect(res.body.message).toBe(
        'Your registration is pending librarian activation. You will be notified by email.'
      );
      expect(res.body.user.accountStatus).toBe('PendingActivation');
      expect(res.body.user.memberId).toMatch(/^MEM\d{5}$/);
      expect(res.body.user.password).toBeUndefined();

      registeredMemberOneId = res.body.user.memberId;

      const notifications = await notificationRepository.findByMemberId(
        registeredMemberOneId
      );
      expect(notifications.length).toBeGreaterThanOrEqual(1);
      expect(notifications[0].notification_type).toBe('REGISTRATION_CONFIRMATION');
    });

    test('rejects duplicate University ID with 409 and exact Design 4.9 message', async () => {
      const res = await request(app).post('/api/auth/register').send({
        universityID: 'JU/9001/26',
        username: 'it_student_dup',
        password: 'Password@123',
        email: 'it.student.dup@jit.ju.edu.et',
        fullName: 'Duplicate Student',
      });

      expect(res.status).toBe(409);
      expect(res.body.error).toBe(
        'An account with this University ID already exists. Please log in instead.'
      );
    });
  });

  describe('RBAC Protection', () => {
    test('returns 403 when a student calls librarian/admin member management endpoints', async () => {
      const endpoints = [
        ['get', '/api/members'],
        ['get', `/api/members/${registeredMemberOneId}`],
        ['patch', `/api/members/${registeredMemberOneId}/activate`],
        ['patch', `/api/members/${registeredMemberOneId}/reject`],
        ['patch', `/api/members/${registeredMemberOneId}/suspend`],
        ['patch', `/api/members/${registeredMemberOneId}/deactivate`],
      ];

      for (const [method, url] of endpoints) {
        const res = await request(app)
          [method](url)
          .set('Authorization', `Bearer ${studentToken}`);
        expect(res.status).toBe(403);
      }
    });
  });

  describe('UC-10 & UC-11 Member Account State Transitions', () => {
    test('librarian lists PendingActivation members and activates student (logs notification)', async () => {
      const listRes = await request(app)
        .get('/api/members?status=PendingActivation')
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(listRes.status).toBe(200);
      expect(
        listRes.body.members.some((m) => m.memberId === registeredMemberOneId)
      ).toBe(true);

      // Invalid transition from PendingActivation -> Suspended must fail with 409
      const badSuspend = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/suspend`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(badSuspend.status).toBe(409);

      // Valid transition PendingActivation -> Active
      const activateRes = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/activate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(activateRes.status).toBe(200);
      expect(activateRes.body.member.accountStatus).toBe('Active');
      expect(activateRes.body.member.activatedAt).toBeTruthy();

      const notifications = await notificationRepository.findByMemberId(
        registeredMemberOneId
      );
      expect(
        notifications.some((n) => n.notification_type === 'ACCOUNT_ACTIVATION')
      ).toBe(true);
    });

    test('Active -> Suspended -> Active -> Inactive, and Inactive -> Active is rejected', async () => {
      const suspendRes = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/suspend`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(suspendRes.status).toBe(200);
      expect(suspendRes.body.member.accountStatus).toBe('Suspended');

      const reactivateRes = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/activate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(reactivateRes.status).toBe(200);
      expect(reactivateRes.body.member.accountStatus).toBe('Active');

      const deactivateRes = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/deactivate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(deactivateRes.status).toBe(200);
      expect(deactivateRes.body.member.accountStatus).toBe('Inactive');

      const invalidFromInactive = await request(app)
        .patch(`/api/members/${registeredMemberOneId}/activate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(invalidFromInactive.status).toBe(409);
    });

    test('PendingActivation -> Rejected -> PendingActivation (reapply)', async () => {
      const regRes = await request(app).post('/api/auth/register').send({
        universityID: 'JU/9002/26',
        username: 'it_student_two',
        password: 'Password@123',
        email: 'it.student.two@jit.ju.edu.et',
        fullName: 'Integration Student Two',
      });
      expect(regRes.status).toBe(201);
      registeredMemberTwoId = regRes.body.user.memberId;

      const rejectRes = await request(app)
        .patch(`/api/members/${registeredMemberTwoId}/reject`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ rejectionReason: 'Unverified student ID photo' });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.member.accountStatus).toBe('Rejected');
      expect(rejectRes.body.member.rejectionReason).toBe('Unverified student ID photo');

      // Direct Rejected -> Active must fail with 409
      const directActivate = await request(app)
        .patch(`/api/members/${registeredMemberTwoId}/activate`)
        .set('Authorization', `Bearer ${librarianToken}`);
      expect(directActivate.status).toBe(409);

      // Reapply Rejected -> PendingActivation via AuthService
      const reapplied = await authService.reapplyMember(registeredMemberTwoId);
      expect(reapplied.accountStatus).toBe('PendingActivation');
    });
  });
});
