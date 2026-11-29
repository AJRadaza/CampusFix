import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { pool, transaction } from '../server/src/config/database.js';
import { audit } from '../server/src/repositories/audit.js';
try {
  await transaction(async (db) => {
    for (const [id, label] of [
      ['reporter', 'Reporter'],
      ['coordinator', 'Coordinator'],
      ['maintenance', 'Maintenance'],
    ])
      await db.execute('INSERT IGNORE INTO roles (id,label) VALUES (?,?)', [id, label]);
    for (const [id, name] of [
      ['electrical', 'Electrical'],
      ['mechanical', 'Mechanical'],
      ['ict', 'ICT'],
      ['civil-sanitary', 'Civil and Sanitary'],
    ])
      await db.execute('INSERT IGNORE INTO categories (id,name) VALUES (?,?)', [id, name]);
    for (const [building, room] of [
      ['Science Building', 'Room 201'],
      ['ICT Building', 'Computer Laboratory 3'],
      ['Main Building', 'Ground floor'],
      ['Library', 'Reading area'],
      ['Engineering Building', 'Workshop'],
    ])
      await db.execute('INSERT IGNORE INTO locations (id,building,room) VALUES (?,?,?)', [
        randomUUID(),
        building,
        room,
      ]);
    if (process.env.DEMO_SEED !== 'true') return;
    if (process.env.NODE_ENV === 'production')
      throw new Error('Demo seeding is disabled in production.');
    if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 12)
      throw new Error('Set DEMO_PASSWORD (at least 12 characters) in server/.env.');
    const passwordHash = await bcrypt.hash(process.env.DEMO_PASSWORD, 12);
    for (const [name, email, role] of [
      ['Alex Rivera', 'reporter@campusfix.test', 'reporter'],
      ['Jamie Cruz', 'coordinator@campusfix.test', 'coordinator'],
      ['Morgan Santos', 'maintenance@campusfix.test', 'maintenance'],
    ])
      await db.execute(
        'INSERT IGNORE INTO users (id,name,email,role_id,password_hash) VALUES (?,?,?,?,?)',
        [randomUUID(), name, email, role, passwordHash],
      );
    const [users] = await db.query('SELECT id,role_id FROM users WHERE email LIKE ?', [
      '%@campusfix.test',
    ]);
    const findRole = (role) => users.find((u) => u.role_id === role).id;
    const [locations] = await db.query('SELECT * FROM locations ORDER BY building');
    const examples = [
      [
        'Flickering hallway light',
        'The light outside Room 201 keeps flickering during class.',
        'electrical',
        'High',
        'Under Review',
      ],
      [
        'Air conditioner not cooling',
        'The unit runs but the room stays warm. Please inspect the filter and cooling.',
        'mechanical',
        'Normal',
        'Assigned',
      ],
      [
        'Laboratory computer will not start',
        'The desktop near the front window does not power on.',
        'ict',
        'Normal',
        'In Progress',
      ],
      [
        'Leaking faucet in ground floor restroom',
        'Water continues to drip when the faucet is fully closed.',
        'civil-sanitary',
        'High',
        'Submitted',
      ],
      [
        'Broken library power outlet',
        'The outlet beside the reading table is loose and needs inspection.',
        'electrical',
        'Normal',
        'Closed',
      ],
      [
        'Ceiling fan making unusual noise',
        'The fan makes a rattling sound while rotating at normal speed.',
        'mechanical',
        'Low',
        'Resolved',
      ],
    ];
    for (let i = 0; i < examples.length; i++) {
      const [title, description, category, priority, target] = examples[i];
      const ref = `CF-DEMO-${String(i + 1).padStart(3, '0')}`;
      const [existing] = await db.execute('SELECT id FROM reports WHERE reference=?', [ref]);
      if (existing.length) continue;
      const id = randomUUID(),
        loc = locations[i % locations.length];
      const assigned = ['Assigned', 'In Progress', 'Resolved', 'Closed'].includes(target);
      const equipmentId = randomUUID();
      await db.execute(
        'INSERT INTO equipment (id,asset_tag,name,category_id,location_id,condition_label) VALUES (?,?,?,?,?,?)',
        [
          equipmentId,
          `CTU-DEMO-${i + 1}`,
          title.split(' ').slice(0, 3).join(' '),
          category,
          loc.id,
          target === 'Closed' ? 'Operational' : 'Needs attention',
        ],
      );
      await db.execute(
        'INSERT INTO reports (id,reference,reporter_id,created_by,category_id,location_id,equipment_id,title,description,priority,status,assignee_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,DATE_SUB(UTC_TIMESTAMP(),INTERVAL 48 HOUR))',
        [
          id,
          ref,
          findRole('reporter'),
          findRole('reporter'),
          category,
          loc.id,
          equipmentId,
          title,
          description,
          priority,
          target,
          assigned ? findRole('maintenance') : null,
        ],
      );
      const chain = ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Closed'];
      for (const [j, status] of chain.slice(0, chain.indexOf(target) + 1).entries()) {
        await db.execute(
          'INSERT INTO status_history (id,report_id,actor_id,from_status,to_status,note,created_at) VALUES (?,?,?,?,?,?,DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? HOUR))',
          [
            randomUUID(),
            id,
            findRole(
              j === 0
                ? 'reporter'
                : ['In Progress', 'Resolved'].includes(status)
                  ? 'maintenance'
                  : 'coordinator',
            ),
            j ? chain[j - 1] : null,
            status,
            'Fictional demonstration record.',
            48 - j * 4,
          ],
        );
      }
      await db.execute(
        'INSERT INTO notifications (id,user_id,report_id,message) VALUES (?,?,?,?)',
        [randomUUID(), findRole('reporter'), id, `${ref}: ${target}.`],
      );
      await audit(findRole('coordinator'), 'demo.seed', 'report', id, { fictional: true }, db);
    }
  });
  console.log('Reference data applied. Fictional demo data added only when explicitly enabled.');
} finally {
  await pool.end();
}
