import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  DollarSign,
  Edit3,
  Filter,
  Plus,
  Repeat,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import {
  ALL_GRADES,
  CATEGORY_COLOR_PRESETS,
  type EventCategory,
  type EventCategoryItem,
  type EventRecurrence,
  type GradeLevel,
  type PTAEvent,
  type RecurrenceFrequency,
  type WeekOfMonth,
} from '../../types';
import {
  formatDateShort,
  formatEventDateRange,
  formatEventTimeShort,
  formatGrades,
  getTodayLocalDateStr,
  isMultiDayEvent,
  isPastEvent,
} from '../../utils/format';
import {
  formatRecurrenceSummary,
  getNextOccurrences,
  getOrdinal,
  getWeekdayAndOrdinalFromDate,
  WEEK_OF_MONTH_OPTIONS,
  WEEKDAY_NAMES,
} from '../../utils/recurrence';

interface AdminEventsTabProps {
  initialEditEventId?: string | null;
  onOpenFormBuilderForEvent: (eventId: string) => void;
  onViewEventOnCalendar?: (eventId: string) => void;
}

const ADD_NEW_CATEGORY_VALUE = '__add_new_category__';

const emptyEventForm = {
  title: '',
  isMultiDay: false,
  date: new Date().toISOString().slice(0, 10),
  endDate: new Date().toISOString().slice(0, 10),
  allDay: false,
  startTime: '18:00',
  endTime: '19:30',
  location: '',
  category: '' as EventCategory,
  grades: [...ALL_GRADES] as GradeLevel[],
  organizer: '',
  cost: '',
  description: '',
  repeatFrequency: 'none' as RecurrenceFrequency,
  repeatWeekday: 0,
  repeatWeekOfMonth: 2 as WeekOfMonth,
  repeatUntilDate: '',
};

