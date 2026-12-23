const {
  LoanService,
  StandardLoanStrategy,
  StackLoanStrategy,
  ERRORS,
} = require('../../src/services/LoanService');
const { ReservationService } = require('../../src/services/ReservationService');
const { NotificationService } = require('../../src/services/NotificationService');

describe('LoanService & ReservationService unit tests (Strategy & Observer)', () => {
  describe('Strategy Pattern — Due Date Calculations', () => {
    const borrowDate = new Date('2026-06-01T10:00:00.000Z');

    test('StandardLoanStrategy adds 2 hours', () => {
      const strategy = new StandardLoanStrategy();
      const due = strategy.calculateDueDate(borrowDate);
      expect(due.toISOString()).toBe('2026-06-01T12:00:00.000Z');
    });

    test('StackLoanStrategy defaults to 15 days and supports 15–30 days inclusive', () => {
      const defaultStrategy = new StackLoanStrategy();
      expect(defaultStrategy.calculateDueDate(borrowDate).toISOString()).toBe(
        '2026-06-16T10:00:00.000Z'
      );

      const maxStrategy = new StackLoanStrategy(30);
      expect(maxStrategy.calculateDueDate(borrowDate).toISOString()).toBe(
        '2026-07-01T10:00:00.000Z'
      );
    });

    test('StackLoanStrategy rejects out-of-range durations (14, 31, non-integer)', () => {
      expect(() => new StackLoanStrategy(14)).toThrow();
      expect(() => new StackLoanStrategy(31)).toThrow();
      expect(() => new StackLoanStrategy(15.5)).toThrow();
    });

    test('LoanService.calculateDueDate delegates to the selected strategy', () => {
      const loanService = new LoanService({
        loanRepository: {},
        bookRepository: {},
        userRepository: {},
        reservationRepository: {},
        reservationService: {},
        notificationService: {},
      });

      expect(loanService.calculateDueDate(borrowDate, 'Standard').toISOString()).toBe(
        '2026-06-01T12:00:00.000Z'
      );
      expect(loanService.calculateDueDate(borrowDate, 'Stack', 20).toISOString()).toBe(
        '2026-06-21T10:00:00.000Z'
      );
      expect(() => loanService.calculateDueDate(borrowDate, 'InvalidType')).toThrow();
    });
  });

  describe('Observer Pattern — ReservationService & NotificationService', () => {
    test('dispatches RESERVATION_AVAILABLE event to all attached observers and supports detach', async () => {
      const mockNotificationRepo = {
        createNotification: jest.fn().mockResolvedValue({ notification_id: 1 }),
      };
      const notificationService = new NotificationService(mockNotificationRepo);
      const customObserver = { update: jest.fn().mockResolvedValue(undefined) };

      const reservationRow = {
        reservation_id: 'RSV-00001',
        user_id: 'USR00010',
        member_id: 'MEM00010',
        member_name: 'Student A',
        member_email: 'a@jit.ju.edu.et',
        university_id: 'JU/1001/26',
        book_id: 'BK000001',
        book_title: 'Effective Java',
        book_author: 'Joshua Bloch',
        book_status: 'Reserved',
        accession_number: 'ACC-1',
        status: 'Active',
        queue_position: 1,
        hold_expires_at: new Date('2026-06-02T10:00:00.000Z'),
        notified_at: new Date('2026-06-01T10:00:00.000Z'),
        reservation_date: new Date('2026-05-30T10:00:00.000Z'),
        updated_at: new Date('2026-06-01T10:00:00.000Z'),
      };

      const mockReservationRepo = {
        getNextPending: jest.fn().mockResolvedValue(reservationRow),
        activateHold: jest.fn().mockResolvedValue(reservationRow),
      };

      const reservationService = new ReservationService({
        reservationRepository: mockReservationRepo,
        bookRepository: {},
        userRepository: {},
        notificationService,
        holdHours: 24,
      });

      reservationService.attach(customObserver);

      const now = new Date('2026-06-01T10:00:00.000Z');
      const activated = await reservationService.notifyNext('BK000001', now);

      expect(activated.status).toBe('Active');
      expect(mockReservationRepo.activateHold).toHaveBeenCalledWith(
        'RSV-00001',
        'BK000001',
        new Date('2026-06-02T10:00:00.000Z')
      );
      expect(mockNotificationRepo.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          memberId: 'MEM00010',
          notificationType: 'RESERVATION_AVAILABLE',
          relatedBookId: 'BK000001',
          relatedReservationId: 'RSV-00001',
        })
      );
      expect(customObserver.update).toHaveBeenCalledTimes(1);

      // Verify detach stops future notifications to customObserver
      reservationService.detach(customObserver);
      await reservationService.notifyObservers({
        type: 'RESERVATION_AVAILABLE',
        member: { memberId: 'MEM00010', fullName: 'Student A', email: 'a@jit.ju.edu.et' },
        book: { bookId: 'BK000001', title: 'Effective Java' },
        expiresAt: new Date('2026-06-02T10:00:00.000Z'),
      });
      expect(customObserver.update).toHaveBeenCalledTimes(1);
    });

    test('expireHolds marks hold Expired, promotes next pending, or sets book Available if queue empty', async () => {
      const expiredHold = {
        reservation_id: 'RSV-00001',
        user_id: 'USR00010',
        member_id: 'MEM00010',
        member_name: 'Student A',
        member_email: 'a@jit.ju.edu.et',
        book_id: 'BK000001',
        book_title: 'Effective Java',
        status: 'Active',
        queue_position: 1,
      };
      const emptyQueueHold = {
        reservation_id: 'RSV-00002',
        user_id: 'USR00011',
        member_id: 'MEM00011',
        member_name: 'Student B',
        member_email: 'b@jit.ju.edu.et',
        book_id: 'BK000002',
        book_title: 'Clean Code',
        status: 'Active',
        queue_position: 1,
      };

      const mockReservationRepo = {
        findExpiredActiveHolds: jest
          .fn()
          .mockResolvedValue([expiredHold, emptyQueueHold]),
        closeAndRenumberQueue: jest
          .fn()
          .mockResolvedValueOnce({
            reservation: { ...expiredHold, status: 'Expired' },
            previousStatus: 'Active',
            remainingPendingCount: 1,
          })
          .mockResolvedValueOnce({
            reservation: { ...emptyQueueHold, status: 'Expired' },
            previousStatus: 'Active',
            remainingPendingCount: 0,
          }),
        getNextPending: jest.fn().mockResolvedValue({
          reservation_id: 'RSV-00003',
          member_id: 'MEM00012',
          book_id: 'BK000001',
          status: 'Pending',
          queue_position: 1,
        }),
        activateHold: jest.fn().mockResolvedValue({
          reservation_id: 'RSV-00003',
          user_id: 'USR00012',
          member_id: 'MEM00012',
          member_name: 'Student C',
          member_email: 'c@jit.ju.edu.et',
          book_id: 'BK000001',
          book_title: 'Effective Java',
          status: 'Active',
          queue_position: 1,
          hold_expires_at: new Date('2026-06-03T10:00:00.000Z'),
        }),
      };

      const mockBookRepo = {
        findById: jest.fn().mockResolvedValue({ book_id: 'BK000002', status: 'Reserved' }),
        updateStatus: jest.fn().mockResolvedValue({ book_id: 'BK000002', status: 'Available' }),
      };

      const mockObserver = { update: jest.fn().mockResolvedValue(undefined) };
      const reservationService = new ReservationService({
        reservationRepository: mockReservationRepo,
        bookRepository: mockBookRepo,
        userRepository: {},
        notificationService: mockObserver,
        holdHours: 24,
      });

      const results = await reservationService.expireHolds(
        new Date('2026-06-02T10:00:00.000Z')
      );

      expect(results).toHaveLength(2);
      expect(results[0].promoted.reservationId).toBe('RSV-00003');
      expect(results[1].promoted).toBeNull();
      expect(mockBookRepo.updateStatus).toHaveBeenCalledWith('BK000002', 'Available');
      expect(mockObserver.update).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'RESERVATION_EXPIRED' })
      );
      expect(mockObserver.update).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'RESERVATION_AVAILABLE' })
      );
    });
  });

  describe('LoanService business rules', () => {
    test('enforces borrowing limit with exact Design 4.9 message', async () => {
      const loanService = new LoanService({
        loanRepository: { countActiveByMember: jest.fn().mockResolvedValue(3) },
        bookRepository: {},
        userRepository: {
          findMemberById: jest.fn().mockResolvedValue({
            member_id: 'MEM00001',
            account_status: 'Active',
          }),
        },
        reservationRepository: {},
        reservationService: {},
        notificationService: {},
        maxBorrowingLimit: 3,
      });

      await expect(
        loanService.processBorrow('MEM00001', 'BK000001', 'Stack')
      ).rejects.toMatchObject({
        statusCode: 409,
        message: ERRORS.BORROWING_LIMIT_REACHED,
      });
    });

    test('processReturn invokes ReservationService.notifyNext when pending reservations exist', async () => {
      const mockReservationService = {
        notifyNext: jest.fn().mockResolvedValue({
          reservationId: 'RSV-00001',
          status: 'Active',
        }),
      };

      const loanService = new LoanService({
        loanRepository: {
          findActiveByBook: jest.fn().mockResolvedValue({
            loan_id: 'LN000001',
            book_id: 'BK000001',
            status: 'Active',
          }),
          processReturnTransaction: jest.fn().mockResolvedValue({
            loan: { loan_id: 'LN000001', status: 'Closed' },
            hasPendingReservations: true,
            nextBookStatus: 'Reserved',
          }),
        },
        bookRepository: {
          findById: jest.fn().mockResolvedValue({ book_id: 'BK000001', status: 'Borrowed' }),
        },
        userRepository: {},
        reservationRepository: {},
        reservationService: mockReservationService,
        notificationService: {},
      });

      const result = await loanService.processReturn('BK000001');
      expect(result.bookStatus).toBe('Reserved');
      expect(result.loan.status).toBe('Closed');
      expect(mockReservationService.notifyNext).toHaveBeenCalledWith('BK000001');
    });

    test('requestRenewal rejects when book has pending/active reservations or loan is overdue', async () => {
      const futureDue = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const pastDue = new Date(Date.now() - 24 * 60 * 60 * 1000);

      const loanService = new LoanService({
        loanRepository: {
          findById: jest
            .fn()
            .mockResolvedValueOnce({
              loan_id: 'LN000001',
              member_id: 'MEM00001',
              book_id: 'BK000001',
              status: 'Active',
              due_date: futureDue,
              borrowing_type: 'Stack',
            })
            .mockResolvedValueOnce({
              loan_id: 'LN000002',
              member_id: 'MEM00001',
              book_id: 'BK000002',
              status: 'Active',
              due_date: pastDue,
              borrowing_type: 'Stack',
            }),
        },
        bookRepository: {},
        userRepository: {},
        reservationRepository: {
          countOpenByBook: jest.fn().mockResolvedValue(1),
        },
        reservationService: {},
        notificationService: {},
      });

      await expect(
        loanService.requestRenewal('LN000001', { role: 'student', memberId: 'MEM00001' })
      ).rejects.toMatchObject({ statusCode: 409, code: 'BOOK_HAS_RESERVATIONS' });

      await expect(
        loanService.requestRenewal('LN000002', { role: 'student', memberId: 'MEM00001' })
      ).rejects.toMatchObject({ statusCode: 409, code: 'LOAN_OVERDUE' });
    });

    test('checkOverdue transitions past-due loans to Overdue and >7d to ExtendedOverdue', async () => {
      const now = new Date('2026-06-20T12:00:00.000Z');
      const threeDaysLate = new Date('2026-06-17T12:00:00.000Z');
      const tenDaysLate = new Date('2026-06-10T12:00:00.000Z');

      const mockLoanRepo = {
        findPastDueLoans: jest.fn().mockResolvedValue([
          {
            loan_id: 'LN000001',
            status: 'Active',
            due_date: threeDaysLate,
          },
          {
            loan_id: 'LN000002',
            status: 'Overdue',
            due_date: tenDaysLate,
          },
        ]),
        updateStatus: jest
          .fn()
          .mockResolvedValueOnce({
            loan_id: 'LN000001',
            user_id: 'USR1',
            member_id: 'MEM00001',
            member_name: 'Student A',
            member_email: 'a@jit.ju.edu.et',
            book_id: 'BK000001',
            book_title: 'Book 1',
            due_date: threeDaysLate,
            status: 'Overdue',
          })
          .mockResolvedValueOnce({
            loan_id: 'LN000002',
            user_id: 'USR2',
            member_id: 'MEM00002',
            member_name: 'Student B',
            member_email: 'b@jit.ju.edu.et',
            book_id: 'BK000002',
            book_title: 'Book 2',
            due_date: tenDaysLate,
            status: 'ExtendedOverdue',
          }),
      };

      const mockNotificationService = {
        sendOverdueNotice: jest.fn().mockResolvedValue({ notification_id: 1 }),
      };

      const loanService = new LoanService({
        loanRepository: mockLoanRepo,
        bookRepository: {},
        userRepository: {},
        reservationRepository: {},
        reservationService: {},
        notificationService: mockNotificationService,
        gracePeriodDays: 7,
      });

      const transitioned = await loanService.checkOverdue(now);
      expect(transitioned.map((l) => l.status)).toEqual(['Overdue', 'ExtendedOverdue']);
      expect(mockNotificationService.sendOverdueNotice).toHaveBeenCalledTimes(2);
    });
  });
});
