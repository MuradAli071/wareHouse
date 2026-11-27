import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, Warehouse } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext.jsx';
import ThemeToggle from '../components/common/ThemeToggle.jsx';

function getLoginErrorMessage(error) {
  if (error?.response?.status === 401) {
    return 'Username or password is incorrect.';
  }
  if (error?.response?.status === 429) {
    return 'Too many sign-in attempts. Wait a few minutes and try again.';
  }
  if (error?.response?.status >= 500) {
    return 'The warehouse server could not sign you in. Try again later.';
  }
  if (!error?.response) {
    return 'Could not connect to the warehouse server. Check the connection and try again.';
  }
  return 'Sign in could not be completed. Check your information and try again.';
}

export default function LoginPage() {
  const { operator, status, signIn } = useAuth();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (status === 'checking') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <p aria-live="polite" className="text-sm text-slate-600" role="status">
          Checking operator session…
        </p>
      </main>
    );
  }
  if (operator) {
    const requestedPath = location.state?.from;
    const target =
      typeof requestedPath === 'string' &&
      requestedPath.startsWith('/') &&
      !requestedPath.startsWith('//')
        ? requestedPath
        : '/dashboard';
    return <Navigate to={target} replace />;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await signIn(username.trim(), password);
    } catch (loginError) {
      setError(getLoginErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Warehouse aria-hidden="true" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-slate-950">Warehouse Management</p>
              <p className="mt-1 text-xs text-slate-500">Operator sign in</p>
            </div>
          </div>
          <ThemeToggle compact />
        </div>

        <h1 className="mt-8 text-xl font-semibold text-slate-950">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Use your warehouse operator account to continue.
        </p>

        <form className="mt-6 space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="username">
              Username
            </label>
            <input
              autoComplete="username"
              className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              disabled={submitting}
              id="username"
              onChange={(event) => setUsername(event.target.value)}
              required
              value={username}
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="password">
              Password
            </label>
            <input
              autoComplete="current-password"
              className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
              disabled={submitting}
              id="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </div>

          {error && (
            <p
              aria-live="polite"
              className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
              role="alert"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )}

          <button
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-xs leading-5 text-slate-500">
          Only use this system from a trusted warehouse device and network.
        </p>
      </section>
    </main>
  );
}
