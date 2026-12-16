import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import * as activityApi from '../src/api/activity.api.js';
import * as commentsApi from '../src/api/comments.api.js';
import * as dashboardApi from '../src/api/dashboard.api.js';
import { ActivityTimeline } from '../src/components/activity/ActivityTimeline.jsx';
import { CommentsSection } from '../src/components/comments/CommentsSection.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';
import { DashboardPage } from '../src/pages/DashboardPage.jsx';

vi.mock('../src/api/comments.api.js', () => ({
  listCommentsApi: vi.fn(),
  addCommentApi: vi.fn(),
}));

vi.mock('../src/api/activity.api.js', () => ({
  listIssueActivityApi: vi.fn(),
}));

vi.mock('../src/api/dashboard.api.js', () => ({
  getDashboardStatsApi: vi.fn(),
  getDashboardActivityApi: vi.fn(),
}));

describe('Comments, Activity Timeline, and Dashboard UI components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cancels the initial list request when a posted comment refreshes the discussion', async () => {
    const user = userEvent.setup();
    let initialSignal;
    commentsApi.listCommentsApi.mockImplementationOnce((_, __, { signal }) => {
      initialSignal = signal;
      return new Promise(() => {});
    }).mockResolvedValueOnce({ comments: [{ id: 'posted', content: 'Saved reply' }] });
    commentsApi.addCommentApi.mockResolvedValueOnce({ id: 'posted' });
    render(<ToastProvider><CommentsSection issueId="example" /></ToastProvider>);
    await user.type(screen.getByLabelText('Add comment'), 'Saved reply');
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(await screen.findByText('Saved reply', { selector: 'p' })).toBeVisible();
    expect(initialSignal.aborted).toBe(true);
  });

  it('validates comments, preserves input on failure, clears on success, and renders plain text safely', async () => {
    const user = userEvent.setup();
    const issueId = '670000000000000000000055';
    commentsApi.listCommentsApi.mockResolvedValue({
      comments: [
        {
          id: 'c1',
          issue: issueId,
          author: { id: 'u1', name: 'Dev Author', role: 'developer' },
          content: '<script>window.__xss=1</script>',
          createdAt: new Date().toISOString(),
        },
      ],
      pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });

    render(
      <ToastProvider>
        <CommentsSection issueId={issueId} />
      </ToastProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('<script>window.__xss=1</script>')).toBeInTheDocument();
    });
    expect(window.__xss).toBeUndefined();

    // Whitespace-only validation
    await user.type(screen.getByLabelText('Add comment'), '   ');
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    expect(screen.getByText('Comment cannot be empty')).toBeInTheDocument();

    // Failed submission preserves typed content
    const input = screen.getByLabelText('Add comment');
    await user.clear(input);
    await user.type(input, 'Keep me on failure');
    commentsApi.addCommentApi.mockRejectedValueOnce({
      response: { status: 500, data: { message: 'Temporary server error' } },
    });
    await user.click(screen.getByRole('button', { name: 'Comment' }));

    await waitFor(() => {
      expect(screen.getByText('Temporary server error')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Add comment')).toHaveValue('Keep me on failure');

    // Successful submission clears composer
    commentsApi.addCommentApi.mockResolvedValueOnce({ id: 'c2' });
    await user.click(screen.getByRole('button', { name: 'Comment' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Add comment')).toHaveValue('');
    });
  });

  it('renders activity timeline with missing actor gracefully and expandable edit diffs', async () => {
    const user = userEvent.setup();
    activityApi.listIssueActivityApi.mockResolvedValueOnce({
      activities: [
        {
          id: 'a1',
          issue: '670000000000000000000055',
          issueId: 'FF-00000055',
          actor: null,
          action: 'issue_updated',
          changes: [{ field: 'title', previousValue: 'Old bug', newValue: 'New bug' }],
          createdAt: new Date().toISOString(),
        },
      ],
      pagination: { page: 1, limit: 20, totalItems: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    });

    render(<ActivityTimeline issueId="670000000000000000000055" />);
    await waitFor(() => {
      expect(screen.getByText('System / Removed User updated title')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /View change details/i }));
    expect(screen.getByText('Old bug')).toBeInTheDocument();
    expect(screen.getByText('New bug')).toBeInTheDocument();
  });

  it('renders Dashboard stats, zero state, deleted-issue non-links, and error retry state', async () => {
    const user = userEvent.setup();
    dashboardApi.getDashboardStatsApi.mockRejectedValueOnce({
      request: {},
    });
    dashboardApi.getDashboardActivityApi.mockResolvedValueOnce({ activities: [] });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Dashboard unavailable')).toBeInTheDocument();
    });

    // Zero-issue response
    dashboardApi.getDashboardStatsApi.mockResolvedValueOnce({
      overview: { totalIssues: 0, openIssues: 0, inProgressIssues: 0, resolvedIssues: 0, unassignedIssues: 0, resolutionRate: 0 },
      priorityDistribution: { low: 0, medium: 0, high: 0, critical: 0 },
      personal: { reportedByMe: 0, assignedToMe: 0, activeAssignedToMe: 0, resolvedAssignedToMe: 0 },
    });
    dashboardApi.getDashboardActivityApi.mockResolvedValueOnce({
      activities: [
        {
          id: 'd1',
          issue: '670000000000000000000099',
          issueId: 'FF-DEAD0001',
          issueTitle: null,
          issueDeleted: true,
          actor: { id: 'a1', name: 'Admin User', role: 'admin' },
          action: 'issue_deleted',
          changes: [],
          createdAt: new Date().toISOString(),
        },
      ],
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => {
      expect(screen.getByText('No issues recorded yet')).toBeInTheDocument();
    });
    expect(screen.getByText('No priority data available')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText(/Deleted issue \(audit tombstone\)/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'FF-DEAD0001' })).not.toBeInTheDocument();
  });
});
