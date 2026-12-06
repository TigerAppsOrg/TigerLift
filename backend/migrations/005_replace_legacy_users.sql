-- Databases created before December 2024 still have the original Users table
-- (id, netid, name, email), which the app stopped using back then. Because of
-- it, 004_users.sql's CREATE TABLE IF NOT EXISTS did nothing there and the
-- profile columns were never created.
--
-- If Users is that old table, rename it (and its indexes) to LegacyUsers so no
-- data is lost, then create the profile table. Databases that already have the
-- profile table are left alone.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = 'users'
          AND column_name = 'display_name'
    ) THEN
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = current_schema() AND table_name = 'users'
        ) THEN
            ALTER TABLE Users RENAME TO LegacyUsers;
            -- index names must be unique, and the new table's primary key
            -- would also be called users_pkey
            ALTER INDEX IF EXISTS users_pkey RENAME TO legacyusers_pkey;
            ALTER INDEX IF EXISTS users_netid_key RENAME TO legacyusers_netid_key;
            ALTER INDEX IF EXISTS users_email_key RENAME TO legacyusers_email_key;
        END IF;

        CREATE TABLE Users (
            netid VARCHAR(20) PRIMARY KEY,
            display_name VARCHAR(100),
            email VARCHAR(100),
            phone_number VARCHAR(20),
            class_year SMALLINT CHECK (class_year BETWEEN 1900 AND 2200),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    END IF;
END
$$;
