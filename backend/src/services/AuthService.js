const path = require('path');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');

const userRepository = require('../repositories/UserRepository');
const notificationRepository = require('../repositories/NotificationRepository');
const AppError = require('../utils/AppError');
const {
  isValidUniversityId,
  isValidEmail,
  isValidPhoneNumber,
} = require('../utils/validators');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const ERRORS = Object.freeze({
  INVALID_CREDENTIALS: 'Incorrect username or password. Please try again.',
  DUPLICATE_UNIVERSITY_ID:
    'An account with this University ID already exists. Please log in instead.',
  REGISTRATION_PENDING:
    'Your registration is pending librarian activation. You will be notified by email.',
});

// SRS State Chart 2 (Figure 4.10: Member Account States)
const ACCOUNT_STATUS_TRANSITIONS = Object.freeze({
  PendingActivation: Object.freeze(['Active', 'Rejected']),
  Active: Object.freeze(['Suspended', 'Inactive']),
  Suspended: Object.freeze(['Active']),
  Rejected: Object.freeze(['PendingActivation']),
  Inactive: Object.freeze([]),
});

const VALID_ACCOUNT_STATUSES = Object.freeze(Object.keys(ACCOUNT_STATUS_TRANSITIONS));

const sanitizeUser = (record) => {
  if (!record) return null;
  const user = {
    userId: record.user_id,
    username: record.username,
    email: record.email,
    role: record.role,
    registrationDate: record.registration_date,
  };

  if (record.member_id) {
    user.memberId = record.member_id;
    user.fullName = record.full_name;
    user.universityId = record.university_id;
    user.phoneNumber = record.phone_number;
    user.accountStatus = record.account_status;
    user.rejectionReason = record.rejection_reason;
    user.activatedAt = record.activated_at;
  }

  if (record.staff_id) {
    user.staffId = record.staff_id;
    user.department = record.department;
    user.employmentDate = record.employment_date;
  }

  if (record.admin_id) {
    user.adminId = record.admin_id;
    user.accessLevel = record.access_level;
  }

  return user;
};

/**
 * AuthService — Singleton Pattern (Design Sections 5.3.1 & 5.6)
 * Ensures a single shared instance handles authentication, token validation,
 * password hashing, RBAC checks, and member account state transitions.
 */
class AuthService {
  constructor() {
    if (AuthService.instance) {
      return AuthService.instance;
    }

    this.userRepository = userRepository;
    this.notificationRepository = notificationRepository;
    this.saltRounds = Math.max(12, Number(process.env.BCRYPT_SALT_ROUNDS) || 12);
    this.jwtExpiresIn = process.env.JWT_EXPIRES_IN || '8h';

    AuthService.instance = this;
  }

