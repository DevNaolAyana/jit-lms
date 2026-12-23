-- Migration 001: Add 'Expired' value to reservation_status ENUM for 24-hour hold expiry
ALTER TYPE reservation_status ADD VALUE IF NOT EXISTS 'Expired' AFTER 'Fulfilled';
