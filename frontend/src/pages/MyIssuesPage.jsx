import { Plus } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { IssuesExplorer } from '../components/issues/IssuesExplorer.jsx';
import { Button } from '../components/ui/Button.jsx';

export function MyIssuesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'reported' ? 'reported' : 'assigned';

  const handleTabChange = (nextTab) => {
    const next = new URLSearchParams();
    next.set('tab', nextTab);
    setSearchParams(next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Personal issue views"
          className="inline-flex p-1 rounded-lg bg-[var(--ff-surface)] border border-[var(--ff-border)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'assigned'}
            onClick={() => handleTabChange('assigned')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'assigned'
                ? 'bg-[var(--ff-primary)] text-white'
                : 'text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]'
            }`}
          >
            Assigned to me
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'reported'}
            onClick={() => handleTabChange('reported')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'reported'
                ? 'bg-[var(--ff-primary)] text-white'
                : 'text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)]'
            }`}
          >
            Reported by me
          </button>
        </div>

        <Link to="/issues/new">
          <Button size="sm">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Issue
          </Button>
        </Link>
      </div>

      <IssuesExplorer
        fixedScope={activeTab === 'assigned' ? 'assignedToMe' : 'reportedByMe'}
        emptyTitle={
          activeTab === 'assigned'
            ? 'No issues assigned to you'
            : 'You have not reported any issues yet'
        }
        emptyDescription={
          activeTab === 'assigned'
            ? 'Issues assigned to your account will appear here.'
            : 'Report a bug or incident to track its progress.'
        }
      />
    </div>
  );
}
