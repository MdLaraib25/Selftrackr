-- Migration 004: Support Firebase Authentication
-- Adds firebase_uid to users table and makes password_hash nullable (as Firebase manages passwords)

ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid TEXT;

-- Unique index to prevent duplicate accounts for the same Firebase identity
CREATE UNIQUE INDEX IF NOT EXISTS users_firebase_uid_unique
  ON users (firebase_uid)
  WHERE firebase_uid IS NOT NULL;

-- Make password_hash nullable for users authenticating via Firebase or OAuth (Google)
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
