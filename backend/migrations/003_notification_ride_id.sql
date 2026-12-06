-- Link in-app alerts to a rideshare for deep-linking and Accept/Deny.
ALTER TABLE Notifications ADD COLUMN IF NOT EXISTS ride_id INTEGER
    REFERENCES Rides(id) ON DELETE SET NULL;
