import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Filter,
  History,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import type { FormField, FormFieldType, VenmoPaymentConfig, VolunteerSlot } from '../../types';
import {
  downloadCSV,
  formatEventDateRange,
  formatEventTimeRange,
  generateId,
  getTodayLocalDateStr,
  isPastEvent,
  isSignUpDeadlinePassed,
  isSignUpFormOpen,
} from '../../utils/format';
import { compressUploadedQrFile, normalizeVenmoHandle } from '../../utils/venmo';
import { VenmoPaymentCard } from '../VenmoPaymentCard';

interface AdminFormBuilderTabProps {
  preselectedEventId?: string | null;
  initialMode?: 'edit' | 'create';
  scrollToSubmissions?: boolean;
  onOpenLiveSignUp?: (eventId: string) => void;
}

const FIELD_TYPES: { value: FormFieldType; label: string }[] = [
  { value: 'text', label: 'Short Text' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'number', label: 'Number' },
  { value: 'select', label: 'Dropdown Select' },
  { value: 'checkbox', label: 'Checkbox (Yes/No)' },
  { value: 'textarea', label: 'Long Notes / Paragraph' },
];

export function AdminFormBuilderTab({
  preselectedEventId,
  initialMode,
  scrollToSubmissions = false,
  onOpenLiveSignUp,
}: AdminFormBuilderTabProps) {
  const {
    events,
    signUpForms,
    submissions,
    recentVenmoHandles,
    isAdminAuthenticated,
    getCategoryMeta,
    saveSignUpForm,
    deleteSignUpForm,
    setSubmissionPaid,
    deleteSubmission,
    refreshAdminSubmissions,
  } = usePTA();

  useEffect(() => {
    if (isAdminAuthenticated) {
      void refreshAdminSubmissions();
    }
  }, [isAdminAuthenticated, refreshAdminSubmissions]);

  const todayStr = getTodayLocalDateStr();

  const [showPastEvents, setShowPastEvents] = useState<boolean>(() => {
    if (preselectedEventId) {
      const target = events.find((e) => e.id === preselectedEventId);
      if (target && isPastEvent(target, todayStr)) return true;
    }
    return false;
  });

  const formEventIdSet = useMemo(
    () => new Set(signUpForms.map((f) => f.eventId)),
    [signUpForms]
  );

  const allEventsWithForm = useMemo(
    () => events.filter((e) => formEventIdSet.has(e.id)),
    [events, formEventIdSet]
  );

  const allEventsWithoutForm = useMemo(
    () => events.filter((e) => !formEventIdSet.has(e.id)),
    [events, formEventIdSet]
  );

  const eventsWithForm = useMemo(
    () =>
      showPastEvents
        ? allEventsWithForm
        : allEventsWithForm.filter((e) => !isPastEvent(e, todayStr)),
    [allEventsWithForm, showPastEvents, todayStr]
  );

  const eventsWithoutForm = useMemo(
    () =>
      showPastEvents
        ? allEventsWithoutForm
        : allEventsWithoutForm.filter((e) => !isPastEvent(e, todayStr)),
    [allEventsWithoutForm, showPastEvents, todayStr]
  );

  const pastWithFormCount = useMemo(
    () => allEventsWithForm.filter((e) => isPastEvent(e, todayStr)).length,
    [allEventsWithForm, todayStr]
  );

  const pastWithoutFormCount = useMemo(
    () => allEventsWithoutForm.filter((e) => isPastEvent(e, todayStr)).length,
    [allEventsWithoutForm, todayStr]
  );

  const [builderMode, setBuilderMode] = useState<'edit' | 'create'>(() => {
    if (preselectedEventId && events.some((e) => e.id === preselectedEventId)) {
      return signUpForms.some((f) => f.eventId === preselectedEventId) ? 'edit' : 'create';
    }
    if (initialMode === 'create') return 'create';
    return signUpForms.length > 0 ? 'edit' : 'create';
  });

  const [selectedEventId, setSelectedEventId] = useState<string>(() => {
    if (preselectedEventId && events.some((e) => e.id === preselectedEventId)) {
      return preselectedEventId;
    }
    if (initialMode === 'create') {
      const firstWithout = events.find(
        (e) => !isPastEvent(e, todayStr) && !signUpForms.some((f) => f.eventId === e.id)
      );
      return firstWithout?.id ?? '';
    }
    const firstWith = events.find(
      (e) => !isPastEvent(e, todayStr) && signUpForms.some((f) => f.eventId === e.id)
    );
    if (firstWith) return firstWith.id;
    return events[0]?.id ?? '';
  });

  useEffect(() => {
    if (preselectedEventId && events.some((e) => e.id === preselectedEventId)) {
      const target = events.find((e) => e.id === preselectedEventId);
      if (target && isPastEvent(target, todayStr)) {
        setShowPastEvents(true);
      }
      setBuilderMode(formEventIdSet.has(preselectedEventId) ? 'edit' : 'create');
      setSelectedEventId(preselectedEventId);
    }
  }, [preselectedEventId, events, formEventIdSet, todayStr]);

  useEffect(() => {
    if (!preselectedEventId && initialMode === 'create') {
      setBuilderMode('create');
      setSelectedEventId(eventsWithoutForm[0]?.id ?? '');
    }
  }, [initialMode, preselectedEventId, eventsWithoutForm]);

  const displayedEvents = builderMode === 'edit' ? eventsWithForm : eventsWithoutForm;
  const pastInActiveModeCount =
    builderMode === 'edit' ? pastWithFormCount : pastWithoutFormCount;

  // Keep selectedEventId in sync with the active mode's event list
  useEffect(() => {
    if (displayedEvents.length === 0) {
      if (selectedEventId !== '') setSelectedEventId('');
      return;
    }
    if (!displayedEvents.some((e) => e.id === selectedEventId)) {
      setSelectedEventId(displayedEvents[0].id);
    }
  }, [builderMode, displayedEvents, selectedEventId]);

  const handleSwitchMode = (nextMode: 'edit' | 'create') => {
    setBuilderMode(nextMode);
    const list = nextMode === 'edit' ? eventsWithForm : eventsWithoutForm;
    setSelectedEventId(list[0]?.id ?? '');
    setSavedBanner(null);
  };

  const selectedEvent = events.find((e) => e.id === selectedEventId) ?? null;
  const existingForm = signUpForms.find((f) => f.eventId === selectedEventId) ?? null;
  const submissionsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollToSubmissions && existingForm && submissionsSectionRef.current) {
      const timer = setTimeout(() => {
        submissionsSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [scrollToSubmissions, existingForm?.id]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isOpen, setIsOpen] = useState(true);
  const [deadline, setDeadline] = useState('');
  const [slots, setSlots] = useState<VolunteerSlot[]>([]);
  const [fields, setFields] = useState<FormField[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [selectedSlotFilters, setSelectedSlotFilters] = useState<string[]>([]);
  const [submissionPaidFilter, setSubmissionPaidFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [copiedEmailsCount, setCopiedEmailsCount] = useState<number | null>(null);

  // Venmo Payment configuration state
  const [paymentEnabled, setPaymentEnabled] = useState(false);
  const [venmoHandle, setVenmoHandle] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentAmountNote, setPaymentAmountNote] = useState('');
  const [paymentMemo, setPaymentMemo] = useState('');
  const [paymentMemoFieldId, setPaymentMemoFieldId] = useState('');
  const [paymentLast4, setPaymentLast4] = useState('');
  const [customQrDataUrl, setCustomQrDataUrl] = useState('');
  const [qrUploadError, setQrUploadError] = useState<string | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const [highlightedSlotId, setHighlightedSlotId] = useState<string | null>(null);
  const [highlightedFieldId, setHighlightedFieldId] = useState<string | null>(null);
  const pendingFocusSlotIdRef = useRef<string | null>(null);
  const pendingFocusFieldIdRef = useRef<string | null>(null);
  const slotCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const fieldCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const id = pendingFocusSlotIdRef.current;
    if (!id) return;
    const el = slotCardRefs.current[id];
    if (!el) return;
    pendingFocusSlotIdRef.current = null;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstInput = el.querySelector<HTMLInputElement>('input[type="text"]');
    firstInput?.focus({ preventScroll: true });
    setHighlightedSlotId(id);
    const timer = setTimeout(() => {
      setHighlightedSlotId((curr) => (curr === id ? null : curr));
    }, 1800);
    return () => clearTimeout(timer);
  }, [slots]);

  useEffect(() => {
    const id = pendingFocusFieldIdRef.current;
    if (!id) return;
    const el = fieldCardRefs.current[id];
    if (!el) return;
    pendingFocusFieldIdRef.current = null;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const firstInput = el.querySelector<HTMLInputElement>('input[type="text"]');
    firstInput?.focus({ preventScroll: true });
    setHighlightedFieldId(id);
    const timer = setTimeout(() => {
      setHighlightedFieldId((curr) => (curr === id ? null : curr));
    }, 1800);
    return () => clearTimeout(timer);
  }, [fields]);

  // Sync editor state when switching events
  useEffect(() => {
    if (existingForm) {
      setTitle(existingForm.title);
      setDescription(existingForm.description);
      setIsOpen(existingForm.isOpen);
      setDeadline(existingForm.deadline ?? '');
      setSlots(existingForm.slots.map((s) => ({ ...s })));
      setFields(
        existingForm.fields.map((f) => ({
          ...f,
          options: f.options ? [...f.options] : undefined,
        }))
      );
      if (existingForm.payment?.enabled) {
        setPaymentEnabled(true);
        setVenmoHandle(existingForm.payment.venmoHandle);
        setRecipientName(existingForm.payment.recipientName ?? '');
        setPaymentAmount(
          typeof existingForm.payment.amount === 'number' && existingForm.payment.amount > 0
            ? String(existingForm.payment.amount)
            : ''
        );
        setPaymentAmountNote(existingForm.payment.amountNote ?? '');
        setPaymentMemo(existingForm.payment.memo ?? '');
        setPaymentMemoFieldId(existingForm.payment.memoFieldId ?? '');
        setPaymentLast4(existingForm.payment.last4Digits ?? '');
        setCustomQrDataUrl(existingForm.payment.customQrDataUrl ?? '');
      } else {
        const lastUsed = recentVenmoHandles[0];
        setPaymentEnabled(false);
        setVenmoHandle(lastUsed?.handle ?? '@TCPCk5');
        setRecipientName(lastUsed?.recipientName ?? 'TCPC K5');
        setPaymentAmount('');
        setPaymentAmountNote('');
        setPaymentMemo(selectedEvent?.title ?? '');
        setPaymentMemoFieldId('');
        setPaymentLast4(lastUsed?.last4Digits ?? '');
        setCustomQrDataUrl('');
      }
    } else if (selectedEvent) {
      setTitle(`${selectedEvent.title} Sign-Up`);
      setDescription(
        `Sign up to volunteer or RSVP for ${selectedEvent.title}. Thank you for supporting TCPC K5 students!`
      );
      setIsOpen(true);
      setDeadline(selectedEvent.date);
      setSlots([]);
      setFields([
        {
          id: generateId('fld'),
          label: "Your Student's Grade",
          type: 'select',
          required: true,
          options: ['Kindergarten', '1st Grade', '2nd Grade', '3rd Grade', '4th Grade', '5th Grade'],
        },
      ]);
      const lastUsed = recentVenmoHandles[0];
      setPaymentEnabled(false);
      setVenmoHandle(lastUsed?.handle ?? '@TCPCk5');
      setRecipientName(lastUsed?.recipientName ?? 'TCPC K5');
      setPaymentAmount('');
      setPaymentAmountNote('');
      setPaymentMemo(selectedEvent.title);
      setPaymentMemoFieldId('');
      setPaymentLast4(lastUsed?.last4Digits ?? '');
      setCustomQrDataUrl('');
    }
    setQrUploadError(null);
    setSavedBanner(null);
    setSelectedSlotFilters([]);
    setSubmissionPaidFilter('all');
    setCopiedEmailsCount(null);
  }, [selectedEventId, existingForm?.id]);

  const eventSubmissions = useMemo(() => {
    if (!existingForm) return [];
    return submissions.filter((s) => s.formId === existingForm.id);
  }, [submissions, existingForm]);

  const validSlotIds = useMemo(
    () => new Set((existingForm?.slots ?? []).map((s) => s.id)),
    [existingForm]
  );

  const rsvpOnlyCount = useMemo(
    () => eventSubmissions.filter((s) => !s.slotId || !validSlotIds.has(s.slotId)).length,
    [eventSubmissions, validSlotIds]
  );

  const paidCount = useMemo(
    () => eventSubmissions.filter((s) => Boolean(s.isPaid)).length,
    [eventSubmissions]
  );

  const toggleSlotFilter = (filterKey: string) => {
    setSelectedSlotFilters((prev) =>
      prev.includes(filterKey)
        ? prev.filter((k) => k !== filterKey)
        : [...prev, filterKey]
    );
  };

  const filteredSubmissions = useMemo(() => {
    return eventSubmissions.filter((s) => {
      if (selectedSlotFilters.length > 0) {
        const isRsvpOnly = !s.slotId || !validSlotIds.has(s.slotId);
        const matchesSlot = isRsvpOnly
          ? selectedSlotFilters.includes('__none__')
          : Boolean(s.slotId && selectedSlotFilters.includes(s.slotId));
        if (!matchesSlot) return false;
      }
      if (existingForm?.payment?.enabled) {
        if (submissionPaidFilter === 'paid' && !s.isPaid) return false;
        if (submissionPaidFilter === 'unpaid' && s.isPaid) return false;
      }
      return true;
    });
  }, [
    eventSubmissions,
    selectedSlotFilters,
    submissionPaidFilter,
    validSlotIds,
    existingForm?.payment?.enabled,
  ]);

  const filteredUniqueEmails = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const sub of filteredSubmissions) {
      const email = sub.respondentEmail?.trim();
      if (!email) continue;
      const key = email.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(email);
      }
    }
    return list;
  }, [filteredSubmissions]);

  const handleCopyFilteredEmails = async () => {
    if (filteredUniqueEmails.length === 0) return;
    const text = filteredUniqueEmails.join(', ');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmailsCount(filteredUniqueEmails.length);
      setTimeout(() => setCopiedEmailsCount(null), 2500);
    } catch {
      window.prompt('Copy email addresses:', text);
    }
  };

  const applyVolunteerTemplate = () => {
    if (!selectedEvent) return;
    setTitle(`${selectedEvent.title} — Volunteer Sign-Up`);
    setSlots([
      {
        id: generateId('slot'),
        title: 'Setup Crew',
        label: 'Help set up tables, signs, and supplies before the event',
        timeRange: '30 mins before start',
        capacity: 4,
      },
      {
        id: generateId('slot'),
        title: 'Welcome Table',
        label: 'Greet families and help run the activity / check-in table',
        timeRange: 'During event',
        capacity: 6,
      },
      {
        id: generateId('slot'),
        title: 'Cleanup Crew',
        label: 'Help pack up supplies and tidy the space after the event',
        timeRange: '30 mins after end',
        capacity: 4,
      },
    ]);
    setFields([
      {
        id: generateId('fld'),
        label: "Student's Grade",
        type: 'select',
        required: true,
        options: ['Kindergarten', '1st Grade', '2nd Grade', '3rd Grade', '4th Grade', '5th Grade'],
      },
      {
        id: generateId('fld'),
        label: 'Mobile Phone (day-of contact)',
        type: 'phone',
        required: true,
        placeholder: '(555) 123-4567',
      },
      {
        id: generateId('fld'),
        label: 'I have current school volunteer clearance',
        type: 'checkbox',
        required: false,
      },
    ]);
  };

  const applyRsvpTemplate = () => {
    if (!selectedEvent) return;
    setTitle(`${selectedEvent.title} — Family RSVP`);
    setSlots([
      {
        id: generateId('slot'),
        title: 'Family Attending',
        label: 'Count our family in for this event!',
        timeRange: 'General Admission',
      },
    ]);
    setFields([
      {
        id: generateId('fld'),
        label: 'Number of K5 students attending',
        type: 'number',
        required: true,
        placeholder: '1',
      },
      {
        id: generateId('fld'),
        label: 'Total family members attending',
        type: 'number',
        required: true,
        placeholder: '3',
      },
      {
        id: generateId('fld'),
        label: 'Dietary restrictions or questions',
        type: 'textarea',
        required: false,
        placeholder: 'Optional notes...',
      },
    ]);
  };

  // Slot operations
  const addSlot = () => {
    const newId = generateId('slot');
    pendingFocusSlotIdRef.current = newId;
    setSlots((prev) => [
      ...prev,
      { id: newId, title: '', label: '', timeRange: '', capacity: undefined },
    ]);
  };

  const updateSlot = (id: string, patch: Partial<VolunteerSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const removeSlot = (id: string) => {
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  // Field operations
  const addField = () => {
    const newId = generateId('fld');
    pendingFocusFieldIdRef.current = newId;
    setFields((prev) => [
      ...prev,
      {
        id: newId,
        label: '',
        type: 'text',
        required: false,
        placeholder: '',
      },
    ]);
  };

  const updateField = (id: string, patch: Partial<FormField>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const removeField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
  };

  const moveField = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !title.trim()) return;

    const cleanSlots = slots
      .filter((s) => (s.title?.trim() || s.label.trim()) !== '')
      .map((s) => {
        const cleanTitle = s.title?.trim() || undefined;
        const cleanLabel = s.label.trim() || cleanTitle || '';
        return {
          id: s.id,
          title: cleanTitle,
          label: cleanLabel,
          timeRange: s.timeRange?.trim() || undefined,
          capacity:
            typeof s.capacity === 'number' && s.capacity > 0
              ? Math.max(1, Math.floor(s.capacity))
              : undefined,
        };
      });

    const cleanFields = fields
      .filter((f) => f.label.trim() !== '')
      .map((f) => ({
        ...f,
        label: f.label.trim(),
        options:
          f.type === 'select'
            ? (f.options ?? []).map((o) => o.trim()).filter(Boolean)
            : undefined,
      }));

    const parsedAmount = paymentAmount.trim() ? Number(paymentAmount) : undefined;
    const normalizedHandle = normalizeVenmoHandle(venmoHandle);
    const paymentConfig: VenmoPaymentConfig | undefined =
      paymentEnabled && normalizedHandle
        ? {
            enabled: true,
            venmoHandle: normalizedHandle,
            recipientName: recipientName.trim() || undefined,
            amount:
              typeof parsedAmount === 'number' && !Number.isNaN(parsedAmount) && parsedAmount > 0
                ? Math.round(parsedAmount * 100) / 100
                : undefined,
            amountNote: paymentAmountNote.trim() || undefined,
            memo: paymentMemo.trim() || undefined,
            memoFieldId: paymentMemoFieldId || undefined,
            last4Digits: paymentLast4.trim() || undefined,
            customQrDataUrl: customQrDataUrl || undefined,
          }
        : undefined;

    if (paymentEnabled && !normalizedHandle) {
      setSavedBanner({
        type: 'error',
        message: 'Please enter a Venmo handle (e.g., @TCPCk5) or uncheck Venmo Payment.',
      });
      return;
    }

    setIsSaving(true);
    try {
      const wasExisting = Boolean(existingForm);
      await saveSignUpForm({
        id: existingForm?.id,
        eventId: selectedEventId,
        title: title.trim(),
        description: description.trim(),
        isOpen,
        deadline: deadline || undefined,
        slots: cleanSlots,
        fields: cleanFields,
        payment: paymentConfig,
      });

      if (!wasExisting) {
        setBuilderMode('edit');
      }

      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);

      setSavedBanner({
        type: 'success',
        message: wasExisting
          ? `Saved changes to "${title.trim()}". Parents can view it immediately on the Event Sign-Up page.`
          : `Published "${title.trim()}"! It is now live on the Event Calendar and Event Sign-Up page.`,
      });
      setTimeout(() => setSavedBanner(null), 5000);
    } catch (err) {
      setSavedBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to save form.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteForm = async () => {
    if (!existingForm) return;
    if (
      window.confirm(
        `Delete the sign-up form "${existingForm.title}" and all ${eventSubmissions.length} submitted responses?`
      )
    ) {
      await deleteSignUpForm(existingForm.id);
      setSavedBanner({ type: 'success', message: 'Sign-up form removed.' });
      setTimeout(() => setSavedBanner(null), 4000);
    }
  };

  const handleQrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrUploadError(null);
    try {
      const dataUrl = await compressUploadedQrFile(file);
      setCustomQrDataUrl(dataUrl);
    } catch (err) {
      setQrUploadError(err instanceof Error ? err.message : 'Unable to process QR image.');
    } finally {
      e.target.value = '';
    }
  };

  const handlePickRecentVenmo = (handle: string) => {
    const rec = recentVenmoHandles.find(
      (r) => r.handle.toLowerCase() === handle.toLowerCase()
    );
    setVenmoHandle(rec?.handle ?? handle);
    if (rec?.recipientName !== undefined) setRecipientName(rec.recipientName);
    if (rec?.last4Digits !== undefined) setPaymentLast4(rec.last4Digits);
  };

  const handleExportSubmissions = () => {
    if (!existingForm || !selectedEvent) return;
    const hasPayment = Boolean(existingForm.payment?.enabled);
    const headers = [
      'Submitted At',
      'Name',
      'Email',
      'Selected Slot',
      ...(hasPayment ? ['Payment Status'] : []),
      ...existingForm.fields.map((f) => f.label),
    ];
    const rows = filteredSubmissions.map((sub) => {
      const slot = existingForm.slots.find((s) => s.id === sub.slotId);
      const slotLabel = slot ? slot.title?.trim() || slot.label : 'RSVP Only';
      return [
        new Date(sub.submittedAt).toLocaleString(),
        sub.respondentName,
        sub.respondentEmail,
        slotLabel,
        ...(hasPayment ? [sub.isPaid ? 'Paid' : 'Unpaid'] : []),
        ...existingForm.fields.map((f) => {
          const val = sub.responses[f.id];
          if (typeof val === 'boolean') return val ? 'Yes' : 'No';
          return String(val ?? '');
        }),
      ];
    });
    const filterSuffix =
      selectedSlotFilters.length === 0
        ? ''
        : selectedSlotFilters.length > 1
        ? '-filtered'
        : selectedSlotFilters[0] === '__none__'
        ? '-rsvp-only'
        : `-${(
            existingForm.slots.find((s) => s.id === selectedSlotFilters[0])?.title ||
            existingForm.slots.find((s) => s.id === selectedSlotFilters[0])?.label ||
            'slot'
          )
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')}`;
    downloadCSV(
      `${selectedEvent.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}${filterSuffix}-signups.csv`,
      headers,
      rows
    );
  };

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E7E2D8] bg-white p-10 text-center">
        <p className="font-display text-lg font-bold text-slate-900">
          Add a calendar event first
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Once an event exists on the calendar, you can attach a custom sign-up form here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mode Switcher + Event Selector Bar */}
      <div className="space-y-4 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] pb-4">
          <div className="inline-flex rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] p-1">
            <button
              type="button"
              onClick={() => handleSwitchMode('edit')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                builderMode === 'edit'
                  ? 'bg-brand-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Edit Existing Form
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  builderMode === 'edit'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E7E2D8] text-slate-700'
                }`}
              >
                {eventsWithForm.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('create')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                builderMode === 'create'
                  ? 'bg-brand-800 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              Create New Form
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  builderMode === 'create'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E7E2D8] text-slate-700'
                }`}
              >
                {eventsWithoutForm.length}
              </span>
            </button>
          </div>

          {selectedEvent && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={applyVolunteerTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Volunteer Preset
              </button>
              <button
                type="button"
                onClick={applyRsvpTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]"
              >
                <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                Family RSVP Preset
              </button>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  showPreview
                    ? 'bg-slate-900 text-white'
                    : 'border border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                {showPreview ? 'Hide Preview' : 'Live Preview'}
              </button>
              {existingForm && onOpenLiveSignUp && (
                <button
                  type="button"
                  onClick={() => onOpenLiveSignUp(existingForm.eventId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View Live Form
                </button>
              )}
            </div>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {builderMode === 'edit'
                ? 'Select an Event With an Existing Sign-Up Form'
                : 'Select an Event to Create a New Sign-Up Form'}
            </label>
            {pastInActiveModeCount > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]">
                <input
                  type="checkbox"
                  checked={showPastEvents}
                  onChange={(e) => setShowPastEvents(e.target.checked)}
                  className="h-3.5 w-3.5 accent-brand-700"
                />
                Show past events ({pastInActiveModeCount})
              </label>
            )}
          </div>
          {displayedEvents.length > 0 ? (
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full max-w-xl rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-brand-600"
            >
              {displayedEvents.map((evt) => {
                const form = signUpForms.find((f) => f.eventId === evt.id);
                const past = isPastEvent(evt, todayStr);
                return (
                  <option key={evt.id} value={evt.id}>
                    {formatEventDateRange(evt)} — {evt.title}
                    {past ? ' [Past]' : ''}
                    {form && !isSignUpFormOpen(form, todayStr) ? ' (Closed)' : ''}
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] px-4 py-3 text-xs text-slate-600">
              {builderMode === 'edit' ? (
                pastWithFormCount > 0 && !showPastEvents ? (
                  <>
                    No upcoming events have a sign-up form yet.{' '}
                    <button
                      type="button"
                      onClick={() => setShowPastEvents(true)}
                      className="font-bold text-brand-700 hover:underline"
                    >
                      Show {pastWithFormCount} past form{pastWithFormCount === 1 ? '' : 's'}
                    </button>{' '}
                    or{' '}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('create')}
                      className="font-bold text-brand-700 hover:underline"
                    >
                      create a new form →
                    </button>
                  </>
                ) : (
                  <>
                    No sign-up forms have been created yet.{' '}
                    <button
                      type="button"
                      onClick={() => handleSwitchMode('create')}
                      className="font-bold text-brand-700 hover:underline"
                    >
                      Create your first sign-up form →
                    </button>
                  </>
                )
              ) : (
                <>
                  Every upcoming calendar event already has a sign-up form. Add a new event under{' '}
                  <strong>Manage Calendar Events</strong> first, or switch to{' '}
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('edit')}
                    className="font-bold text-brand-700 hover:underline"
                  >
                    Edit Existing Form
                  </button>
                  .
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {selectedEvent && (() => {
        const catMeta = getCategoryMeta(selectedEvent.category);
        return (
          <div className="rounded-2xl border border-brand-200 border-l-4 border-l-gold-400 bg-gradient-to-r from-brand-50/90 via-[#FAF8F4] to-white px-5 py-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                {existingForm ? 'Editing Sign-Up Form For' : 'Creating Sign-Up Form For'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.bg} ${catMeta.text} ${catMeta.border}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${catMeta.dot}`} />
                {catMeta.label}
              </span>
              {existingForm ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isOpen && !isSignUpDeadlinePassed(deadline, todayStr)
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {isOpen
                    ? isSignUpDeadlinePassed(deadline, todayStr)
                      ? 'Closed (Deadline Passed)'
                      : 'Open'
                    : 'Closed'}
                </span>
              ) : (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  Not Published Yet
                </span>
              )}
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-bold text-brand-900 sm:text-3xl">
              {selectedEvent.title}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-brand-700" />
                {formatEventDateRange(selectedEvent)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-brand-700" />
                {formatEventTimeRange(selectedEvent)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-brand-700" />
                {selectedEvent.location}
              </span>
            </div>
          </div>
        );
      })()}

      {selectedEvent && (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Form Builder Editor */}
        <form
          onSubmit={handleSaveForm}
          className={`space-y-6 ${showPreview ? 'lg:col-span-7' : 'lg:col-span-12'}`}
        >
          {/* General Settings */}
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">
                1. Form Basics
              </h3>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={isOpen}
                  onChange={(e) => setIsOpen(e.target.checked)}
                  className="h-4 w-4 accent-brand-700"
                />
                Accepting Sign-Ups (Open)
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Form Title <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Movie Night Volunteer Sign-Up"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Sign-Up Deadline
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
                />
                {isOpen && isSignUpDeadlinePassed(deadline, todayStr) && (
                  <p className="mt-1 text-[11px] font-semibold text-amber-800">
                    Deadline passed — sign-ups are automatically closed until you clear or extend this date.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Instructions for Families
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain what volunteers or attendees should expect..."
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-600"
              />
            </div>
          </div>

          {/* Volunteer Slots / Shifts */}
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  2. Volunteer Shifts / RSVP Slots (Optional)
                </h3>
                <p className="text-xs text-slate-500">
                  Add capped time slots or donation spots so parents see live remaining openings.
                </p>
              </div>
              <button
                type="button"
                onClick={addSlot}
                className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Slot
              </button>
            </div>

            {slots.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] p-4 text-center text-xs text-slate-500">
                No shifts configured. Families will fill out the custom questions directly without picking a slot.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {slots.map((slot) => {
                  const hasSpotLimit = typeof slot.capacity === 'number' && slot.capacity > 0;
                  return (
                    <div
                      key={slot.id}
                      ref={(node) => {
                        slotCardRefs.current[slot.id] = node;
                      }}
                      className={`space-y-2.5 rounded-xl border p-4 transition-all ${
                        highlightedSlotId === slot.id
                          ? 'border-gold-400 bg-amber-50/40 ring-2 ring-gold-400/60'
                          : 'border-[#EFEAE0] bg-[#FCFBF8]'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <div className="grid flex-1 grid-cols-1 gap-2.5 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                              Slot Title (shown in Submitted Sign-Ups)
                            </label>
                            <input
                              type="text"
                              value={slot.title ?? ''}
                              onChange={(e) => updateSlot(slot.id, { title: e.target.value })}
                              placeholder="e.g., Food Prep, Setup Crew"
                              className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm font-bold text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                            />
                          </div>
                          <div className="sm:col-span-7">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                              Option Description / Question (shown to parents)
                            </label>
                            <input
                              type="text"
                              value={slot.label}
                              onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                              placeholder="e.g., Help prepare snacks or bring 2 dozen nut-free cookies"
                              className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                            />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeSlot(slot.id)}
                          className="mt-5 shrink-0 rounded-xl p-2 text-rose-600 transition hover:bg-rose-50"
                          title="Remove slot"
                          aria-label="Remove slot"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
                        <input
                          type="text"
                          value={slot.timeRange ?? ''}
                          onChange={(e) => updateSlot(slot.id, { timeRange: e.target.value })}
                          placeholder="Time or extra details (optional, e.g., 5:30 PM – 6:30 PM)"
                          className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-brand-600 sm:col-span-7"
                        />
                        <div className="flex items-center justify-between gap-2.5 rounded-xl border border-[#EFEAE0] bg-white px-3 py-2 sm:col-span-5">
                          <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                              type="checkbox"
                              checked={hasSpotLimit}
                              onChange={(e) =>
                                updateSlot(slot.id, {
                                  capacity: e.target.checked ? 4 : undefined,
                                })
                              }
                              className="h-4 w-4 rounded accent-brand-700"
                            />
                            <span>Limit spots</span>
                          </label>
                          {hasSpotLimit ? (
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={slot.capacity ?? ''}
                              onChange={(e) =>
                                updateSlot(slot.id, {
                                  capacity: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              className="w-20 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2.5 py-1 text-sm font-bold text-slate-900 outline-none focus:border-brand-600"
                              aria-label="Max spots"
                            />
                          ) : (
                            <span className="text-xs italic text-slate-400">No limit</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={addSlot}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 bg-[#FAF8F4] px-3 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Another Slot
                </button>
              </div>
            )}
          </div>

          {/* Custom Questions */}
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  3. Custom Questions
                </h3>
                <p className="text-xs text-slate-500">
                  Parent Name and Email are always collected automatically. Add any extra questions below.
                </p>
              </div>
              <button
                type="button"
                onClick={addField}
                className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-brand-700 ring-1 ring-brand-200 hover:bg-brand-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Question
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  ref={(node) => {
                    fieldCardRefs.current[field.id] = node;
                  }}
                  className={`space-y-2.5 rounded-xl border p-3.5 transition-all ${
                    highlightedFieldId === field.id
                      ? 'border-gold-400 bg-amber-50/40 ring-2 ring-gold-400/60'
                      : 'border-[#EFEAE0] bg-[#FCFBF8]'
                  }`}
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => updateField(field.id, { label: e.target.value })}
                      placeholder="Question label (e.g., T-Shirt Size or Student Grade)"
                      className="rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold sm:col-span-6"
                    />
                    <select
                      value={field.type}
                      onChange={(e) =>
                        updateField(field.id, {
                          type: e.target.value as FormFieldType,
                          options:
                            e.target.value === 'select' && !field.options?.length
                              ? ['Option 1', 'Option 2']
                              : field.options,
                        })
                      }
                      className="rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                    >
                      {FIELD_TYPES.map((ft) => (
                        <option key={ft.value} value={ft.value}>
                          {ft.label}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between gap-2 sm:col-span-3">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600">
                        <input
                          type="checkbox"
                          checked={field.required}
                          onChange={(e) => updateField(field.id, { required: e.target.checked })}
                          className="accent-brand-700"
                        />
                        Required
                      </label>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveField(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1 text-slate-500 hover:bg-[#EFEAE0] disabled:opacity-30"
                          title="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveField(idx, 1)}
                          disabled={idx === fields.length - 1}
                          className="rounded p-1 text-slate-500 hover:bg-[#EFEAE0] disabled:opacity-30"
                          title="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeField(field.id)}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50"
                          title="Remove question"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {field.type === 'select' ? (
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                        Dropdown Options (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={(field.options ?? []).join(', ')}
                        onChange={(e) =>
                          updateField(field.id, {
                            options: e.target.value.split(',').map((s) => s.trimStart()),
                          })
                        }
                        placeholder="Kindergarten, 1st Grade, 2nd Grade..."
                        className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  ) : field.type !== 'checkbox' ? (
                    <input
                      type="text"
                      value={field.placeholder ?? ''}
                      onChange={(e) => updateField(field.id, { placeholder: e.target.value })}
                      placeholder="Optional placeholder helper text..."
                      className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs text-slate-600"
                    />
                  ) : null}
                </div>
              ))}
              {fields.length > 0 ? (
                <button
                  type="button"
                  onClick={addField}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 bg-[#FAF8F4] px-3 py-2 text-xs font-bold text-brand-700 transition hover:bg-brand-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Another Question
                </button>
              ) : (
                <p className="text-center text-xs text-slate-400">
                  No extra questions yet. Click "Add Question" above if needed.
                </p>
              )}
            </div>
          </div>

          {/* 4. Event Payment (Venmo) */}
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  4. Event Payment — Venmo (Optional)
                </h3>
                <p className="text-xs text-slate-500">
                  Collect event fees via Venmo with a one-tap pay button and dynamic QR code (or upload a custom QR).
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={paymentEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPaymentEnabled(checked);
                    if (checked && !venmoHandle.trim()) {
                      const lastUsed = recentVenmoHandles[0];
                      setVenmoHandle(lastUsed?.handle ?? '@TCPCk5');
                      if (lastUsed?.recipientName) setRecipientName(lastUsed.recipientName);
                      if (lastUsed?.last4Digits) setPaymentLast4(lastUsed.last4Digits);
                    }
                    if (checked && !paymentMemo.trim() && selectedEvent) {
                      setPaymentMemo(selectedEvent.title);
                    }
                    if (
                      checked &&
                      selectedEvent?.cost &&
                      selectedEvent.cost.trim().toLowerCase() !== 'free'
                    ) {
                      if (!paymentAmountNote.trim()) {
                        setPaymentAmountNote(selectedEvent.cost.trim());
                      }
                      const pureNumMatch = selectedEvent.cost
                        .trim()
                        .match(/^\$?\s*(\d+(?:\.\d{1,2})?)$/);
                      if (!paymentAmount.trim() && pureNumMatch) {
                        setPaymentAmount(pureNumMatch[1]);
                      }
                    }
                  }}
                  className="h-4 w-4 accent-[#008CFF]"
                />
                Require / Request Venmo Payment
              </label>
            </div>

            {paymentEnabled && (
              <div className="mt-5 space-y-4 border-t border-[#EFEAE0] pt-4">
                {/* Most Recently Used / Last Used Handle Quick Picker */}
                {recentVenmoHandles.length > 0 && (
                  <div className="rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        <History className="h-3.5 w-3.5 text-[#008CFF]" />
                        Recent / Last Used Venmo Handles
                      </span>
                      {recentVenmoHandles.length > 1 && (
                        <select
                          aria-label="Choose a recently used Venmo handle"
                          value={
                            recentVenmoHandles.find(
                              (r) =>
                                r.handle.toLowerCase() ===
                                normalizeVenmoHandle(venmoHandle).toLowerCase()
                            )?.handle ?? ''
                          }
                          onChange={(e) => {
                            if (e.target.value) handlePickRecentVenmo(e.target.value);
                          }}
                          className="rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-brand-600"
                        >
                          <option value="">Choose recent handle...</option>
                          {recentVenmoHandles.map((rec, idx) => (
                            <option key={rec.handle} value={rec.handle}>
                              {rec.handle}
                              {rec.recipientName ? ` (${rec.recipientName})` : ''}
                              {idx === 0 ? ' — Last used' : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {recentVenmoHandles.slice(0, 6).map((rec, idx) => {
                        const isSelected =
                          normalizeVenmoHandle(venmoHandle).toLowerCase() ===
                          rec.handle.toLowerCase();
                        return (
                          <button
                            key={rec.handle}
                            type="button"
                            onClick={() => handlePickRecentVenmo(rec.handle)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                              isSelected
                                ? 'border-[#008CFF] bg-[#008CFF] text-white shadow-xs'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:border-[#008CFF] hover:text-[#0070CC]'
                            }`}
                          >
                            <span className="font-mono">{rec.handle}</span>
                            {idx === 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9px] uppercase ${
                                  isSelected
                                    ? 'bg-white/20 text-white'
                                    : 'bg-[#E8F4FF] text-[#0070CC]'
                                }`}
                              >
                                Last used
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Venmo Handle <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required={paymentEnabled}
                      value={venmoHandle}
                      onChange={(e) => setVenmoHandle(e.target.value)}
                      placeholder="@TCPCk5"
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Recipient Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="e.g., TCPC K5"
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Last 4 Phone Digits (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={paymentLast4}
                      onChange={(e) =>
                        setPaymentLast4(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="e.g., 1234"
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Fixed Amount $ (Optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="e.g., 15.00"
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Pricing Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={paymentAmountNote}
                      onChange={(e) => setPaymentAmountNote(e.target.value)}
                      placeholder="e.g., $15 per family or $5 per child"
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Pre-filled Venmo Memo
                    </label>
                    <input
                      type="text"
                      value={paymentMemo}
                      onChange={(e) => setPaymentMemo(e.target.value)}
                      placeholder={selectedEvent?.title || 'Event name'}
                      className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                    />
                  </div>
                </div>

                {/* Optional: Choose Child / Student Name question to include in Venmo Memo */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Include Child / Student Name in Memo
                  </label>
                  <select
                    value={paymentMemoFieldId}
                    onChange={(e) => setPaymentMemoFieldId(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-brand-600"
                  >
                    <option value="">
                      Auto-detect Child / Student Name question + Parent Name (Recommended)
                    </option>
                    <option value="__none__">Parent Name only</option>
                    {fields
                      .filter((f) => f.label.trim() !== '' && f.type !== 'checkbox')
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          Question: &ldquo;{f.label.trim()}&rdquo; + Parent Name
                        </option>
                      ))}
                  </select>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Formats memo as{' '}
                    <span className="font-mono text-slate-700">
                      {paymentMemo.trim() || selectedEvent?.title || 'Event'} - Child, Grade (Parent)
                    </span>
                    . Gracefully omits any blank field.
                  </p>
                </div>

                {/* Custom QR Upload Override */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <QrCode className="h-4 w-4 shrink-0 text-brand-700" />
                    <span>
                      {customQrDataUrl ? (
                        <strong className="text-emerald-700">Using custom uploaded QR image</strong>
                      ) : (
                        <>
                          <strong>QR code auto-generated</strong> from{' '}
                          <span className="font-mono font-bold text-slate-800">
                            {normalizeVenmoHandle(venmoHandle) || '@handle'}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      ref={qrFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => qrFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#F4F0E8]"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {customQrDataUrl ? 'Replace QR Image' : 'Upload Custom QR (Optional)'}
                    </button>
                    {customQrDataUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomQrDataUrl('')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        Use Auto QR
                      </button>
                    )}
                  </div>
                </div>

                {qrUploadError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800">
                    {qrUploadError}
                  </div>
                )}

                {/* Live Venmo Preview */}
                {normalizeVenmoHandle(venmoHandle) && (
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Live Parent Payment Preview
                    </div>
                    <VenmoPaymentCard
                      compact
                      eventTitle={selectedEvent?.title || title}
                      payment={{
                        enabled: true,
                        venmoHandle: normalizeVenmoHandle(venmoHandle),
                        recipientName: recipientName.trim() || undefined,
                        amount:
                          paymentAmount.trim() && Number(paymentAmount) > 0
                            ? Number(paymentAmount)
                            : undefined,
                        amountNote: paymentAmountNote.trim() || undefined,
                        memo: paymentMemo.trim() || undefined,
                        last4Digits: paymentLast4.trim() || undefined,
                        customQrDataUrl: customQrDataUrl || undefined,
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Save Bar (with inline confirmation right next to the Save button) */}
          <div className="space-y-3 rounded-2xl border border-[#E7E2D8] bg-[#FAF8F4] px-6 py-4">
            {savedBanner && (
              <div
                className={`flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  savedBanner.type === 'error'
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      savedBanner.type === 'error' ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  />
                  {savedBanner.message}
                </span>
                <button
                  type="button"
                  onClick={() => setSavedBanner(null)}
                  className="shrink-0 opacity-60 hover:opacity-100"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {existingForm ? (
                  <button
                    type="button"
                    onClick={handleDeleteForm}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Form
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    Publishing makes this form live on the Event Sign-Up page.
                  </span>
                )}
                <span className="hidden text-xs text-slate-500 sm:inline">
                  Event: <strong className="text-slate-800">{selectedEvent.title}</strong>
                </span>
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className={`inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold text-white shadow-xs transition disabled:opacity-60 ${
                  justSaved
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-brand-700 hover:bg-brand-800'
                }`}
              >
                {justSaved ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Saved!
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4" />
                    {isSaving
                      ? 'Saving...'
                      : existingForm
                      ? 'Save Sign-Up Form'
                      : 'Publish Sign-Up Form'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Optional Live Preview Panel */}
        {showPreview && (
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-2xl border-2 border-dashed border-brand-300 bg-white p-5 shadow-xs">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-800">
                <Eye className="h-3 w-3" />
                Parent View Preview
              </div>
              <h4 className="font-display text-xl font-bold text-slate-900">
                {title || 'Untitled Sign-Up Form'}
              </h4>
              <p className="mt-1 text-xs text-slate-600">{description}</p>

              {slots.filter((s) => (s.title?.trim() || s.label.trim()) !== '').length > 0 && (
                <div className="mt-4 space-y-2">
                  <div className="text-xs font-bold text-slate-700">Available Slots</div>
                  {slots
                    .filter((s) => (s.title?.trim() || s.label.trim()) !== '')
                    .map((s) => {
                      const heading = s.title?.trim() || s.label.trim();
                      const detail =
                        s.title?.trim() && s.label.trim() && s.title.trim() !== s.label.trim()
                          ? s.label.trim()
                          : null;
                      return (
                        <div
                          key={s.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-800">{heading}</div>
                            {detail && (
                              <div className="mt-0.5 text-[11px] text-slate-600">{detail}</div>
                            )}
                            {s.timeRange && (
                              <div className="mt-0.5 text-[11px] text-slate-500">{s.timeRange}</div>
                            )}
                          </div>
                          {typeof s.capacity === 'number' && s.capacity > 0 && (
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                              {s.capacity} spots
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}

              <div className="mt-4 space-y-3 border-t border-[#EFEAE0] pt-4 text-xs">
                <div>
                  <div className="mb-1 font-semibold text-slate-700">Parent / Guardian Name *</div>
                  <div className="rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-slate-400">
                    Alex Rivera
                  </div>
                </div>
                <div>
                  <div className="mb-1 font-semibold text-slate-700">Email Address *</div>
                  <div className="rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-slate-400">
                    alex@example.com
                  </div>
                </div>
                {fields
                  .filter((f) => f.label.trim())
                  .map((f) => (
                    <div key={f.id}>
                      {f.type === 'checkbox' ? (
                        <div className="flex items-center gap-2 rounded-lg border border-[#EFEAE0] bg-[#FAF8F4] p-2.5 text-slate-700">
                          <span className="h-3.5 w-3.5 rounded border border-slate-400 bg-white" />
                          <span>
                            {f.label} {f.required && '*'}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="mb-1 font-semibold text-slate-700">
                            {f.label} {f.required && '*'}
                          </div>
                          <div className="rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-slate-400">
                            {f.type === 'select'
                              ? `Dropdown: ${(f.options ?? []).join(' / ')}`
                              : f.placeholder || `${f.type} input`}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Submissions Roster for Selected Event */}
      {existingForm && (
        <div
          ref={submissionsSectionRef}
          id="submitted-signups"
          className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFEAE0] bg-[#FAF8F4] px-6 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-brand-700" />
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Submitted Sign-Ups ({filteredSubmissions.length}
                  {selectedSlotFilters.length > 0 || submissionPaidFilter !== 'all'
                    ? ` of ${eventSubmissions.length}`
                    : ''}
                  )
                </h3>
                <p className="text-xs text-slate-500">
                  Admin view with contact emails, multi-select shift filters, and custom question answers
                  {existingForm.payment?.enabled
                    ? ` · ${paidCount} of ${eventSubmissions.length} marked Paid`
                    : '.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshAdminSubmissions()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F4F0E8]"
                title="Refresh latest sign-ups"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
              {filteredUniqueEmails.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleCopyFilteredEmails()}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                    copiedEmailsCount !== null
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100'
                  }`}
                  title="Copy all unique emails matching the current filter (ready to paste into BCC)"
                >
                  {copiedEmailsCount !== null ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied {copiedEmailsCount}{' '}
                      {copiedEmailsCount === 1 ? 'Email' : 'Emails'}!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Emails ({filteredUniqueEmails.length})
                    </>
                  )}
                </button>
              )}
              {filteredSubmissions.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportSubmissions}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#F4F0E8]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Roster CSV
                </button>
              )}
            </div>
          </div>

          {/* Slot / RSVP & Payment Filter Bar (Multi-Select) */}
          {(existingForm.slots.length > 0 || existingForm.payment?.enabled) && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#EFEAE0] bg-white px-6 py-3">
              <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Filter className="h-3 w-3" />
                Filter:
              </span>
              {existingForm.slots.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedSlotFilters([])}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedSlotFilters.length === 0
                        ? 'bg-brand-700 text-white shadow-xs'
                        : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
                    }`}
                  >
                    All ({eventSubmissions.length})
                  </button>
                  {existingForm.slots.map((slot) => {
                    const count = eventSubmissions.filter((s) => s.slotId === slot.id).length;
                    const active = selectedSlotFilters.includes(slot.id);
                    const displayName = slot.title?.trim() || slot.label;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => toggleSlotFilter(slot.id)}
                        aria-pressed={active}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                          active
                            ? 'bg-brand-700 text-white shadow-xs'
                            : 'bg-brand-50 text-brand-800 hover:bg-brand-100'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {displayName} ({count})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => toggleSlotFilter('__none__')}
                    aria-pressed={selectedSlotFilters.includes('__none__')}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                      selectedSlotFilters.includes('__none__')
                        ? 'bg-brand-700 text-white shadow-xs'
                        : 'bg-[#F4F0E8] text-slate-700 hover:bg-[#E7E2D8]'
                    }`}
                  >
                    {selectedSlotFilters.includes('__none__') && <Check className="h-3 w-3" />}
                    RSVP Only / No Shift ({rsvpOnlyCount})
                  </button>
                </>
              )}

              {existingForm.payment?.enabled && (
                <div className="ml-auto flex flex-wrap items-center gap-1">
                  {(['all', 'paid', 'unpaid'] as const).map((status) => {
                    const active = submissionPaidFilter === status;
                    const label =
                      status === 'all'
                        ? 'All Payments'
                        : status === 'paid'
                        ? `Paid (${paidCount})`
                        : `Unpaid (${eventSubmissions.length - paidCount})`;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setSubmissionPaidFilter(status)}
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? status === 'paid'
                              ? 'bg-emerald-600 text-white'
                              : status === 'unpaid'
                              ? 'bg-amber-600 text-white'
                              : 'bg-slate-800 text-white'
                            : 'bg-[#F4F0E8] text-slate-600 hover:bg-[#E7E2D8]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {filteredSubmissions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {eventSubmissions.length === 0
                ? 'No submissions received for this form yet.'
                : 'No sign-ups match this filter.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EFEAE0] bg-[#FCFBF8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-3">Volunteer / Family</th>
                    {existingForm.slots.length > 0 && <th className="px-5 py-3">Shift / Slot</th>}
                    {existingForm.payment?.enabled && <th className="px-5 py-3">Venmo Payment</th>}
                    {existingForm.fields.map((f) => (
                      <th key={f.id} className="px-5 py-3">
                        {f.label}
                      </th>
                    ))}
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {filteredSubmissions.map((sub) => {
                    const slot = existingForm.slots.find((s) => s.id === sub.slotId);
                    return (
                      <tr key={sub.id} className="hover:bg-[#FCFBF8]">
                        <td className="px-5 py-3">
                          <div className="font-bold text-slate-900">{sub.respondentName}</div>
                          <div className="text-slate-500">{sub.respondentEmail}</div>
                        </td>
                        {existingForm.slots.length > 0 && (
                          <td className="px-5 py-3">
                            {slot ? (
                              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-800">
                                {slot.title?.trim() || slot.label}
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#EFEAE0] px-2.5 py-0.5 font-semibold text-slate-600">
                                RSVP Only
                              </span>
                            )}
                          </td>
                        )}
                        {existingForm.payment?.enabled && (
                          <td className="px-5 py-3">
                            <button
                              type="button"
                              onClick={() => void setSubmissionPaid(sub.id, !sub.isPaid)}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                                sub.isPaid
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100'
                              }`}
                              title="Click to toggle Paid / Unpaid"
                            >
                              {sub.isPaid ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Paid
                                </>
                              ) : (
                                'Unpaid'
                              )}
                            </button>
                          </td>
                        )}
                        {existingForm.fields.map((f) => {
                          const val = sub.responses[f.id];
                          return (
                            <td key={f.id} className="px-5 py-3 text-slate-700">
                              {typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val || '—')}
                            </td>
                          );
                        })}
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => deleteSubmission(sub.id)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Remove sign-up"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

