import { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Moon, ShieldCheck, Sun } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/layout/Sidebar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { extractApiError } from '../utils/errors.js';
import { sanitizeInternalRedirect, validateLoginForm } from '../utils/validation.js';

export function LoginPage() {
  const { login, sessionNotice, clearSessionNotice } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    return () => clearSessionNotice();
  }, [clearSessionNotice]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setServerError('');
    const errors = validateLoginForm({ email, password });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      showToast({ variant: 'success', message: 'Signed in to FixFlow.' });
      const destination = sanitizeInternalRedirect(location.state?.from, '/dashboard');
      navigate(destination, { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err, 'Unable to sign in');
      setServerError(apiErr.message);
      if (Object.keys(apiErr.fieldErrors).length > 0) {
        setFieldErrors((prev) => ({ ...prev, ...apiErr.fieldErrors }));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ff-bg)] text-[var(--ff-text)]">
      <div className="flex items-center justify-between px-6 py-4">
        <BrandMark />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-md border border-[var(--ff-border)] bg-[var(--ff-surface)] text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] cursor-pointer"
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <section className="hidden lg:block lg:col-span-6 pr-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--ff-accent-subtle)] text-[var(--ff-accent)] border border-[var(--ff-accent)]/25">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              Issue & Incident Management
            </span>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ff-text)]">
              Fast, accountable bug tracking for engineering teams.
            </h1>
            <p className="text-sm text-[var(--ff-text-secondary)] leading-relaxed">
              Triage issues from report to resolution with role-controlled workflows, live audit
              history, threaded comments, and team workload visibility.
            </p>
            <ul className="space-y-2 text-xs text-[var(--ff-text-muted)] pt-2">
              <li>• Validated lifecycle: Open → In Progress → Resolved</li>
              <li>• Complete team audit timeline and transactional comment history</li>
              <li>• Role-based controls enforced across API and UI</li>
            </ul>
          </section>

          <section className="lg:col-span-6 w-full max-w-md mx-auto rounded-lg bg-[var(--ff-surface)] border border-[var(--ff-border)] p-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-[var(--ff-text)]">Sign in to FixFlow</h2>
              <p className="mt-1 text-xs text-[var(--ff-text-secondary)]">
                Enter your account email and password to continue.
              </p>
            </div>

            {sessionNotice && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 p-3 rounded-md border border-amber-500/30 bg-amber-500/10 text-xs text-amber-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 p-3 rounded-md border border-red-500/30 bg-red-500/10 text-xs text-red-400"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                }}
                error={fieldErrors.email}
              />

              <Input
                label="Password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, password: '' }));
                }}
                error={fieldErrors.password}
                rightElement={
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1 text-[var(--ff-text-muted)] hover:text-[var(--ff-text)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                }
              />

              <Button type="submit" loading={isSubmitting} className="w-full">
                {isSubmitting ? 'Signing in…' : 'Sign in'}
              </Button>
            </form>

            <p className="mt-5 pt-4 border-t border-[var(--ff-border)] text-center text-xs text-[var(--ff-text-secondary)]">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="text-[var(--ff-accent)] hover:underline font-medium">
                Create developer account
              </Link>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
