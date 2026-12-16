import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { getStoredToken, TOKEN_STORAGE_KEY } from '../src/api/client.js';
import * as authApi from '../src/api/auth.api.js';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { ThemeProvider } from '../src/context/ThemeContext.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';
import { LoginPage } from '../src/pages/LoginPage.jsx';
import { RegisterPage } from '../src/pages/RegisterPage.jsx';
import { ProtectedRoute } from '../src/routes/ProtectedRoute.jsx';

vi.mock('../src/api/auth.api.js', () => ({
  loginApi: vi.fn(),
  registerApi: vi.fn(),
  getMeApi: vi.fn(),
}));

function renderWithAuth(initialEntries = ['/login']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <div>Protected Dashboard Content</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('Authentication pages, route protection, and session persistence', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('keeps the token private and waits for Retry-After before a manual session retry', async () => {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, 'test-session');
    authApi.getMeApi.mockRejectedValueOnce({
      response: { status: 429, headers: { 'retry-after': '1' }, data: { message: 'Too many requests' } },
    }).mockResolvedValueOnce({ id: 'user1', role: 'developer' });
    renderWithAuth(['/dashboard']);
    expect(await screen.findByRole('alert')).toHaveTextContent(/too many requests/i);
    expect(getStoredToken()).toBe('test-session');
    expect(screen.queryByText('Protected Dashboard Content')).toBeNull();
    const retry = screen.getByRole('button', { name: /retry/i });
    expect(retry).toBeDisabled();
    await waitFor(() => expect(retry).toBeEnabled(), { timeout: 2500 });
    expect(authApi.getMeApi).toHaveBeenCalledTimes(1);
    await userEvent.click(retry);
    expect(await screen.findByText('Protected Dashboard Content')).toBeVisible();
  });

  it('validates login fields, handles invalid credentials, and signs in cleanly', async () => {
    const user = userEvent.setup();
    authApi.loginApi.mockRejectedValueOnce({
      response: { status: 401, data: { message: 'Invalid email or password' } },
    });

    renderWithAuth(['/login']);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Email/i), 'dev@example.com');
    await user.type(screen.getByLabelText(/^Password/i), 'WrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Invalid email or password')).toBeInTheDocument();
    });

    authApi.loginApi.mockResolvedValueOnce({
      token: 'mock-jwt-token',
      user: { id: 'u1', name: 'Dev User', email: 'dev@example.com', role: 'developer' },
    });
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Protected Dashboard Content')).toBeInTheDocument();
    });
    expect(getStoredToken()).toBe('mock-jwt-token');
  });

  it('validates registration password match and omits confirmPassword/role from API call', async () => {
    const user = userEvent.setup();
    authApi.registerApi.mockResolvedValueOnce({
      token: 'reg-jwt-token',
      user: { id: 'u2', name: 'New Dev', email: 'new@example.com', role: 'developer' },
    });

    renderWithAuth(['/register']);

    await user.type(screen.getByLabelText(/Full name/i), 'New Dev');
    await user.type(screen.getByLabelText(/Email/i), 'new@example.com');
    await user.type(screen.getByLabelText(/^Password/i), 'StrongPass123!');
    await user.type(screen.getByLabelText(/Confirm password/i), 'Mismatch123!');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
    expect(authApi.registerApi).not.toHaveBeenCalled();

    const confirmInput = screen.getByLabelText(/Confirm password/i);
    await user.clear(confirmInput);
    await user.type(confirmInput, 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(screen.getByText('Protected Dashboard Content')).toBeInTheDocument();
    });
    expect(authApi.registerApi).toHaveBeenCalledWith({
      name: 'New Dev',
      email: 'new@example.com',
      password: 'StrongPass123!',
    });
  });

  it('redirects unauthenticated requests and clears expired tokens during initialization', async () => {
    renderWithAuth(['/dashboard']);
    expect(screen.getByText('Sign in to FixFlow')).toBeInTheDocument();

    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, 'expired-token');
    authApi.getMeApi.mockRejectedValueOnce({ response: { status: 401 } });

    renderWithAuth(['/dashboard']);
    await waitFor(() => {
      expect(screen.getByText(/Your previous session expired/i)).toBeInTheDocument();
    });
    expect(getStoredToken()).toBeNull();
  });
});
