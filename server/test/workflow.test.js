import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTransition, canReadReport } from '../src/services/workflow.js';
test('maintenance cannot close repairs without coordinator verification', () => {
  assert.throws(() =>
    validateTransition('maintenance', { status: 'Resolved' }, 'Closed', null, 'Repair verified.'),
  );
});
test('assignment requires a maintenance account', () => {
  assert.throws(() =>
    validateTransition(
      'coordinator',
      { status: 'Under Review' },
      'Assigned',
      null,
      'Please repair this.',
    ),
  );
});
test('reporter cannot view another reporter’s report', () => {
  assert.equal(canReadReport({ id: 'b', role: 'reporter' }, { reporter_id: 'a' }), false);
});
test('an unassigned technician cannot read a report', () => {
  assert.equal(
    canReadReport({ id: 'b', role: 'maintenance' }, { reporter_id: 'a', assignee_id: 'c' }),
    false,
  );
});
test('terminal workflow states do not accept further changes', () => {
  for (const status of ['Closed', 'Cancelled', 'Rejected'])
    assert.throws(() =>
      validateTransition('coordinator', { status }, 'Under Review', null, 'Try reopening.'),
    );
});
