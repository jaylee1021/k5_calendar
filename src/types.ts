export type GradeLevel = 'K' | '1st' | '2nd' | '3rd' | '4th' | '5th';

export const ALL_GRADES: GradeLevel[] = ['K', '1st', '2nd', '3rd', '4th', '5th'];

export type EventCategory = string;

export type RecurrenceFrequency =
  | 'none'
  | 'weekly'
  | 'biweekly'
  | 'monthly-weekday'
  | 'monthly-date';

export type WeekOfMonth = 1 | 2 | 3 | 4 | -1;

export interface EventRecurrence {
  frequency: Exclude<RecurrenceFrequency, 'none'>;
  weekday?: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  weekOfMonth?: WeekOfMonth; // 1st, 2nd, 3rd, 4th, or -1 (Last)
  untilDate?: string; // YYYY-MM-DD (optional end of recurrence)
}

export interface PTAEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (start / From date)
  endDate?: string; // YYYY-MM-DD (optional To date for multi-day events)
  allDay?: boolean;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  category: EventCategory;
  grades: GradeLevel[];
  description: string;
  organizer: string;
  cost?: string; // Optional price/cost text (e.g., "Free", "$15 per family", "$10/child")
  recurrence?: EventRecurrence;
}

export type FormFieldType =
  | 'text'
  | 'email'
  | 'phone'
  | 'number'
  | 'select'
  | 'checkbox'
  | 'textarea';

export interface FormField {
  id: string;
  label: string;
  type: FormFieldType;
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export interface VolunteerSlot {
  id: string;
  title?: string; // Short title shown in Submitted Sign-Ups table & chips (e.g., "Food Prep")
  label: string; // Full option text / description shown on the Sign-Up form
  timeRange?: string;
  capacity?: number; // Optional max spots; omit for unlimited / hidden spot counter
}

export interface VenmoPaymentConfig {
  enabled: boolean;
  venmoHandle: string; // e.g., "@TCPCk5"
  recipientName?: string; // e.g., "TCPC K5"
  amount?: number; // Optional fixed dollar amount (e.g., 15)
  amountNote?: string; // Optional pricing description (e.g., "$15 per family")
  memo?: string; // Pre-filled Venmo note (defaults to event title)
  memoFieldId?: string; // Optional custom question ID to include (e.g., child name); empty = auto-detect, '__none__' = parent only
  last4Digits?: string; // Optional last 4 phone digits if Venmo asks to verify
  customQrDataUrl?: string; // Optional uploaded QR image; if empty, QR is auto-generated dynamically
}

export interface VenmoHandleRecord {
  handle: string;
  recipientName?: string;
  last4Digits?: string;
  lastUsedAt: string;
}

export interface SignUpForm {
  id: string;
  eventId: string;
  title: string;
  description: string;
  isOpen: boolean;
  deadline?: string;
  slots: VolunteerSlot[];
  fields: FormField[];
  payment?: VenmoPaymentConfig;
  createdAt: string;
}

export interface SignUpSubmission {
  id: string;
  formId: string;
  eventId: string;
  slotId?: string;
  respondentName: string;
  respondentEmail: string;
  responses: Record<string, string | boolean>;
  isPaid?: boolean;
  paidAt?: string;
  submittedAt: string;
}

export type FinanceType = 'income' | 'expense';

export type FinanceCategory = string;

export interface FinanceCategoryItem {
  id: string;
  name: string;
}

export const FINANCE_CATEGORIES: FinanceCategory[] = [
  'Fundraising',
  'Donations & Grants',
  'Spirit Wear',
  'Classroom Grants',
  'Community Events',
  'Student Enrichment',
  'Teacher Appreciation',
  'Operations & Supplies',
];

export const DEFAULT_FINANCE_CATEGORIES: FinanceCategoryItem[] = [
  { id: 'fundraising', name: 'Fundraising' },
  { id: 'donations-grants', name: 'Donations & Grants' },
  { id: 'spirit-wear', name: 'Spirit Wear' },
  { id: 'classroom-grants', name: 'Classroom Grants' },
  { id: 'community-events', name: 'Community Events' },
  { id: 'student-enrichment', name: 'Student Enrichment' },
  { id: 'teacher-appreciation', name: 'Teacher Appreciation' },
  { id: 'operations-supplies', name: 'Operations & Supplies' },
];

export type PaymentMethod = string;

export interface PaymentMethodItem {
  id: string;
  name: string;
}

export const DEFAULT_PAYMENT_METHODS: PaymentMethodItem[] = [
  { id: 'card-square', name: 'Card / Square' },
  { id: 'venmo', name: 'Venmo' },
  { id: 'check', name: 'Check' },
  { id: 'online-portal', name: 'Online Portal' },
  { id: 'cash', name: 'Cash' },
  { id: 'bank-transfer', name: 'Bank Transfer' },
];

export interface FinanceTransaction {
  id: string;
  schoolYearId: string;
  date: string; // YYYY-MM-DD
  description: string;
  type: FinanceType;
  category: FinanceCategory;
  amount: number;
  eventId?: string;
  paymentMethod: PaymentMethod;
  status: 'cleared' | 'pending';
  notes?: string;
}

export interface SchoolYear {
  id: string; // e.g., '2026-2027'
  label: string; // e.g., '2026–2027'
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isCurrent: boolean;
  startingBalance: number;
  fundraisingGoal: number;
  fundraisingGoalLabel: string;
  categoryBudgets: Partial<Record<FinanceCategory, number>>;
}

export interface FinanceSettings {
  fiscalYear: string;
  startingBalance: number;
  fundraisingGoal: number;
  fundraisingGoalLabel: string;
  categoryBudgets: Partial<Record<FinanceCategory, number>>;
}

export type NavSection = 'calendar' | 'signups' | 'tournament' | 'finance' | 'admin';

export interface TournamentTeam {
  id: string;
  name: string;
  seed: number; // 1-based seeding order
  groupIndex?: number; // Optional 0-based custom Round-1 group assignment
}

export interface TournamentMatchFeedTarget {
  matchId: string;
  slotIndex: number;
}

export interface TournamentMatch {
  id: string; // e.g., "r0-m0"
  roundIndex: number; // 0 = first round, ..., totalRounds - 1 = Final
  matchIndex: number; // 0-based index within the round
  teamAId: string | null; // backward-compatible slot 0
  teamBId: string | null; // backward-compatible slot 1
  winnerId: string | null; // backward-compatible primary winner
  isBye?: boolean;
  // Multi-team & custom group match support
  teamIds?: (string | null)[];
  winnerIds?: string[];
  advancersCount?: number; // 1 (default) or 2 for Top-2 advancing
  feedsTo?: TournamentMatchFeedTarget[];
  isAllianceFinal?: boolean; // 2-side team-up Final (e.g., 3v3: first half vs second half)
}

export interface Tournament {
  id: string;
  title: string;
  eventId?: string;
  teamsPerMatch?: number; // 2 (default), 3, 4, or 5 teams per game
  advancersPerMatch?: number; // 1 (default) or 2 winners advancing per non-final game
  teams: TournamentTeam[];
  matches: TournamentMatch[];
  createdAt: string;
  updatedAt: string;
}

export type AdminRole =
  | 'super_admin'
  | 'k5_director'
  | 'president'
  | 'ow_vp'
  | 'km_vp'
  | 'finance'
  | 'secretary';

export const ADMIN_ROLES: { value: AdminRole; label: string }[] = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'k5_director', label: 'K5 Director' },
  { value: 'president', label: 'President' },
  { value: 'ow_vp', label: 'OW Vice President' },
  { value: 'km_vp', label: 'KM Vice President' },
  { value: 'finance', label: 'Finance' },
  { value: 'secretary', label: 'Secretary' },
];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  k5_director: 'K5 Director',
  president: 'President',
  ow_vp: 'OW Vice President',
  km_vp: 'KM Vice President',
  finance: 'Finance',
  secretary: 'Secretary',
};

