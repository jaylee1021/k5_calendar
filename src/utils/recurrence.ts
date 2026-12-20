import type { EventRecurrence, PTAEvent, WeekOfMonth } from '../types';

export const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const WEEKDAY_ICS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

export const WEEK_OF_MONTH_OPTIONS: { value: WeekOfMonth; label: string }[] = [
  { value: 1, label: '1st' },
  { value: 2, label: '2nd' },
  { value: 3, label: '3rd' },
  { value: 4, label: '4th' },
  { value: -1, label: 'Last' },
];

function parseDateParts(dateStr: string): [number, number, number] {
  const [y, m, d] = dateStr.split('-').map(Number);
  return [y, m, d];
}

function toISODate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dayStr = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dayStr}`;
}

function addDaysISO(dateStr: string, days: number): string {
  const [y, m, d] = parseDateParts(dateStr);
  return toISODate(y, m - 1, d + days);
}

function diffDaysISO(startStr: string, endStr: string): number {
  const [sy, sm, sd] = parseDateParts(startStr);
  const [ey, em, ed] = parseDateParts(endStr);
  const s = Date.UTC(sy, sm - 1, sd);
  const e = Date.UTC(ey, em - 1, ed);
  return Math.max(0, Math.round((e - s) / 86400000));
}

export function getOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function getWeekdayAndOrdinalFromDate(dateStr: string): {
  weekday: number;
  weekOfMonth: WeekOfMonth;
} {
  if (!dateStr) return { weekday: 0, weekOfMonth: 1 };
  const [y, m, d] = parseDateParts(dateStr);
  const dt = new Date(y, m - 1, d);
  const weekday = dt.getDay();
  const nth = Math.ceil(d / 7);
  const daysInMonth = new Date(y, m, 0).getDate();
  // If it's the 5th occurrence, default to Last (-1); otherwise 1..4
  if (nth >= 5) {
    return { weekday, weekOfMonth: -1 };
  }
  // Keep exact 1..4 (even if 4th happens to be last, users can pick "Last" explicitly if they prefer)
  void daysInMonth;
  return { weekday, weekOfMonth: nth as WeekOfMonth };
}

/**
 * Compute the exact date (YYYY-MM-DD) for the Nth (or Last) weekday of a given year & 0-indexed month.
 */
export function getNthWeekdayOfMonth(
  year: number,
  monthIndex: number,
  weekday: number,
  weekOfMonth: WeekOfMonth
): string | null {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  if (weekOfMonth === -1) {
    const lastDow = new Date(year, monthIndex, daysInMonth).getDay();
    const diff = (lastDow - weekday + 7) % 7;
    const day = daysInMonth - diff;
    return toISODate(year, monthIndex, day);
  }

  const firstDow = new Date(year, monthIndex, 1).getDay();
  const offset = (weekday - firstDow + 7) % 7;
  const day = 1 + offset + (weekOfMonth - 1) * 7;
  if (day > daysInMonth) return null;
  return toISODate(year, monthIndex, day);
}

export function formatRecurrenceSummary(
  event: Pick<PTAEvent, 'date' | 'recurrence'>
): string {
  const rec = event.recurrence;
  if (!rec) return '';

  const fallback = getWeekdayAndOrdinalFromDate(event.date);
  const weekday = rec.weekday ?? fallback.weekday;
  const weekdayName = WEEKDAY_NAMES[weekday] ?? 'Sunday';
  const weekOfMonth = rec.weekOfMonth ?? fallback.weekOfMonth;

  let base = '';
  switch (rec.frequency) {
    case 'weekly':
      base = `Every ${weekdayName}`;
      break;
    case 'biweekly':
      base = `Every 2 weeks on ${weekdayName}`;
      break;
    case 'monthly-weekday': {
      const ordLabel =
        WEEK_OF_MONTH_OPTIONS.find((o) => o.value === weekOfMonth)?.label ?? '1st';
      base = `${ordLabel} ${weekdayName} of every month`;
      break;
    }
    case 'monthly-date': {
      const [, , d] = parseDateParts(event.date);
      base = `Monthly on the ${getOrdinal(d)}`;
      break;
    }
  }

  if (rec.untilDate) {
    const [y, m, d] = parseDateParts(rec.untilDate);
    const formatted = new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${base} (until ${formatted})`;
  }

  return base;
}

export interface EventOccurrence {
  date: string;
  endDate?: string;
}

/**
 * Expand all occurrences of an event whose dates overlap [rangeStart, rangeEnd] (inclusive).
 */
