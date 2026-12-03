-- One row per student. Name and email are refreshed from CAS on each login;
-- phone number and class year are entered by the student on their profile
-- (CAS always reports the class year as "Student").

CREATE TABLE IF NOT EXISTS Users (
    netid VARCHAR(20) PRIMARY KEY,
    display_name VARCHAR(100),
    email VARCHAR(100),
    phone_number VARCHAR(20),
    class_year SMALLINT CHECK (class_year BETWEEN 1900 AND 2200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