export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export type AuditEntityType =
  | 'event'
  | 'category'
  | 'form'
  | 'submission'
  | 'transaction'
  | 'school_year'
  | 'admin_user'
  | 'tournament';

export interface AuditLogEntry {
  id: string;
  adminUserId: string;
  adminName: string;
  adminRole: AdminRole;
  action: string;
  entityType: AuditEntityType;
  entityId?: string;
  summary: string;
  createdAt: string;
}

export interface EventCategoryMeta {
  label: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export interface EventCategoryItem extends EventCategoryMeta {
  id: string;
}

export interface CategoryColorPreset {
  id: string;
  name: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export const CATEGORY_COLOR_PRESETS: CategoryColorPreset[] = [
  { id: 'sky', name: 'Sky', bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', dot: 'bg-sky-500' },
  { id: 'amber', name: 'Amber', bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', dot: 'bg-amber-500' },
  { id: 'rose', name: 'Rose', bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', dot: 'bg-rose-500' },
  { id: 'teal', name: 'Teal', bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', dot: 'bg-teal-600' },
  { id: 'indigo', name: 'Indigo', bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', dot: 'bg-indigo-500' },
  { id: 'purple', name: 'Purple', bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200', dot: 'bg-purple-500' },
  { id: 'emerald', name: 'Emerald', bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', dot: 'bg-emerald-600' },
  { id: 'orange', name: 'Orange', bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', dot: 'bg-orange-500' },
  { id: 'pink', name: 'Pink', bg: 'bg-pink-50', text: 'text-pink-800', border: 'border-pink-200', dot: 'bg-pink-500' },
  { id: 'slate', name: 'Slate', bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-300', dot: 'bg-slate-600' },
];

export const DEFAULT_EVENT_CATEGORIES: EventCategoryItem[] = [
  {
    id: 'fundraiser',
    label: 'Fundraiser',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  {
    id: 'family-night',
    label: 'Family Night',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  {
    id: 'volunteer',
    label: 'Volunteer',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    dot: 'bg-teal-600',
  },
  {
    id: 'meeting',
    label: 'PTA Meeting',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
  },
  {
    id: 'spirit-day',
    label: 'Spirit Day',
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    dot: 'bg-purple-500',
  },
  {
    id: 'academic',
    label: 'Academic & STEM',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600',
  },
];

export const FALLBACK_CATEGORY_META: EventCategoryMeta = {
  label: 'General',
  bg: 'bg-slate-100',
  text: 'text-slate-800',
  border: 'border-slate-300',
  dot: 'bg-slate-500',
};

