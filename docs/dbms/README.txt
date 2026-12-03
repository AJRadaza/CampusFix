CAMPUSFIX - DBMS SUBJECT DELIVERABLES
Prepared 3 December 2026 (Asia/Manila).

01-CampusFix-ERD.drawio       Editable ERD: 12 tables, 70 columns, 17 foreign keys.
02-CampusFix-DBMS-Deliverables.pdf
                            Requirements, normalization, relationships, security,
                            full dictionary and a vector ERD poster page.
03-CampusFix-DBMS.sql         Schema plus related fictional sample data in all tables.
04-Runtime-permissions.sql   Optional least-privilege grants; private account creation required.
05-Verification-queries.sql  Read-only queries for schema, constraints and workflow joins.
06-Backup-and-recovery.txt   Backup procedure, isolated restore and privacy boundaries.
07-Verification-evidence.json
                            Actual import, constraints, privilege and restore results.
08-Data-dictionary.md        Editable copy of the existing full database dictionary.

IMPORT THE SQL
Use MySQL 8.4+ and an administrator allowed to create a dedicated demonstration DB.
Terminal: mysql --user=root --password < 03-CampusFix-DBMS.sql
MySQL Workbench: File > Open SQL Script, select 03-CampusFix-DBMS.sql, execute the script.
The target is campusfix_dbms_demo; production is never a target. Use a fresh database for
the exact supplied row counts. Stable fixture IDs prevent duplicates on repeat import.
Never use --force to ignore import errors.

OPEN THE ERD
At https://app.diagrams.net/ use File > Open from > Device and select the .drawio file.
Use File > Import from > Device to add it to an existing diagram.

SAMPLE ACCOUNT POLICY
All three example users are fictional and inactive. The random bcrypt preimage was
discarded; there are no sample login passwords in this package. Session and reset
rows are inert historical fixtures. This package demonstrates the database without
granting access to the hosted app. The included JPEG is a neutral 1-pixel fixture.

Team assignments (not an assertion of completed individual work):
Arianne Jay Radaza - project manager and backend developer
Jesrelle Enolpe - UI/UX; Loui Canja - frontend; Justine Villan - database

Source: the supplied Integrated Final Project Mechanics and Guidelines, section 6.1,
and the implemented CampusFix repository. Review with your DBMS instructor before submission.
