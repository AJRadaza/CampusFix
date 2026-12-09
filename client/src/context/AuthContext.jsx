import { createContext, useContext, useEffect, useState } from 'react';
import { api, setSessionToken, onSessionExpired } from '../lib/api';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [expired, setExpired] = useState(false);
  const [avatar, setAvatar] = useState(null);
  const [avatarRevision, setAvatarRevision] = useState(0);
  const token = session?.token;
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    let url;
    api('/auth/avatar', {
      download: true,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
    })
      .then((blob) => {
        if (!blob || controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setAvatar({ token, revision: avatarRevision, url });
      })
      .catch(() => {
        /* Initials remain available when the image cannot be loaded. */
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, avatarRevision]);
  useEffect(() => {
    onSessionExpired(() => {
      setSessionToken(null);
      setSession(null);
      setExpired(true);
    });
    return () => onSessionExpired(() => {});
  }, []);
  function signIn(data) {
    setSessionToken(data.token);
    setSession(data);
    setExpired(false);
  }
  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' });
    } finally {
      setSessionToken(null);
      setSession(null);
    }
  }
  async function updateAvatar(photo) {
    await api('/auth/avatar', { method: 'PATCH', body: { photo } });
    setAvatarRevision((revision) => revision + 1);
  }
  async function updateName(name) {
    const data = await api('/auth/profile', { method: 'PATCH', body: { name } });
    setSession((old) => ({ ...old, user: data.user }));
  }
  useEffect(() => {
    if (!session) return;
    const delay = new Date(session.expiresAt).getTime() - Date.now();
    const timer = setTimeout(
      () => {
        setSessionToken(null);
        setSession(null);
        setExpired(true);
      },
      Math.max(0, delay),
    );
    return () => clearTimeout(timer);
  }, [session]);
  return (
    <AuthContext.Provider
      value={{
        user: session?.user,
        expiresAt: session?.expiresAt,
        expired,
        avatarUrl:
          avatar?.token === token && avatar?.revision === avatarRevision ? avatar.url : null,
        updateAvatar,
        signIn,
        signOut,
        updateName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
export const useAuth = () => useContext(AuthContext);
