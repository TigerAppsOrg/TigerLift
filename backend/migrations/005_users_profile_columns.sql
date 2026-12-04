-- 004 used CREATE TABLE IF NOT EXISTS, which left the original Users table
-- in place on databases created before December 2024. That table stores
-- name and email and has no profile columns, so /api/profile fails. Replace
-- only that legacy table. A table that already has display_name is unchanged.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name = 'name'
    ) AND NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'users'
          AND column_name = 'display_name'
    ) THEN
        DROP TABLE users CASCADE;
    END IF;

    CREATE TABLE IF NOT EXISTS users (
        netid VARCHAR(20) PRIMARY KEY,
        display_name VARCHAR(100),
        email VARCHAR(100),
        phone_number VARCHAR(20),
        class_year SMALLINT CHECK (class_year BETWEEN 1900 AND 2200),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
END $$;