  static getInstance() {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new AppError('JWT_SECRET environment variable is not configured.', 500);
    }
    return secret;
  }

  async hashPassword(plaintext) {
    if (typeof plaintext !== 'string' || plaintext.length === 0) {
      throw new AppError('Password must be a non-empty string.', 400);
    }
    return bcrypt.hash(plaintext, this.saltRounds);
  }

  async register(universityID, userData = {}) {
    if (!isValidUniversityId(universityID)) {
      throw new AppError(
        'Invalid University ID format. Expected format: JU/XXXX/YY.',
        400,
        'INVALID_UNIVERSITY_ID'
      );
    }

    const {
      username,
      password,
      email,
      fullName,
      phoneNumber = null,
      role = 'student',
    } = userData;

    if (!username || typeof username !== 'string' || username.trim().length < 3) {
      throw new AppError('Username must be at least 3 characters long.', 400);
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      throw new AppError('Password must be at least 6 characters long.', 400);
    }

    if (!isValidEmail(email)) {
      throw new AppError('Invalid email address format.', 400, 'INVALID_EMAIL');
    }

    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      throw new AppError('Full name is required.', 400);
    }

    if (phoneNumber !== null && phoneNumber !== undefined && phoneNumber !== '') {
      if (!isValidPhoneNumber(phoneNumber)) {
        throw new AppError('Invalid phone number format.', 400, 'INVALID_PHONE');
      }
    }

    if (role !== 'student' && role !== 'staff') {
      throw new AppError("Self-registration role must be 'student' or 'staff'.", 400);
    }

    const existingByUniId = await this.userRepository.findByUniversityId(universityID);
    if (existingByUniId) {
      throw new AppError(ERRORS.DUPLICATE_UNIVERSITY_ID, 409, 'DUPLICATE_UNIVERSITY_ID');
    }

    const cleanUsername = username.trim();
    const existingByUsername = await this.userRepository.findByUsername(cleanUsername);
    if (existingByUsername) {
      throw new AppError('Username is already taken.', 409, 'DUPLICATE_USERNAME');
    }

    const existingByEmail = await this.userRepository.findByEmail(email);
    if (existingByEmail) {
      throw new AppError('Email address is already registered.', 409, 'DUPLICATE_EMAIL');
    }

    const passwordHash = await this.hashPassword(password);

    const createdMember = await this.userRepository.createStudentOrStaff({
      username: cleanUsername,
      passwordHash,
      email,
      role,
      fullName: fullName.trim(),
      universityId: universityID,
      phoneNumber: phoneNumber || null,
    });

    await this.notificationRepository.createNotification({
      userId: createdMember.user_id,
      memberId: createdMember.member_id,
      recipientEmail: createdMember.email,
      notificationType: 'REGISTRATION_CONFIRMATION',
      subject: 'JIT LMS Registration Received',
      message: ERRORS.REGISTRATION_PENDING,
    });

    return {
      message: ERRORS.REGISTRATION_PENDING,
      user: sanitizeUser(createdMember),
    };
  }

  async login(username, password) {
    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      username.trim().length === 0 ||
      password.length === 0
    ) {
      throw new AppError(ERRORS.INVALID_CREDENTIALS, 401, 'INVALID_CREDENTIALS');
    }

    const record = await this.userRepository.findByUsername(username.trim());
    if (!record) {
      throw new AppError(ERRORS.INVALID_CREDENTIALS, 401, 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await bcrypt.compare(password, record.password);
    if (!passwordMatches) {
      throw new AppError(ERRORS.INVALID_CREDENTIALS, 401, 'INVALID_CREDENTIALS');
    }

    const tokenPayload = {
      userId: record.user_id,
      username: record.username,
      role: record.role,
      accountStatus: record.account_status || null,
    };

    if (record.member_id) tokenPayload.memberId = record.member_id;
    if (record.staff_id) tokenPayload.staffId = record.staff_id;
    if (record.admin_id) tokenPayload.adminId = record.admin_id;

    const token = jwt.sign(tokenPayload, this.getJwtSecret(), {
      expiresIn: this.jwtExpiresIn,
    });

    return {
      token,
      user: sanitizeUser(record),
    };
  }

  validateToken(token) {
    if (!token || typeof token !== 'string') {
      throw new AppError('Invalid or missing authentication token.', 403, 'INVALID_TOKEN');
    }

    try {
      return jwt.verify(token, this.getJwtSecret());
    } catch (_err) {
      throw new AppError('Invalid or expired authentication token.', 403, 'INVALID_TOKEN');
    }
  }

  checkRole(token, requiredRoles) {
    const allowed = Array.isArray(requiredRoles) ? requiredRoles : [requiredRoles];
    try {
      const decoded = this.validateToken(token);
      return allowed.includes(decoded.role);
    } catch (_err) {
      return false;
    }
  }

  async getCurrentUser(userId) {
    const record = await this.userRepository.findById(userId);
    if (!record) {
      throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
    }
    return sanitizeUser(record);
  }

  async listMembers(status = null) {
    if (status && !VALID_ACCOUNT_STATUSES.includes(status)) {
      throw new AppError(
        `Invalid status filter. Allowed values: ${VALID_ACCOUNT_STATUSES.join(', ')}.`,
        400,
        'INVALID_STATUS'
      );
    }
    const members = await this.userRepository.listMembersByStatus(status);
    return members.map(sanitizeUser);
  }

  async getMemberById(memberId) {
    const member = await this.userRepository.findMemberById(memberId);
    if (!member) {
      throw new AppError('Member account not found.', 404, 'MEMBER_NOT_FOUND');
    }
    return sanitizeUser(member);
  }

  async transitionMemberStatus(memberId, targetStatus, options = {}) {
    if (!VALID_ACCOUNT_STATUSES.includes(targetStatus)) {
      throw new AppError(`Invalid target status: ${targetStatus}.`, 400, 'INVALID_STATUS');
    }

    const member = await this.userRepository.findMemberById(memberId);
    if (!member) {
      throw new AppError('Member account not found.', 404, 'MEMBER_NOT_FOUND');
    }

    const currentStatus = member.account_status;
    const allowedNext = ACCOUNT_STATUS_TRANSITIONS[currentStatus] || [];

    if (!allowedNext.includes(targetStatus)) {
      throw new AppError(
        `Invalid account status transition from '${currentStatus}' to '${targetStatus}'.`,
        409,
        'INVALID_STATE_TRANSITION'
      );
    }

    const updated = await this.userRepository.updateAccountStatus(
      memberId,
      targetStatus,
      options
    );

    if (targetStatus === 'Active') {
      await this.notificationRepository.createNotification({
        userId: updated.user_id,
        memberId: updated.member_id,
        recipientEmail: updated.email,
        notificationType: 'ACCOUNT_ACTIVATION',
        subject: 'JIT LMS Account Activated',
        message: `Hello ${updated.full_name}, your JIT Library account (${updated.member_id}) has been activated. You can now borrow and reserve library materials.`,
      });
    } else if (targetStatus === 'Rejected') {
      const reasonSuffix = options.rejectionReason
        ? ` Reason: ${options.rejectionReason}`
        : '';
      await this.notificationRepository.createNotification({
        userId: updated.user_id,
        memberId: updated.member_id,
        recipientEmail: updated.email,
        notificationType: 'ACCOUNT_REJECTION',
        subject: 'JIT LMS Registration Rejected',
        message: `Hello ${updated.full_name}, your JIT Library registration (${updated.university_id}) was rejected.${reasonSuffix} Please reapply with corrected information.`,
      });
    }

    return sanitizeUser(updated);
  }

  async activateMember(memberId) {
    return this.transitionMemberStatus(memberId, 'Active');
  }

  async rejectMember(memberId, rejectionReason = null) {
    return this.transitionMemberStatus(memberId, 'Rejected', { rejectionReason });
  }

  async suspendMember(memberId) {
    return this.transitionMemberStatus(memberId, 'Suspended');
  }

  async deactivateMember(memberId) {
    return this.transitionMemberStatus(memberId, 'Inactive');
  }

  async reapplyMember(memberId) {
    return this.transitionMemberStatus(memberId, 'PendingActivation');
  }
}

const authServiceInstance = new AuthService();

module.exports = authServiceInstance;
module.exports.AuthService = AuthService;
module.exports.ACCOUNT_STATUS_TRANSITIONS = ACCOUNT_STATUS_TRANSITIONS;
module.exports.VALID_ACCOUNT_STATUSES = VALID_ACCOUNT_STATUSES;
module.exports.ERRORS = ERRORS;
module.exports.sanitizeUser = sanitizeUser;
