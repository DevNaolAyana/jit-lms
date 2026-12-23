const MIN_PUBLICATION_YEAR = 1800;
const MIN_STACK_LOAN_DAYS = 15;
const MAX_STACK_LOAN_DAYS = 30;
const MAX_EMAIL_LENGTH = 100;
const MAX_PHONE_LENGTH = 15;

const ID_PATTERNS = Object.freeze({
  UNIVERSITY_ID: /^JU\/\d{4}\/\d{2}$/,
  MEMBER_ID: /^MEM\d{5}$/,
  STAFF_ID: /^LIB-\d{4}$/,
  ADMIN_ID: /^ADM-\d{3}$/,
  BOOK_ID: /^BK\d{6}$/,
  LOAN_ID: /^LN\d{6}$/,
  RESERVATION_ID: /^RSV-\d{5}$/,
  ISBN_13: /^\d{13}$/,
});

const EMAIL_PATTERN =
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

const PHONE_PATTERN = /^\+?\d{9,14}$/;

const getMaxPublicationYear = () => new Date().getFullYear();

/**
 * Validates Jimma University ID format: JU/XXXX/YY
 * Example: JU/0079/16
 */
const isValidUniversityId = (value) =>
  typeof value === 'string' && ID_PATTERNS.UNIVERSITY_ID.test(value);

/**
 * Validates 13-digit ISBN format (numeric only, matching DB VARCHAR(13) constraint).
 */
const isValidIsbn = (value) =>
  typeof value === 'string' && ID_PATTERNS.ISBN_13.test(value);

/**
 * Verifies the GS1 ISBN-13 mod-10 check digit for a 13-digit ISBN string.
 */
const hasValidIsbn13Checksum = (value) => {
  if (!isValidIsbn(value)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(value[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(value[12]);
};

/**
 * Validates publication year integer within [1800, maxYear] (defaults to current year).
 */
const isValidPublicationYear = (value, maxYear = getMaxPublicationYear()) => {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return false;
  }

  return value >= MIN_PUBLICATION_YEAR && value <= maxYear;
};

/**
 * Validates email format and max length (<= 100 chars per users.email VARCHAR(100)).
 */
const isValidEmail = (value) => {
  if (typeof value !== 'string') {
    return false;
  }

  if (value.length === 0 || value.length > MAX_EMAIL_LENGTH) {
    return false;
  }

  if (value.includes('..') || /\s/.test(value)) {
    return false;
  }

  const [localPart] = value.split('@');
  if (!localPart || localPart.length > 64) {
    return false;
  }

  return EMAIL_PATTERN.test(value);
};

/**
 * Validates contact phone number format (optional length up to 15 chars).
 */
const isValidPhoneNumber = (value) => {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PHONE_LENGTH) {
    return false;
  }

  return PHONE_PATTERN.test(value);
};

/**
 * Validates configurable Stack loan duration within [15, 30] days inclusive.
 */
const isValidStackLoanDays = (days) =>
  typeof days === 'number' &&
  Number.isInteger(days) &&
  days >= MIN_STACK_LOAN_DAYS &&
  days <= MAX_STACK_LOAN_DAYS;

const isValidMemberId = (value) =>
  typeof value === 'string' && ID_PATTERNS.MEMBER_ID.test(value);

const isValidStaffId = (value) =>
  typeof value === 'string' && ID_PATTERNS.STAFF_ID.test(value);

const isValidAdminId = (value) =>
  typeof value === 'string' && ID_PATTERNS.ADMIN_ID.test(value);

const isValidBookId = (value) =>
  typeof value === 'string' && ID_PATTERNS.BOOK_ID.test(value);

const isValidLoanId = (value) =>
  typeof value === 'string' && ID_PATTERNS.LOAN_ID.test(value);

const isValidReservationId = (value) =>
  typeof value === 'string' && ID_PATTERNS.RESERVATION_ID.test(value);

module.exports = {
  MIN_PUBLICATION_YEAR,
  MIN_STACK_LOAN_DAYS,
  MAX_STACK_LOAN_DAYS,
  MAX_EMAIL_LENGTH,
  MAX_PHONE_LENGTH,
  ID_PATTERNS,
  getMaxPublicationYear,
  isValidUniversityId,
  isValidIsbn,
  hasValidIsbn13Checksum,
  isValidPublicationYear,
  isValidEmail,
  isValidPhoneNumber,
  isValidStackLoanDays,
  isValidMemberId,
  isValidStaffId,
  isValidAdminId,
  isValidBookId,
  isValidLoanId,
  isValidReservationId,
};
