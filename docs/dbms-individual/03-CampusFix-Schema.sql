-- CampusFix schema only. MySQL 8.4+. Separate demonstration database.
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
