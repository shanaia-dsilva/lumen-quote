CREATE TABLE accounts (
  id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL,
  verified_at timestamptz, operator boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE account_tokens (
  digest text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify','reset')), expires_at timestamptz NOT NULL
);
CREATE TABLE sessions (
  digest text PRIMARY KEY, account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  csrf text NOT NULL, expires_at timestamptz NOT NULL
);
CREATE TABLE workshops (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL UNIQUE REFERENCES accounts,
  name text NOT NULL, approved_at timestamptz, suspended_at timestamptz,
  revision bigint NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE terms_acceptances (
  account_id uuid REFERENCES accounts, version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (account_id, version)
);
CREATE TABLE workshop_settings (
  workshop_id uuid PRIMARY KEY REFERENCES workshops,
  settings jsonb NOT NULL, categories jsonb, draft jsonb, view text NOT NULL
);
CREATE TABLE workshop_records (
  workshop_id uuid REFERENCES workshops, kind text NOT NULL,
  record_id text NOT NULL, position integer NOT NULL, document_number text,
  payload jsonb NOT NULL,
  PRIMARY KEY (workshop_id, kind, record_id),
  CHECK (kind IN ('customers','mats','quotes','jobs','invoices','tasks'))
);
CREATE INDEX workshop_records_order ON workshop_records (workshop_id, kind, position);
CREATE UNIQUE INDEX workshop_document_numbers ON workshop_records (workshop_id, kind, document_number)
  WHERE document_number IS NOT NULL;
CREATE TABLE billing_customers (
  workshop_id uuid PRIMARY KEY REFERENCES workshops,
  stripe_customer text UNIQUE, checkout_id text, checkout_intent uuid, checkout_started_at timestamptz
);
CREATE TABLE subscriptions (
  provider_id text PRIMARY KEY, workshop_id uuid NOT NULL REFERENCES workshops,
  status text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_workshop ON subscriptions(workshop_id);
CREATE TABLE billing_periods (
  source text NOT NULL CHECK (source IN ('stripe','manual')), reference text NOT NULL,
  workshop_id uuid NOT NULL REFERENCES workshops, subscription_id text REFERENCES subscriptions,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor >= 0), currency text NOT NULL,
  revoked_at timestamptz, PRIMARY KEY (source, reference), CHECK (ends_at > starts_at)
);
CREATE INDEX billing_periods_workshop ON billing_periods (workshop_id, ends_at);
CREATE TABLE billing_events (
  event_id text PRIMARY KEY, event_type text NOT NULL, body jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(), last_error text
);
CREATE INDEX billing_events_pending ON billing_events(next_attempt_at) WHERE processed_at IS NULL;
CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, workshop_id uuid REFERENCES workshops,
  actor_id uuid REFERENCES accounts, action text NOT NULL, details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- The app sets workshop context only after verifying the session and ownership.
ALTER TABLE workshop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE workshop_settings FORCE ROW LEVEL SECURITY;
ALTER TABLE workshop_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE workshop_records FORCE ROW LEVEL SECURITY;
CREATE POLICY workshop_settings_scope ON workshop_settings
  USING (workshop_id = nullif(current_setting('lumen.workshop_id', true), '')::uuid);
CREATE POLICY workshop_records_scope ON workshop_records
  USING (workshop_id = nullif(current_setting('lumen.workshop_id', true), '')::uuid);
