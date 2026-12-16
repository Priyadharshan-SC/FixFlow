import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { getMeApi, loginApi, registerApi } from '../api/auth.api.js';
import {
  clearStoredToken,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from '../api/client.js';
import { Button } from '../components/ui/Button.jsx';
import { extractApiError, isRequestCanceled } from '../utils/errors.js';
import { useToast } from './ToastContext.jsx';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { showToast } = useToast();
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(null);
  const [isInitializing, setIsInitializing] = useState(() => Boolean(getStoredToken()));
  const [restoreError, setRestoreError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');

  // Incremented on every login/register/logout/expiry so stale /auth/me calls cannot override newer state
  const authEpochRef = useRef(0);
  const expiryNotifiedRef = useRef(false);

  const clearSessionState = useCallback(() => {
    authEpochRef.current += 1;
    clearStoredToken();
    setToken(null);
    setUser(null);
    setIsInitializing(false);
  }, []);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      if (!getStoredToken() && !expiryNotifiedRef.current) {
        clearSessionState();
        return;
      }
      clearSessionState();
      if (!expiryNotifiedRef.current) {
        expiryNotifiedRef.current = true;
        const msg = 'Your session expired. Please sign in again.';
        setSessionNotice(msg);
        showToast({ variant: 'error', title: 'Session expired', message: msg });
      }
    });

    return () => registerUnauthorizedHandler(null);
  }, [clearSessionState, showToast]);

  useEffect(() => {
    const storedToken = getStoredToken();
    if (!storedToken) {
      setIsInitializing(false);
      return undefined;
    }

    const controller = new AbortController();
    const epochAtStart = authEpochRef.current;
    let timer;

    (async () => {
      try {
        const currentUser = await getMeApi({
          signal: controller.signal,
          skipUnauthorizedHandler: true,
        });
        if (controller.signal.aborted || authEpochRef.current !== epochAtStart) {
          return;
        }
        setToken(storedToken);
        setUser(currentUser);
        setIsInitializing(false);
        expiryNotifiedRef.current = false;
      } catch (err) {
        if (isRequestCanceled(err) || controller.signal.aborted) {
          return;
        }
        if (authEpochRef.current !== epochAtStart) {
          return;
        }
        const failure = extractApiError(err, 'Unable to check your session.');
        if (failure.status === 429 || failure.status >= 500 || !failure.status) {
          setRestoreError(failure.message);
          if (failure.retryAfter) {
            setWaiting(true);
            timer = setTimeout(() => setWaiting(false), failure.retryAfter * 1000);
          }
          return;
        }
        clearSessionState();
        if (failure.status === 401) {
          setSessionNotice('Your previous session expired. Please sign in again.');
        }
      }
    })();

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [clearSessionState, attempt]);

  const login = useCallback(async ({ email, password }) => {
    const nextEpoch = authEpochRef.current + 1;
    authEpochRef.current = nextEpoch;

    const result = await loginApi({ email, password });
    setStoredToken(result.token);
    expiryNotifiedRef.current = false;
    setSessionNotice('');
    setToken(result.token);
    setUser(result.user);
    setIsInitializing(false);
    return result.user;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const nextEpoch = authEpochRef.current + 1;
    authEpochRef.current = nextEpoch;

    const result = await registerApi({ name, email, password });
    setStoredToken(result.token);
    expiryNotifiedRef.current = false;
    setSessionNotice('');
    setToken(result.token);
    setUser(result.user);
    setIsInitializing(false);
    return result.user;
  }, []);

  const refreshUser = useCallback(async () => {
    const epochAtStart = authEpochRef.current;
    const currentUser = await getMeApi();
    if (authEpochRef.current === epochAtStart) {
      setUser(currentUser);
    }
    return currentUser;
  }, []);

  const logout = useCallback(() => {
    expiryNotifiedRef.current = false;
    setSessionNotice('');
    clearSessionState();
  }, [clearSessionState]);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice('');
  }, []);

  if (restoreError) {
    return (
      <main className="mx-auto max-w-md p-6 space-y-4">
        <h1>Unable to restore your session</h1>
        <p role="alert">{restoreError}</p>
        <Button disabled={waiting} onClick={() => {
          setRestoreError(null);
          setAttempt(value => value + 1);
        }}>Retry</Button>
        <Button variant="secondary" onClick={() => {
          setRestoreError(null);
          logout();
          setAttempt(value => value + 1);
        }}>Log out</Button>
      </main>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(token && user),
        isInitializing,
        sessionNotice,
        clearSessionNotice,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
