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
-- scripts/seed.js creates bcrypt-hashed fictional users, six sample requests,
-- equipment records, connected status histories, notifications and audit entries.
-- It requires explicit DEMO_SEED=true and a locally chosen DEMO_PASSWORD.
