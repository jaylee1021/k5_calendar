import { ALL_GRADES, type GradeLevel, type PTAEvent, type SignUpForm } from '../types';
import { buildICSRRule } from './recurrence';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrencyCompact(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateLong(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function getEventEndDate(
  event: Pick<PTAEvent, 'date' | 'endDate'>
): string {
  return event.endDate && event.endDate > event.date ? event.endDate : event.date;
}

export function getTodayLocalDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isPastEvent(
  event: Pick<PTAEvent, 'date' | 'endDate' | 'recurrence'>,
  todayStr: string = getTodayLocalDateStr()
): boolean {
  if (event.recurrence) {
    return Boolean(event.recurrence.untilDate && event.recurrence.untilDate < todayStr);
  }
  return getEventEndDate(event) < todayStr;
}

/**
 * True when a sign-up form has a deadline date and today is strictly after that date
 * (remains open through the end of the deadline date itself).
 */
export function isSignUpDeadlinePassed(
  deadline?: string,
  todayStr: string = getTodayLocalDateStr()
): boolean {
  const clean = deadline?.trim();
  return Boolean(clean && clean < todayStr);
}

/**
 * Effective open status for a sign-up form: must be marked open AND not past its deadline.
 */
export function isSignUpFormOpen(
  form: Pick<SignUpForm, 'isOpen' | 'deadline'>,
  todayStr: string = getTodayLocalDateStr()
): boolean {
  return form.isOpen && !isSignUpDeadlinePassed(form.deadline, todayStr);
}

export function isMultiDayEvent(
  event: Pick<PTAEvent, 'date' | 'endDate'>
): boolean {
  return Boolean(event.endDate && event.endDate > event.date);
}

export function getEventDateSpan(
  event: Pick<PTAEvent, 'date' | 'endDate'>
): string[] {
  if (!event.date) return [];
  const end = getEventEndDate(event);
  if (end === event.date) return [event.date];

  const [sy, sm, sd] = event.date.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const curr = new Date(sy, sm - 1, sd);
  const last = new Date(ey, em - 1, ed);
  const dates: string[] = [];

  let safety = 0;
  while (curr <= last && safety < 366) {
    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, '0');
    const d = String(curr.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    curr.setDate(curr.getDate() + 1);
    safety++;
  }
  return dates;
}

export function formatEventDateRange(
  event: Pick<PTAEvent, 'date' | 'endDate'>
): string {
  if (!event.date) return '';
  if (!isMultiDayEvent(event)) {
    return formatDateLong(event.date);
  }
  const end = getEventEndDate(event);
  const [sy, sm, sd] = event.date.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const startObj = new Date(sy, sm - 1, sd);
  const endObj = new Date(ey, em - 1, ed);

  if (sy === ey) {
    const startPart = startObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const endPart = endObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${startPart} – ${endPart}`;
  }

  return `${formatDateLong(event.date)} – ${formatDateLong(end)}`;
}

export function formatTime(time24: string): string {
  if (!time24) return '';
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr} ${suffix}`;
}

export function formatEventTimeRange(
  event: Pick<PTAEvent, 'allDay' | 'startTime' | 'endTime'>
): string {
  if (event.allDay) return 'All day';
  return `${formatTime(event.startTime)} – ${formatTime(event.endTime)}`;
}

export function formatEventTimeShort(
  event: Pick<PTAEvent, 'allDay' | 'startTime'>
): string {
  if (event.allDay) return 'All day';
  return formatTime(event.startTime);
}

export function formatGrades(grades: GradeLevel[]): string {
  if (!grades || grades.length === 0) {
    return '';
  }
  if (grades.length === ALL_GRADES.length) {
    return 'All Grades (K5)';
  }
  return `Grades ${grades.join(', ')}`;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadICS(event: PTAEvent): void {
  const cleanStartDate = event.date.replace(/-/g, '');
  const effectiveEndDate = getEventEndDate(event);
  const cleanEndDate = effectiveEndDate.replace(/-/g, '');
  const escapeICS = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  let dtStartLine: string;
  let dtEndLine: string;

  if (event.allDay) {
    const [y, m, d] = effectiveEndDate.split('-').map(Number);
    const nextDay = new Date(y, m - 1, d + 1);
    const nextDateStr = `${nextDay.getFullYear()}${String(nextDay.getMonth() + 1).padStart(2, '0')}${String(nextDay.getDate()).padStart(2, '0')}`;
    dtStartLine = `DTSTART;VALUE=DATE:${cleanStartDate}`;
    dtEndLine = `DTEND;VALUE=DATE:${nextDateStr}`;
  } else {
    const start = event.startTime.replace(':', '') + '00';
    const end = event.endTime.replace(':', '') + '00';
    dtStartLine = `DTSTART:${cleanStartDate}T${start}`;
    dtEndLine = `DTEND:${cleanEndDate}T${end}`;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TCPC K5//EN',
    'BEGIN:VEVENT',
    `UID:${event.id}@tcpck5pta.org`,
    dtStartLine,
    dtEndLine,
    ...(event.recurrence ? [buildICSRRule(event.date, event.recurrence)] : []),
    `SUMMARY:${escapeICS(event.title)}`,
    `LOCATION:${escapeICS(event.location)}`,
    `DESCRIPTION:${escapeICS(event.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean)[][]): void {
  const escapeCell = (cell: string | number | boolean) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

