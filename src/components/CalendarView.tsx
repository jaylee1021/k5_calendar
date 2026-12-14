import { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Filter,
  List,
  MapPin,
  Plus,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import {
  ALL_GRADES,
  type EventCategory,
  type GradeLevel,
  type PTAEvent,
} from '../types';
import {
  formatEventDateRange,
  formatEventTimeRange,
  formatEventTimeShort,
  formatGrades,
  getEventDateSpan,
  getEventEndDate,
} from '../utils/format';
import { EventDetailModal } from './EventDetailModal';

interface CalendarViewProps {
  onOpenSignUp: (eventId: string) => void;
  onGoToAdminEvents: () => void;
  onCreateFormInAdmin: (eventId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  onOpenSignUp,
  onGoToAdminEvents,
  onCreateFormInAdmin,
}: CalendarViewProps) {
  const { events, eventCategories, getCategoryMeta, signUpForms } = usePTA();

  const today = new Date();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-indexed
  const [viewMode, setViewMode] = useState<'month' | 'list'>('month');
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | 'all'>('all');
  const [gradeFilter, setGradeFilter] = useState<GradeLevel | 'all'>('all');
  const [selectedEvent, setSelectedEvent] = useState<PTAEvent | null>(null);

  const formEventIds = useMemo(
    () => new Set(signUpForms.filter((f) => f.isOpen).map((f) => f.eventId)),
    [signUpForms]
  );

  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      if (categoryFilter !== 'all' && evt.category !== categoryFilter) return false;
      if (gradeFilter !== 'all' && !evt.grades.includes(gradeFilter)) return false;
      return true;
    });
  }, [events, categoryFilter, gradeFilter]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    // Leading days from previous month
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevDate = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        dateStr: toISODate(prevDate),
        dayNum: d,
        isCurrentMonth: false,
      });
    }

    // Days in current month
    for (let d = 1; d <= daysInMonth; d++) {
      const currDate = new Date(viewYear, viewMonth, d);
      cells.push({
        dateStr: toISODate(currDate),
        dayNum: d,
        isCurrentMonth: true,
      });
    }

    // Trailing days to complete 5 or 6 full rows
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const needed = 7 - remainder;
      for (let d = 1; d <= needed; d++) {
        const nextDate = new Date(viewYear, viewMonth + 1, d);
        cells.push({
          dateStr: toISODate(nextDate),
          dayNum: d,
          isCurrentMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const eventsByDate = useMemo(() => {
    const map: Record<
      string,
      { event: PTAEvent; dayIndex: number; totalDays: number }[]
    > = {};
    for (const evt of filteredEvents) {
      const span = getEventDateSpan(evt);
      span.forEach((dateStr, idx) => {
        if (!map[dateStr]) map[dateStr] = [];
        map[dateStr].push({ event: evt, dayIndex: idx + 1, totalDays: span.length });
      });
    }
    return map;
  }, [filteredEvents]);

  const todayStr = toISODate(today);

  const upcomingEvents = useMemo(() => {
    return filteredEvents
      .filter((e) => getEventEndDate(e) >= todayStr)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.allDay ? '' : a.startTime).localeCompare(b.allDay ? '' : b.startTime)
      );
  }, [filteredEvents, todayStr]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
  };

  return (
    <div className="space-y-6">
      {/* Page Hero / Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100/80 px-3 py-1 text-xs font-bold text-amber-900">
            Kindergarten – 5th Grade Community
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900">
            PTA Event Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Stay up to date on family nights, fundraisers, spirit days, and volunteer opportunities.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-1">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'month'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Agenda
            </button>
          </div>
          <button
            type="button"
            onClick={onGoToAdminEvents}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" />
            Add Event
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Filter className="h-3.5 w-3.5" />
            Category:
          </span>
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              categoryFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
            }`}
          >
            All
          </button>
          {eventCategories.map((meta) => {
            const active = categoryFilter === meta.id;
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => setCategoryFilter(meta.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : `${meta.bg} ${meta.text} ${meta.border} hover:opacity-80`
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : meta.dot}`} />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            Grade:
          </span>
          <button
            type="button"
            onClick={() => setGradeFilter('all')}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              gradeFilter === 'all'
                ? 'bg-brand-700 text-white'
                : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
            }`}
          >
            K5
          </button>
          {ALL_GRADES.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(g)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                gradeFilter === g
                  ? 'bg-brand-700 text-white'
                  : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Main Calendar or Agenda */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className={viewMode === 'month' ? 'xl:col-span-9' : 'xl:col-span-12'}>
          {viewMode === 'month' ? (
            <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
              {/* Month Toolbar */}
              <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
                <h2 className="font-display text-xl font-bold text-slate-900">
                  {monthLabel}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleJumpToday}
                    className="rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F0E8]"
                  >
                    Today
                  </button>
                  <div className="inline-flex overflow-hidden rounded-lg border border-[#D6CFC2] bg-white">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="p-1.5 text-slate-600 transition hover:bg-[#F4F0E8]"
                      aria-label="Previous month"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="border-l border-[#E7E2D8] p-1.5 text-slate-600 transition hover:bg-[#F4F0E8]"
                      aria-label="Next month"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-[#EFEAE0] bg-[#FCFBF8]">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="py-2.5 text-center text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 divide-x divide-y divide-[#EFEAE0]">
                {calendarDays.map((cell) => {
                  const dayEvents = eventsByDate[cell.dateStr] ?? [];
                  const isToday = cell.dateStr === todayStr;

                  return (
                    <div
                      key={cell.dateStr}
                      className={`min-h-[112px] p-2 transition ${
                        cell.isCurrentMonth ? 'bg-white' : 'bg-[#FAF8F4]/70 text-slate-400'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                            isToday
                              ? 'bg-brand-700 text-white'
                              : cell.isCurrentMonth
                              ? 'text-slate-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {dayEvents.map(({ event: evt, dayIndex, totalDays }) => {
                          const meta = getCategoryMeta(evt.category);
                          const hasOpenForm = formEventIds.has(evt.id);
                          return (
                            <button
                              key={`${evt.id}-${cell.dateStr}`}
                              type="button"
                              onClick={() => setSelectedEvent(evt)}
                              className={`group block w-full rounded-lg border px-2 py-1 text-left text-[11px] font-semibold transition hover:shadow-xs ${meta.bg} ${meta.text} ${meta.border}`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate">{evt.title}</span>
                                {hasOpenForm && (
                                  <ClipboardCheck
                                    className="h-3 w-3 shrink-0 opacity-80"
                                    aria-label="Sign-up open"
                                  />
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] font-medium opacity-75">
                                <span>{formatEventTimeShort(evt)}</span>
                                {totalDays > 1 && (
                                  <span className="shrink-0 font-bold">
                                    Day {dayIndex}/{totalDays}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Agenda List View */
            <div className="space-y-3">
              {filteredEvents.length === 0 ? (
                <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center">
                  <p className="font-display text-lg font-bold text-slate-800">
                    No events match your filters
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Try clearing the grade or category filter to see all PTA events.
                  </p>
                </div>
              ) : (
                filteredEvents.map((evt) => {
                  const meta = getCategoryMeta(evt.category);
                  const hasOpenForm = formEventIds.has(evt.id);
                  return (
                    <div
                      key={evt.id}
                      onClick={() => setSelectedEvent(evt)}
                      className="flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs transition hover:border-brand-300 hover:shadow-sm sm:flex-row sm:items-center"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                          <span className="rounded-full bg-[#F4F0E8] px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {formatGrades(evt.grades)}
                          </span>
                          {hasOpenForm && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
                              <ClipboardCheck className="h-3.5 w-3.5" />
                              Sign-Up Open
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-xl font-bold text-slate-900">
                          {evt.title}
                        </h3>
                        <p className="line-clamp-2 text-sm text-slate-600">
                          {evt.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3.5 w-3.5 text-brand-700" />
                            {formatEventDateRange(evt)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-brand-700" />
                            {formatEventTimeRange(evt)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-brand-700" />
                            {evt.location}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {hasOpenForm && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSignUp(evt.id);
                            }}
                            className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-800"
                          >
                            Sign Up
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Upcoming Highlights Sidebar (shown alongside Month grid) */}
        {viewMode === 'month' && (
          <aside className="space-y-4 xl:col-span-3">
            <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Coming Up Next
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any event for details & sign-up links.
              </p>

              <div className="mt-4 space-y-3">
                {upcomingEvents.slice(0, 5).map((evt) => {
                  const meta = getCategoryMeta(evt.category);
                  const hasOpenForm = formEventIds.has(evt.id);
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => setSelectedEvent(evt)}
                      className="block w-full rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-3 text-left transition hover:border-brand-300 hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-brand-700">
                          {formatEventDateRange(evt)}
                        </span>
                        <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                      </div>
                      <div className="mt-1 text-sm font-bold text-slate-900">
                        {evt.title}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                        <span>{formatEventTimeShort(evt)}</span>
                        {hasOpenForm && (
                          <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                            <ClipboardCheck className="h-3 w-3" />
                            Sign-Up
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
                {upcomingEvents.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-500">
                    No upcoming events matching filters.
                  </p>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      <EventDetailModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onOpenSignUp={onOpenSignUp}
        onCreateFormInAdmin={onCreateFormInAdmin}
      />
    </div>
  );
}

function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

