import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { speak, stopSpeaking, subscribeSpeaking } from './audio';
import type { Mastery } from '../domain/srs';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  variant = 'primary',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: 'bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-300',
    secondary: 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-600 dark:hover:bg-slate-700',
    ghost: 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
    danger: 'bg-red-600 text-white hover:bg-red-700',
  };
  return (
    <button
      className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 font-medium transition-colors disabled:cursor-not-allowed', styles[variant], className)}
      {...rest}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl bg-white p-4 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700', className)}>{children}</div>;
}

export function Page({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-28 md:pb-10">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{title}</h1>
        {actions}
      </div>
      {children}
    </div>
  );
}

export function Ko({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span lang="ko" className={cx('font-ko', className)}>
      {children}
    </span>
  );
}

export function PlayButton({ text, label = '播放发音', className, size = 'md', speed }: { text: string; label?: string; className?: string; size?: 'sm' | 'md' | 'lg'; speed?: number }) {
  const [active, setActive] = useState(false);
  useEffect(() => subscribeSpeaking((cur) => setActive(cur === text)), [text]);
  const dims = { sm: 'h-8 w-8', md: 'h-11 w-11', lg: 'h-14 w-14' }[size];
  return (
    <button
      type="button"
      aria-label={active ? '停止播放' : label}
      title={active ? '停止播放' : label}
      onClick={(e) => {
        e.stopPropagation();
        if (active) stopSpeaking();
        else void speak(text, speed);
      }}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-colors',
        active
          ? 'bg-blue-600 text-white ring-2 ring-blue-300 dark:ring-blue-700'
          : 'bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950 dark:text-blue-300',
        dims,
        className,
      )}
    >
      {active ? (
        <svg viewBox="0 0 24 24" className="h-2/5 w-2/5" fill="currentColor" aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-1/2 w-1/2" fill="currentColor" aria-hidden="true">
          <path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
        </svg>
      )}
    </button>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700', className)}>
      <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }} />
    </div>
  );
}

export const MASTERY_STYLE: Record<Mastery, string> = {
  new: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  learning: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  familiar: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
  mastered: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
};

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', className)}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-center text-slate-500">{children}</p>;
}
