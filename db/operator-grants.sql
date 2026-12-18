-- Run as the migration role after creating the separate lumen_operator login.
GRANT USAGE ON SCHEMA public TO lumen_operator;
GRANT SELECT ON operators TO lumen_operator;
GRANT UPDATE (password_hash) ON operators TO lumen_operator;
GRANT SELECT, DELETE ON operator_setup_tokens TO lumen_operator;
GRANT SELECT, INSERT, DELETE ON operator_sessions TO lumen_operator;
GRANT SELECT (id,email,verified_at) ON accounts TO lumen_operator;
GRANT SELECT ON workshops, billing_customers, subscriptions, billing_periods, audit_log TO lumen_operator;
GRANT SELECT (event_id,event_type,received_at,attempts,next_attempt_at,last_error,processed_at) ON billing_events TO lumen_operator;
GRANT UPDATE (approved_at, suspended_at) ON workshops TO lumen_operator;
GRANT INSERT ON billing_periods, audit_log TO lumen_operator;
GRANT UPDATE (revoked_at) ON billing_periods TO lumen_operator;
GRANT USAGE ON SEQUENCE audit_log_id_seq TO lumen_operator;
