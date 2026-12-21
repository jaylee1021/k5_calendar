import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Lock,
  MapPin,
  Plus,
  Users,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { SignUpForm } from '../types';
import {
  formatDateLong,
  formatEventDateRange,
  formatEventTimeRange,
} from '../utils/format';

interface SignUpViewProps {
  initialEventId?: string | null;
  onGoToAdminFormBuilder: () => void;
  onEditFormInAdmin: (eventId: string) => void;
  onViewSubmissionsInAdmin: (eventId: string) => void;
}

export function SignUpView({
  initialEventId,
  onGoToAdminFormBuilder,
  onEditFormInAdmin,
  onViewSubmissionsInAdmin,
}: SignUpViewProps) {
  const {
    events,
    signUpForms,
    submissions,
    addSubmission,
    getCategoryMeta,
    isAdminAuthenticated,
  } = usePTA();

  const eventMap = useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events]
  );

  // Pair forms with their events, sorted by event date
  const formItems = useMemo(() => {
    return signUpForms
      .map((form) => ({ form, event: eventMap.get(form.eventId) }))
      .filter((item): item is { form: SignUpForm; event: NonNullable<typeof item.event> } =>
        Boolean(item.event)
      )
      .sort((a, b) => a.event.date.localeCompare(b.event.date));
  }, [signUpForms, eventMap]);

  const [selectedFormId, setSelectedFormId] = useState<string>(() => {
    if (initialEventId) {
      const match = signUpForms.find((f) => f.eventId === initialEventId);
      if (match) return match.id;
    }
    return formItems[0]?.form.id ?? '';
  });

  // Sync if user navigated here from a specific event
  useEffect(() => {
    if (initialEventId) {
      const match = signUpForms.find((f) => f.eventId === initialEventId);
      if (match) setSelectedFormId(match.id);
    }
  }, [initialEventId, signUpForms]);

  const activeItem =
    formItems.find((i) => i.form.id === selectedFormId) ?? formItems[0] ?? null;

  const [respondentName, setRespondentName] = useState('');
  const [respondentEmail, setRespondentEmail] = useState('');
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string | boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSubmittedName, setJustSubmittedName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset form inputs when switching forms
  useEffect(() => {
    setSelectedSlotIds([]);
    setFieldValues({});
    setErrorMsg(null);
    setJustSubmittedName(null);
  }, [activeItem?.form.id]);

  const toggleSlot = (slotId: string) => {
    setSelectedSlotIds((prev) =>
      prev.includes(slotId)
        ? prev.filter((id) => id !== slotId)
        : [...prev, slotId]
    );
    setErrorMsg(null);
  };

  const activeSubmissions = useMemo(() => {
    if (!activeItem) return [];
    return submissions.filter((s) => s.formId === activeItem.form.id);
  }, [submissions, activeItem]);

  const slotCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const sub of activeSubmissions) {
      if (sub.slotId) {
        counts[sub.slotId] = (counts[sub.slotId] ?? 0) + 1;
      }
    }
    return counts;
  }, [activeSubmissions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem || isSubmitting) return;
    const { form, event } = activeItem;

    if (!form.isOpen) {
      setErrorMsg('This sign-up form is currently closed.');
      return;
    }
    if (!respondentName.trim() || !respondentEmail.trim()) {
      setErrorMsg('Please enter your full name and email address.');
      return;
    }
    if (form.slots.length > 0 && selectedSlotIds.length === 0) {
      setErrorMsg('Please check at least one volunteer slot or RSVP option.');
      return;
    }
    for (const slotId of selectedSlotIds) {
      const slot = form.slots.find((s) => s.id === slotId);
      const taken = slotCounts[slotId] ?? 0;
      if (slot && typeof slot.capacity === 'number' && slot.capacity > 0 && taken >= slot.capacity) {
        setErrorMsg(
          `Sorry, "${slot.title?.trim() || slot.label}" just filled up! Please uncheck it or pick another slot.`
        );
        return;
      }
    }

    for (const field of form.fields) {
      if (field.required) {
        const val = fieldValues[field.id];
        if (field.type === 'checkbox') {
          if (!val) {
            setErrorMsg(`Please check "${field.label}".`);
            return;
          }
        } else if (!val || String(val).trim() === '') {
          setErrorMsg(`Please complete the required field "${field.label}".`);
          return;
        }
      }
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const submittedName = respondentName.trim();
      const targetSlots: (string | undefined)[] =
        selectedSlotIds.length > 0 ? selectedSlotIds : [undefined];

      for (const slotId of targetSlots) {
        await addSubmission({
          formId: form.id,
          eventId: event.id,
          slotId,
          respondentName: submittedName,
          respondentEmail: respondentEmail.trim(),
          responses: fieldValues,
        });
      }

      setJustSubmittedName(submittedName);
      setRespondentName('');
      setRespondentEmail('');
      setSelectedSlotIds([]);
      setFieldValues({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit sign-up. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs md:flex-row md:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
            Volunteers & Family RSVPs
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900">
            Event Sign-Ups
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Lend a hand at school events, donate treats, or RSVP for upcoming K5 family nights.
          </p>
        </div>
        {isAdminAuthenticated && (
          <button
            type="button"
            onClick={onGoToAdminFormBuilder}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-[#EFEAE0] md:self-auto"
          >
            <Plus className="h-4 w-4 text-brand-700" />
            Build a New Sign-Up Form
          </button>
        )}
      </div>

      {formItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center shadow-xs">
          <ClipboardCheck className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
            No Event Sign-Up Forms Yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isAdminAuthenticated
              ? 'Create a custom sign-up form for any calendar event in the Admin Portal.'
              : 'Check back soon for upcoming K5 volunteer opportunities and family RSVPs.'}
          </p>
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={onGoToAdminFormBuilder}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" />
              Create First Sign-Up Form
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Rail: Event Form Picker */}
          <div className="space-y-3 lg:col-span-4">
            <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
              Active Event Forms ({formItems.length})
            </h2>
            {formItems.map(({ form, event }) => {
              const isSelected = activeItem?.form.id === form.id;
              const subsCount = submissions.filter((s) => s.formId === form.id).length;
              const allSlotsCapped =
                form.slots.length > 0 &&
                form.slots.every((s) => typeof s.capacity === 'number' && s.capacity > 0);
              const totalSpots = allSlotsCapped
                ? form.slots.reduce((sum, s) => sum + (s.capacity ?? 0), 0)
                : 0;
              const pct = totalSpots > 0 ? Math.min(100, Math.round((subsCount / totalSpots) * 100)) : 0;
              const meta = getCategoryMeta(event.category);

              return (
                <button
                  key={form.id}
                  type="button"
                  onClick={() => setSelectedFormId(form.id)}
                  className={`block w-full rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-brand-600 bg-white ring-2 ring-brand-600/15 shadow-sm'
                      : 'border-[#E7E2D8] bg-white hover:border-brand-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                    >
                      {meta.label}
                    </span>
                    {form.isOpen ? (
                      <span className="text-[11px] font-bold text-emerald-700">Open</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500">
                        <Lock className="h-3 w-3" /> Closed
                      </span>
                    )}
                  </div>

                  <div className="mt-2 font-display text-lg font-bold text-slate-900">
                    {form.title}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-500">
                    {event.title} · {formatEventDateRange(event)}
                  </div>

                  {totalSpots > 0 ? (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span>{subsCount} signed up</span>
                        <span>{Math.max(0, totalSpots - subsCount)} spots left</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#EFEAE0]">
                        <div
                          className="h-full rounded-full bg-brand-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 text-xs font-semibold text-brand-700">
                      {subsCount} response{subsCount === 1 ? '' : 's'} collected
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Panel: Selected Form */}
          {activeItem && (
            <div className="space-y-6 lg:col-span-8">
              <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
                {/* Form Header */}
                <div className="border-b border-[#EFEAE0] bg-[#FAF8F4] px-6 py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
                      {activeItem.event.title}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeItem.form.deadline && (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                          Sign up by {formatDateLong(activeItem.form.deadline)}
                        </span>
                      )}
                      {isAdminAuthenticated && (
                        <button
                          type="button"
                          onClick={() => onEditFormInAdmin(activeItem.event.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-1 text-xs font-bold text-brand-800 shadow-2xs transition hover:bg-brand-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit Form
                        </button>
                      )}
                    </div>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
                    {activeItem.form.title}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {activeItem.form.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-brand-700" />
                      {formatEventDateRange(activeItem.event)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-brand-700" />
                      {formatEventTimeRange(activeItem.event)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-brand-700" />
                      {activeItem.event.location}
                    </span>
                  </div>
                </div>

                {/* Confirmation Alert */}
                {justSubmittedName && (
                  <div className="mx-6 mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    <div>
                      <div className="text-sm font-bold">
                        Thank you, {justSubmittedName}! You're all signed up.
                      </div>
                      <p className="mt-0.5 text-xs text-emerald-800">
                        Your response has been recorded for {activeItem.event.title}. Need to add another shift? You can submit again below.
                      </p>
                    </div>
                  </div>
                )}

                {!activeItem.form.isOpen ? (
                  <div className="p-8 text-center">
                    <Lock className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 font-display text-lg font-bold text-slate-800">
                      Sign-ups are currently closed for this event
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Please contact {activeItem.event.organizer} if you'd still like to help out!
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-6 p-6">
                    {/* Volunteer Slots */}
                    {activeItem.form.slots.length > 0 && (
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-sm font-bold text-slate-900">
                            1. Choose Volunteer Shift(s) / Option(s){' '}
                            <span className="text-rose-600">*</span>
                          </label>
                          <span className="text-xs font-medium text-slate-500">
                            {selectedSlotIds.length > 0
                              ? `${selectedSlotIds.length} selected · click again to uncheck`
                              : 'Check one or more options'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {activeItem.form.slots.map((slot) => {
                            const taken = slotCounts[slot.id] ?? 0;
                            const hasLimit = typeof slot.capacity === 'number' && slot.capacity > 0;
                            const remaining = hasLimit ? Math.max(0, slot.capacity! - taken) : null;
                            const isFull = hasLimit && remaining === 0;
                            const isPicked = selectedSlotIds.includes(slot.id);

                            return (
                              <button
                                key={slot.id}
                                type="button"
                                role="checkbox"
                                aria-checked={isPicked}
                                disabled={isFull}
                                onClick={() => toggleSlot(slot.id)}
                                className={`rounded-xl border p-3.5 text-left transition ${
                                  isFull
                                    ? 'cursor-not-allowed border-[#EFEAE0] bg-slate-50 opacity-60'
                                    : isPicked
                                    ? 'border-brand-600 bg-brand-50/70 ring-2 ring-brand-600/20'
                                    : 'border-[#E7E2D8] bg-white hover:border-brand-400'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5">
                                    <span
                                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                                        isFull
                                          ? 'border-slate-300 bg-slate-100'
                                          : isPicked
                                          ? 'border-brand-700 bg-brand-700 text-white'
                                          : 'border-[#C5BDB0] bg-white'
                                      }`}
                                    >
                                      {isPicked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                                    </span>
                                    <div>
                                      <div className="text-sm font-bold text-slate-900">
                                        {slot.title?.trim() || slot.label}
                                      </div>
                                      {slot.title?.trim() &&
                                        slot.label.trim() &&
                                        slot.title.trim() !== slot.label.trim() && (
                                          <div className="mt-0.5 text-xs leading-snug text-slate-600">
                                            {slot.label}
                                          </div>
                                        )}
                                    </div>
                                  </div>
                                  {hasLimit && (
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                        isFull
                                          ? 'bg-slate-200 text-slate-600'
                                          : 'bg-emerald-100 text-emerald-800'
                                      }`}
                                    >
                                      {isFull ? 'Full' : `${remaining} left`}
                                    </span>
                                  )}
                                </div>
                                {slot.timeRange && (
                                  <div className="mt-1 pl-7.5 text-xs text-slate-500">
                                    {slot.timeRange}
                                  </div>
                                )}
                                {hasLimit && (
                                  <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[#EFEAE0]">
                                    <div
                                      className={`h-full rounded-full ${
                                        isFull ? 'bg-slate-400' : 'bg-brand-600'
                                      }`}
                                      style={{
                                        width: `${Math.min(100, (taken / slot.capacity!) * 100)}%`,
                                      }}
                                    />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Contact Info */}
                    <div>
                      <h3 className="mb-2.5 text-sm font-bold text-slate-900">
                        {activeItem.form.slots.length > 0 ? '2. ' : ''}Your Contact Information
                      </h3>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Parent / Guardian Name <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={respondentName}
                            onChange={(e) => setRespondentName(e.target.value)}
                            placeholder="e.g., Alex Rivera"
                            className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Email Address <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="email"
                            required
                            value={respondentEmail}
                            onChange={(e) => setRespondentEmail(e.target.value)}
                            placeholder="alex.rivera@email.com"
                            className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Admin-Configured Custom Fields */}
                    {activeItem.form.fields.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-sm font-bold text-slate-900">
                          {activeItem.form.slots.length > 0 ? '3. ' : ''}Event Questions
                        </h3>
                        {activeItem.form.fields.map((field) => (
                          <div key={field.id}>
                            {field.type === 'checkbox' ? (
                              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-3 text-sm text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={Boolean(fieldValues[field.id])}
                                  onChange={(e) =>
                                    setFieldValues((prev) => ({
                                      ...prev,
                                      [field.id]: e.target.checked,
                                    }))
                                  }
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-700"
                                />
                                <span>
                                  {field.label}{' '}
                                  {field.required && <span className="text-rose-600">*</span>}
                                </span>
                              </label>
                            ) : (
                              <>
                                <label className="mb-1 block text-xs font-semibold text-slate-700">
                                  {field.label}{' '}
                                  {field.required && <span className="text-rose-600">*</span>}
                                </label>
                                {field.type === 'textarea' ? (
                                  <textarea
                                    rows={3}
                                    required={field.required}
                                    value={String(fieldValues[field.id] ?? '')}
                                    onChange={(e) =>
                                      setFieldValues((prev) => ({
                                        ...prev,
                                        [field.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={field.placeholder}
                                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                                  />
                                ) : field.type === 'select' ? (
                                  <select
                                    required={field.required}
                                    value={String(fieldValues[field.id] ?? '')}
                                    onChange={(e) =>
                                      setFieldValues((prev) => ({
                                        ...prev,
                                        [field.id]: e.target.value,
                                      }))
                                    }
                                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                                  >
                                    <option value="">Select an option...</option>
                                    {(field.options ?? []).map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type={field.type === 'phone' ? 'tel' : field.type}
                                    required={field.required}
                                    value={String(fieldValues[field.id] ?? '')}
                                    onChange={(e) =>
                                      setFieldValues((prev) => ({
                                        ...prev,
                                        [field.id]: e.target.value,
                                      }))
                                    }
                                    placeholder={field.placeholder}
                                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                                  />
                                )}
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {errorMsg && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
                        {errorMsg}
                      </div>
                    )}

                    <div className="flex items-center justify-end border-t border-[#EFEAE0] pt-4">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
                      >
                        <ClipboardCheck className="h-4 w-4" />
                        {isSubmitting ? 'Submitting...' : 'Submit Sign-Up'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Admin-Only Sign-Up Roster */}
              {isAdminAuthenticated && (
                <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                        <Users className="h-5 w-5 text-brand-700" />
                        Who's Signed Up ({activeSubmissions.length})
                      </h3>
                      <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-800">
                        Admin Only
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onViewSubmissionsInAdmin(activeItem.event.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-brand-800"
                    >
                      View Submitted Sign-Ups
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {activeSubmissions.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">
                      No sign-ups received for this event yet.
                    </p>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {activeSubmissions.map((sub) => {
                        const slot = activeItem.form.slots.find((s) => s.id === sub.slotId);
                        return (
                          <div
                            key={sub.id}
                            className="inline-flex items-center gap-2 rounded-full border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-1.5 text-xs"
                          >
                            <span className="font-bold text-slate-800">
                              {sub.respondentName}
                            </span>
                            {slot && (
                              <span className="rounded-full bg-brand-100/80 px-2 py-0.5 text-[11px] font-semibold text-brand-800">
                                {slot.title?.trim() || slot.label}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

