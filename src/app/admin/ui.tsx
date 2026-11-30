export function Tbl({ head, children, min = 640 }: { head: React.ReactNode[]; children: React.ReactNode; min?: number }) {
  return (
    <div className="card overflow-x-auto">
      <table className="table-base" style={{ minWidth: min }}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className={`num mt-1.5 text-2xl font-bold ${tone === 'ok' ? 'text-success' : tone === 'warn' ? 'text-warning' : tone === 'bad' ? 'text-danger' : ''}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export const fmtTime = (d: Date | string | null) =>
  d ? new Date(new Date(d).getTime() + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ') + ' KST' : '—';

export const fmtBytes = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
