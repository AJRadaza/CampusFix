-- Template: run as database administrator after schema.sql.
-- Create 'campusfix_app'@'localhost' with a generated password in a private session first.
-- Cloud installations must substitute a restricted host/network matching their provider.
GRANT SELECT ON campusfix.roles TO 'campusfix_app'@'localhost';
GRANT SELECT ON campusfix.categories TO 'campusfix_app'@'localhost';
GRANT SELECT ON campusfix.locations TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix.users TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix.reports TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix.equipment TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix.report_photos TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix.notifications TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT ON campusfix.status_history TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT ON campusfix.audit_logs TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, DELETE ON campusfix.sessions TO 'campusfix_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON campusfix.password_resets TO 'campusfix_app'@'localhost';
-- No schema privileges; no UPDATE or DELETE on history/audit records.
