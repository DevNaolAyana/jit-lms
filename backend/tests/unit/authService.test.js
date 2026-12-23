const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const authService = require('../../src/services/AuthService');
const {
  AuthService,
  ERRORS,
} = require('../../src/services/AuthService');
const userRepository = require('../../src/repositories/UserRepository');
const notificationRepository = require('../../src/repositories/NotificationRepository');

describe('AuthService unit tests', () => {
  const originalSecret = process.env.JWT_SECRET;

  beforeAll(() => {
    process.env.JWT_SECRET = 'unit_test_jwt_secret_key';
  });

  afterAll(() => {
    process.env.JWT_SECRET = originalSecret;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Singleton pattern (Design Sections 5.3.1 & 5.6)', () => {
    test('returns the exact same instance via constructor, getInstance, and module export', () => {
      const fromNew = new AuthService();
      const fromGetInstance = AuthService.getInstance();

      expect(fromNew).toBe(authService);
      expect(fromGetInstance).toBe(authService);
      expect(fromNew).toBe(fromGetInstance);
    });
  });

  describe('hashPassword', () => {
    test('hashes passwords with bcrypt cost factor >= 12', async () => {
      const hash = await authService.hashPassword('StrongPass@123');
      expect(hash).toMatch(/^\$2[aby]\$12\$/);
      await expect(bcrypt.compare('StrongPass@123', hash)).resolves.toBe(true);
      await expect(bcrypt.compare('WrongPass@123', hash)).resolves.toBe(false);
    });

    test('rejects empty or non-string passwords', async () => {
      await expect(authService.hashPassword('')).rejects.toMatchObject({ statusCode: 400 });
      await expect(authService.hashPassword(null)).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('validateToken & checkRole', () => {
    test('decodes a valid JWT token', () => {
      const token = jwt.sign(
        { userId: 'USR00002', role: 'librarian', staffId: 'LIB-0001' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
      const decoded = authService.validateToken(token);
      expect(decoded.userId).toBe('USR00002');
      expect(decoded.role).toBe('librarian');
      expect(decoded.staffId).toBe('LIB-0001');
    });

    test('throws 403 for missing, malformed, wrong-secret, or expired tokens', () => {
      const badSecretToken = jwt.sign({ userId: 'USR00001' }, 'different_secret');
      const expiredToken = jwt.sign({ userId: 'USR00001' }, process.env.JWT_SECRET, {
        expiresIn: '-1s',
      });

      for (const bad of ['', null, undefined, 'not.a.jwt', badSecretToken, expiredToken]) {
        expect(() => authService.validateToken(bad)).toThrow();
        try {
          authService.validateToken(bad);
        } catch (err) {
          expect(err.statusCode).toBe(403);
        }
      }
    });

    test('checkRole returns boolean for single role, role array, and invalid tokens', () => {
      const librarianToken = jwt.sign(
        { userId: 'USR00002', role: 'librarian' },
        process.env.JWT_SECRET
      );
      expect(authService.checkRole(librarianToken, 'librarian')).toBe(true);
      expect(authService.checkRole(librarianToken, ['admin', 'librarian'])).toBe(true);
      expect(authService.checkRole(librarianToken, 'admin')).toBe(false);
      expect(authService.checkRole('invalid-token', 'librarian')).toBe(false);
    });
  });

  describe('login & register domain rules', () => {
    test('login returns JWT containing role-specific ID and accountStatus', async () => {
      const passwordHash = await bcrypt.hash('Student@123!', 4); // fast mock hash
      jest.spyOn(userRepository, 'findByUsername').mockResolvedValue({
        user_id: 'USR00003',
        username: 'student.test',
        password: passwordHash,
        email: 'student.test@jit.ju.edu.et',
        role: 'student',
        registration_date: '2026-01-01',
        member_id: 'MEM00001',
        full_name: 'Test Student',
        university_id: 'JU/0079/16',
        phone_number: '+251911000001',
        account_status: 'Active',
        rejection_reason: null,
        activated_at: '2026-01-01T00:00:00Z',
      });

      const result = await authService.login('student.test', 'Student@123!');
      const decoded = authService.validateToken(result.token);

      expect(decoded).toMatchObject({
        userId: 'USR00003',
        role: 'student',
        memberId: 'MEM00001',
        accountStatus: 'Active',
      });
      expect(result.user.password).toBeUndefined();
    });

    test('login throws 401 with exact Design 4.9 message on invalid credentials', async () => {
      jest.spyOn(userRepository, 'findByUsername').mockResolvedValue(null);

      await expect(authService.login('unknown', 'wrong')).rejects.toMatchObject({
        statusCode: 401,
        message: ERRORS.INVALID_CREDENTIALS,
      });
    });

    test('register rejects duplicate University ID with 409 and exact Design 4.9 message', async () => {
      jest.spyOn(userRepository, 'findByUniversityId').mockResolvedValue({
        member_id: 'MEM00001',
        university_id: 'JU/0079/16',
      });

      await expect(
        authService.register('JU/0079/16', {
          username: 'newuser',
          password: 'Password@123',
          email: 'newuser@jit.ju.edu.et',
          fullName: 'New User',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        message: ERRORS.DUPLICATE_UNIVERSITY_ID,
      });
    });
  });

  describe('Member Account State Chart 2 transitions', () => {
    test.each([
      ['PendingActivation', 'Active'],
      ['PendingActivation', 'Rejected'],
      ['Active', 'Suspended'],
      ['Active', 'Inactive'],
      ['Suspended', 'Active'],
      ['Rejected', 'PendingActivation'],
    ])('allows valid transition %s -> %s', async (fromStatus, toStatus) => {
      const baseMember = {
        member_id: 'MEM00099',
        user_id: 'USR00099',
        username: 'state.user',
        email: 'state.user@jit.ju.edu.et',
        role: 'student',
        registration_date: '2026-01-01',
        full_name: 'State User',
        university_id: 'JU/1234/26',
        phone_number: null,
        account_status: fromStatus,
        rejection_reason: null,
        activated_at: null,
      };

      jest.spyOn(userRepository, 'findMemberById').mockResolvedValue(baseMember);
      jest
        .spyOn(userRepository, 'updateAccountStatus')
        .mockResolvedValue({ ...baseMember, account_status: toStatus });
      const notifySpy = jest
        .spyOn(notificationRepository, 'createNotification')
        .mockResolvedValue({ notification_id: 1 });

      const updated = await authService.transitionMemberStatus('MEM00099', toStatus, {
        rejectionReason: toStatus === 'Rejected' ? 'ID mismatch' : null,
      });

      expect(updated.accountStatus).toBe(toStatus);
      if (toStatus === 'Active') {
        expect(notifySpy).toHaveBeenCalledWith(
          expect.objectContaining({
            memberId: 'MEM00099',
            notificationType: 'ACCOUNT_ACTIVATION',
          })
        );
      }
      if (toStatus === 'Rejected') {
        expect(notifySpy).toHaveBeenCalledWith(
          expect.objectContaining({
            memberId: 'MEM00099',
            notificationType: 'ACCOUNT_REJECTION',
          })
        );
      }
    });

    test.each([
      ['PendingActivation', 'Suspended'],
      ['PendingActivation', 'Inactive'],
      ['Rejected', 'Active'],
      ['Rejected', 'Suspended'],
      ['Suspended', 'Inactive'],
      ['Suspended', 'Rejected'],
      ['Inactive', 'Active'],
      ['Inactive', 'PendingActivation'],
    ])('rejects invalid transition %s -> %s with 409', async (fromStatus, toStatus) => {
      jest.spyOn(userRepository, 'findMemberById').mockResolvedValue({
        member_id: 'MEM00099',
        account_status: fromStatus,
      });
      const updateSpy = jest.spyOn(userRepository, 'updateAccountStatus');

      await expect(
        authService.transitionMemberStatus('MEM00099', toStatus)
      ).rejects.toMatchObject({ statusCode: 409 });
      expect(updateSpy).not.toHaveBeenCalled();
    });
  });
});
