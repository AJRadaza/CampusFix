# CampusFix data dictionary

Generated from the verified MySQL schema. No row data or credentials are included.

## audit_logs

| Column      | Type        | Nullable | Key | Default / extra                     | Relationship |
| ----------- | ----------- | -------- | --- | ----------------------------------- | ------------ |
| id          | char(36)    | NO       | PRI | NULL / none                         | —            |
| actor_id    | char(36)    | YES      | MUL | NULL / none                         | users.id     |
| action      | varchar(60) | NO       | —   | NULL / none                         | —            |
| entity_type | varchar(30) | NO       | —   | NULL / none                         | —            |
| entity_id   | varchar(60) | YES      | —   | NULL / none                         | —            |
| details     | json        | YES      | —   | NULL / none                         | —            |
| created_at  | timestamp   | NO       | MUL | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |

## categories

| Column | Type        | Nullable | Key | Default / extra | Relationship |
| ------ | ----------- | -------- | --- | --------------- | ------------ |
| id     | varchar(24) | NO       | PRI | NULL / none     | —            |
| name   | varchar(60) | NO       | UNI | NULL / none     | —            |

## equipment

| Column          | Type                                                   | Nullable | Key | Default / extra                     | Relationship  |
| --------------- | ------------------------------------------------------ | -------- | --- | ----------------------------------- | ------------- |
| id              | char(36)                                               | NO       | PRI | NULL / none                         | —             |
| asset_tag       | varchar(50)                                            | NO       | UNI | NULL / none                         | —             |
| name            | varchar(100)                                           | NO       | —   | NULL / none                         | —             |
| category_id     | varchar(24)                                            | NO       | MUL | NULL / none                         | categories.id |
| location_id     | char(36)                                               | NO       | MUL | NULL / none                         | locations.id  |
| condition_label | enum('Operational','Needs attention','Out of service') | NO       | —   | Operational                         | —             |
| created_at      | timestamp                                              | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —             |

## locations

| Column   | Type         | Nullable | Key | Default / extra | Relationship |
| -------- | ------------ | -------- | --- | --------------- | ------------ |
| id       | char(36)     | NO       | PRI | NULL / none     | —            |
| building | varchar(100) | NO       | MUL | NULL / none     | —            |
| room     | varchar(100) | NO       | —   | NULL / none     | —            |

## notifications

| Column     | Type         | Nullable | Key | Default / extra                     | Relationship |
| ---------- | ------------ | -------- | --- | ----------------------------------- | ------------ |
| id         | char(36)     | NO       | PRI | NULL / none                         | —            |
| user_id    | char(36)     | NO       | MUL | NULL / none                         | users.id     |
| report_id  | char(36)     | YES      | MUL | NULL / none                         | reports.id   |
| message    | varchar(255) | NO       | —   | NULL / none                         | —            |
| read_at    | timestamp    | YES      | —   | NULL / none                         | —            |
| created_at | timestamp    | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |

## password_resets

| Column     | Type     | Nullable | Key | Default / extra | Relationship |
| ---------- | -------- | -------- | --- | --------------- | ------------ |
| token_hash | char(64) | NO       | PRI | NULL / none     | —            |
| user_id    | char(36) | NO       | MUL | NULL / none     | users.id     |
| expires_at | datetime | NO       | MUL | NULL / none     | —            |
| used_at    | datetime | YES      | —   | NULL / none     | —            |

## report_photos

| Column     | Type       | Nullable | Key | Default / extra                     | Relationship |
| ---------- | ---------- | -------- | --- | ----------------------------------- | ------------ |
| report_id  | char(36)   | NO       | PRI | NULL / none                         | reports.id   |
| image_data | mediumblob | NO       | —   | NULL / none                         | —            |
| created_at | timestamp  | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |

## reports

