CREATE TABLE city_documents (kind TEXT PRIMARY KEY, payload TEXT NOT NULL, version INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE city_registrations (trip_id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY (trip_id, user_id));
