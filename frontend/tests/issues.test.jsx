import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import * as issuesApi from '../src/api/issues.api.js';
import * as usersApi from '../src/api/users.api.js';
import { IssuesExplorer } from '../src/components/issues/IssuesExplorer.jsx';
import { AuthContext } from '../src/context/AuthContext.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';
import { CreateIssuePage } from '../src/pages/CreateIssuePage.jsx';
import { EditIssuePage } from '../src/pages/EditIssuePage.jsx';

vi.mock('../src/api/issues.api.js', () => ({
  listIssuesApi: vi.fn(),
  createIssueApi: vi.fn(),
  getIssueByIdApi: vi.fn(),
  updateIssueApi: vi.fn(),
}));

vi.mock('../src/api/users.api.js', () => ({
  listDevelopersApi: vi.fn(),
}));

const devUser = { id: '660000000000000000000002', name: 'Dev One', role: 'developer' };
const adminUser = { id: '660000000000000000000001', name: 'Admin One', role: 'admin' };

function renderIssuesTree(ui, { initialEntries = ['/issues'], user = devUser } = {}) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthContext.Provider value={{ user, isAuthenticated: true, isInitializing: false }}>
          {ui}
        </AuthContext.Provider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('Issues listing, filters, creation, and editing flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usersApi.listDevelopersApi.mockResolvedValue({ developers: [] });
  });

  it('respects a new URL search while the issue explorer stays mounted', async () => {
    issuesApi.listIssuesApi.mockResolvedValue({ issues: [], pagination: { totalPages: 0 } });
    renderIssuesTree(
      <><Link to="/issues?search=second">New search</Link><IssuesExplorer /></>,
      { initialEntries: ['/issues?search=first'] },
    );
    await userEvent.click(screen.getByText('New search'));
    expect(screen.getByLabelText('Search issues')).toHaveValue('second');
    expect(issuesApi.listIssuesApi).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: 'second' }), expect.any(Object),
    );
  });

  it('handles issue list, empty state, error retry, filters, boolean false preservation, and pagination', async () => {
    const user = userEvent.setup();
    issuesApi.listIssuesApi.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Temporary DB error' } },
    });

    renderIssuesTree(<IssuesExplorer />, { initialEntries: ['/issues?assignedToMe=false'] });

    await waitFor(() => {
      expect(screen.getByText('Temporary DB error')).toBeInTheDocument();
    });
    expect(issuesApi.listIssuesApi).toHaveBeenCalledWith(
      expect.objectContaining({ assignedToMe: false }),
      expect.any(Object),
    );

    issuesApi.listIssuesApi.mockResolvedValueOnce({
      issues: [],
      pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    });
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByText('No issues found')).toBeInTheDocument();
    });

    issuesApi.listIssuesApi.mockResolvedValue({
      issues: [
        {
          id: '670000000000000000000011',
          issueId: 'FF-A1B2C3D4',
          title: 'Login endpoint returns 500',
          status: 'open',
          priority: 'high',
          reporter: devUser,
          assignee: null,
          updatedAt: new Date().toISOString(),
        },
      ],
      pagination: { page: 1, limit: 10, totalItems: 12, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
    });

    await user.selectOptions(screen.getByLabelText('Filter by status'), 'open');
    await waitFor(() => {
      expect(screen.getAllByText('FF-A1B2C3D4').length).toBeGreaterThan(0);
    });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(issuesApi.listIssuesApi).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2, status: 'open' }),
        expect.any(Object),
      );
    });
  });

  it('validates CreateIssuePage and submits without spoofed reporter/status', async () => {
    const user = userEvent.setup();
    issuesApi.createIssueApi.mockResolvedValueOnce({
      id: '670000000000000000000022',
      issueId: 'FF-55667788',
    });

    renderIssuesTree(
      <Routes>
        <Route path="/issues/new" element={<CreateIssuePage />} />
        <Route path="/issues/:id" element={<div>Created Detail Route</div>} />
      </Routes>,
      { initialEntries: ['/issues/new'] },
    );

    await user.click(screen.getByRole('button', { name: 'Create issue' }));
    expect(screen.getByText(/Title must be between/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Title/i), 'Valid production bug title');
    await user.type(screen.getByLabelText(/Description/i), 'Reproducible 500 error in auth API.');
    await user.selectOptions(screen.getByLabelText(/Priority/i), 'critical');
    await user.click(screen.getByRole('button', { name: 'Create issue' }));

    await waitFor(() => {
      expect(screen.getByText('Created Detail Route')).toBeInTheDocument();
    });
    expect(issuesApi.createIssueApi).toHaveBeenCalledWith({
      title: 'Valid production bug title',
      description: 'Reproducible 500 error in auth API.',
      priority: 'critical',
    });
  });

  it('blocks unauthorized developer edit routes and handles 409 edit conflicts cleanly', async () => {
    const user = userEvent.setup();
    issuesApi.getIssueByIdApi.mockResolvedValueOnce({
      id: '670000000000000000000033',
      issueId: 'FF-99887766',
      title: 'In progress issue',
      description: 'Cannot be edited by developer once started.',
      status: 'in_progress',
      priority: 'medium',
      reporter: devUser,
    });

    renderIssuesTree(
      <Routes>
        <Route path="/issues/:id/edit" element={<EditIssuePage />} />
      </Routes>,
      { initialEntries: ['/issues/670000000000000000000033/edit'], user: devUser },
    );

    await waitFor(() => {
      expect(screen.getByText('Permission denied')).toBeInTheDocument();
    });

    // Admin hitting a 409 conflict gets conflict notice + reload option
    issuesApi.getIssueByIdApi.mockResolvedValueOnce({
      id: '670000000000000000000044',
      issueId: 'FF-44445555',
      title: 'Editable admin issue',
      description: 'Testing concurrent edit 409 conflict banner.',
      status: 'open',
      priority: 'medium',
      reporter: devUser,
      updatedAt: '2026-12-16T00:00:00.000Z',
    });
    issuesApi.updateIssueApi.mockRejectedValueOnce({
      response: { status: 409, data: { message: 'Issue state changed concurrently' } },
    });

    renderIssuesTree(
      <Routes>
        <Route path="/issues/:id/edit" element={<EditIssuePage />} />
      </Routes>,
      { initialEntries: ['/issues/670000000000000000000044/edit'], user: adminUser },
    );

    await waitFor(() => {
      expect(screen.getByDisplayValue('Editable admin issue')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(screen.getByText(/This issue changed concurrently/i)).toBeInTheDocument();
    });
  });
});