| Column       | Type                                                                                                                     | Nullable | Key | Default / extra                                                 | Relationship  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ | -------- | --- | --------------------------------------------------------------- | ------------- |
| id           | char(36)                                                                                                                 | NO       | PRI | NULL / none                                                     | —             |
| reference    | varchar(24)                                                                                                              | NO       | UNI | NULL / none                                                     | —             |
| reporter_id  | char(36)                                                                                                                 | NO       | MUL | NULL / none                                                     | users.id      |
| created_by   | char(36)                                                                                                                 | NO       | MUL | NULL / none                                                     | users.id      |
| category_id  | varchar(24)                                                                                                              | NO       | MUL | NULL / none                                                     | categories.id |
| location_id  | char(36)                                                                                                                 | NO       | MUL | NULL / none                                                     | locations.id  |
| equipment_id | char(36)                                                                                                                 | YES      | MUL | NULL / none                                                     | equipment.id  |
| title        | varchar(150)                                                                                                             | NO       | —   | NULL / none                                                     | —             |
| description  | text                                                                                                                     | NO       | —   | NULL / none                                                     | —             |
| priority     | enum('Low','Normal','High')                                                                                              | NO       | —   | Normal                                                          | —             |
| status       | enum('Submitted','Under Review','Needs Information','Assigned','In Progress','Resolved','Closed','Rejected','Cancelled') | NO       | MUL | Submitted                                                       | —             |
| assignee_id  | char(36)                                                                                                                 | YES      | MUL | NULL / none                                                     | users.id      |
| assisted     | tinyint(1)                                                                                                               | NO       | —   | 0                                                               | —             |
| version      | int                                                                                                                      | NO       | —   | 1                                                               | —             |
| created_at   | timestamp                                                                                                                | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED                             | —             |
| updated_at   | timestamp                                                                                                                | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED on update CURRENT_TIMESTAMP | —             |

## roles

| Column | Type        | Nullable | Key | Default / extra | Relationship |
| ------ | ----------- | -------- | --- | --------------- | ------------ |
| id     | varchar(24) | NO       | PRI | NULL / none     | —            |
| label  | varchar(60) | NO       | UNI | NULL / none     | —            |

## sessions

| Column     | Type      | Nullable | Key | Default / extra                     | Relationship |
| ---------- | --------- | -------- | --- | ----------------------------------- | ------------ |
| token_hash | char(64)  | NO       | PRI | NULL / none                         | —            |
| user_id    | char(36)  | NO       | MUL | NULL / none                         | users.id     |
| expires_at | datetime  | NO       | MUL | NULL / none                         | —            |
| created_at | timestamp | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |

## status_history

| Column      | Type        | Nullable | Key | Default / extra                     | Relationship |
| ----------- | ----------- | -------- | --- | ----------------------------------- | ------------ |
| id          | char(36)    | NO       | PRI | NULL / none                         | —            |
| report_id   | char(36)    | NO       | MUL | NULL / none                         | reports.id   |
| actor_id    | char(36)    | NO       | MUL | NULL / none                         | users.id     |
| from_status | varchar(32) | YES      | —   | NULL / none                         | —            |
| to_status   | varchar(32) | NO       | —   | NULL / none                         | —            |
| note        | text        | NO       | —   | NULL / none                         | —            |
| created_at  | timestamp   | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |
| event_order | bigint      | NO       | UNI | NULL / none auto_increment          | —            |

## users

| Column        | Type         | Nullable | Key | Default / extra                     | Relationship |
| ------------- | ------------ | -------- | --- | ----------------------------------- | ------------ |
| id            | char(36)     | NO       | PRI | NULL / none                         | —            |
| role_id       | varchar(24)  | NO       | MUL | reporter                            | roles.id     |
| name          | varchar(100) | NO       | —   | NULL / none                         | —            |
| email         | varchar(190) | NO       | UNI | NULL / none                         | —            |
| password_hash | varchar(255) | NO       | —   | NULL / none                         | —            |
| active        | tinyint(1)   | NO       | —   | 1                                   | —            |
| consent_at    | timestamp    | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |
| created_at    | timestamp    | NO       | —   | CURRENT_TIMESTAMP DEFAULT_GENERATED | —            |

## Field handling

Names and emails identify fictional accounts. Password hashes, session-token hashes and reset-token hashes are sensitive authentication material and are never returned by normal record endpoints. Reports hold facility descriptions and location references. Notes describe maintenance decisions. Audit details contain action metadata, not passwords or full request bodies. Image data contains a re-encoded JPEG with source metadata removed. Server session time zones are UTC; the UI displays Asia/Manila.
