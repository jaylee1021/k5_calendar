import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Link2,
  Lock,
  MapPin,
  Plus,
  Users,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { SignUpForm } from '../types';
import {
  formatCurrency,
  formatDateLong,
  formatDateShort,
  formatEventDateRange,
  formatEventTimeRange,
  getTodayLocalDateStr,
  isPastEvent,
  isSignUpDeadlinePassed,
  isSignUpFormOpen,
} from '../utils/format';
import { resolveChildNameForMemo, resolveStudentGradeForMemo } from '../utils/venmo';
import { VenmoPaymentCard } from './VenmoPaymentCard';

interface SignUpViewProps {
  initialEventId?: string | null;
  onSelectEvent: (eventId: string) => void;
  onGoToAdminFormBuilder: () => void;
  onEditFormInAdmin: (eventId: string) => void;
  onViewSubmissionsInAdmin: (eventId: string) => void;
}

export function SignUpView({
  initialEventId,
  onSelectEvent,
  onGoToAdminFormBuilder,
  onEditFormInAdmin,
  onViewSubmissionsInAdmin,
}: SignUpViewProps) {
  const {
    events,
    signUpForms,
    submissions,
    addSubmission,
    isAdminAuthenticated,
  } = usePTA();

  const eventMap = useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events]
  );

  const todayStr = getTodayLocalDateStr();

  // Pair forms with their events, sorted by event date
  const allFormItems = useMemo(() => {
    return signUpForms
      .map((form) => ({ form, event: eventMap.get(form.eventId) }))
      .filter((item): item is { form: SignUpForm; event: NonNullable<typeof item.event> } =>
        Boolean(item.event)
      )
      .sort((a, b) => a.event.date.localeCompare(b.event.date));
  }, [signUpForms, eventMap]);

  const upcomingFormItems = useMemo(
    () => allFormItems.filter((item) => !isPastEvent(item.event, todayStr)),
    [allFormItems, todayStr]
  );

  const pastFormCount = allFormItems.length - upcomingFormItems.length;

  const [showPastForms, setShowPastForms] = useState<boolean>(() => {
    if (initialEventId) {
      const target = events.find((e) => e.id === initialEventId);
      if (target && isPastEvent(target, todayStr)) return true;
    }
    return false;
  });

  const formItems = showPastForms ? allFormItems : upcomingFormItems;

  const [selectedFormId, setSelectedFormId] = useState<string>(() => {
    if (initialEventId) {
      const match = signUpForms.find((f) => f.eventId === initialEventId);
      if (match) return match.id;
    }
    return formItems[0]?.form.id ?? '';
  });

  // Sync if user navigated here from a specific event (including past event direct link)
  useEffect(() => {
    if (initialEventId) {
      const targetEvt = events.find((e) => e.id === initialEventId);
      if (targetEvt && isPastEvent(targetEvt, todayStr)) {
        setShowPastForms(true);
      }
      const match = signUpForms.find((f) => f.eventId === initialEventId);
      if (match) setSelectedFormId(match.id);
    }
  }, [initialEventId, signUpForms, events, todayStr]);

  // Keep selectedFormId synced when toggling past events on/off
  useEffect(() => {
    if (formItems.length > 0 && !formItems.some((i) => i.form.id === selectedFormId)) {
      setSelectedFormId(formItems[0].form.id);
    }
  }, [formItems, selectedFormId]);

  const activeItem =
    formItems.find((i) => i.form.id === selectedFormId) ?? formItems[0] ?? null;

  const [respondentName, setRespondentName] = useState('');
  const [respondentEmail, setRespondentEmail] = useState('');
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string | boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSubmittedName, setJustSubmittedName] = useState<string | null>(null);
  const [justSubmittedChildName, setJustSubmittedChildName] = useState<string>('');
  const [justSubmittedGrade, setJustSubmittedGrade] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Reset form inputs when switching forms
  useEffect(() => {
    setSelectedSlotIds([]);
    setFieldValues({});
    setErrorMsg(null);
    setJustSubmittedName(null);
    setJustSubmittedChildName('');
    setJustSubmittedGrade('');
    setCopiedLink(false);
  }, [activeItem?.form.id]);

  const handleSelectEventForm = (formId: string, eventId: string) => {
    setSelectedFormId(formId);
    onSelectEvent(eventId);
  };

  const handleCopyShareLink = async (eventId: string) => {
    const shareUrl = `${window.location.origin}/signups?event=${encodeURIComponent(eventId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copy sign-up link:', shareUrl);
    }
  };

  const toggleSlot = (slotId: string) => {
    setSelectedSlotIds((prev) =>
      prev.includes(slotId)
        ? prev.filter((id) => id !== slotId)
        : [...prev, slotId]
    );
    setErrorMsg(null);
  };

  const venmoCardRef = useRef<HTMLDivElement | null>(null);

  const activeDisplayCost = useMemo(() => {
    if (!activeItem) return '';
    return (
      activeItem.event.cost?.trim() ||
      (activeItem.form.payment?.enabled
        ? activeItem.form.payment.amountNote?.trim() ||
          (typeof activeItem.form.payment.amount === 'number' &&
          activeItem.form.payment.amount > 0
            ? formatCurrency(activeItem.form.payment.amount)
            : '')
        : '')
    );
  }, [activeItem]);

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

    if (!isSignUpFormOpen(form, todayStr)) {
      setErrorMsg(
        isSignUpDeadlinePassed(form.deadline, todayStr)
          ? 'The sign-up deadline for this event has passed.'
          : 'This sign-up form is currently closed.'
      );
      return;
    }
    if (!respondentName.trim() || !respondentEmail.trim()) {
      setErrorMsg('Please enter your full name and email address.');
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

      const submittedChildName = resolveChildNameForMemo(
        form.fields,
        fieldValues,
        form.payment?.memoFieldId
      );
      const submittedGrade = resolveStudentGradeForMemo(form.fields, fieldValues);
      setJustSubmittedName(submittedName);
      setJustSubmittedChildName(submittedChildName);
      setJustSubmittedGrade(submittedGrade);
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
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Event Selector Dropdown (compact on phone & desktop) */}
      {(formItems.length > 0 || pastFormCount > 0) && (
        <div className="flex flex-col gap-2 rounded-2xl border border-[#E7E2D8] bg-white p-3 shadow-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <label
            htmlFor="signup-event-select"
            className="flex shrink-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 sm:pl-1"
          >
            <CalendarDays className="h-4 w-4 text-brand-700" />
            Event
          </label>
          {formItems.length > 0 ? (
            <select
              id="signup-event-select"
              value={activeItem?.form.id ?? ''}
              onChange={(e) => {
                const picked = formItems.find((i) => i.form.id === e.target.value);
                if (picked) {
                  handleSelectEventForm(picked.form.id, picked.event.id);
                }
              }}
              className="w-full flex-1 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3.5 py-2 text-sm font-bold text-slate-900 outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
            >
              {formItems.map(({ form, event }) => {
                const past = isPastEvent(event, todayStr);
                return (
                  <option key={form.id} value={form.id}>
                    {formatDateShort(event.date)} — {event.title}
                    {past ? ' [Past]' : ''}
                    {!isSignUpFormOpen(form, todayStr) ? ' (Closed)' : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <span className="flex-1 text-xs font-medium text-slate-500">
              No upcoming event sign-ups right now.
            </span>
          )}

          {pastFormCount > 0 && (
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]">
              <input
                type="checkbox"
                checked={showPastForms}
                onChange={(e) => setShowPastForms(e.target.checked)}
                className="h-3.5 w-3.5 accent-brand-700"
              />
              Show past ({pastFormCount})
            </label>
          )}

          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={onGoToAdminFormBuilder}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New Sign-up Form
            </button>
          )}
        </div>
      )}

      {formItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center shadow-xs">
          <ClipboardCheck className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
            {pastFormCount > 0 ? 'No Upcoming Event Sign-Ups' : 'No Event Sign-Up Forms Yet'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {pastFormCount > 0
              ? `All ${pastFormCount} sign-up form${pastFormCount === 1 ? ' is' : 's are'} for past events.`
              : isAdminAuthenticated
              ? 'Create a custom sign-up form for any calendar event in the Admin Portal.'
              : 'Check back soon for upcoming K5 volunteer opportunities and family RSVPs.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {pastFormCount > 0 && (
              <button
                type="button"
                onClick={() => setShowPastForms(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-[#EFEAE0]"
              >
                Show {pastFormCount} Past Sign-Up{pastFormCount === 1 ? '' : 's'}
              </button>
            )}
            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={onGoToAdminFormBuilder}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                {pastFormCount > 0 ? 'New Sign-Up Form' : 'Create First Sign-Up Form'}
              </button>
            )}
          </div>
        </div>
      ) : (
        activeItem && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
              {/* Designated Event Sign-Up Header */}
              <div className="border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-5 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-700">
                    {activeItem.event.title}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeItem.form.deadline && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          isSignUpDeadlinePassed(activeItem.form.deadline, todayStr)
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {isSignUpDeadlinePassed(activeItem.form.deadline, todayStr)
                          ? `Deadline passed (${formatDateLong(activeItem.form.deadline)})`
                          : `Sign up by ${formatDateLong(activeItem.form.deadline)}`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(activeItem.event.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F0E8]"
                      title="Copy direct link to this event's sign-up form"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                    {isAdminAuthenticated && (
                      <button
                        type="button"
                        onClick={() => onEditFormInAdmin(activeItem.event.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3 py-1 text-xs font-bold text-brand-800 shadow-2xs transition hover:bg-brand-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Sign-Up Form
                      </button>
                    )}
                  </div>
                </div>
                <h1 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
                  {activeItem.form.title}
                </h1>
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
                    {activeDisplayCost && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                        <span className="font-medium text-emerald-700">Cost:</span>
                        {activeDisplayCost}
                      </span>
                    )}
                    {activeItem.form.payment?.enabled && (
                      <button
                        type="button"
                        onClick={() =>
                          venmoCardRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0074DE] underline-offset-2 transition hover:underline"
                      >
                        Pay via Venmo
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {!isSignUpFormOpen(activeItem.form, todayStr) ? (
                  <div className="p-8 text-center">
                    <Lock className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="mt-2 font-display text-lg font-bold text-slate-800">
                      {activeItem.form.isOpen &&
                      isSignUpDeadlinePassed(activeItem.form.deadline, todayStr)
                        ? 'The sign-up deadline has passed'
                        : 'Sign-ups are currently closed for this event'}
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      {activeItem.form.isOpen &&
                      isSignUpDeadlinePassed(activeItem.form.deadline, todayStr) &&
                      activeItem.form.deadline
                        ? `Sign-ups closed after ${formatDateLong(activeItem.form.deadline)}. Please contact ${activeItem.event.organizer} if you have questions.`
                        : `Please contact ${activeItem.event.organizer} if you'd still like to help out!`}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-6 p-6">
                    {/* Volunteer Slots */}
                    {activeItem.form.slots.length > 0 && (
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="block text-sm font-bold text-slate-900">
                            1. Volunteer Shift(s) / Option(s){' '}
                            <span className="text-xs font-medium text-slate-500">(Optional)</span>
                          </label>
                          <span className="text-xs font-medium text-slate-500">
                            {selectedSlotIds.length > 0
                              ? `${selectedSlotIds.length} selected · click again to uncheck`
                              : 'Check to volunteer, or leave blank to just RSVP'}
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
                                    className={`w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 ${
                                      fieldValues[field.id] ? 'text-slate-900' : 'text-slate-400'
                                    }`}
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

                {/* Confirmation Alert right below Submit (where user is already looking) */}
                {justSubmittedName && (
                  <div className="border-t border-[#EFEAE0] bg-emerald-50/70 px-6 py-4">
                    <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                      <div>
                        <div className="text-sm font-bold">
                          Thank you, {justSubmittedName}! You're all signed up.
                        </div>
                        <p className="mt-0.5 text-xs text-emerald-800">
                          {activeItem.form.payment?.enabled
                            ? `Your response has been recorded for ${activeItem.event.title}. Complete your Venmo payment below to finalize.`
                            : `Your response has been recorded for ${activeItem.event.title}. Need to add another shift? You can submit again above.`}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Always-visible Venmo Payment Card anchored at the bottom */}
                {activeItem.form.payment?.enabled && (
                  <div
                    ref={venmoCardRef}
                    className="border-t border-[#EFEAE0] bg-[#FCFBF8] px-6 py-5"
                  >
                    <VenmoPaymentCard
                      payment={activeItem.form.payment}
                      eventTitle={activeItem.event.title}
                      payerName={respondentName.trim() || justSubmittedName || ''}
                      childName={
                        resolveChildNameForMemo(
                          activeItem.form.fields,
                          fieldValues,
                          activeItem.form.payment.memoFieldId
                        ) || justSubmittedChildName
                      }
                      studentGrade={
                        resolveStudentGradeForMemo(activeItem.form.fields, fieldValues) ||
                        justSubmittedGrade
                      }
                    />
                  </div>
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
                            {slot ? (
                              <span className="rounded-full bg-brand-100/80 px-2 py-0.5 text-[11px] font-semibold text-brand-800">
                                {slot.title?.trim() || slot.label}
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#EFEAE0] px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                                RSVP Only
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
        )
      )}
    </div>
  );
}