export function AdminEventsTab({
  initialEditEventId = null,
  onOpenFormBuilderForEvent,
  onViewEventOnCalendar,
}: AdminEventsTabProps) {
  const {
    events,
    eventCategories,
    addEvent,
    updateEvent,
    deleteEvent,
    addEventCategory,
    updateEventCategory,
    deleteEventCategory,
    getCategoryMeta,
    getFormByEventId,
  } = usePTA();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(emptyEventForm);
  const [toast, setToast] = useState<string | null>(null);
  const [lastSavedEvent, setLastSavedEvent] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const appliedEditIdRef = useRef<string | null>(null);

  // Add / Edit Category modal state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [closeCategoryModalOnAdd, setCloseCategoryModalOnAdd] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryColorId, setNewCategoryColorId] = useState(CATEGORY_COLOR_PRESETS[0].id);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);

  // Scheduled events filter & pagination state
  const EVENTS_PER_PAGE = 10;
  const [timeFilter, setTimeFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [eventSearch, setEventSearch] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const todayStr = getTodayLocalDateStr();

  const knownCategoryIds = useMemo(
    () => new Set(eventCategories.map((c) => c.id)),
    [eventCategories]
  );

  const upcomingEvents = useMemo(
    () =>
      events
        .filter((e) => !isPastEvent(e, todayStr))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [events, todayStr]
  );

  const pastEvents = useMemo(
    () =>
      events
        .filter((e) => isPastEvent(e, todayStr))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [events, todayStr]
  );

  const timeFilteredEvents = useMemo(() => {
    if (timeFilter === 'upcoming') return upcomingEvents;
    if (timeFilter === 'past') return pastEvents;
    return events;
  }, [timeFilter, upcomingEvents, pastEvents, events]);

  const uncategorizedCount = useMemo(
    () => timeFilteredEvents.filter((e) => !knownCategoryIds.has(e.category)).length,
    [timeFilteredEvents, knownCategoryIds]
  );

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return timeFilteredEvents.filter((evt) => {
      if (categoryFilter === '__other__') {
        if (knownCategoryIds.has(evt.category)) return false;
      } else if (categoryFilter !== 'all' && evt.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const meta = getCategoryMeta(evt.category);
        const haystack = `${evt.title} ${evt.location} ${evt.description} ${evt.organizer} ${meta.label}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [timeFilteredEvents, categoryFilter, eventSearch, knownCategoryIds, getCategoryMeta]);

  useEffect(() => {
    setCurrentPage(1);
  }, [timeFilter, categoryFilter, eventSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / EVENTS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * EVENTS_PER_PAGE;
  const paginatedEvents = filteredEvents.slice(
    pageStartIndex,
    pageStartIndex + EVENTS_PER_PAGE
  );

  const toggleGrade = (grade: GradeLevel) => {
    setFormState((prev) => {
      const exists = prev.grades.includes(grade);
      const next = exists
        ? prev.grades.filter((g) => g !== grade)
        : [...prev.grades, grade];
      return { ...prev, grades: next };
    });
  };

  const handleSelectAllGrades = () => {
    setFormState((prev) => ({ ...prev, grades: [...ALL_GRADES] }));
  };

  const handleDeselectAllGrades = () => {
    setFormState((prev) => ({ ...prev, grades: [] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.date || !formState.location.trim() || !formState.category) return;

    const effectiveEndDate =
      formState.isMultiDay && formState.endDate && formState.endDate > formState.date
        ? formState.endDate
        : undefined;

    const recurrence: EventRecurrence | undefined =
      formState.repeatFrequency === 'none'
        ? undefined
        : {
            frequency: formState.repeatFrequency,
            ...(formState.repeatFrequency === 'weekly' ||
            formState.repeatFrequency === 'biweekly' ||
            formState.repeatFrequency === 'monthly-weekday'
              ? { weekday: formState.repeatWeekday }
              : {}),
            ...(formState.repeatFrequency === 'monthly-weekday'
              ? { weekOfMonth: formState.repeatWeekOfMonth }
              : {}),
            ...(formState.repeatUntilDate ? { untilDate: formState.repeatUntilDate } : {}),
          };

    const payload: Omit<PTAEvent, 'id'> = {
      title: formState.title.trim(),
      date: formState.date,
      endDate: effectiveEndDate,
      allDay: formState.allDay,
      startTime: formState.startTime,
      endTime: formState.endTime,
      location: formState.location.trim(),
      category: formState.category,
      organizer: formState.organizer.trim() || 'PTA Board',
      cost: formState.cost.trim() || undefined,
      description: formState.description.trim(),
      grades: formState.grades,
      recurrence,
    };

    try {
      if (editingId) {
        const savedId = editingId;
        await updateEvent(savedId, payload);
        setToast(`Updated "${payload.title}" on the calendar.`);
        setLastSavedEvent({ id: savedId, title: payload.title });
        setEditingId(null);
      } else {
        const created = await addEvent(payload);
        setToast(`Added "${payload.title}" to the K5 calendar.`);
        setLastSavedEvent({ id: created.id, title: created.title });
      }

      setFormState(emptyEventForm);
    } catch (err) {
      setLastSavedEvent(null);
      setToast(err instanceof Error ? err.message : 'Failed to save event.');
    }
  };

  const startEdit = (evt: PTAEvent) => {
    const multiDay = isMultiDayEvent(evt);
    const derived = getWeekdayAndOrdinalFromDate(evt.date);
    setEditingId(evt.id);
    setToast(null);
    setLastSavedEvent(null);
    setFormState({
      title: evt.title,
      isMultiDay: multiDay,
      date: evt.date,
      endDate: multiDay && evt.endDate ? evt.endDate : evt.date,
      allDay: Boolean(evt.allDay),
      startTime: evt.startTime || '18:00',
      endTime: evt.endTime || '19:30',
      location: evt.location,
      category: evt.category,
      grades: [...evt.grades],
      organizer: evt.organizer,
      cost: evt.cost ?? '',
      description: evt.description,
      repeatFrequency: evt.recurrence?.frequency ?? 'none',
      repeatWeekday: evt.recurrence?.weekday ?? derived.weekday,
      repeatWeekOfMonth: evt.recurrence?.weekOfMonth ?? derived.weekOfMonth,
      repeatUntilDate: evt.recurrence?.untilDate ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRepeatFrequencyChange = (nextFreq: RecurrenceFrequency) => {
    const derived = getWeekdayAndOrdinalFromDate(formState.date);
    setFormState((prev) => ({
      ...prev,
      repeatFrequency: nextFreq,
      // Auto-fill weekday & ordinal from the chosen start date when turning repeat on
      repeatWeekday: prev.repeatFrequency === 'none' ? derived.weekday : prev.repeatWeekday,
      repeatWeekOfMonth:
        prev.repeatFrequency === 'none' ? derived.weekOfMonth : prev.repeatWeekOfMonth,
    }));
  };

  const recurrencePreview = useMemo(() => {
    if (formState.repeatFrequency === 'none' || !formState.date) return null;
    const rec: EventRecurrence = {
      frequency: formState.repeatFrequency,
      weekday: formState.repeatWeekday,
      weekOfMonth: formState.repeatWeekOfMonth,
      untilDate: formState.repeatUntilDate || undefined,
    };
    const summary = formatRecurrenceSummary({ date: formState.date, recurrence: rec });
    const nextDates = getNextOccurrences(
      { date: formState.date, recurrence: rec },
      formState.date,
      3
    );
    return { summary, nextDates };
  }, [
    formState.repeatFrequency,
    formState.repeatWeekday,
    formState.repeatWeekOfMonth,
    formState.repeatUntilDate,
    formState.date,
  ]);

  const cancelEdit = () => {
    setEditingId(null);
    setFormState(emptyEventForm);
  };

  useEffect(() => {
    if (!initialEditEventId) {
      appliedEditIdRef.current = null;
      return;
    }
    if (appliedEditIdRef.current === initialEditEventId) return;
    const match = events.find((e) => e.id === initialEditEventId);
    if (match) {
      appliedEditIdRef.current = initialEditEventId;
      startEdit(match);
    }
  }, [initialEditEventId, events]);

  const handleDelete = async (evt: PTAEvent) => {
    if (
      window.confirm(
        `Delete "${evt.title}"? This will also remove any attached sign-up form and responses.`
      )
    ) {
      await deleteEvent(evt.id);
      if (editingId === evt.id) cancelEdit();
      setLastSavedEvent(null);
      setToast(`Deleted "${evt.title}".`);
      setTimeout(() => setToast(null), 3500);
    }
  };

  const openCategoryModal = (closeOnAdd = false) => {
    setCloseCategoryModalOnAdd(closeOnAdd);
    setEditingCategoryId(null);
    setNewCategoryName('');
    setNewCategoryColorId(CATEGORY_COLOR_PRESETS[0].id);
    setCategoryError(null);
    setCategoryNotice(null);
    setIsCategoryModalOpen(true);
  };

  const selectCategoryForEdit = (cat: EventCategoryItem) => {
    const matchedPreset =
      CATEGORY_COLOR_PRESETS.find((p) => p.dot === cat.dot || p.bg === cat.bg) ??
      CATEGORY_COLOR_PRESETS[0];
    setEditingCategoryId(cat.id);
    setNewCategoryName(cat.label);
    setNewCategoryColorId(matchedPreset.id);
    setCategoryError(null);
    setCategoryNotice(null);
  };

  const handleCategorySelectChange = (value: string) => {
    if (value === ADD_NEW_CATEGORY_VALUE) {
      openCategoryModal(true);
      return;
    }
    setFormState({ ...formState, category: value });
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError('Please enter a category name.');
      return;
    }
    if (
      eventCategories.some(
        (c) => c.id !== editingCategoryId && c.label.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCategoryError('A category with that name already exists.');
      return;
    }
    try {
      if (editingCategoryId) {
        const updated = await updateEventCategory(
          editingCategoryId,
          trimmed,
          newCategoryColorId
        );
        setEditingCategoryId(null);
        setNewCategoryName('');
        setNewCategoryColorId(CATEGORY_COLOR_PRESETS[0].id);
        setCategoryNotice(`Updated "${updated.label}".`);
        setToast(`Updated category "${updated.label}".`);
        setTimeout(() => setToast(null), 3500);
      } else {
        const created = await addEventCategory(trimmed, newCategoryColorId);
        setNewCategoryName('');
        setNewCategoryColorId(CATEGORY_COLOR_PRESETS[0].id);
        if (closeCategoryModalOnAdd) {
          setFormState((prev) => ({ ...prev, category: created.id }));
          setIsCategoryModalOpen(false);
        } else {
          setCategoryNotice(`Added "${created.label}".`);
        }
        setToast(`Added new category "${created.label}".`);
        setTimeout(() => setToast(null), 3500);
      }
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  };

  const handleDeleteCategory = async (catId: string, label: string) => {
    if (eventCategories.length <= 1) {
      setCategoryError('At least one event category must remain.');
      return;
    }

    const usageCount = events.filter((e) => e.category === catId).length;
    const message =
      usageCount > 0
        ? `Remove category "${label}"? ${usageCount} scheduled event${
            usageCount === 1 ? '' : 's'
          } currently use it and will display under "General".`
        : `Remove category "${label}"?`;

    if (!window.confirm(message)) return;

    try {
      await deleteEventCategory(catId);
      if (formState.category === catId) {
        setFormState((prev) => ({ ...prev, category: '' }));
      }
      if (categoryFilter === catId) {
        setCategoryFilter('all');
      }
      if (editingCategoryId === catId) {
        setEditingCategoryId(null);
        setNewCategoryName('');
      }
      setCategoryNotice(`Removed "${label}".`);
      setToast(`Removed category "${label}".`);
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setCategoryError(err instanceof Error ? err.message : 'Unable to remove category.');
    }
  };

  const selectedColorPreset =
    CATEGORY_COLOR_PRESETS.find((p) => p.id === newCategoryColorId) ??
    CATEGORY_COLOR_PRESETS[0];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Add / Edit Event Form */}
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
              <CalendarPlus className="h-5 w-5 text-brand-700" />
              {editingId ? 'Edit Calendar Event' : 'Add Calendar Event'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Cancel edit
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Event Title <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={formState.title}
                onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                placeholder="e.g., Spring Art Walk & Ice Cream Social"
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700">
                  Date <span className="text-rose-600">*</span>
                </label>
                <div className="inline-flex rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({
                        ...prev,
                        isMultiDay: false,
                        endDate: prev.date,
                      }))
                    }
                    className={`rounded-md px-2.5 py-1 font-bold transition ${
                      !formState.isMultiDay
                        ? 'bg-brand-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Single day
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((prev) => ({
                        ...prev,
                        isMultiDay: true,
                        endDate:
                          prev.endDate && prev.endDate >= prev.date
                            ? prev.endDate
                            : prev.date,
                      }))
                    }
                    className={`rounded-md px-2.5 py-1 font-bold transition ${
                      formState.isMultiDay
                        ? 'bg-brand-700 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Multiple days
                  </button>
                </div>
              </div>

              {formState.isMultiDay ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      From
                    </label>
                    <input
                      type="date"
                      required
                      value={formState.date}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setFormState((prev) => ({
                          ...prev,
                          date: nextStart,
                          endDate:
                            prev.endDate && prev.endDate >= nextStart
                              ? prev.endDate
                              : nextStart,
                        }));
                      }}
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      To
                    </label>
                    <input
                      type="date"
                      required
                      min={formState.date}
                      value={formState.endDate}
                      onChange={(e) =>
                        setFormState((prev) => ({ ...prev, endDate: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                </div>
              ) : (
                <input
                  type="date"
                  required
                  value={formState.date}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      date: e.target.value,
                      endDate: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                />
              )}
            </div>

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Start Time
                </label>
                <input
                  type="time"
                  required={!formState.allDay}
                  disabled={formState.allDay}
                  value={formState.startTime}
                  onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 disabled:cursor-not-allowed disabled:bg-[#F4F0E8] disabled:text-slate-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  End Time
                </label>
                <input
                  type="time"
                  required={!formState.allDay}
                  disabled={formState.allDay}
                  value={formState.endTime}
                  onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 disabled:cursor-not-allowed disabled:bg-[#F4F0E8] disabled:text-slate-400"
                />
              </div>
              <div>
                <label
                  className={`flex h-[38px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition ${
                    formState.allDay
                      ? 'border-brand-700 bg-brand-50 text-brand-900'
                      : 'border-[#D6CFC2] bg-[#FAF8F4] text-slate-700 hover:bg-[#EFEAE0]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={formState.allDay}
                    onChange={(e) => setFormState({ ...formState, allDay: e.target.checked })}
                    className="h-4 w-4 rounded accent-brand-700"
                  />
                  <span>All day</span>
                </label>
              </div>
            </div>

            {/* Repeat / Recurrence Options */}
            <div className="space-y-3 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Repeat className="h-3.5 w-3.5 text-brand-700" />
                  Repeat
                </label>
                {formState.repeatFrequency !== 'none' && (
                  <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-800">
                    Repeating Series
                  </span>
                )}
              </div>

              <select
                value={formState.repeatFrequency}
                onChange={(e) =>
                  handleRepeatFrequencyChange(e.target.value as RecurrenceFrequency)
                }
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
              >
                <option value="none">Does not repeat</option>
                <option value="monthly-weekday">
                  Monthly by weekday (e.g., 2nd Sunday of every month)
                </option>
                <option value="weekly">Weekly (same day every week)</option>
                <option value="biweekly">Every 2 weeks</option>
                <option value="monthly-date">
                  Monthly by date (e.g., {getOrdinal(Number(formState.date.split('-')[2] || 1))} of every month)
                </option>
              </select>

              {formState.repeatFrequency === 'monthly-weekday' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Which week
                    </label>
                    <select
                      value={formState.repeatWeekOfMonth}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          repeatWeekOfMonth: Number(e.target.value) as WeekOfMonth,
                        })
                      }
                      className="w-full rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-brand-600"
                    >
                      {WEEK_OF_MONTH_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Day of week
                    </label>
                    <select
                      value={formState.repeatWeekday}
                      onChange={(e) =>
                        setFormState({
                          ...formState,
                          repeatWeekday: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-brand-600"
                    >
                      {WEEKDAY_NAMES.map((day, idx) => (
                        <option key={day} value={idx}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {(formState.repeatFrequency === 'weekly' ||
                formState.repeatFrequency === 'biweekly') && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                    Day of week
                  </label>
                  <select
                    value={formState.repeatWeekday}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        repeatWeekday: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-brand-600"
                  >
                    {WEEKDAY_NAMES.map((day, idx) => (
                      <option key={day} value={idx}>
                        {day}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formState.repeatFrequency !== 'none' && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                      Repeat Until (Optional — leave blank to repeat ongoing)
                    </label>
                    <input
                      type="date"
                      min={formState.date}
                      value={formState.repeatUntilDate}
                      onChange={(e) =>
                        setFormState({ ...formState, repeatUntilDate: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-brand-600"
                    />
                  </div>

                  {recurrencePreview && (
                    <div className="rounded-lg border border-brand-200 bg-brand-50/70 px-3 py-2 text-[11px] text-brand-900">
                      <div className="font-bold">{recurrencePreview.summary}</div>
                      {recurrencePreview.nextDates.length > 0 && (
                        <div className="mt-0.5 text-brand-800/80">
                          Upcoming:{' '}
                          {recurrencePreview.nextDates
                            .map((occ) => `${formatDateShort(occ.date)}, ${occ.date.slice(0, 4)}`)
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Location <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.location}
                  onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                  placeholder="e.g., Gymnasium"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Category <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={formState.category}
                  onChange={(e) => handleCategorySelectChange(e.target.value)}
                  className={`w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 ${
                    formState.category ? 'text-slate-900' : 'text-slate-400'
                  }`}
                >
                  <option value="">Choose...</option>
                  {eventCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                  <option value={ADD_NEW_CATEGORY_VALUE}>+ Add new category...</option>
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Target Grade Levels
                </label>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={handleSelectAllGrades}
                    disabled={formState.grades.length === ALL_GRADES.length}
                    className="text-brand-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">·</span>
                  <button
                    type="button"
                    onClick={handleDeselectAllGrades}
                    disabled={formState.grades.length === 0}
                    className="text-slate-600 hover:text-slate-900 hover:underline disabled:cursor-default disabled:text-slate-300 disabled:no-underline"
                  >
                    Deselect All
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_GRADES.map((grade) => {
                  const selected = formState.grades.includes(grade);
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleGrade(grade)}
                      className={`rounded-lg border px-3 py-1 text-xs font-bold transition ${
                        selected
                          ? 'border-brand-700 bg-brand-700 text-white'
                          : 'border-[#D6CFC2] bg-[#FAF8F4] text-slate-600 hover:bg-[#EFEAE0]'
                      }`}
                    >
                      {grade}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Cost / Price (Optional)
                </label>
                <input
                  type="text"
                  value={formState.cost}
                  onChange={(e) => setFormState({ ...formState, cost: e.target.value })}
                  placeholder="e.g., Free, $15/family, $10/child"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Organizer / Committee Lead
                </label>
                <input
                  type="text"
                  value={formState.organizer}
                  onChange={(e) => setFormState({ ...formState, organizer: e.target.value })}
                  placeholder="e.g., Events Committee"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Description
              </label>
              <textarea
                rows={3}
                value={formState.description}
                onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                placeholder="Share details families should know..."
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
              />
            </div>

            {toast && (
              <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-900">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{toast}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setToast(null);
                      setLastSavedEvent(null);
                    }}
                    className="shrink-0 text-emerald-700 hover:text-emerald-900"
                    aria-label="Dismiss notification"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {lastSavedEvent && (
                  <div className="flex flex-wrap items-center gap-2 pl-6">
                    {onViewEventOnCalendar && (
                      <button
                        type="button"
                        onClick={() => onViewEventOnCalendar(lastSavedEvent.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-800 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs transition hover:bg-brand-900"
                      >
                        View on Calendar
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                    {!getFormByEventId(lastSavedEvent.id) && (
                      <button
                        type="button"
                        onClick={() => onOpenFormBuilderForEvent(lastSavedEvent.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 transition hover:bg-emerald-100/70"
                      >
                        <ClipboardList className="h-3 w-3" />
                        + Add Sign-Up Form
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800"
            >
              {editingId ? 'Save Event Changes' : 'Add Event to Calendar'}
            </button>
          </form>
        </div>
      </div>

      {/* Right Column: Compact Event Categories Bar + Scheduled Events */}
      <div className="space-y-4 lg:col-span-7">
        {/* Compact Event Categories Bar */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7E2D8] bg-white px-5 py-3.5 shadow-xs">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
            <Tag className="h-4 w-4 text-brand-700" />
            Event Categories ({eventCategories.length})
          </h2>
          <button
            type="button"
            onClick={() => openCategoryModal(false)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-slate-800 transition hover:bg-[#EFEAE0]"
          >
            <Edit3 className="h-3.5 w-3.5 text-brand-700" />
            Edit
          </button>
        </div>

        {/* Existing Events List */}
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Scheduled Events ({filteredEvents.length}
                {categoryFilter !== 'all' || eventSearch.trim()
                  ? ` of ${timeFilteredEvents.length}`
                  : ''}
                )
              </h2>
              <p className="text-xs text-slate-500">
                Edit details or attach a custom sign-up form to any event.
              </p>
            </div>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Search events..."
                className="w-full rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] py-1.5 pl-8 pr-7 text-xs text-slate-900 outline-none focus:border-brand-600 focus:bg-white"
              />
              {eventSearch && (
                <button
                  type="button"
                  onClick={() => setEventSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Upcoming / Past / All Toggle */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] p-1 text-xs font-bold">
              {(
                [
                  { id: 'upcoming', label: 'Upcoming', count: upcomingEvents.length },
                  { id: 'past', label: 'Past', count: pastEvents.length },
                  { id: 'all', label: 'All', count: events.length },
                ] as const
              ).map((tab) => {
                const active = timeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTimeFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                      active
                        ? 'bg-brand-800 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-[#E7E2D8] text-slate-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ml-auto flex items-center gap-2 text-xs">
              {timeFilter === 'past' && totalPages <= 1 && (
                <span className="text-[11px] font-medium text-slate-500">
                  Sorted most recent first
                </span>
              )}
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#D6CFC2] bg-white px-2 py-1 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="px-1 font-semibold text-slate-700 tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#D6CFC2] bg-white px-2 py-1 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Next page"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Event Category Filter Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-y border-[#EFEAE0] py-3">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Filter className="h-3 w-3" />
              Category:
            </span>
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                categoryFilter === 'all'
                  ? 'bg-brand-800 text-white shadow-xs'
                  : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
              }`}
            >
              All ({timeFilteredEvents.length})
            </button>
            {eventCategories.map((cat) => {
              const count = timeFilteredEvents.filter((e) => e.category === cat.id).length;
              const isActive = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(isActive ? 'all' : cat.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                    isActive
                      ? 'border-brand-800 bg-brand-800 text-white shadow-xs'
                      : `${cat.bg} ${cat.text} ${cat.border} hover:opacity-85`
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${isActive ? 'bg-gold-400' : cat.dot}`}
                  />
                  {cat.label} ({count})
                </button>
              );
            })}
            {uncategorizedCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  setCategoryFilter(categoryFilter === '__other__' ? 'all' : '__other__')
                }
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  categoryFilter === '__other__'
                    ? 'border-brand-800 bg-brand-800 text-white shadow-xs'
                    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                General ({uncategorizedCount})
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3">
            {filteredEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] px-4 py-8 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  {timeFilter === 'upcoming' &&
                  categoryFilter === 'all' &&
                  !eventSearch.trim()
                    ? 'No upcoming events scheduled yet.'
                    : 'No scheduled events match this filter.'}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                  {(categoryFilter !== 'all' || eventSearch.trim()) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('all');
                        setEventSearch('');
                      }}
                      className="text-xs font-bold text-brand-700 hover:underline"
                    >
                      Clear filters
                    </button>
                  )}
                  {timeFilter === 'upcoming' && pastEvents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTimeFilter('past')}
                      className="text-xs font-bold text-brand-700 hover:underline"
                    >
                      View {pastEvents.length} past event{pastEvents.length === 1 ? '' : 's'} →
                    </button>
                  )}
                </div>
              </div>
            ) : (
              paginatedEvents.map((evt) => {
                const meta = getCategoryMeta(evt.category);
                const existingForm = getFormByEventId(evt.id);
                const past = isPastEvent(evt, todayStr);

                return (
                  <div
                    key={evt.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border border-[#EFEAE0] p-4 transition hover:border-[#D6CFC2] sm:flex-row sm:items-center ${
                      past ? 'bg-[#F8F6F1]/80' : 'bg-[#FCFBF8]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                        >
                          {meta.label}
                        </span>
                        {past && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                            Past
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-500">
                          {formatEventDateRange(evt)} · {formatEventTimeShort(evt)}
                        </span>
                        {evt.cost && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200/80">
                            <DollarSign className="h-3 w-3" />
                            {evt.cost.replace(/^\$/, '')}
                          </span>
                        )}
                        {evt.recurrence && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-800">
                            <Repeat className="h-3 w-3" />
                            {formatRecurrenceSummary(evt)}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate font-display text-base font-bold text-slate-900">
                        {evt.title}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {evt.location}
                        {evt.grades.length > 0 ? ` · ${formatGrades(evt.grades)}` : ''}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(evt)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#D6CFC2] bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-[#F4F0E8] hover:text-slate-900 sm:px-2.5 sm:text-xs"
                        title="Edit calendar event details"
                      >
                        <Edit3 className="h-3.5 w-3.5 shrink-0" />
                        Edit Event
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenFormBuilderForEvent(evt.id)}
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition sm:px-2.5 sm:text-xs ${
                          existingForm
                            ? 'bg-brand-50 text-brand-800 hover:bg-brand-100'
                            : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
                        }`}
                      >
                        <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                        {existingForm ? 'Edit Sign-Up Form' : '+ Sign-Up Form'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(evt)}
                        className="ml-auto shrink-0 rounded-lg border border-[#E7E2D8] bg-white p-1.5 text-rose-600 hover:bg-rose-50 sm:ml-0"
                        title="Delete event"
                        aria-label="Delete event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pagination Footer */}
          {totalPages > 1 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-4 text-xs">
              <span className="text-slate-500">
                Showing{' '}
                <strong className="text-slate-700">
                  {pageStartIndex + 1}–{Math.min(pageStartIndex + EVENTS_PER_PAGE, filteredEvents.length)}
                </strong>{' '}
                of <strong className="text-slate-700">{filteredEvents.length}</strong> events
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="px-2 font-semibold text-slate-700">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Manage Event Categories Modal (List, Add, Edit, Remove) */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsCategoryModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-category-modal-title"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
              <h3
                id="add-category-modal-title"
                className="flex items-center gap-2 font-display text-lg font-bold text-slate-900"
              >
                <Tag className="h-4 w-4 text-brand-700" />
                Manage Event Categories ({eventCategories.length})
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-[#EFEAE0] hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              {categoryNotice && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {categoryNotice}
                </div>
              )}

              {/* Existing Categories List */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Current Categories
                </div>
                <div className="divide-y divide-[#EFEAE0] overflow-hidden rounded-xl border border-[#E7E2D8]">
                  {eventCategories.map((cat) => {
                    const count = events.filter((e) => e.category === cat.id).length;
                    const isOnlyOne = eventCategories.length <= 1;
                    const isBeingEdited = editingCategoryId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 ${
                          isBeingEdited ? 'bg-brand-50/60' : 'bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cat.bg} ${cat.text} ${cat.border}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${cat.dot}`} />
                            {cat.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {count} {count === 1 ? 'event' : 'events'}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => selectCategoryForEdit(cat)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              isBeingEdited
                                ? 'border-brand-600 bg-brand-700 text-white'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isOnlyOne}
                            onClick={() => void handleDeleteCategory(cat.id, cat.label)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              isOnlyOne
                                ? 'At least one category must remain'
                                : `Remove ${cat.label}`
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Add / Edit Category Form */}
              <form
                onSubmit={handleSaveCategory}
                className="space-y-4 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {editingCategoryId ? 'Edit Category' : 'Add New Category'}
                  </span>
                  {editingCategoryId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategoryId(null);
                        setNewCategoryName('');
                        setNewCategoryColorId(CATEGORY_COLOR_PRESETS[0].id);
                        setCategoryError(null);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCategoryName}
                    onChange={(e) => {
                      setNewCategoryName(e.target.value);
                      setCategoryError(null);
                    }}
                    placeholder="e.g., Field Trip, Sports Day, Art Show"
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-700">
                    Badge Color
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORY_COLOR_PRESETS.map((preset) => {
                      const isSelected = preset.id === newCategoryColorId;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setNewCategoryColorId(preset.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                            isSelected
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : `${preset.bg} ${preset.text} ${preset.border} hover:opacity-85`
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              isSelected ? 'bg-white' : preset.dot
                            }`}
                          />
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${selectedColorPreset.bg} ${selectedColorPreset.text} ${selectedColorPreset.border}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${selectedColorPreset.dot}`} />
                    {newCategoryName.trim() || 'Badge Preview'}
                  </span>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
                  >
                    {editingCategoryId ? (
                      <>
                        <Edit3 className="h-3.5 w-3.5" />
                        Save Changes
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Add Category
                      </>
                    )}
                  </button>
                </div>

                {categoryError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {categoryError}
                  </div>
                )}
              </form>
            </div>

            <div className="flex shrink-0 items-center justify-end border-t border-[#EFEAE0] bg-[#FAF8F4] px-5 py-3">
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

