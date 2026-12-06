CREATE TABLE stripe_payment_holds (
  payment_intent text PRIMARY KEY, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE billing_periods ADD COLUMN payment_intent text;
CREATE INDEX billing_payment_intent ON billing_periods(payment_intent);
