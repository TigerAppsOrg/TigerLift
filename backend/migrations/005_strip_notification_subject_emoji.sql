-- Remove the car emoji from existing in-app alert subjects. New subjects are
-- already written without it; this cleans older rows so Alerts matches the UI.
UPDATE Notifications
SET subject = regexp_replace(subject, E'^🚗[[:space:]]*', '')
WHERE subject ~ E'^🚗';
