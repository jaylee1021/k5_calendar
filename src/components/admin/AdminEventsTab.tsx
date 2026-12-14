import { useState } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Trash2,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import {
  ALL_GRADES,
  EVENT_CATEGORY_META,
  type EventCategory,
  type GradeLevel,
  type PTAEvent,
} from '../../types';
import { formatDateLong, formatGrades, formatTime } from '../../utils/format';

interface AdminEventsTabProps {
  onOpenFormBuilderForEvent: (eventId: string) => void;
}

const emptyEventForm = {
  title: '',
  date: '2026-12-22',
  startTime: '18:00',
  endTime: '19:30',
  location: '',
  category: 'family-night' as EventCategory,
  grades: [...ALL_GRADES] as GradeLevel[],
  organizer: '',
  description: '',
};

export function AdminEventsTab({ onOpenFormBuilderForEvent }: AdminEventsTabProps) {
  const { events, addEvent, updateEvent, deleteEvent, getFormByEventId } = usePTA();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState(emptyEventForm);
  const [toast, setToast] = useState<string | null>(null);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.date || !formState.location.trim()) return;

    const payload = {
      ...formState,
      title: formState.title.trim(),
      location: formState.location.trim(),
      organizer: formState.organizer.trim() || 'PTA Board',
      description: formState.description.trim(),
      grades: formState.grades.length > 0 ? formState.grades : [...ALL_GRADES],
    };

    if (editingId) {
      updateEvent(editingId, payload);
      setToast(`Updated "${payload.title}" on the calendar.`);
      setEditingId(null);
    } else {
      addEvent(payload);
      setToast(`Added "${payload.title}" to the PTA calendar.`);
    }

    setFormState(emptyEventForm);
    setTimeout(() => setToast(null), 4000);
  };

  const startEdit = (evt: PTAEvent) => {
    setEditingId(evt.id);
    setFormState({
      title: evt.title,
      date: evt.date,
      startTime: evt.startTime,
      endTime: evt.endTime,
      location: evt.location,
      category: evt.category,
      grades: [...evt.grades],
      organizer: evt.organizer,
      description: evt.description,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFormState(emptyEventForm);
  };

  const handleDelete = (evt: PTAEvent) => {
    if (
      window.confirm(
        `Delete "${evt.title}"? This will also remove any attached sign-up form and responses.`
      )
    ) {
      deleteEvent(evt.id);
      if (editingId === evt.id) cancelEdit();
      setToast(`Deleted "${evt.title}".`);
      setTimeout(() => setToast(null), 3500);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Add / Edit Event Form */}
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
              <CalendarPlus className="h-5 w-5 text-teal-700" />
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

          {toast && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              {toast}
            </div>
          )}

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
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Date <span className="text-rose-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={formState.date}
                  onChange={(e) => setFormState({ ...formState, date: e.target.value })}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Start Time
                </label>
                <input
                  type="time"
                  required
                  value={formState.startTime}
                  onChange={(e) => setFormState({ ...formState, startTime: e.target.value })}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  End Time
                </label>
                <input
                  type="time"
                  required
                  value={formState.endTime}
                  onChange={(e) => setFormState({ ...formState, endTime: e.target.value })}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>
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
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Category
                </label>
                <select
                  value={formState.category}
                  onChange={(e) =>
                    setFormState({ ...formState, category: e.target.value as EventCategory })
                  }
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
                >
                  {(Object.keys(EVENT_CATEGORY_META) as EventCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {EVENT_CATEGORY_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Target Grade Levels
                </label>
                <button
                  type="button"
                  onClick={handleSelectAllGrades}
                  className="text-[11px] font-semibold text-teal-700 hover:underline"
                >
                  Select All K–5
                </button>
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
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-[#D6CFC2] bg-[#FAF8F4] text-slate-600 hover:bg-[#EFEAE0]'
                      }`}
                    >
                      {grade}
                    </button>
                  );
                })}
              </div>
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
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
              />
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
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-teal-600"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800"
            >
              {editingId ? 'Save Event Changes' : 'Add Event to Calendar'}
            </button>
          </form>
        </div>
      </div>

      {/* Existing Events List */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Scheduled Events ({events.length})
              </h2>
              <p className="text-xs text-slate-500">
                Edit details or attach a custom sign-up form to any event.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {events.map((evt) => {
              const meta = EVENT_CATEGORY_META[evt.category];
              const existingForm = getFormByEventId(evt.id);

              return (
                <div
                  key={evt.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-4 transition hover:border-[#D6CFC2] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {formatDateLong(evt.date)} · {formatTime(evt.startTime)}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-display text-base font-bold text-slate-900">
                      {evt.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {evt.location} · {formatGrades(evt.grades)}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenFormBuilderForEvent(evt.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        existingForm
                          ? 'bg-teal-50 text-teal-800 hover:bg-teal-100'
                          : 'border border-teal-200 bg-white text-teal-700 hover:bg-teal-50'
                      }`}
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      {existingForm ? 'Edit Form' : 'Create Sign-Up Form'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(evt)}
                      className="rounded-lg border border-[#E7E2D8] bg-white p-1.5 text-slate-600 hover:bg-[#F4F0E8] hover:text-slate-900"
                      title="Edit event"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(evt)}
                      className="rounded-lg border border-[#E7E2D8] bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete event"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
