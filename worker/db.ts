import {
  DEFAULT_EVENT_CATEGORIES,
  DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  type AdminRole,
  type AdminUser,
  type AuditEntityType,
  type AuditLogEntry,
  type EventCategoryItem,
  type EventRecurrence,
  type FinanceCategory,
  type FinanceCategoryItem,
  type FinanceSettings,
  type FinanceTransaction,
  type FormField,
  type GradeLevel,
  type PaymentMethod,
  type PaymentMethodItem,
  type PTAEvent,
  type SchoolYear,
  type SignUpForm,
  type SignUpSubmission,
  type Tournament,
  type TournamentMatch,
  type TournamentTeam,
  type VenmoHandleRecord,
  type VenmoPaymentConfig,
  type VolunteerSlot,
} from '../src/types';

export interface EventRow {
  id: string;
  title: string;
  date: string;
  end_date: string | null;
  all_day: number;
  start_time: string;
  end_time: string;
  location: string;
  category: string;
  grades_json: string;
  description: string;
  organizer: string;
  cost?: string | null;
  recurrence_json?: string | null;
}

export interface CategoryRow {
  id: string;
  label: string;
  bg: string;
  text: string;
  border: string;
  dot: string;
  sort_order: number;
}

export interface FinanceCategoryRow {
  id: string;
  name: string;
  sort_order: number;
}

export interface PaymentMethodRow {
  id: string;
  name: string;
  sort_order: number;
}

export interface SignUpFormRow {
  id: string;
  event_id: string;
  title: string;
  description: string;
  is_open: number;
  deadline: string | null;
  slots_json: string;
  fields_json: string;
  payment_json?: string | null;
  created_at: string;
}

export interface SubmissionRow {
  id: string;
  form_id: string;
  event_id: string;
  slot_id: string | null;
  respondent_name: string;
  respondent_email: string;
  responses_json: string;
  is_paid?: number;
  paid_at?: string | null;
  submitted_at: string;
}

export interface VenmoHandleRow {
  handle: string;
  recipient_name: string;
  last4_digits: string;
  last_used_at: string;
}

export interface TransactionRow {
  id: string;
  school_year_id: string;
  date: string;
  description: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  event_id: string | null;
  payment_method: string;
  status: 'cleared' | 'pending';
  notes: string | null;
}

export interface SchoolYearRow {
  id: string;
  label: string;
  start_date: string;
  end_date: string;
  is_current: number;
  starting_balance: number;
  fundraising_goal: number;
  fundraising_goal_label: string;
  category_budgets_json: string;
}

export interface FinanceSettingsRow {
  id: number;
  fiscal_year: string;
  starting_balance: number;
  fundraising_goal: number;
  fundraising_goal_label: string;
  category_budgets_json: string;
}

export interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
  password_hash: string;
  password_salt: string;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
}

export interface AuditLogRow {
  id: string;
  admin_user_id: string;
  admin_name: string;
  admin_role: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
}

function safeParse<T>(json: string, fallback: T): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export function mapEventRow(row: EventRow): PTAEvent {
  const recurrence = row.recurrence_json
    ? safeParse<EventRecurrence | undefined>(row.recurrence_json, undefined)
    : undefined;
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    endDate: row.end_date ?? undefined,
    allDay: Boolean(row.all_day),
    startTime: row.start_time,
    endTime: row.end_time,
    location: row.location,
    category: row.category,
    grades: safeParse<GradeLevel[]>(row.grades_json, ['K', '1st', '2nd', '3rd', '4th', '5th']),
    description: row.description,
    organizer: row.organizer,
    cost: row.cost ? row.cost : undefined,
    recurrence,
  };
}

export function mapCategoryRow(row: CategoryRow): EventCategoryItem {
  return {
    id: row.id,
    label: row.label,
    bg: row.bg,
    text: row.text,
    border: row.border,
    dot: row.dot,
  };
}

export function mapFormRow(row: SignUpFormRow): SignUpForm {
  const payment = row.payment_json
    ? safeParse<VenmoPaymentConfig | undefined>(row.payment_json, undefined)
    : undefined;
  return {
    id: row.id,
    eventId: row.event_id,
    title: row.title,
    description: row.description,
    isOpen: Boolean(row.is_open),
    deadline: row.deadline ?? undefined,
    slots: safeParse<VolunteerSlot[]>(row.slots_json, []),
    fields: safeParse<FormField[]>(row.fields_json, []),
    payment: payment && payment.enabled ? payment : undefined,
    createdAt: row.created_at,
  };
}

