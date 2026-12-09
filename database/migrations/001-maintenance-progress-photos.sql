-- Apply after database/schema.sql. Each timeline entry can keep one private photo.
CREATE TABLE IF NOT EXISTS report_progress_photos (
 event_id CHAR(36) PRIMARY KEY,
 image_data MEDIUMBLOB NOT NULL,
 FOREIGN KEY (event_id) REFERENCES status_history(id)
) ENGINE=InnoDB;
