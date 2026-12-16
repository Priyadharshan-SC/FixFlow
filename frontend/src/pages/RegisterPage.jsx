import { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/layout/Sidebar.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input } from '../components/ui/Input.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';
import { extractApiError } from '../utils/errors.js';
import { getUtf8ByteLength, validateRegisterForm } from '../utils/validation.js';

export function RegisterPage() {
  const { register } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordBytes = getUtf8ByteLength(password);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setServerError('');
    const errors = validateRegisterForm({ name, email, password, confirmPassword });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      showToast({
        variant: 'success',
        message: 'Developer account created. Welcome to FixFlow.',
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const apiErr = extractApiError(err, 'Unable to complete registration');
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
        <section className="w-full max-w-md rounded-lg bg-[var(--ff-surface)] border border-[var(--ff-border)] p-6">
          <div className="mb-5">
            <h1 className="text-lg font-semibold text-[var(--ff-text)]">Create developer account</h1>
            <p className="mt-1 text-xs text-[var(--ff-text-secondary)]">
              Public registration provisions a standard developer workspace account.
            </p>
          </div>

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
              label="Full name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Alex Rivera"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: '' }));
              }}
              error={fieldErrors.name}
            />

            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="alex@company.com"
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
              autoComplete="new-password"
              placeholder="At least 8 characters"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }}
              hint={`Minimum 8 characters, maximum 72 UTF-8 bytes (currently ${passwordBytes}/72 bytes).`}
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

            <Input
              label="Confirm password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat password"
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }}
              error={fieldErrors.confirmPassword}
            />

            <Button type="submit" loading={isSubmitting} className="w-full">
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </Button>
          </form>

          <p className="mt-5 pt-4 border-t border-[var(--ff-border)] text-center text-xs text-[var(--ff-text-secondary)]">
            Already have an account?{' '}
            <Link to="/login" className="text-[var(--ff-accent)] hover:underline font-medium">
              Sign in
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