export function mapSubmissionRow(row: SubmissionRow, includePrivate: boolean): SignUpSubmission {
  return {
    id: row.id,
    formId: row.form_id,
    eventId: row.event_id,
    slotId: row.slot_id ?? undefined,
    respondentName: includePrivate ? row.respondent_name : '',
    respondentEmail: includePrivate ? row.respondent_email : '',
    responses: includePrivate ? safeParse<Record<string, string | boolean>>(row.responses_json, {}) : {},
    isPaid: includePrivate ? Boolean(row.is_paid) : undefined,
    paidAt: includePrivate && row.paid_at ? row.paid_at : undefined,
    submittedAt: row.submitted_at,
  };
}

export function mapVenmoHandleRow(row: VenmoHandleRow): VenmoHandleRecord {
  return {
    handle: row.handle,
    recipientName: row.recipient_name || undefined,
    last4Digits: row.last4_digits || undefined,
    lastUsedAt: row.last_used_at,
  };
}

export async function getRecentVenmoHandles(db: D1Database): Promise<VenmoHandleRecord[]> {
  try {
    const { results } = await db
      .prepare('SELECT handle, recipient_name, last4_digits, last_used_at FROM venmo_handles ORDER BY last_used_at DESC LIMIT 12')
      .all<VenmoHandleRow>();
    if (results && results.length > 0) {
      return results.map(mapVenmoHandleRow);
    }
  } catch {
    // Table may not exist yet in older local DBs
  }
  return [
    {
      handle: '@TCPCk5',
      recipientName: 'TCPC K5',
      lastUsedAt: new Date().toISOString(),
    },
  ];
}

export async function recordRecentVenmoHandle(
  db: D1Database,
  handle: string,
  recipientName?: string,
  last4Digits?: string
): Promise<void> {
  const clean = handle.trim().replace(/^@+/, '');
  if (!clean) return;
  const normalized = `@${clean}`;
  try {
    await db
      .prepare(
        `INSERT INTO venmo_handles (handle, recipient_name, last4_digits, last_used_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(handle) DO UPDATE SET
           recipient_name = CASE WHEN excluded.recipient_name != '' THEN excluded.recipient_name ELSE venmo_handles.recipient_name END,
           last4_digits = CASE WHEN excluded.last4_digits != '' THEN excluded.last4_digits ELSE venmo_handles.last4_digits END,
           last_used_at = excluded.last_used_at`
      )
      .bind(
        normalized,
        recipientName?.trim() ?? '',
        last4Digits?.trim() ?? '',
        new Date().toISOString()
      )
      .run();
  } catch {
    // Non-blocking
  }
}

export function mapTransactionRow(row: TransactionRow): FinanceTransaction {
  return {
    id: row.id,
    schoolYearId: row.school_year_id || '2026-2027',
    date: row.date,
    description: row.description,
    type: row.type,
    category: row.category as FinanceCategory,
    amount: Number(row.amount),
    eventId: row.event_id ?? undefined,
    paymentMethod: row.payment_method as PaymentMethod,
    status: row.status,
    notes: row.notes ?? undefined,
  };
}

export function mapSchoolYearRow(row: SchoolYearRow): SchoolYear {
  return {
    id: row.id,
    label: row.label,
    startDate: row.start_date,
    endDate: row.end_date,
    isCurrent: Boolean(row.is_current),
    startingBalance: Number(row.starting_balance),
    fundraisingGoal: Number(row.fundraising_goal),
    fundraisingGoalLabel: row.fundraising_goal_label,
    categoryBudgets: safeParse<Partial<Record<FinanceCategory, number>>>(
      row.category_budgets_json,
      {}
    ),
  };
}

export async function getAllSchoolYears(db: D1Database): Promise<SchoolYear[]> {
  const { results } = await db
    .prepare('SELECT * FROM school_years ORDER BY start_date DESC, id DESC')
    .all<SchoolYearRow>();
  if (results && results.length > 0) {
    return results.map(mapSchoolYearRow);
  }
  return [
    {
      id: '2026-2027',
      label: '2026–2027',
      startDate: '2026-08-01',
      endDate: '2027-07-31',
      isCurrent: true,
      startingBalance: 0,
      fundraisingGoal: 20000,
      fundraisingGoalLabel: 'Annual Fundraising Goal',
      categoryBudgets: {},
    },
  ];
}

