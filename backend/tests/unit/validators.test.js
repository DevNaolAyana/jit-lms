const {
  MIN_PUBLICATION_YEAR,
  MIN_STACK_LOAN_DAYS,
  MAX_STACK_LOAN_DAYS,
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
} = require('../../src/utils/validators');

describe('validators (Equivalence Partitioning & Boundary Value Analysis)', () => {
  describe('isValidUniversityId (JU/XXXX/YY)', () => {
    describe('Valid equivalence partition', () => {
      test.each(['JU/0079/16', 'JU/0207/16', 'JU/0000/00', 'JU/9999/99', 'JU/1577/17'])(
        'accepts valid university ID: %s',
        (id) => {
          expect(isValidUniversityId(id)).toBe(true);
        }
      );
    });

    describe('Invalid equivalence partitions & boundaries', () => {
      test.each([
        ['lowercase prefix', 'ju/0079/16'],
        ['wrong prefix', 'RU/0079/16'],
        ['missing slash separator', 'JU007916'],
        ['hyphen separator', 'JU-0079-16'],
        ['3 digits in middle (lower boundary - 1)', 'JU/079/16'],
        ['5 digits in middle (upper boundary + 1)', 'JU/00079/16'],
        ['1 digit in year (lower boundary - 1)', 'JU/0079/6'],
        ['3 digits in year (upper boundary + 1)', 'JU/0079/206'],
        ['letters in numeric segment', 'JU/00A9/16'],
        ['letters in year segment', 'JU/0079/1A'],
        ['leading whitespace', ' JU/0079/16'],
        ['trailing whitespace', 'JU/0079/16 '],
        ['empty string', ''],
        ['null value', null],
        ['undefined value', undefined],
        ['numeric type', 123456],
      ])('rejects %s: %p', (_label, id) => {
        expect(isValidUniversityId(id)).toBe(false);
      });
    });
  });

  describe('isValidIsbn & hasValidIsbn13Checksum (13-digit ISBN)', () => {
    describe('Valid equivalence partition (13 numeric digits)', () => {
      test.each(['9780134685991', '9780132350884', '9780201633610', '0000000000000'])(
        'accepts valid 13-digit ISBN: %s',
        (isbn) => {
          expect(isValidIsbn(isbn)).toBe(true);
        }
      );
    });

    describe('Invalid equivalence partitions & BVA length checks', () => {
      test.each([
        ['12 digits (boundary - 1)', '978013468599'],
        ['14 digits (boundary + 1)', '97801346859910'],
        ['10-digit legacy ISBN', '0134685997'],
        ['contains hyphens', '978-0-13-468599-1'],
        ['contains alphabetic char', '978013468599X'],
        ['contains spaces', '978 0134685991'],
        ['empty string', ''],
        ['null value', null],
        ['undefined value', undefined],
        ['number instead of string', 9780134685991],
      ])('rejects %s: %p', (_label, isbn) => {
        expect(isValidIsbn(isbn)).toBe(false);
      });
    });

    describe('hasValidIsbn13Checksum', () => {
      test.each(['9780134685991', '9780132350884', '9780201633610', '9780321125217'])(
        'passes checksum for valid ISBN-13: %s',
        (isbn) => {
          expect(hasValidIsbn13Checksum(isbn)).toBe(true);
        }
      );

      test('fails checksum for altered check digit', () => {
        expect(hasValidIsbn13Checksum('9780134685992')).toBe(false);
      });

      test('fails checksum for malformed input', () => {
        expect(hasValidIsbn13Checksum('978-0134685991')).toBe(false);
        expect(hasValidIsbn13Checksum(null)).toBe(false);
      });
    });
  });

  describe('isValidPublicationYear (1800 to current year)', () => {
    const currentYear = getMaxPublicationYear();

    describe('Boundary Value Analysis', () => {
      test.each([
        ['min - 1 (invalid)', MIN_PUBLICATION_YEAR - 1, false],
        ['min (valid)', MIN_PUBLICATION_YEAR, true],
        ['min + 1 (valid)', MIN_PUBLICATION_YEAR + 1, true],
        ['mid-range nominal (valid)', 2015, true],
        ['max - 1 (valid)', currentYear - 1, true],
        ['max / current year (valid)', currentYear, true],
        ['max + 1 / future year (invalid)', currentYear + 1, false],
      ])('%s: year %d -> %s', (_label, year, expected) => {
        expect(isValidPublicationYear(year)).toBe(expected);
      });

      test('supports explicit maxYear parameter deterministically', () => {
        expect(isValidPublicationYear(2025, 2025)).toBe(true);
        expect(isValidPublicationYear(2026, 2025)).toBe(false);
      });
    });

    describe('Invalid equivalence partitions', () => {
      test.each([
        ['negative year', -1999],
        ['zero', 0],
        ['float year', 2020.5],
        ['NaN', NaN],
        ['Infinity', Infinity],
        ['numeric string', '2020'],
        ['alphabetic string', '202A'],
        ['null', null],
        ['undefined', undefined],
        ['boolean', true],
      ])('rejects %s: %p', (_label, year) => {
        expect(isValidPublicationYear(year)).toBe(false);
      });
    });
  });

  describe('isValidEmail', () => {
    describe('Valid equivalence partition & max-length boundary', () => {
      test.each([
        'student@ju.edu.et',
        'a@b.co',
        'first.last+tag@sub.domain.org',
        'user_123-abc@jit-lms.edu.et',
        `a${'b'.repeat(63)}@ju.edu.et`, // local = 64 chars (exact RFC limit)
      ])('accepts valid email: %s', (email) => {
        expect(isValidEmail(email)).toBe(true);
      });

      test('accepts email at exact 100-character DB limit', () => {
        const local = 'a'.repeat(60);
        const domain100 = `@${'d'.repeat(35)}.com`; // 60 + 1 + 35 + 4 = 100
        const email = `${local}${domain100}`;
        expect(email.length).toBe(100);
        expect(isValidEmail(email)).toBe(true);
      });

      test('rejects email at 101 characters (max boundary + 1)', () => {
        const local = 'a'.repeat(60);
        const domain101 = `@${'d'.repeat(36)}.com`; // 60 + 1 + 36 + 4 = 101
        const email = `${local}${domain101}`;
        expect(email.length).toBe(101);
        expect(isValidEmail(email)).toBe(false);
      });
    });

    describe('Invalid equivalence partitions', () => {
      test.each([
        ['missing @ symbol', 'student.ju.edu.et'],
        ['multiple @ symbols', 'student@@ju.edu.et'],
        ['missing local part', '@ju.edu.et'],
        ['missing domain part', 'student@'],
        ['missing TLD', 'student@localhost'],
        ['1-char TLD', 'student@ju.e'],
        ['consecutive dots in local', 'first..last@ju.edu.et'],
        ['consecutive dots in domain', 'student@ju..edu.et'],
        ['leading dot in local', '.student@ju.edu.et'],
        ['trailing dot in local', 'student.@ju.edu.et'],
        ['contains whitespace', 'stu dent@ju.edu.et'],
        ['local part > 64 chars', `${'a'.repeat(65)}@ju.edu.et`],
        ['empty string', ''],
        ['null value', null],
        ['undefined value', undefined],
        ['non-string', 42],
      ])('rejects %s: %p', (_label, email) => {
        expect(isValidEmail(email)).toBe(false);
      });
    });
  });

  describe('Entity ID format validators (Design Section 3.4 & prompt specs)', () => {
    test('validates MEMXXXXX format', () => {
      expect(isValidMemberId('MEM00001')).toBe(true);
      expect(isValidMemberId('MEM-00001')).toBe(false);
      expect(isValidMemberId('MEM0001')).toBe(false);
      expect(isValidMemberId('MEM000001')).toBe(false);
    });

    test('validates LIB-XXXX format', () => {
      expect(isValidStaffId('LIB-0001')).toBe(true);
      expect(isValidStaffId('LIB0001')).toBe(false);
      expect(isValidStaffId('LIB-001')).toBe(false);
      expect(isValidStaffId('LIB-00001')).toBe(false);
    });

    test('validates ADM-XXX format', () => {
      expect(isValidAdminId('ADM-001')).toBe(true);
      expect(isValidAdminId('ADM001')).toBe(false);
      expect(isValidAdminId('ADM-01')).toBe(false);
      expect(isValidAdminId('ADM-0001')).toBe(false);
    });

    test('validates BKXXXXXX format', () => {
      expect(isValidBookId('BK000001')).toBe(true);
      expect(isValidBookId('BK-000001')).toBe(false);
      expect(isValidBookId('BK00001')).toBe(false);
      expect(isValidBookId('BK0000001')).toBe(false);
    });

    test('validates LNXXXXXX format', () => {
      expect(isValidLoanId('LN000001')).toBe(true);
      expect(isValidLoanId('LN-000001')).toBe(false);
      expect(isValidLoanId('LN00001')).toBe(false);
      expect(isValidLoanId('LN0000001')).toBe(false);
    });

    test('validates RSV-XXXXX format', () => {
      expect(isValidReservationId('RSV-00001')).toBe(true);
      expect(isValidReservationId('RSV00001')).toBe(false);
      expect(isValidReservationId('RSV-0001')).toBe(false);
      expect(isValidReservationId('RSV-000001')).toBe(false);
    });
  });

  describe('isValidStackLoanDays (15 to 30 days inclusive)', () => {
    test.each([
      [MIN_STACK_LOAN_DAYS - 1, false],
      [MIN_STACK_LOAN_DAYS, true],
      [MIN_STACK_LOAN_DAYS + 1, true],
      [MAX_STACK_LOAN_DAYS - 1, true],
      [MAX_STACK_LOAN_DAYS, true],
      [MAX_STACK_LOAN_DAYS + 1, false],
      [20.5, false],
      ['15', false],
    ])('days %p -> %s', (days, expected) => {
      expect(isValidStackLoanDays(days)).toBe(expected);
    });
  });

  describe('isValidPhoneNumber', () => {
    test('accepts valid phone numbers up to 15 chars', () => {
      expect(isValidPhoneNumber('+251911234567')).toBe(true);
      expect(isValidPhoneNumber('0911234567')).toBe(true);
    });

    test('rejects invalid or over-length phone numbers', () => {
      expect(isValidPhoneNumber('12345')).toBe(false);
      expect(isValidPhoneNumber('+123456789012345')).toBe(false);
      expect(isValidPhoneNumber('0911-234-567')).toBe(false);
      expect(isValidPhoneNumber('')).toBe(false);
      expect(isValidPhoneNumber(null)).toBe(false);
    });
  });
});
