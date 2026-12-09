import { HttpError } from '../middleware/errors.js';
import { transitions } from '../../../shared/workflow.js';
export function validateTransition(
  role,
  report,
  toStatus,
  assigneeId,
  note,
  { hasPhoto = false } = {},
) {
  if (!transitions[role]?.[report.status]?.includes(toStatus))
    throw new HttpError(
      409,
      `A ${report.status.toLowerCase()} report cannot move to ${toStatus.toLowerCase()} with your role.`,
    );
  if (!hasPhoto && note.trim().length < 5)
    throw new HttpError(400, 'Please add a note of at least 5 characters.');
  if (toStatus === 'Assigned' && !assigneeId)
    throw new HttpError(400, 'Select maintenance personnel before assigning the report.');
}
export function canReadReport(user, report) {
  return (
    user.role === 'coordinator' ||
    report.reporter_id === user.id ||
    (user.role === 'maintenance' && report.assignee_id === user.id)
  );
}
