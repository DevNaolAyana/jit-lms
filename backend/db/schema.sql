-- =============================================================================
-- JIT Library Management System (JIT LMS) — PostgreSQL 16 Schema
-- Derived strictly from:
--   - SRS (SEng3051): Section 4.2.2 Table 4.2, Table 4.3, State Charts 1–3
--   - Architecture & Design (SEng3052/SEng3061): Sections 3.2–3.6
--
-- Core Tables (7): users, library_users, librarians, system_admins, books,
--                  loans, reservations
-- Supporting Tables (2): notifications (Observer persistence), system_configs
-- =============================================================================

-- -----------------------------------------------------------------------------
-- ENUM Types
-- -----------------------------------------------------------------------------

DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('student', 'staff', 'librarian', 'admin');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE access_level AS ENUM ('Full', 'Limited');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Per Design Section 3.5 & SRS State Chart 2 (Figure 4.10)
-- Includes 'Rejected' state (PendingActivation -> Rejected -> PendingActivation)
DO $$ BEGIN
    CREATE TYPE account_status AS ENUM (
        'PendingActivation',
        'Active',
        'Rejected',
        'Suspended',
        'Inactive'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Per Design Section 3.4.3 & SRS State Chart 1 (Figure 4.9)
DO $$ BEGIN
    CREATE TYPE book_status AS ENUM (
        'Available',
        'Borrowed',
        'Reserved',
        'UnderMaintenance'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Per Design Section 3.4.3–3.4.4 & Section 5.3.3 (Strategy Pattern)
DO $$ BEGIN
    CREATE TYPE borrowing_type AS ENUM ('Standard', 'Stack');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Per SRS State Chart 3 (Figure 4.11: Loan Transaction States)
-- Top-level: Created, Active, Renewed, Overdue, Lost, Returned, Closed
-- Nested within Overdue: GracePeriod, ExtendedOverdue (after 7 days)
DO $$ BEGIN
    CREATE TYPE loan_status AS ENUM (
        'Created',
        'Active',
        'Renewed',
        'Overdue',
        'GracePeriod',
        'ExtendedOverdue',
        'Returned',
        'Lost',
        'Closed'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Per Design Section 3.4.5, SRS Table 4.2 & hold-expiry workflow
DO $$ BEGIN
    CREATE TYPE reservation_status AS ENUM (
        'Pending',
        'Active',
        'Fulfilled',
        'Expired',
        'Cancelled'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Observer pattern notification types (Design Sections 5.3.4 & 5.3.6)
DO $$ BEGIN
    CREATE TYPE notification_type AS ENUM (
        'REGISTRATION_CONFIRMATION',
        'ACCOUNT_ACTIVATION',
        'ACCOUNT_REJECTION',
        'RESERVATION_AVAILABLE',
        'RESERVATION_EXPIRED',
        'OVERDUE_ALERT',
        'LOAN_RECEIPT',
        'SYSTEM'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- 1. USERS Table (Base authentication entity — Design Section 3.4.1)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id           VARCHAR(10)  PRIMARY KEY,
    username          VARCHAR(50)  NOT NULL UNIQUE,
    password          VARCHAR(255) NOT NULL, -- bcrypt hash (min cost factor 12)
    email             VARCHAR(100) NOT NULL UNIQUE
                      CHECK (email ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    registration_date DATE         NOT NULL DEFAULT CURRENT_DATE,
    role              user_role    NOT NULL,
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 2. LIBRARY_USERS Table (Students & Academic Staff — Design Section 3.4.2)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS library_users (
    member_id        VARCHAR(15)    PRIMARY KEY
                     CHECK (member_id ~ '^MEM[0-9]{5}$'),
    user_id          VARCHAR(10)    NOT NULL UNIQUE
                     REFERENCES users(user_id) ON DELETE CASCADE,
    full_name        VARCHAR(100)   NOT NULL,
    university_id    VARCHAR(20)    NOT NULL UNIQUE
                     CHECK (university_id ~ '^JU/[0-9]{4}/[0-9]{2}$'),
    phone_number     VARCHAR(15),
    account_status   account_status NOT NULL DEFAULT 'PendingActivation',
    rejection_reason TEXT,
    activated_at     TIMESTAMPTZ,
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 3. LIBRARIANS Table (Extends USERS — Design Section 3.3, SRS Table 4.2)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS librarians (
    staff_id        VARCHAR(10) PRIMARY KEY
                    CHECK (staff_id ~ '^LIB-[0-9]{4}$'),
    user_id         VARCHAR(10) NOT NULL UNIQUE
                    REFERENCES users(user_id) ON DELETE CASCADE,
    department      VARCHAR(50) NOT NULL,
    employment_date DATE        NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. SYSTEM_ADMINS Table (Extends USERS — Design Section 3.3, SRS Table 4.2)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_admins (
    admin_id     VARCHAR(10)  PRIMARY KEY
                 CHECK (admin_id ~ '^ADM-[0-9]{3}$'),
    user_id      VARCHAR(10)  NOT NULL UNIQUE
                 REFERENCES users(user_id) ON DELETE CASCADE,
    access_level access_level NOT NULL DEFAULT 'Full',
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 5. BOOKS Table (Unified physical catalog — Design Section 3.4.3)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS books (
    book_id          VARCHAR(15)    PRIMARY KEY
                     CHECK (book_id ~ '^BK[0-9]{6}$'),
    isbn             VARCHAR(13)    NOT NULL UNIQUE
                     CHECK (isbn ~ '^[0-9]{13}$'),
    title            VARCHAR(200)   NOT NULL,
    author           VARCHAR(100)   NOT NULL,
    subject          VARCHAR(100),
    publisher        VARCHAR(100),
    publication_year INTEGER        NOT NULL
                     CHECK (
                         publication_year >= 1800
                         AND publication_year <= EXTRACT(YEAR FROM CURRENT_DATE)::INTEGER
                     ),
    accession_number VARCHAR(20)    NOT NULL UNIQUE,
    location         VARCHAR(100),
    status           book_status    NOT NULL DEFAULT 'Available',
    borrowing_type   borrowing_type NOT NULL DEFAULT 'Stack',
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 6. LOANS Table (Borrow/return transactions — Design Section 3.4.4)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loans (
    loan_id        VARCHAR(15)    PRIMARY KEY
                   CHECK (loan_id ~ '^LN[0-9]{6}$'),
    member_id      VARCHAR(15)    NOT NULL
                   REFERENCES library_users(member_id) ON DELETE RESTRICT,
    book_id        VARCHAR(15)    NOT NULL
                   REFERENCES books(book_id) ON DELETE RESTRICT,
    borrow_date    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    due_date       TIMESTAMPTZ    NOT NULL,
    return_date    TIMESTAMPTZ,
    borrowing_type borrowing_type NOT NULL,
    status         loan_status    NOT NULL DEFAULT 'Active',
    renewal_count  INTEGER        NOT NULL DEFAULT 0
                   CHECK (renewal_count >= 0),
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_loans_due_after_borrow CHECK (due_date > borrow_date),
    CONSTRAINT chk_loans_return_after_borrow CHECK (
        return_date IS NULL OR return_date >= borrow_date
    )
);

-- -----------------------------------------------------------------------------
-- 7. RESERVATIONS Table (FIFO wait queue — Design Section 3.4.5)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservations (
    reservation_id   VARCHAR(15)        PRIMARY KEY
                     CHECK (reservation_id ~ '^RSV-[0-9]{5}$'),
    member_id        VARCHAR(15)        NOT NULL
                     REFERENCES library_users(member_id) ON DELETE RESTRICT,
    book_id          VARCHAR(15)        NOT NULL
                     REFERENCES books(book_id) ON DELETE RESTRICT,
    reservation_date TIMESTAMPTZ        NOT NULL DEFAULT NOW(),
    status           reservation_status NOT NULL DEFAULT 'Pending',
    queue_position   INTEGER            NOT NULL
                     CHECK (queue_position >= 1),
    hold_expires_at  TIMESTAMPTZ,
    notified_at      TIMESTAMPTZ,
    updated_at       TIMESTAMPTZ        NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 8. NOTIFICATIONS Table (Persisted Observer notifications)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    notification_id        SERIAL            PRIMARY KEY,
    user_id                VARCHAR(10)       REFERENCES users(user_id) ON DELETE SET NULL,
    member_id              VARCHAR(15)       REFERENCES library_users(member_id) ON DELETE SET NULL,
    recipient_email        VARCHAR(100)      NOT NULL,
    notification_type      notification_type NOT NULL,
    subject                VARCHAR(200)      NOT NULL,
    message                TEXT              NOT NULL,
    related_book_id        VARCHAR(15)       REFERENCES books(book_id) ON DELETE SET NULL,
    related_loan_id        VARCHAR(15)       REFERENCES loans(loan_id) ON DELETE SET NULL,
    related_reservation_id VARCHAR(15)       REFERENCES reservations(reservation_id) ON DELETE SET NULL,
    channel                VARCHAR(20)       NOT NULL DEFAULT 'EMAIL',
    is_read                BOOLEAN           NOT NULL DEFAULT FALSE,
    sent_at                TIMESTAMPTZ       NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 9. SYSTEM_CONFIGS Table (Dynamic library policy settings — UC-14)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_configs (
    config_key   VARCHAR(100) PRIMARY KEY,
    config_value VARCHAR(255) NOT NULL,
    description  TEXT,
    updated_by   VARCHAR(10)  REFERENCES users(user_id) ON DELETE SET NULL,
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- Indexes (All 5 indexes from Design Section 3.6)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_books_title
    ON books(title);

CREATE INDEX IF NOT EXISTS idx_books_author
    ON books(author);

CREATE INDEX IF NOT EXISTS idx_books_status
    ON books(status);

CREATE INDEX IF NOT EXISTS idx_loans_member_id
    ON loans(member_id);

CREATE INDEX IF NOT EXISTS idx_reservations_book_queue
    ON reservations(book_id, queue_position);
