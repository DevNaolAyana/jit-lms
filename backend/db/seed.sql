-- =============================================================================
-- JIT Library Management System (JIT LMS) — Seed Data (Phase 1)
--
-- Demo Accounts (bcrypt cost factor 12 hashes — plaintext listed for dev only):
--   1. Admin             : username = 'admin'         | password = 'Admin@123!'
--   2. Librarian         : username = 'librarian'     | password = 'Librarian@123!'
--   3. Student (Active)  : username = 'alazar.student'| password = 'Student@123!'
--   4. Student (Pending) : username = 'biruk.pending' | password = 'Pending@123!'
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. System Policy Configuration (Baseline constants from SRS / Design)
-- -----------------------------------------------------------------------------
INSERT INTO system_configs (config_key, config_value, description)
VALUES
    ('max_borrowing_limit', '3', 'Default maximum active borrowed books per Student/Staff member'),
    ('standard_loan_hours', '2', 'Standard (in-library) loan duration in hours'),
    ('default_stack_loan_days', '15', 'Default Stack loan duration in days (configurable 15-30)'),
    ('min_stack_loan_days', '15', 'Minimum allowed Stack loan duration in days'),
    ('max_stack_loan_days', '30', 'Maximum allowed Stack loan duration in days'),
    ('reservation_hold_hours', '24', 'Reservation hold window in hours after a book is returned'),
    ('overdue_grace_period_days', '7', 'Days in GracePeriod before transitioning to ExtendedOverdue')
ON CONFLICT (config_key) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Users (Base authentication records — bcrypt cost factor 12)
-- -----------------------------------------------------------------------------
INSERT INTO users (user_id, username, password, email, registration_date, role)
VALUES
    (
        'USR00001',
        'admin',
        '$2b$12$NXS6zlcBjtsqgdh4FJogpebUEUGMsQW4dDklHacNojftBqvCtwe.m',
        'admin@jit.ju.edu.et',
        CURRENT_DATE,
        'admin'
    ),
    (
        'USR00002',
        'librarian',
        '$2b$12$c.TMN22BTM7xDi7TYzDu1OccxspKIZnUmalUjCLXfu4zfrjSege6O',
        'librarian@jit.ju.edu.et',
        CURRENT_DATE,
        'librarian'
    ),
    (
        'USR00003',
        'alazar.student',
        '$2b$12$QMdslrpHSOBkhPSr2oDaFeFgPR0WozUlt6SQcoqBHPvX4ZM7hHVlm',
        'alazar.bedada@jit.ju.edu.et',
        CURRENT_DATE,
        'student'
    ),
    (
        'USR00004',
        'biruk.pending',
        '$2b$12$POfTxDdPShEiYy1Cyyba8enO9mlK8r7azCy.Tdg.u8t/Wk/rBrr76',
        'biruk.simon@jit.ju.edu.et',
        CURRENT_DATE,
        'student'
    )
ON CONFLICT (user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. System Admin Profile
-- -----------------------------------------------------------------------------
INSERT INTO system_admins (admin_id, user_id, access_level)
VALUES
    ('ADM-001', 'USR00001', 'Full')
ON CONFLICT (admin_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Librarian Profile
-- -----------------------------------------------------------------------------
INSERT INTO librarians (staff_id, user_id, department, employment_date)
VALUES
    ('LIB-0001', 'USR00002', 'Circulation & Reference', '2024-09-01')
ON CONFLICT (staff_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Library User Profiles (Active & PendingActivation Students)
-- -----------------------------------------------------------------------------
INSERT INTO library_users (
    member_id,
    user_id,
    full_name,
    university_id,
    phone_number,
    account_status,
    activated_at
)
VALUES
    (
        'MEM00001',
        'USR00003',
        'Alazar Bedada',
        'JU/0079/16',
        '+251911000001',
        'Active',
        NOW()
    ),
    (
        'MEM00002',
        'USR00004',
        'Biruk Simon',
        'JU/0207/16',
        '+251911000002',
        'PendingActivation',
        NULL
    )
ON CONFLICT (member_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 6. Catalog Books (Available, Borrowed, UnderMaintenance)
--    All ISBN-13 values are valid 13-digit GS1 checksum numbers.
-- -----------------------------------------------------------------------------
INSERT INTO books (
    book_id,
    isbn,
    title,
    author,
    subject,
    publisher,
    publication_year,
    accession_number,
    location,
    status,
    borrowing_type
)
VALUES
    (
        'BK000001',
        '9780134685991',
        'Effective Java (3rd Edition)',
        'Joshua Bloch',
        'Software Engineering',
        'Addison-Wesley',
        2018,
        'ACC-2026-0001',
        'Main Library - Shelf A1',
        'Available',
        'Stack'
    ),
    (
        'BK000002',
        '9780132350884',
        'Clean Code: A Handbook of Agile Software Craftsmanship',
        'Robert C. Martin',
        'Software Engineering',
        'Prentice Hall',
        2008,
        'ACC-2026-0002',
        'Main Library - Shelf A2',
        'Available',
        'Stack'
    ),
    (
        'BK000003',
        '9780201633610',
        'Design Patterns: Elements of Reusable Object-Oriented Software',
        'Erich Gamma, Richard Helm, Ralph Johnson, John Vlissides',
        'Software Architecture',
        'Addison-Wesley',
        1994,
        'ACC-2026-0003',
        'Main Library - Reference R1',
        'Available',
        'Standard'
    ),
    (
        'BK000004',
        '9780321125217',
        'Domain-Driven Design: Tackling Complexity in the Heart of Software',
        'Eric Evans',
        'Software Architecture',
        'Addison-Wesley',
        2003,
        'ACC-2026-0004',
        'Main Library - Shelf B1',
        'Borrowed',
        'Stack'
    ),
    (
        'BK000005',
        '9780134494166',
        'Clean Architecture: A Craftsman''s Guide to Software Structure and Design',
        'Robert C. Martin',
        'Software Architecture',
        'Prentice Hall',
        2017,
        'ACC-2026-0005',
        'Main Library - Reference R2',
        'Borrowed',
        'Standard'
    ),
    (
        'BK000006',
        '9780137081073',
        'The Clean Coder: A Code of Conduct for Professional Programmers',
        'Robert C. Martin',
        'Software Engineering',
        'Prentice Hall',
        2011,
        'ACC-2026-0006',
        'Main Library - Repair Desk',
        'UnderMaintenance',
        'Stack'
    )
ON CONFLICT (book_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 7. Active Loans (Consistent with the 2 Borrowed books above)
--    MEM00001 holds 2 of 3 maximum allowed active loans.
-- -----------------------------------------------------------------------------
INSERT INTO loans (
    loan_id,
    member_id,
    book_id,
    borrow_date,
    due_date,
    return_date,
    borrowing_type,
    status,
    renewal_count
)
VALUES
    (
        'LN000001',
        'MEM00001',
        'BK000004',
        NOW() - INTERVAL '2 days',
        NOW() + INTERVAL '13 days',
        NULL,
        'Stack',
        'Active',
        0
    ),
    (
        'LN000002',
        'MEM00001',
        'BK000005',
        NOW() - INTERVAL '30 minutes',
        NOW() + INTERVAL '90 minutes',
        NULL,
        'Standard',
        'Active',
        0
    )
ON CONFLICT (loan_id) DO NOTHING;