export function expandEventOccurrencesInRange(
  event: PTAEvent,
  rangeStart: string,
  rangeEnd: string
): EventOccurrence[] {
  const durationDays =
    event.endDate && event.endDate > event.date
      ? diffDaysISO(event.date, event.endDate)
      : 0;

  if (!event.recurrence) {
    const evtEnd = durationDays > 0 ? event.endDate! : event.date;
    if (evtEnd < rangeStart || event.date > rangeEnd) return [];
    return [{ date: event.date, endDate: durationDays > 0 ? evtEnd : undefined }];
  }

  const rec = event.recurrence;
  const effectiveMaxEnd =
    rec.untilDate && rec.untilDate < rangeEnd ? rec.untilDate : rangeEnd;

  if (effectiveMaxEnd < event.date) return [];

  const results: EventOccurrence[] = [];
  const pushIfOverlaps = (occStart: string) => {
    if (occStart < event.date || occStart > effectiveMaxEnd) return;
    const occEnd = durationDays > 0 ? addDaysISO(occStart, durationDays) : occStart;
    if (occEnd >= rangeStart && occStart <= rangeEnd) {
      results.push({
        date: occStart,
        endDate: durationDays > 0 ? occEnd : undefined,
      });
    }
  };

  if (rec.frequency === 'weekly' || rec.frequency === 'biweekly') {
    const stepDays = rec.frequency === 'weekly' ? 7 : 14;
    const targetWeekday = rec.weekday ?? getWeekdayAndOrdinalFromDate(event.date).weekday;
    const [sy, sm, sd] = parseDateParts(event.date);
    const startDow = new Date(sy, sm - 1, sd).getDay();
    const alignOffset = (targetWeekday - startDow + 7) % 7;
    let firstOcc = addDaysISO(event.date, alignOffset);

    // Fast-forward to near rangeStart - durationDays
    const scanStart = addDaysISO(rangeStart, -durationDays);
    if (firstOcc < scanStart) {
      const gap = diffDaysISO(firstOcc, scanStart);
      const jumps = Math.floor(gap / stepDays);
      firstOcc = addDaysISO(firstOcc, jumps * stepDays);
    }

    let curr = firstOcc;
    let guard = 0;
    while (curr <= effectiveMaxEnd && guard < 400) {
      pushIfOverlaps(curr);
      curr = addDaysISO(curr, stepDays);
      guard++;
    }
    return results;
  }

  if (rec.frequency === 'monthly-weekday') {
    const fallback = getWeekdayAndOrdinalFromDate(event.date);
    const weekday = rec.weekday ?? fallback.weekday;
    const weekOfMonth = rec.weekOfMonth ?? fallback.weekOfMonth;

    const scanStart = addDaysISO(rangeStart, -durationDays);
    const iterStart = scanStart > event.date ? scanStart : event.date;
    const [sy, sm] = parseDateParts(iterStart);
    const [ey, em] = parseDateParts(effectiveMaxEnd);

    let y = sy;
    let m = sm - 1; // 0-indexed
    let guard = 0;
    while ((y < ey || (y === ey && m <= em - 1)) && guard < 120) {
      const occ = getNthWeekdayOfMonth(y, m, weekday, weekOfMonth);
      if (occ) pushIfOverlaps(occ);
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
      guard++;
    }
    return results;
  }

  if (rec.frequency === 'monthly-date') {
    const [, , targetDay] = parseDateParts(event.date);
    const scanStart = addDaysISO(rangeStart, -durationDays);
    const iterStart = scanStart > event.date ? scanStart : event.date;
    const [sy, sm] = parseDateParts(iterStart);
    const [ey, em] = parseDateParts(effectiveMaxEnd);

    let y = sy;
    let m = sm - 1;
    let guard = 0;
    while ((y < ey || (y === ey && m <= em - 1)) && guard < 120) {
      const daysInMonth = new Date(y, m + 1, 0).getDate();
      const clampedDay = Math.min(targetDay, daysInMonth);
      const occ = toISODate(y, m, clampedDay);
      pushIfOverlaps(occ);
      m++;
      if (m > 11) {
        m = 0;
        y++;
      }
      guard++;
    }
    return results;
  }

  return results;
}

/**
 * Get the next N occurrence start dates on or after `fromDate` (searching up to 24 months ahead).
 */
export function getNextOccurrences(
  event: Pick<PTAEvent, 'date' | 'endDate' | 'recurrence'>,
  fromDate: string,
  count = 3
): EventOccurrence[] {
  const startSearch = fromDate > event.date ? fromDate : event.date;
  const [y, m, d] = parseDateParts(startSearch);
  const horizonEnd = toISODate(y + 2, m - 1, d);
  const fakeEvent = event as PTAEvent;
  return expandEventOccurrencesInRange(fakeEvent, fromDate, horizonEnd).slice(0, count);
}

/**
 * Build RFC 5545 RRULE line for .ics calendar export.
 */
export function buildICSRRule(
  dateStr: string,
  recurrence: EventRecurrence
): string {
  const fallback = getWeekdayAndOrdinalFromDate(dateStr);
  const weekday = recurrence.weekday ?? fallback.weekday;
  const icsDay = WEEKDAY_ICS[weekday] ?? 'SU';
  const weekOfMonth = recurrence.weekOfMonth ?? fallback.weekOfMonth;

  const parts: string[] = [];
  switch (recurrence.frequency) {
    case 'weekly':
      parts.push('FREQ=WEEKLY', `BYDAY=${icsDay}`);
      break;
    case 'biweekly':
      parts.push('FREQ=WEEKLY', 'INTERVAL=2', `BYDAY=${icsDay}`);
      break;
    case 'monthly-weekday':
      parts.push('FREQ=MONTHLY', `BYDAY=${weekOfMonth}${icsDay}`);
      break;
    case 'monthly-date': {
      const [, , d] = parseDateParts(dateStr);
      parts.push('FREQ=MONTHLY', `BYMONTHDAY=${d}`);
      break;
    }
  }

  if (recurrence.untilDate) {
    parts.push(`UNTIL=${recurrence.untilDate.replace(/-/g, '')}T235959Z`);
  }

  return `RRULE:${parts.join(';')}`;
}
