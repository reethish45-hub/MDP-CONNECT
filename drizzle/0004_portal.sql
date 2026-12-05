CREATE TABLE portal_users (id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('office','guest')), password TEXT NOT NULL, scope TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES portal_users(id), expiry INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE schedule (id TEXT PRIMARY KEY, scope TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, day TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, place TEXT NOT NULL, notes TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX schedule_scope_day ON schedule(scope, day, starts);
--> statement-breakpoint
CREATE TABLE announcements (id TEXT PRIMARY KEY, scope TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, message TEXT NOT NULL, created TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE announcement_reads (announcement_id TEXT NOT NULL REFERENCES announcements(id), user_id TEXT NOT NULL REFERENCES portal_users(id), PRIMARY KEY(announcement_id, user_id));
--> statement-breakpoint
CREATE TABLE tickets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES portal_users(id), scope TEXT NOT NULL, subject TEXT NOT NULL, category TEXT NOT NULL, status TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, guest_read INTEGER NOT NULL DEFAULT 1);
--> statement-breakpoint
CREATE INDEX tickets_scope_user ON tickets(scope, user_id);
--> statement-breakpoint
CREATE TABLE messages (id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL REFERENCES tickets(id), author_id TEXT NOT NULL REFERENCES portal_users(id), body TEXT NOT NULL, created TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX messages_ticket ON messages(ticket_id, created);
--> statement-breakpoint
CREATE TABLE demo_workspaces (scope TEXT PRIMARY KEY, created TEXT NOT NULL);