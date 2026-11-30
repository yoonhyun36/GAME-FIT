import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export function SectionHeader({
  title,
  description,
  href,
  hrefLabel = '전체 보기',
  aside,
  className,
  id,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
  aside?: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div id={id} className={cn('mb-4 flex flex-wrap items-end justify-between gap-3 scroll-mt-28', className)}>
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight sm:text-xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      <div className="flex items-center gap-2">
        {aside}
        {href && (
          <Link href={href} className="focus-ring inline-flex items-center gap-0.5 rounded text-sm text-muted hover:text-fg">
            {hrefLabel}
            <ChevronRight size={16} />
          </Link>
        )}
      </div>
    </div>
  );
}

export function PageHeader({ title, description, children, icon }: { title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
          {icon}
          {title}
        </h1>
        {description && <p className="mt-2 max-w-3xl text-sm text-muted sm:text-base">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatTile({
  label,
  value,
  sub,
  tone = 'default',
  icon,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: 'default' | 'success' | 'danger' | 'primary' | 'warning';
  icon?: React.ReactNode;
  className?: string;
}) {
  const toneCls = { default: '', success: 'text-success', danger: 'text-danger', primary: 'text-primary', warning: 'text-warning' }[tone];
  return (
    <div className={cn('card p-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        {icon && <span className="text-subtle">{icon}</span>}
      </div>
      <div className={cn('num mt-2 text-2xl font-bold tracking-tight', toneCls)}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}
