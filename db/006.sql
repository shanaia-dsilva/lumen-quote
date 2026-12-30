CREATE TABLE workshop_drawings (
  workshop_id uuid NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  filename text NOT NULL CHECK (length(filename) BETWEEN 1 AND 240),
  contents bytea NOT NULL CHECK (octet_length(contents) BETWEEN 1 AND 8388608),
  PRIMARY KEY (workshop_id, id)
);

ALTER TABLE workshop_drawings ENABLE ROW LEVEL SECURITY;
ALTER TABLE workshop_drawings FORCE ROW LEVEL SECURITY;
CREATE POLICY workshop_drawings_scope ON workshop_drawings
  USING (workshop_id = nullif(current_setting('lumen.workshop_id', true), '')::uuid);
