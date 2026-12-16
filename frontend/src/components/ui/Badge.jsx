import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  Clock3,
  Equal,
} from 'lucide-react';
import { getPriorityMeta, getStatusMeta } from '../../utils/formatters.js';

export function Badge({ children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = getStatusMeta(status);
  let Icon = Circle;
  if (status === 'in_progress') Icon = Clock3;
  if (status === 'resolved') Icon = CheckCircle2;

  return (
    <Badge className={meta.badgeClass}>
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}

export function PriorityBadge({ priority }) {
  const meta = getPriorityMeta(priority);
  let Icon = Equal;
  if (priority === 'low') Icon = ArrowDown;
  if (priority === 'high') Icon = ArrowUp;
  if (priority === 'critical') Icon = AlertTriangle;

  return (
    <Badge className={meta.badgeClass}>
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}