export function mapFinanceSettingsRow(row: FinanceSettingsRow | null): FinanceSettings {
  if (!row) {
    return {
      fiscalYear: '2026–2027 School Year',
      startingBalance: 0,
      fundraisingGoal: 20000,
      fundraisingGoalLabel: 'Annual Fundraising Goal',
      categoryBudgets: {},
    };
  }
  return {
    fiscalYear: row.fiscal_year,
    startingBalance: Number(row.starting_balance),
    fundraisingGoal: Number(row.fundraising_goal),
    fundraisingGoalLabel: row.fundraising_goal_label,
    categoryBudgets: safeParse<Partial<Record<FinanceCategory, number>>>(
      row.category_budgets_json,
      {}
    ),
  };
}

export function mapAdminUserRow(row: AdminUserRow): AdminUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role as AdminRole,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at ?? undefined,
  };
}

export function mapAuditLogRow(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    adminUserId: row.admin_user_id,
    adminName: row.admin_name,
    adminRole: row.admin_role as AdminRole,
    action: row.action,
    entityType: row.entity_type as AuditEntityType,
    entityId: row.entity_id ?? undefined,
    summary: row.summary,
    createdAt: row.created_at,
  };
}

export interface TournamentRow {
  id: string;
  title: string;
  event_id: string | null;
  teams_per_match?: number | null;
  advancers_per_match?: number | null;
  teams_json: string;
  matches_json: string;
  created_at: string;
  updated_at: string;
}

export function mapTournamentRow(row: TournamentRow): Tournament {
  const teamsPerMatch =
    typeof row.teams_per_match === 'number' && row.teams_per_match >= 2
      ? row.teams_per_match
      : 2;
  const advancersPerMatch =
    typeof row.advancers_per_match === 'number' && row.advancers_per_match >= 1
      ? row.advancers_per_match
      : 1;
  return {
    id: row.id,
    title: row.title,
    eventId: row.event_id ?? undefined,
    teamsPerMatch,
    advancersPerMatch,
    teams: safeParse<TournamentTeam[]>(row.teams_json, []),
    matches: safeParse<TournamentMatch[]>(row.matches_json, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getAllTournaments(db: D1Database): Promise<Tournament[]> {
  try {
    const { results } = await db
      .prepare('SELECT * FROM tournaments ORDER BY updated_at DESC, created_at DESC')
      .all<TournamentRow>();
    return (results ?? []).map(mapTournamentRow);
  } catch {
    return [];
  }
}

export async function logAudit(
  db: D1Database,
  admin: Pick<AdminUser, 'id' | 'displayName' | 'role'>,
  action: string,
  entityType: AuditEntityType,
  entityId: string | null,
  summary: string
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, admin_user_id, admin_name, admin_role, action, entity_type, entity_id, summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateServerId('aud'),
        admin.id,
        admin.displayName,
        admin.role,
        action,
        entityType,
        entityId,
        summary,
        new Date().toISOString()
      )
      .run();
  } catch {
    // Non-blocking: never fail a primary admin action if audit insert fails
  }
}

export function generateServerId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `${prefix}-${rand}`;
}

export async function getAllCategories(db: D1Database): Promise<EventCategoryItem[]> {
  const { results } = await db
    .prepare('SELECT id, label, bg, text, border, dot, sort_order FROM event_categories ORDER BY sort_order ASC, label ASC')
    .all<CategoryRow>();
  if (!results || results.length === 0) {
    return DEFAULT_EVENT_CATEGORIES;
  }
  return results.map(mapCategoryRow);
}

export async function getAllFinanceCategories(db: D1Database): Promise<FinanceCategoryItem[]> {
  try {
    const { results } = await db
      .prepare('SELECT id, name, sort_order FROM finance_categories ORDER BY sort_order ASC, name ASC')
      .all<FinanceCategoryRow>();
    if (results && results.length > 0) {
      return results.map((r) => ({ id: r.id, name: r.name }));
    }
  } catch {
    // Table may not exist yet on older local DBs
  }
  return DEFAULT_FINANCE_CATEGORIES;
}

export async function getAllPaymentMethods(db: D1Database): Promise<PaymentMethodItem[]> {
  try {
    const { results } = await db
      .prepare('SELECT id, name, sort_order FROM payment_methods ORDER BY sort_order ASC, name ASC')
      .all<PaymentMethodRow>();
    if (results && results.length > 0) {
      return results.map((r) => ({ id: r.id, name: r.name }));
    }
  } catch {
    // Table may not exist yet on older local DBs
  }
  return DEFAULT_PAYMENT_METHODS;
}

