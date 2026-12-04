import React, { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { X } from 'lucide-react';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function formatINR(value) {
  const n = Number(value || 0);
  return `₹${n.toLocaleString('en-IN')}`;
}

export function formatShortINR(value) {
  const n = Number(value || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${n}`;
}

export function AnimatedNumber({ value = 0, prefix = '', suffix = '', decimals = 0 }) {
  const target = Number(value || 0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let start = null;
    const duration = 550;
    let raf;
    const step = (ts) => {
      if (!start) start = ts;
      const p = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(target * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString('en-IN');

  return (
    <span>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className,
  disabled,
  ...props
}) {
  const variants = {
    primary:
      'bg-gradient-to-r from-blue-600 to-indigo-600 text-white hover:from-blue-700 hover:to-indigo-700 shadow-sm hover:shadow-md hover:shadow-blue-500/20 border border-blue-600/80',
    secondary:
      'bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 border border-slate-200/90 shadow-2xs hover:border-slate-300',
    outline:
      'bg-white/60 text-blue-700 hover:bg-blue-50 border border-blue-200 hover:border-blue-300',
    danger:
      'bg-gradient-to-r from-rose-600 to-red-600 text-white hover:from-rose-700 hover:to-red-700 shadow-sm hover:shadow-rose-500/20 border border-red-600',
    ghost: 'bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 border border-transparent',
    emerald:
      'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700 shadow-sm hover:shadow-emerald-500/20 border border-emerald-600',
  };
  const sizes = {
    xs: 'px-2.5 py-1.5 text-xs rounded-lg',
    sm: 'px-3.5 py-1.5 text-xs rounded-xl',
    md: 'px-4 py-2 text-sm rounded-xl',
    lg: 'px-5 py-2.5 text-sm rounded-xl',
  };
  return (
    <button
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Card({ children, className, interactive = false, ...props }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur-xs shadow-[0_2px_10px_-3px_rgba(15,23,42,0.05)]',
        interactive && 'card-interactive cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }) {
  return <div className={cn('flex items-center justify-between gap-2 px-5 pt-4 pb-2', className)}>{children}</div>;
}

export function CardTitle({ children, className }) {
  return <h3 className={cn('text-sm font-bold text-slate-900 tracking-tight', className)}>{children}</h3>;
}

export function CardContent({ children, className }) {
  return <div className={cn('px-5 pb-5 pt-2', className)}>{children}</div>;
}

export function StatCard({
  title,
  value,
  subtext,
  icon: Icon,
  tone = 'blue',
  rightSlot,
  delayClass = '',
  onClick,
}) {
  const palette = {
    blue: {
      iconBg: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-blue-500/25',
      sub: 'text-blue-600',
      ring: 'hover:border-blue-300/80',
    },
    emerald: {
      iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/25',
      sub: 'text-emerald-600',
      ring: 'hover:border-emerald-300/80',
    },
    amber: {
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-amber-500/25',
      sub: 'text-amber-600',
      ring: 'hover:border-amber-300/80',
    },
    purple: {
      iconBg: 'bg-gradient-to-br from-purple-500 to-violet-600 text-white shadow-purple-500/25',
      sub: 'text-purple-600',
      ring: 'hover:border-purple-300/80',
    },
    rose: {
      iconBg: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-rose-500/25',
      sub: 'text-rose-600',
      ring: 'hover:border-rose-300/80',
    },
  };
  const p = palette[tone] || palette.blue;

  return (
    <Card
      onClick={onClick}
      className={cn(
        'p-5 card-interactive animate-fade-up flex items-center justify-between gap-3',
        p.ring,
        onClick && 'cursor-pointer',
        delayClass
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
          {Icon && (
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-xl shadow-md shrink-0', p.iconBg)}>
              <Icon className="h-4 w-4" />
            </span>
          )}
          <span className="truncate">{title}</span>
        </div>
        <div className="mt-2.5 text-2xl font-extrabold text-slate-900 tracking-tight truncate">
          {value}
        </div>
        {subtext && <div className={cn('mt-1 text-[11px] font-semibold', p.sub)}>{subtext}</div>}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </Card>
  );
}

export function Badge({ children, tone = 'slate', pulse = false, className }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200/80',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    amber: 'bg-amber-50 text-amber-700 border-amber-200/80',
    rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    purple: 'bg-purple-50 text-purple-700 border-purple-200/80',
  };
  const dotColor = {
    emerald: 'bg-emerald-500',
    blue: 'bg-blue-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
    purple: 'bg-purple-500',
    indigo: 'bg-indigo-500',
    slate: 'bg-slate-500',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize transition-colors',
        tones[tone] || tones.slate,
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className={cn('animate-ping absolute inline-flex h-full w-full rounded-full opacity-75', dotColor[tone])} />
          <span className={cn('relative inline-flex rounded-full h-1.5 w-1.5', dotColor[tone])} />
        </span>
      )}
      {children}
    </span>
  );
}

export function Input({ label, error, className, ...props }) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-slate-700">{label}</label>}
      <input
        className={cn(
          'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 hover:border-slate-300',
          error && 'border-red-400',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function Select({ label, children, className, ...props }) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-slate-700">{label}</label>}
      <select
        className={cn(
          'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 transition-all focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 hover:border-slate-300 cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

export function Textarea({ label, className, ...props }) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-semibold text-slate-700">{label}</label>}
      <textarea
        className={cn(
          'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-500/10 hover:border-slate-300',
          className
        )}
        {...props}
      />
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, size = 'lg' }) {
  if (!open) return null;
  const maxWidths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs transition-opacity"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'w-full rounded-2xl bg-white shadow-2xl border border-slate-200/90 overflow-hidden animate-scale-in',
          maxWidths[size]
        )}
      >
        <div className="flex items-start justify-between border-b border-slate-100 bg-gradient-to-r from-slate-50/80 to-white px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[78vh] overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-2xl bg-slate-200/60 p-1.5 border border-slate-200/80 backdrop-blur-xs">
      {tabs.map((t) => {
        const isActive = active === t.key;
        return (
          <button
            key={t.key}
            onClick={() => onChange(t.key)}
            className={cn(
              'rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer flex items-center gap-1.5',
              isActive
                ? 'bg-white text-blue-700 shadow-sm ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            )}
          >
            {t.icon && <t.icon className={cn('h-3.5 w-3.5', isActive ? 'text-blue-600' : 'text-slate-400')} />}
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-5 animate-fade-up">
      <div className="h-24 rounded-2xl skeleton-shimmer" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-28 rounded-2xl skeleton-shimmer" />
        ))}
      </div>
      <div className="h-72 rounded-2xl skeleton-shimmer" />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center animate-fade-up">
      {Icon && (
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 text-blue-600 border border-blue-100">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h4 className="text-sm font-bold text-slate-900">{title}</h4>
      {description && <p className="mt-1 max-w-sm text-xs text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
