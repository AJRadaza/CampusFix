-- Apply after database/schema.sql. One private image per account.
CREATE TABLE IF NOT EXISTS user_avatars (
 user_id CHAR(36) PRIMARY KEY,
 image_data MEDIUMBLOB NOT NULL,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;
