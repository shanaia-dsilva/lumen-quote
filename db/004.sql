CREATE TABLE operators (
  id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE operator_setup_tokens (
  operator_id uuid PRIMARY KEY REFERENCES operators ON DELETE CASCADE,
  digest text NOT NULL UNIQUE, expires_at timestamptz NOT NULL
);
CREATE TABLE operator_sessions (
  digest text PRIMARY KEY, operator_id uuid NOT NULL REFERENCES operators ON DELETE CASCADE,
  csrf text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE INDEX operator_sessions_by_operator ON operator_sessions(operator_id);
ALTER TABLE audit_log ADD COLUMN operator_id uuid REFERENCES operators;
