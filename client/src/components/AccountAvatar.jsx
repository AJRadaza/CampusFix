import { useAuth } from '../context/AuthContext';

export function AccountAvatar() {
  const { avatarUrl, user } = useAuth();
  if (avatarUrl) return <img className="account-avatar-image" src={avatarUrl} alt="" />;
  const initials = user?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return <span aria-hidden="true">{initials}</span>;
}
