/* Display-only formatting helpers. Strictly zero local money arithmetic.
 * All Indian digit grouping is performed by string slicing in @karm/shared/groupDigits. */
import {
  formatIndianCompact,
  formatIndianGrouping,
  formatZohoMoney,
} from '@karm/shared';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function inr(value: string | number, decimals?: number): string {
  return formatZohoMoney(String(value ?? ''), '₹', decimals);
}

export function inrCompact(value: string | number): string {
  return formatIndianCompact(String(value ?? ''), '₹');
}

export function numberString(value: string | number): string {
  const text = String(value ?? '').trim();
  if (!text) return '0';
  return formatIndianGrouping(text) || text;
}

export function shortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(date);
}

export function longDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

export function dueLabel(value: string, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  if (days === -1) return '1 day overdue';
  if (days < 0) return `${Math.abs(days)} days overdue`;
  return `Due in ${days} days`;
}

export function dayGreeting(now = new Date()): string {
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(now);
  const hour = Number.parseInt(hourStr, 10) % 24;
  if (hour < 5) return 'Late shift';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function timeStamp(date = new Date()): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

/** Formats ISO timestamps as YYYY-MM-DD HH:MM:SS without mangling human labels like "04:24 IST". */
export function formatAsOfLabel(value: string): string {
  const trimmed = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    return trimmed.slice(0, 19).replace('T', ' ');
  }
  return trimmed;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

export const TONE_TEXT: Record<string, string> = {
  cyan: 'text-cyan-300',
  violet: 'text-violet-300',
  amber: 'text-amber-300',
  rose: 'text-rose-300',
  sage: 'text-teal-300',
  neutral: 'text-slate-300',
};

export const TONE_BG: Record<string, string> = {
  cyan: 'bg-cyan-400',
  violet: 'bg-violet-400',
  amber: 'bg-amber-400',
  rose: 'bg-rose-400',
  sage: 'bg-teal-400',
  neutral: 'bg-slate-400',
};

export const TONE_RING: Record<string, string> = {
  cyan: 'border-cyan-400/30',
  violet: 'border-violet-400/30',
  amber: 'border-amber-400/30',
  rose: 'border-rose-400/30',
  sage: 'border-teal-400/30',
  neutral: 'border-white/15',
};
