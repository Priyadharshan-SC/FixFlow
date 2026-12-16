import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ISSUE_STATUS_META } from '../../constants/issue.constants.js';

export function StatusChart({ overview }) {
  const totalIssues = overview?.totalIssues ?? 0;
  const chartData = [
    { name: 'Open', value: overview?.openIssues ?? 0, color: ISSUE_STATUS_META.open.chartColor },
    {
      name: 'In Progress',
      value: overview?.inProgressIssues ?? 0,
      color: ISSUE_STATUS_META.in_progress.chartColor,
    },
    {
      name: 'Resolved',
      value: overview?.resolvedIssues ?? 0,
      color: ISSUE_STATUS_META.resolved.chartColor,
    },
  ];

  return (
    <section
      aria-labelledby="status-chart-heading"
      className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-5 flex flex-col justify-between"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 id="status-chart-heading" className="text-sm font-semibold text-[var(--ff-text)]">
          Status Distribution
        </h2>
        <span className="text-xs text-[var(--ff-text-muted)]">Total: {totalIssues}</span>
      </div>

      {totalIssues === 0 ? (
        <div className="h-[200px] flex items-center justify-center text-xs text-[var(--ff-text-muted)] border border-dashed border-[var(--ff-border)] rounded-md">
          No issues recorded yet
        </div>
      ) : (
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height={200} minWidth={180} minHeight={180}>
            <PieChart>
              <Pie
                data={chartData.filter((item) => item.value > 0)}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={52}
                outerRadius={76}
                paddingAngle={2}
                stroke="none"
              >
                {chartData
                  .filter((item) => item.value > 0)
                  .map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--ff-elevated)',
                  borderColor: 'var(--ff-border)',
                  borderRadius: '6px',
                  fontSize: '12px',
                  color: 'var(--ff-text)',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      <ul className="mt-3 grid grid-cols-3 gap-2 pt-3 border-t border-[var(--ff-border)] text-xs">
        {chartData.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-1.5">
            <span className="flex items-center gap-1.5 text-[var(--ff-text-secondary)] truncate">
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full shrink-0"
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
