-- Optional demonstration grants. An administrator must first create
-- 'campusfix_dbms_app'@'localhost' with a privately chosen random password.
-- This file does not create an account or contain a password.
-- Template: run as database administrator after schema.sql.
-- Create 'campusfix_dbms_app'@'localhost' with a generated password in a private session first.
-- Cloud installations must substitute a restricted host/network matching their provider.
GRANT SELECT ON campusfix_dbms_demo.roles TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT ON campusfix_dbms_demo.categories TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT ON campusfix_dbms_demo.locations TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix_dbms_demo.users TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix_dbms_demo.reports TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix_dbms_demo.equipment TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix_dbms_demo.report_photos TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE ON campusfix_dbms_demo.notifications TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT ON campusfix_dbms_demo.status_history TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT ON campusfix_dbms_demo.audit_logs TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, DELETE ON campusfix_dbms_demo.sessions TO 'campusfix_dbms_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON campusfix_dbms_demo.password_resets TO 'campusfix_dbms_app'@'localhost';
-- No schema privileges; no UPDATE or DELETE on history/audit records.
