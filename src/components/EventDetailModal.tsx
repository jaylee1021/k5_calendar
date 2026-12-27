import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  ClipboardCheck,
  Clock,
  DollarSign,
  Download,
  Edit3,
  GraduationCap,
  Link2,
  MapPin,
  Repeat,
  Settings,
  User,
  X,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { PTAEvent } from '../types';
import {
  downloadICS,
  formatCurrency,
  formatEventDateRange,
  formatEventTimeRange,
  formatGrades,
  isSignUpDeadlinePassed,
  isSignUpFormOpen,
} from '../utils/format';
import { formatRecurrenceSummary } from '../utils/recurrence';

interface EventDetailModalProps {
  event: PTAEvent | null;
  onClose: () => void;
  onOpenSignUp: (eventId: string) => void;
  onCreateFormInAdmin: (eventId: string) => void;
  onEditEventInAdmin: (eventId: string) => void;
}

export function EventDetailModal({
  event,
  onClose,
  onOpenSignUp,
  onCreateFormInAdmin,
  onEditEventInAdmin,
}: EventDetailModalProps) {
  const { getFormByEventId, getCategoryMeta, submissions, isAdminAuthenticated } = usePTA();
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setCopiedLink(false);
  }, [event?.id]);

  if (!event) return null;

  const handleCopyEventLink = async () => {
    const shareUrl = `${window.location.origin}/?event=${encodeURIComponent(event.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copy event link:', shareUrl);
    }
  };

  const meta = getCategoryMeta(event.category);
  const form = getFormByEventId(event.id);
  const eventSubmissions = form
    ? submissions.filter((s) => s.formId === form.id)
    : [];
  const allSlotsCapped =
    Boolean(form) &&
    form!.slots.length > 0 &&
    form!.slots.every((s) => typeof s.capacity === 'number' && s.capacity > 0);
  const totalCapacity = allSlotsCapped
    ? form!.slots.reduce((acc, s) => acc + (s.capacity ?? 0), 0)
    : 0;

  const displayCost =
    event.cost?.trim() ||
    (form?.payment?.enabled
      ? form.payment.amountNote?.trim() ||
        (typeof form.payment.amount === 'number' && form.payment.amount > 0
          ? formatCurrency(form.payment.amount)
          : '')
      : '');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header banner */}
        <div className="border-b border-[#EFEAE0] bg-[#FAF8F4] px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                  {meta.label}
                </span>
                {event.recurrence && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-semibold text-brand-900 ring-1 ring-gold-300/60">
                    <Repeat className="h-3 w-3 text-brand-700" />
                    {formatRecurrenceSummary(event)}
                  </span>
                )}
              </div>
              <h2
                id="event-modal-title"
                className="font-display text-2xl font-bold text-slate-900"
              >
                {event.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#EFEAE0] hover:text-slate-700"
              aria-label="Close modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-5 px-6 py-5">
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-4 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2.5 text-slate-700">
              <CalendarIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <div>
                <div className="text-xs font-medium text-slate-500">Date</div>
                <div className="font-semibold">{formatEventDateRange(event)}</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <div>
                <div className="text-xs font-medium text-slate-500">Time</div>
                <div className="font-semibold">
                  {formatEventTimeRange(event)}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-slate-700">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
              <div>
                <div className="text-xs font-medium text-slate-500">Location</div>
                <div className="font-semibold">{event.location}</div>
              </div>
            </div>
            {event.grades.length > 0 && (
              <div className="flex items-start gap-2.5 text-slate-700">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                <div>
                  <div className="text-xs font-medium text-slate-500">Grades</div>
                  <div className="font-semibold">{formatGrades(event.grades)}</div>
                </div>
              </div>
            )}
            {displayCost && (
              <div className="flex items-start gap-2.5 text-slate-700 sm:col-span-2">
                <DollarSign className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <div>
                  <div className="text-xs font-medium text-slate-500">Cost / Fee</div>
                  <div className="font-semibold text-emerald-900">{displayCost}</div>
                </div>
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              Event Details
            </h3>
            <p className="text-sm leading-relaxed text-slate-700">
              {event.description}
            </p>
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
              <User className="h-3.5 w-3.5" />
              <span>Organized by {event.organizer}</span>
            </div>
          </div>

          {/* Sign-up CTA Box */}
          {form ? (
            <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-brand-900">
                    <ClipboardCheck className="h-4 w-4 text-brand-700" />
                    {form.title}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-800/80">
                    {isSignUpFormOpen(form)
                      ? 'Sign-ups are open'
                      : form.isOpen && isSignUpDeadlinePassed(form.deadline)
                      ? 'Sign-up deadline passed'
                      : 'Sign-ups currently closed'}
                    {totalCapacity > 0
                      ? ` · ${eventSubmissions.length} of ${totalCapacity} spots filled`
                      : ` · ${eventSubmissions.length} sign-up${eventSubmissions.length === 1 ? '' : 's'} received`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSignUp(event.id);
                  }}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-800"
                >
                  Open Sign-Up
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : isAdminAuthenticated ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] px-4 py-3 text-xs text-slate-600">
              <span>No volunteer or RSVP sign-up form attached to this event yet.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateFormInAdmin(event.id);
                }}
                className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-700 hover:text-brand-900"
              >
                <Settings className="h-3.5 w-3.5" />
                Create Form
              </button>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] bg-[#FAF8F4] px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadICS(event)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F0E8]"
            >
              <Download className="h-3.5 w-3.5" />
              Add to Calendar (.ics)
            </button>
            <button
              type="button"
              onClick={() => void handleCopyEventLink()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F0E8]"
              title="Copy direct link to this event on the calendar"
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
          </div>
          <div className="flex items-center gap-2">
            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditEventInAdmin(event.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Event
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#EFEAE0]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

