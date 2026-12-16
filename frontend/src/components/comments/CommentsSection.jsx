import { useCallback, useEffect, useId, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { addCommentApi, listCommentsApi } from '../../api/comments.api.js';
import { COMMENT_DEFAULT_LIMIT, COMMENT_MAX_LENGTH } from '../../constants/activity.constants.js';
import { useToast } from '../../context/ToastContext.jsx';
import { extractApiError, isRequestCanceled } from '../../utils/errors.js';
import { formatDateTime, formatRelativeTime } from '../../utils/formatters.js';
import { validateCommentContent } from '../../utils/validation.js';
import { Avatar } from '../ui/Avatar.jsx';
import { Button } from '../ui/Button.jsx';
import { EmptyState } from '../ui/EmptyState.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { Pagination } from '../ui/Pagination.jsx';
import { Skeleton } from '../ui/Skeleton.jsx';

export function CommentsSection({ issueId, onCommentAdded }) {
  const { showToast } = useToast();
  const textareaId = useId();
  const errorId = `${textareaId}-error`;

  const [comments, setComments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [content, setContent] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchComments = useCallback(
    async (targetPage, signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const data = await listCommentsApi(
          issueId,
          { page: targetPage, limit: COMMENT_DEFAULT_LIMIT },
          { signal },
        );
        if (signal?.aborted) return;
        setComments(data.comments ?? []);
        setPagination(data.pagination ?? null);
      } catch (err) {
        if (isRequestCanceled(err)) return;
        setLoadError(extractApiError(err, 'Unable to load comments').message);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [issueId],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchComments(page, controller.signal);
    return () => controller.abort();
  }, [fetchComments, page, revision]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const validationErr = validateCommentContent(content);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setFormError('');
    setSubmitting(true);
    try {
      await addCommentApi(issueId, content.trim());
      setContent('');
      showToast({ variant: 'success', message: 'Comment added.' });
      setPage(1);
      setRevision(value => value + 1);
      onCommentAdded?.();
    } catch (err) {
      const apiErr = extractApiError(err, 'Failed to add comment');
      setFormError(apiErr.message);
      showToast({ variant: 'error', message: apiErr.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-labelledby="comments-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="comments-heading" className="text-sm font-semibold text-[var(--ff-text)]">
          Discussion{pagination ? ` (${pagination.totalItems})` : ''}
        </h2>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-4 space-y-3"
      >
        <label
          htmlFor={textareaId}
          className="block text-xs font-medium text-[var(--ff-text-secondary)]"
        >
          Add comment
        </label>
        <textarea
          id={textareaId}
          rows={3}
          maxLength={COMMENT_MAX_LENGTH}
          aria-invalid={Boolean(formError)}
          aria-describedby={formError ? errorId : undefined}
          placeholder="Share debugging notes, root cause observations, or verification status…"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (formError) setFormError('');
          }}
          className={`w-full p-2.5 text-sm rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] placeholder:text-[var(--ff-text-muted)] border resize-y ${
            formError
              ? 'border-[var(--ff-error)]'
              : 'border-[var(--ff-border)] focus:border-[var(--ff-accent)]'
          }`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs">
            {formError ? (
              <p id={errorId} role="alert" className="text-[var(--ff-error)]">
                {formError}
              </p>
            ) : (
              <span className="text-[var(--ff-text-muted)] font-mono">
                {content.trim().length}/{COMMENT_MAX_LENGTH}
              </span>
            )}
          </div>
          <Button type="submit" size="sm" loading={submitting}>
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            {submitting ? 'Posting…' : 'Comment'}
          </Button>
        </div>
      </form>

      {loading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={() => setRevision(value => value + 1)} />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title="No comments yet"
          description="Be the first team member to post context or findings on this issue."
        />
      ) : (
        <div className="space-y-3">
          <ul className="space-y-2.5">
            {comments.map((comment) => (
              <li
                key={comment.id}
                className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar name={comment.author?.name} role={comment.author?.role} size="xs" />
                    <span className="text-xs font-medium text-[var(--ff-text)] truncate">
                      {comment.author?.name || 'Unknown User'}
                    </span>
                    {comment.author?.role && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--ff-elevated)] text-[var(--ff-text-muted)] capitalize">
                        {comment.author.role}
                      </span>
                    )}
                  </div>
                  <time
                    dateTime={comment.createdAt}
                    title={formatDateTime(comment.createdAt)}
                    className="text-[11px] text-[var(--ff-text-muted)] whitespace-nowrap"
                  >
                    {formatRelativeTime(comment.createdAt)}
                  </time>
                </div>
                <p className="text-sm text-[var(--ff-text-secondary)] whitespace-pre-wrap break-words">
                  {comment.content}
                </p>
              </li>
            ))}
          </ul>

          <Pagination
            pagination={pagination}
            itemLabel="comments"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </div>
      )}
    </section>
  );
}
