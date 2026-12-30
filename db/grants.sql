-- Run as the migration role after creating the restricted lumen_app login.
GRANT USAGE ON SCHEMA public TO lumen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON accounts, account_tokens, sessions,
  workshops, terms_acceptances, workshop_settings, workshop_records, billing_customers,
  subscriptions, billing_periods, billing_events TO lumen_app;
GRANT INSERT ON audit_log TO lumen_app;
GRANT USAGE ON SEQUENCE audit_log_id_seq TO lumen_app;
GRANT SELECT, INSERT ON stripe_payment_holds TO lumen_app;
GRANT SELECT, INSERT ON workshop_drawings TO lumen_app;
