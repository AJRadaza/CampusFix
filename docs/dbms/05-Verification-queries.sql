-- Run after importing 03-CampusFix-DBMS.sql; read-only inspection queries.
USE campusfix_dbms_demo;
SELECT VERSION() AS mysql_version, DATABASE() AS selected_database;
SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES
 WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME;
SELECT COUNT(*) AS columns_expected_70 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE();
SELECT COUNT(*) AS foreign_keys_expected_17 FROM information_schema.KEY_COLUMN_USAGE
 WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL;
SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
 FROM information_schema.KEY_COLUMN_USAGE
 WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME,COLUMN_NAME;
SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS
 WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,CONSTRAINT_TYPE;
SELECT r.reference,r.title,c.name AS category,l.building,l.room,r.status,r.version
 FROM reports r JOIN categories c ON c.id=r.category_id JOIN locations l ON l.id=r.location_id
 ORDER BY r.reference;
SELECT r.reference,h.event_order,h.from_status,h.to_status,h.created_at
 FROM reports r JOIN status_history h ON h.report_id=r.id ORDER BY r.reference,h.event_order;
SELECT r.reference,r.status AS current_status,h.to_status AS last_history_status
 FROM reports r JOIN status_history h ON h.event_order=(
  SELECT MAX(h2.event_order) FROM status_history h2 WHERE h2.report_id=r.id);
SELECT r.reference,OCTET_LENGTH(p.image_data) AS sample_photo_bytes
 FROM report_photos p JOIN reports r ON r.id=p.report_id;
-- Deliberately do not SELECT password_hash, token_hash or full image data.
