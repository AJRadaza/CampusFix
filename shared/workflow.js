// Public workflow metadata shared by the UI and server. Authorization runs on the server.
export const transitions = {
  coordinator: {
    Submitted: ['Under Review'],
    'Under Review': ['Assigned', 'Needs Information', 'Rejected'],
    'Needs Information': ['Under Review', 'Rejected'],
    Assigned: ['Assigned'],
    'In Progress': ['Assigned'],
    Resolved: ['Closed', 'In Progress'],
  },
  maintenance: { Assigned: ['In Progress'], 'In Progress': ['In Progress', 'Resolved'] },
  reporter: {
    Submitted: ['Cancelled'],
    'Under Review': ['Cancelled'],
    'Needs Information': ['Submitted', 'Cancelled'],
  },
};
export const statuses = [
  'Submitted',
  'Under Review',
  'Needs Information',
  'Assigned',
  'In Progress',
  'Resolved',
  'Closed',
  'Rejected',
  'Cancelled',
];
export const statusGroups = {
  'Awaiting attention': ['Submitted', 'Under Review', 'Needs Information'],
  'Active work': ['Assigned', 'In Progress'],
};
