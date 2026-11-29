const base = import.meta.env.VITE_API_URL || '/api';
let bearer = null;
let onUnauthorized = () => {};
export const setSessionToken = (token) => {
  bearer = token;
};
export const onSessionExpired = (callback) => {
  onUnauthorized = callback;
};
export async function api(path, options = {}) {
  const response = await fetch(`${base}${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(60000),
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...options.headers,
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  }).catch(() => {
    throw new Error('We could not connect to CampusFix. Check your connection and try again.');
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ message: 'The service is temporarily unavailable. Please try again.' }));
    if (response.status === 401 && bearer) onUnauthorized();
    throw new Error(error.message || 'The request could not be completed.');
  }
  if (response.status === 204) return null;
  return options.download ? response.blob() : response.json();
}
export function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`));
}
export { statuses } from '../../../shared/workflow.js';
export const isOpen = (status) => !['Closed', 'Cancelled', 'Rejected'].includes(status);
