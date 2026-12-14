export type GradeLevel = 'K' | '1st' | '2nd' | '3rd' | '4th' | '5th';

export const ALL_GRADES: GradeLevel[] = ['K', '1st', '2nd', '3rd', '4th', '5th'];

export type EventCategory =
  | 'fundraiser'
  | 'family-night'
  | 'volunteer'
  | 'meeting'
  | 'spirit-day'
  | 'academic';

export interface PTAEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  category: EventCategory;
  grades: GradeLevel[];
  description: string;
  organizer: string;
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
  label: string;
  timeRange?: string;
  capacity: number;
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
  submittedAt: string;
}

export type FinanceType = 'income' | 'expense';

export type FinanceCategory =
  | 'Fundraising'
  | 'Donations & Grants'
  | 'Spirit Wear'
  | 'Classroom Grants'
  | 'Community Events'
  | 'Student Enrichment'
  | 'Teacher Appreciation'
  | 'Operations & Supplies';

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

export type PaymentMethod =
  | 'Check'
  | 'Card / Square'
  | 'Cash'
  | 'Bank Transfer'
  | 'Online Portal';

export interface FinanceTransaction {
  id: string;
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

export interface FinanceSettings {
  fiscalYear: string;
  startingBalance: number;
  fundraisingGoal: number;
  fundraisingGoalLabel: string;
  categoryBudgets: Partial<Record<FinanceCategory, number>>;
}

export type NavSection = 'calendar' | 'signups' | 'finance' | 'admin';

export interface EventCategoryMeta {
  label: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export const EVENT_CATEGORY_META: Record<EventCategory, EventCategoryMeta> = {
  fundraiser: {
    label: 'Fundraiser',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  'family-night': {
    label: 'Family Night',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  volunteer: {
    label: 'Volunteer',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    dot: 'bg-teal-600',
  },
  meeting: {
    label: 'PTA Meeting',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    dot: 'bg-indigo-500',
  },
  'spirit-day': {
    label: 'Spirit Day',
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    dot: 'bg-purple-500',
  },
  academic: {
    label: 'Academic & STEM',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-600',
  },
};
