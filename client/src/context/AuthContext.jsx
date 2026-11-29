import { createContext, useContext, useEffect, useState } from 'react';
import { api, setSessionToken, onSessionExpired } from '../lib/api';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [expired, setExpired] = useState(false);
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
