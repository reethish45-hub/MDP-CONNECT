ALTER TABLE feedback_entries ADD COLUMN rating_scale INTEGER NOT NULL DEFAULT 5 CHECK (rating_scale IN (5,10));
