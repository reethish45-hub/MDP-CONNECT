CREATE TABLE IF NOT EXISTS programme_guides (
  programme_id text PRIMARY KEY REFERENCES programmes(id),
  payload text NOT NULL,
  version integer NOT NULL DEFAULT 1
);
