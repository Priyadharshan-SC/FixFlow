import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ISSUE_PRIORITY_META } from '../../constants/issue.constants.js';

export function PriorityChart({ priorityDistribution, totalIssues = 0 }) {
  const data = [
    {
      name: 'Critical',
      value: priorityDistribution?.critical ?? 0,
      color: ISSUE_PRIORITY_META.critical.chartColor,
    },
    {
      name: 'High',
      value: priorityDistribution?.high ?? 0,
      color: ISSUE_PRIORITY_META.high.chartColor,
    },
    {
      name: 'Medium',
      value: priorityDistribution?.medium ?? 0,
      color: ISSUE_PRIORITY_META.medium.chartColor,
    },
    {
      name: 'Low',
      value: priorityDistribution?.low ?? 0,
      color: ISSUE_PRIORITY_META.low.chartColor,
    },
  ];

  return (
    <section
      aria-labelledby="priority-chart-heading"
      className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 id="priority-chart-heading" className="text-sm font-semibold text-[var(--ff-text)]">
          Priority Breakdown
        </h2>
        <span className="text-xs text-[var(--ff-text-muted)]">By severity</span>
      </div>

      {totalIssues === 0 ? (
        <div className="h-[200px] flex items-center justify-center text-xs text-[var(--ff-text-muted)] border border-dashed border-[var(--ff-border)] rounded-md">
          No priority data available
        </div>
      ) : (
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height={200} minWidth={180} minHeight={180}>
            <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <XAxis type="number" allowDecimals={false} hide />
              <YAxis
                type="category"
                dataKey="name"
                width={64}
                tick={{ fill: 'var(--ff-text-secondary)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--ff-elevated)', opacity: 0.45 }}
                contentStyle={{
                  backgroundColor: 'var(--ff-elevated)',
                  borderColor: 'var(--ff-border)',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: 'var(--ff-text)',
                }}
              />
              <Bar dataKey="value" name="Issues" radius={[0, 4, 4, 0]} barSize={18}>
                {data.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <ul className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[var(--ff-border)] text-xs">
        {data.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5 text-[var(--ff-text-secondary)]">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span className="font-mono font-semibold text-[var(--ff-text)]">{item.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
