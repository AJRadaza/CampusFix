CampusFix - separate DBMS deliverables

1. ERD: open 01-CampusFix-ERD.pdf to view it. Use the matching .drawio file to edit
   the diagram in diagrams.net (File > Open from > Device).
2. Data dictionary: 02-CampusFix-Data-Dictionary.pdf explains all 70 fields.
3. Normalized schema: 03-CampusFix-Normalized-Schema.pdf explains the design,
   keys and constraints. 03-CampusFix-Schema.sql contains the schema alone.
4. Related tables: 04-CampusFix-Related-Tables.pdf explains the 12 tables and links.
5. Sample data and working SQL: 05-CampusFix-Schema-and-Sample-Data.sql creates
   the schema and inserts the fictional examples. It works on its own.
6. Security controls: 06-CampusFix-Security-Controls.pdf explains the controls,
   verification results and limits.

To import the sample SQL, open it in MySQL Workbench and execute it, or run:
mysql --user=root --password < 05-CampusFix-Schema-and-Sample-Data.sql

Use MySQL 8.4+ with permission to create campusfix_dbms_demo. Use a fresh
demonstration database for the exact sample counts. Do not change the target to
the live campusfix database. All example users are fictional and inactive;
session and reset examples are expired. There are no usable sample login passwords.
The schema-only script is optional because the sample script already creates it.

The sample SQL is an unchanged copy of the file that passed the recorded import,
constraint, permission and restore checks. SHA-256:
fe21b8d1ffbde3d021462be6bf96cf40cd45a149a6e873a72fc25eee04ec69c0
