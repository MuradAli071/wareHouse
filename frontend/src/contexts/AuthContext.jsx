import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCurrentOperator,
  loginOperator,
  logoutOperator,
} from '../services/api/authApi.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [operator, setOperator] = useState(null);
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getCurrentOperator({ signal: controller.signal })
      .then((currentOperator) => {
        if (active) {
          setOperator(currentOperator);
          setStatus('authenticated');
        }
      })
      .catch(() => {
        if (active) {
          setOperator(null);
          setStatus('anonymous');
        }
      });

    function handleExpiredSession() {
      setOperator(null);
      setStatus('anonymous');
    }

    window.addEventListener('warehouse:session-expired', handleExpiredSession);
    return () => {
      active = false;
      controller.abort();
      window.removeEventListener('warehouse:session-expired', handleExpiredSession);
    };
  }, []);

  async function signIn(username, password) {
    const authenticatedOperator = await loginOperator({ username, password });
    setOperator(authenticatedOperator);
    setStatus('authenticated');
  }

  async function signOut() {
    await logoutOperator();
    setOperator(null);
    setStatus('anonymous');
  }

  const value = useMemo(
    () => ({ operator, status, signIn, signOut }),
    [operator, status],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }
  return context;
}
