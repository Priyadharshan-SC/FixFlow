import { Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IssuesExplorer } from '../components/issues/IssuesExplorer.jsx';
import { Button } from '../components/ui/Button.jsx';

export function IssuesPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--ff-text-secondary)]">
          Browse, search, filter, and triage all tracked engineering issues.
        </p>
        <Link to="/issues/new">
          <Button size="sm">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Issue
          </Button>
        </Link>
      </div>

      <IssuesExplorer />
    </div>
  );
}
