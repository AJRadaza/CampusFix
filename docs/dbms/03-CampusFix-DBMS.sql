-- CampusFix DBMS submission. MySQL 8.4+; fictional assessment data only.
-- Dedicated demonstration database; never change this to a production database.
-- No DROP, TRUNCATE, actual account passwords, API keys or live token hashes.
-- Re-running preserves matching fixture IDs; verify first import in an empty database.
CREATE DATABASE IF NOT EXISTS campusfix_dbms_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE campusfix_dbms_demo;
SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET SESSION default_storage_engine = 'InnoDB';
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';


-- CampusFix / MySQL 8.4+ / utf8mb4 / InnoDB. Idempotent, non-destructive schema.
CREATE TABLE IF NOT EXISTS roles (
 id VARCHAR(24) PRIMARY KEY, label VARCHAR(60) NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS users (
 id CHAR(36) PRIMARY KEY,
 role_id VARCHAR(24) NOT NULL DEFAULT 'reporter',
 name VARCHAR(100) NOT NULL,
 email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT TRUE,
 consent_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (role_id) REFERENCES roles(id)
);
CREATE TABLE IF NOT EXISTS categories (
 id VARCHAR(24) PRIMARY KEY, name VARCHAR(60) NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS locations (
 id CHAR(36) PRIMARY KEY, building VARCHAR(100) NOT NULL,
 room VARCHAR(100) NOT NULL, UNIQUE KEY building_room(building,room)
);
CREATE TABLE IF NOT EXISTS equipment (
 id CHAR(36) PRIMARY KEY, asset_tag VARCHAR(50) NOT NULL UNIQUE,
 name VARCHAR(100) NOT NULL, category_id VARCHAR(24) NOT NULL,
 location_id CHAR(36) NOT NULL,
 condition_label ENUM('Operational','Needs attention','Out of service') NOT NULL DEFAULT 'Operational',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (category_id) REFERENCES categories(id),
 FOREIGN KEY (location_id) REFERENCES locations(id)
);
CREATE TABLE IF NOT EXISTS reports (
 id CHAR(36) PRIMARY KEY,
 reference VARCHAR(24) NOT NULL UNIQUE,
 reporter_id CHAR(36) NOT NULL,
 created_by CHAR(36) NOT NULL,
 category_id VARCHAR(24) NOT NULL,
 location_id CHAR(36) NOT NULL,
 equipment_id CHAR(36) NULL,
 title VARCHAR(150) NOT NULL,
 description TEXT NOT NULL,
 priority ENUM('Low','Normal','High') NOT NULL DEFAULT 'Normal',
 status ENUM('Submitted','Under Review','Needs Information','Assigned','In Progress','Resolved','Closed','Rejected','Cancelled') NOT NULL DEFAULT 'Submitted',
 assignee_id CHAR(36) NULL,
 assisted BOOLEAN NOT NULL DEFAULT FALSE,
 version INT NOT NULL DEFAULT 1,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (reporter_id) REFERENCES users(id),
 FOREIGN KEY (created_by) REFERENCES users(id),
 FOREIGN KEY (assignee_id) REFERENCES users(id),
 FOREIGN KEY (category_id) REFERENCES categories(id),
 FOREIGN KEY (location_id) REFERENCES locations(id),
 FOREIGN KEY (equipment_id) REFERENCES equipment(id),
 INDEX report_queue(status,priority,created_at),
 INDEX reporter_queue(reporter_id,created_at), INDEX assignment_queue(assignee_id,status)
);
CREATE TABLE IF NOT EXISTS status_history (
 event_order BIGINT NOT NULL AUTO_INCREMENT UNIQUE,
 id CHAR(36) PRIMARY KEY, report_id CHAR(36) NOT NULL,
 actor_id CHAR(36) NOT NULL, from_status VARCHAR(32) NULL,
 to_status VARCHAR(32) NOT NULL, note TEXT NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (report_id) REFERENCES reports(id), FOREIGN KEY (actor_id) REFERENCES users(id),
 INDEX report_timeline(report_id,created_at)
);
CREATE TABLE IF NOT EXISTS notifications (
 id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, report_id CHAR(36) NULL,
 message VARCHAR(255) NOT NULL, read_at TIMESTAMP NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (report_id) REFERENCES reports(id),
 INDEX user_notifications(user_id,created_at)
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id CHAR(36) PRIMARY KEY, actor_id CHAR(36) NULL,
 action VARCHAR(60) NOT NULL, entity_type VARCHAR(30) NOT NULL,
 entity_id VARCHAR(60) NULL, details JSON NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (actor_id) REFERENCES users(id), INDEX audit_time(created_at)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL,
 expires_at DATETIME NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id), INDEX session_expiry(expires_at)
);
CREATE TABLE IF NOT EXISTS password_resets (
 token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL,
 expires_at DATETIME NOT NULL, used_at DATETIME NULL,
 FOREIGN KEY (user_id) REFERENCES users(id), INDEX reset_expiry(expires_at)
);
CREATE TABLE IF NOT EXISTS report_photos (
 report_id CHAR(36) PRIMARY KEY, image_data MEDIUMBLOB NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (report_id) REFERENCES reports(id)
);


START TRANSACTION;

-- Apply after schema.sql as the migration account. Fictional demonstration campus locations.
INSERT IGNORE INTO roles (id,label) VALUES
 ('reporter','Reporter'),('coordinator','Coordinator'),('maintenance','Maintenance');
INSERT IGNORE INTO categories (id,name) VALUES
 ('electrical','Electrical'),('mechanical','Mechanical'),('ict','ICT'),('civil-sanitary','Civil and Sanitary');
INSERT IGNORE INTO locations (id,building,room) VALUES
 ('a1565c4f-d8c1-40f5-b69f-011000000001','Science Building','Room 201'),
 ('a1565c4f-d8c1-40f5-b69f-011000000002','ICT Building','Computer Laboratory 3'),
 ('a1565c4f-d8c1-40f5-b69f-011000000003','Main Building','Ground floor'),
 ('a1565c4f-d8c1-40f5-b69f-011000000004','Library','Reading area'),
 ('a1565c4f-d8c1-40f5-b69f-011000000005','Engineering Building','Workshop');

-- Inactive fictional accounts; random bcrypt preimage was discarded.

INSERT IGNORE INTO users (id,role_id,name,email,password_hash,active,consent_at,created_at) VALUES
 ('a0773aac-2dc6-5ec5-aeb7-8915aa837969','reporter','Alex Rivera','dbms.reporter@campusfix.test','$2b$12$IatX0Xx0JcQQMamQsQx48.4K1r/P47o/I4uEk8KAsluMzz3laKTrS',FALSE,'2026-12-01 07:00:00','2026-12-01 07:00:00'),
 ('455f4528-6437-5db6-ac15-095ca1152895','coordinator','Jamie Cruz','dbms.coordinator@campusfix.test','$2b$12$IatX0Xx0JcQQMamQsQx48.4K1r/P47o/I4uEk8KAsluMzz3laKTrS',FALSE,'2026-12-01 07:00:00','2026-12-01 07:00:00'),
 ('9f3e8350-c662-5fe7-87db-eab763be0fa4','maintenance','Morgan Santos','dbms.maintenance@campusfix.test','$2b$12$IatX0Xx0JcQQMamQsQx48.4K1r/P47o/I4uEk8KAsluMzz3laKTrS',FALSE,'2026-12-01 07:00:00','2026-12-01 07:00:00');

INSERT IGNORE INTO equipment (id,asset_tag,name,category_id,location_id,condition_label,created_at) VALUES
 ('6ad156a4-694b-5045-810f-3505b49cf896','DBMS-ASSET-001','Fictional leaking faucet','civil-sanitary','a1565c4f-d8c1-40f5-b69f-011000000003','Needs attention','2026-12-01 07:00:00'),
 ('4e865b9c-3470-5032-93e9-76fa298d977c','DBMS-ASSET-002','Fictional hallway light','electrical','a1565c4f-d8c1-40f5-b69f-011000000001','Needs attention','2026-12-01 07:00:00'),
 ('440be878-db9a-5f9c-9b3a-69512a15b4b7','DBMS-ASSET-003','Fictional cooling unit','mechanical','a1565c4f-d8c1-40f5-b69f-011000000005','Needs attention','2026-12-01 07:00:00'),
 ('cdc71cf5-7d3b-51f3-b7dd-c79d464fc595','DBMS-ASSET-004','Fictional laboratory desktop','ict','a1565c4f-d8c1-40f5-b69f-011000000002','Needs attention','2026-12-01 07:00:00'),
 ('b7f88852-1f6e-5dff-b575-b32f0b969677','DBMS-ASSET-005','Fictional ceiling fan','mechanical','a1565c4f-d8c1-40f5-b69f-011000000005','Needs attention','2026-12-01 07:00:00'),
 ('95be2dd3-abde-5c48-87be-d25e200f6e36','DBMS-ASSET-006','Fictional reading-area outlet','electrical','a1565c4f-d8c1-40f5-b69f-011000000004','Operational','2026-12-01 07:00:00');

INSERT IGNORE INTO reports (id,reference,reporter_id,created_by,category_id,location_id,equipment_id,title,description,priority,status,assignee_id,assisted,version,created_at,updated_at) VALUES
 ('17c8cec2-aefb-5ecd-a679-09efd1a1797d','CF-DBMS-001','a0773aac-2dc6-5ec5-aeb7-8915aa837969','455f4528-6437-5db6-ac15-095ca1152895','civil-sanitary','a1565c4f-d8c1-40f5-b69f-011000000003',NULL,'Fictional leaking faucet','Fictional SQL fixture for assessment; not a real campus incident.','High','Submitted',NULL,TRUE,1,'2026-12-01 08:00:00','2026-12-01 08:00:00'),
 ('0433b2a3-3097-5917-bc74-2270a6ca7a21','CF-DBMS-002','a0773aac-2dc6-5ec5-aeb7-8915aa837969','a0773aac-2dc6-5ec5-aeb7-8915aa837969','electrical','a1565c4f-d8c1-40f5-b69f-011000000001','4e865b9c-3470-5032-93e9-76fa298d977c','Fictional hallway light','Fictional SQL fixture for assessment; not a real campus incident.','Normal','Under Review',NULL,FALSE,2,'2026-12-01 09:00:00','2026-12-01 09:04:00'),
 ('0f31fd31-093c-5dcc-a713-5bb524aa5e16','CF-DBMS-003','a0773aac-2dc6-5ec5-aeb7-8915aa837969','a0773aac-2dc6-5ec5-aeb7-8915aa837969','mechanical','a1565c4f-d8c1-40f5-b69f-011000000005','440be878-db9a-5f9c-9b3a-69512a15b4b7','Fictional cooling unit','Fictional SQL fixture for assessment; not a real campus incident.','Normal','Assigned','9f3e8350-c662-5fe7-87db-eab763be0fa4',FALSE,3,'2026-12-01 10:00:00','2026-12-01 10:08:00'),
 ('82b694a0-9b10-568d-bd90-0b840de50022','CF-DBMS-004','a0773aac-2dc6-5ec5-aeb7-8915aa837969','a0773aac-2dc6-5ec5-aeb7-8915aa837969','ict','a1565c4f-d8c1-40f5-b69f-011000000002','cdc71cf5-7d3b-51f3-b7dd-c79d464fc595','Fictional laboratory desktop','Fictional SQL fixture for assessment; not a real campus incident.','High','In Progress','9f3e8350-c662-5fe7-87db-eab763be0fa4',FALSE,4,'2026-12-01 11:00:00','2026-12-01 11:12:00'),
 ('f801b1b6-5a75-530c-94db-1fedab95ac43','CF-DBMS-005','a0773aac-2dc6-5ec5-aeb7-8915aa837969','a0773aac-2dc6-5ec5-aeb7-8915aa837969','mechanical','a1565c4f-d8c1-40f5-b69f-011000000005','b7f88852-1f6e-5dff-b575-b32f0b969677','Fictional ceiling fan','Fictional SQL fixture for assessment; not a real campus incident.','Low','Resolved','9f3e8350-c662-5fe7-87db-eab763be0fa4',FALSE,5,'2026-12-01 12:00:00','2026-12-01 12:16:00'),
 ('6bce701e-e8ca-536a-a13d-594af08cb7bc','CF-DBMS-006','a0773aac-2dc6-5ec5-aeb7-8915aa837969','a0773aac-2dc6-5ec5-aeb7-8915aa837969','electrical','a1565c4f-d8c1-40f5-b69f-011000000004','95be2dd3-abde-5c48-87be-d25e200f6e36','Fictional reading-area outlet','Fictional SQL fixture for assessment; not a real campus incident.','Normal','Closed','9f3e8350-c662-5fe7-87db-eab763be0fa4',FALSE,6,'2026-12-01 13:00:00','2026-12-01 13:20:00');

INSERT IGNORE INTO status_history (id,report_id,actor_id,from_status,to_status,note,created_at) VALUES
 ('d29f294b-2cf3-5908-bb03-91a54e56b03c','17c8cec2-aefb-5ecd-a679-09efd1a1797d','455f4528-6437-5db6-ac15-095ca1152895',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 08:00:00'),
 ('f9e0bd40-8fb6-515f-b7c2-6312939f8529','0433b2a3-3097-5917-bc74-2270a6ca7a21','a0773aac-2dc6-5ec5-aeb7-8915aa837969',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 09:00:00'),
 ('b87c5b6d-05cd-5d10-ab59-ecf5c858e7c4','0433b2a3-3097-5917-bc74-2270a6ca7a21','455f4528-6437-5db6-ac15-095ca1152895','Submitted','Under Review','Fictional assessment timeline event.','2026-12-01 09:04:00'),
 ('cfb9f2ba-b40c-5b6e-9123-a275e6ed4e29','0f31fd31-093c-5dcc-a713-5bb524aa5e16','a0773aac-2dc6-5ec5-aeb7-8915aa837969',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 10:00:00'),
 ('a9b32b81-c73d-5e3e-bfd6-87b301b0cf66','0f31fd31-093c-5dcc-a713-5bb524aa5e16','455f4528-6437-5db6-ac15-095ca1152895','Submitted','Under Review','Fictional assessment timeline event.','2026-12-01 10:04:00'),
 ('53da0f65-e97f-551f-81bd-5a933b4e409e','0f31fd31-093c-5dcc-a713-5bb524aa5e16','455f4528-6437-5db6-ac15-095ca1152895','Under Review','Assigned','Fictional assessment timeline event.','2026-12-01 10:08:00'),
 ('ec51640f-92f0-5b93-88e2-10774afd8911','82b694a0-9b10-568d-bd90-0b840de50022','a0773aac-2dc6-5ec5-aeb7-8915aa837969',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 11:00:00'),
 ('c91162ab-635a-5500-ab24-2ee8c1f1a222','82b694a0-9b10-568d-bd90-0b840de50022','455f4528-6437-5db6-ac15-095ca1152895','Submitted','Under Review','Fictional assessment timeline event.','2026-12-01 11:04:00'),
 ('f4001380-b4be-5d6a-99fd-d441554b4fa6','82b694a0-9b10-568d-bd90-0b840de50022','455f4528-6437-5db6-ac15-095ca1152895','Under Review','Assigned','Fictional assessment timeline event.','2026-12-01 11:08:00'),
 ('fd732220-dfec-52b3-b754-31391692839a','82b694a0-9b10-568d-bd90-0b840de50022','9f3e8350-c662-5fe7-87db-eab763be0fa4','Assigned','In Progress','Fictional assessment timeline event.','2026-12-01 11:12:00'),
 ('c6c4978a-f55b-5783-9b75-fb895fe3d681','f801b1b6-5a75-530c-94db-1fedab95ac43','a0773aac-2dc6-5ec5-aeb7-8915aa837969',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 12:00:00'),
 ('6fc1c77a-4842-567e-8b56-36ec18daf2ed','f801b1b6-5a75-530c-94db-1fedab95ac43','455f4528-6437-5db6-ac15-095ca1152895','Submitted','Under Review','Fictional assessment timeline event.','2026-12-01 12:04:00'),
 ('02b478ec-d09b-5120-83db-6eccdc493003','f801b1b6-5a75-530c-94db-1fedab95ac43','455f4528-6437-5db6-ac15-095ca1152895','Under Review','Assigned','Fictional assessment timeline event.','2026-12-01 12:08:00'),
 ('77826ea5-790d-5e74-be97-c6fdab2bdc44','f801b1b6-5a75-530c-94db-1fedab95ac43','9f3e8350-c662-5fe7-87db-eab763be0fa4','Assigned','In Progress','Fictional assessment timeline event.','2026-12-01 12:12:00'),
 ('544519d3-70c3-5faa-a572-06d7b86c8eb7','f801b1b6-5a75-530c-94db-1fedab95ac43','9f3e8350-c662-5fe7-87db-eab763be0fa4','In Progress','Resolved','Fictional assessment timeline event.','2026-12-01 12:16:00'),
 ('28620f94-c2c6-5455-a8fb-19dfa16778f8','6bce701e-e8ca-536a-a13d-594af08cb7bc','a0773aac-2dc6-5ec5-aeb7-8915aa837969',NULL,'Submitted','Fictional assessment timeline event.','2026-12-01 13:00:00'),
 ('23b9dd29-cf16-5d26-8cc2-3065445a8743','6bce701e-e8ca-536a-a13d-594af08cb7bc','455f4528-6437-5db6-ac15-095ca1152895','Submitted','Under Review','Fictional assessment timeline event.','2026-12-01 13:04:00'),
 ('fbd362c8-68ae-50ae-b508-31d27e51ace5','6bce701e-e8ca-536a-a13d-594af08cb7bc','455f4528-6437-5db6-ac15-095ca1152895','Under Review','Assigned','Fictional assessment timeline event.','2026-12-01 13:08:00'),
 ('fa3aac29-4c5a-50c7-aae5-a2c14509998a','6bce701e-e8ca-536a-a13d-594af08cb7bc','9f3e8350-c662-5fe7-87db-eab763be0fa4','Assigned','In Progress','Fictional assessment timeline event.','2026-12-01 13:12:00'),
 ('328c9bdb-5a58-53b6-ac84-84cd9c0d4d8f','6bce701e-e8ca-536a-a13d-594af08cb7bc','9f3e8350-c662-5fe7-87db-eab763be0fa4','In Progress','Resolved','Fictional assessment timeline event.','2026-12-01 13:16:00'),
 ('eeb362fe-0fdb-57f4-87f0-7d7f11bec0cb','6bce701e-e8ca-536a-a13d-594af08cb7bc','455f4528-6437-5db6-ac15-095ca1152895','Resolved','Closed','Fictional assessment timeline event.','2026-12-01 13:20:00');

INSERT IGNORE INTO notifications (id,user_id,report_id,message,read_at,created_at) VALUES
 ('08e637c4-a113-5e37-878a-73615b054fd2','a0773aac-2dc6-5ec5-aeb7-8915aa837969','17c8cec2-aefb-5ecd-a679-09efd1a1797d','CF-DBMS-001: fictional example is Submitted.',NULL,'2026-12-01 08:00:00'),
 ('f586aa0e-7ff8-5cab-9ec9-aefe622581d0','a0773aac-2dc6-5ec5-aeb7-8915aa837969','0433b2a3-3097-5917-bc74-2270a6ca7a21','CF-DBMS-002: fictional example is Under Review.',NULL,'2026-12-01 09:04:00'),
 ('ecc7765d-f898-536f-9da7-7b16b4ff0620','a0773aac-2dc6-5ec5-aeb7-8915aa837969','0f31fd31-093c-5dcc-a713-5bb524aa5e16','CF-DBMS-003: fictional example is Assigned.',NULL,'2026-12-01 10:08:00'),
 ('a73de5aa-1594-5297-8794-06684777edd9','a0773aac-2dc6-5ec5-aeb7-8915aa837969','82b694a0-9b10-568d-bd90-0b840de50022','CF-DBMS-004: fictional example is In Progress.',NULL,'2026-12-01 11:12:00'),
 ('acab1e27-b1c1-5fec-84a1-477fcccb24ab','a0773aac-2dc6-5ec5-aeb7-8915aa837969','f801b1b6-5a75-530c-94db-1fedab95ac43','CF-DBMS-005: fictional example is Resolved.',NULL,'2026-12-01 12:16:00'),
 ('3f1b3a21-0ad0-5506-b651-dd5ed60416ad','a0773aac-2dc6-5ec5-aeb7-8915aa837969','6bce701e-e8ca-536a-a13d-594af08cb7bc','CF-DBMS-006: fictional example is Closed.',NULL,'2026-12-01 13:20:00');

INSERT IGNORE INTO audit_logs (id,actor_id,action,entity_type,entity_id,details,created_at) VALUES
 ('f79a7aa3-8569-5ffc-a545-81ccb1a0ff0f','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','17c8cec2-aefb-5ecd-a679-09efd1a1797d','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 08:00:00'),
 ('d36ee557-c184-5f2e-b928-ad9a65f0fec7','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','0433b2a3-3097-5917-bc74-2270a6ca7a21','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 09:04:00'),
 ('0894625e-0e3b-502c-abd7-84e572e93f6f','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','0f31fd31-093c-5dcc-a713-5bb524aa5e16','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 10:08:00'),
 ('46f9aa28-d1c9-5b1b-9fc2-8ad6dd6015fa','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','82b694a0-9b10-568d-bd90-0b840de50022','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 11:12:00'),
 ('096f2a19-deaf-55fc-9c1f-a7d2716d9f7b','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','f801b1b6-5a75-530c-94db-1fedab95ac43','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 12:16:00'),
 ('62284668-0c20-53ac-9987-c015c1df1397','455f4528-6437-5db6-ac15-095ca1152895','demo.fixture_loaded','report','6bce701e-e8ca-536a-a13d-594af08cb7bc','{"fictional": true, "source": "DBMS submission SQL"}','2026-12-01 13:20:00');

-- Expired fixtures exercise these tables without creating usable sessions or reset links.

INSERT IGNORE INTO sessions (token_hash,user_id,expires_at,created_at) VALUES
 ('6c0ced3e72fcda1f8f8bb4699adbca69645f3fcaca6065a2e1c13d154602ddb0','a0773aac-2dc6-5ec5-aeb7-8915aa837969','2026-01-02 00:00:00','2026-01-01 00:00:00');

INSERT IGNORE INTO password_resets (token_hash,user_id,expires_at,used_at) VALUES
 ('c1ee1ab7f8f72f490ad1faca0c1a35a19a34f93a1235242d092aead0624c9379','a0773aac-2dc6-5ec5-aeb7-8915aa837969','2026-01-02 00:00:00','2026-01-01 00:10:00');

-- One neutral 1-pixel JPEG fixture, not photographic evidence of an incident.

INSERT IGNORE INTO report_photos (report_id,image_data,created_at) VALUES
 ('17c8cec2-aefb-5ecd-a679-09efd1a1797d',0xffd8ffe000104a46494600010100000100010000ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432ffdb0043010909090c0b0c180d0d1832211c213232323232323232323232323232323232323232323232323232323232323232323232323232323232323232323232323232ffc00011080001000103012200021101031101ffc4001f0000010501010101010100000000000000000102030405060708090a0bffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9faffc4001f0100030101010101010101010000000000000102030405060708090a0bffc400b51100020102040403040705040400010277000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9faffda000c03010002110311003f00f5da28a2803fffd9,'2026-12-01 08:00:00');

COMMIT;

-- Run 05-Verification-queries.sql to inspect the model without authentication hashes.
