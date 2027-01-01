import type {
  AdminRole,
  AdminUser,
  AuditLogEntry,
  EventCategoryItem,
  FinanceCategory,
  FinanceCategoryItem,
  FinanceSettings,
  FinanceTransaction,
  PaymentMethodItem,
  PTAEvent,
  SchoolYear,
  SignUpForm,
  SignUpSubmission,
  Tournament,
  TournamentMatch,
  TournamentTeam,
  VenmoHandleRecord,
} from '../types';

const TOKEN_STORAGE_KEY = 'tcpc_k5_admin_token';

export function getStoredAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    else sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  includeAuth = false
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (includeAuth) {
    const token = getStoredAdminToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && String(data.error)) ||
      `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  if (!isJson) {
    throw new ApiError('Unexpected non-JSON response from API.', 502);
  }

  return data as T;
}

export interface BootstrapResponse {
  events: PTAEvent[];
  eventCategories: EventCategoryItem[];
  financeCategories?: FinanceCategoryItem[];
  paymentMethods?: PaymentMethodItem[];
  signUpForms: SignUpForm[];
  submissions: SignUpSubmission[];
  transactions: FinanceTransaction[];
  schoolYears: SchoolYear[];
  financeSettings: FinanceSettings;
  recentVenmoHandles?: VenmoHandleRecord[];
  tournaments?: Tournament[];
  isAdmin: boolean;
  currentAdminUser: AdminUser | null;
  isDevEnvironment: boolean;
}

export interface CreateAdminUserInput {
  username: string;
  displayName: string;
  role: AdminRole;
  password: string;
}

export interface UpdateAdminUserInput {
  displayName?: string;
  role?: AdminRole;
  isActive?: boolean;
  password?: string;
}

export interface RolloverSchoolYearInput {
  sourceSchoolYearId: string;
  newYearId: string;
  label: string;
  startDate: string;
  endDate: string;
  startingBalance: number;
  fundraisingGoal: number;
  fundraisingGoalLabel: string;
  copyBudgets: boolean;
  categoryBudgets?: Partial<Record<FinanceCategory, number>>;
  setAsCurrent?: boolean;
}

export const ptaApi = {
  bootstrap: () => request<BootstrapResponse>('/api/bootstrap', { method: 'GET' }, true),

  login: (username: string, password: string) =>
    request<{ token: string; user: AdminUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean }>(
      '/api/admin/me/password',
      {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      },
      true
    ),

  getAuditLogs: () =>
    request<AuditLogEntry[]>('/api/admin/audit-logs', { method: 'GET' }, true),

  getAdminUsers: () =>
    request<AdminUser[]>('/api/admin/users', { method: 'GET' }, true),

  createAdminUser: (input: CreateAdminUserInput) =>
    request<AdminUser>(
      '/api/admin/users',
      { method: 'POST', body: JSON.stringify(input) },
      true
    ),

  updateAdminUser: (id: string, updates: UpdateAdminUserInput) =>
    request<AdminUser>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  deleteAdminUser: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/users/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  submitSignUp: (submission: Omit<SignUpSubmission, 'id' | 'submittedAt'>) =>
    request<SignUpSubmission>(
      '/api/submissions',
      {
        method: 'POST',
        body: JSON.stringify(submission),
      },
      true
    ),

  // Admin endpoints
  createEvent: (event: Omit<PTAEvent, 'id'>) =>
    request<PTAEvent>(
      '/api/admin/events',
      { method: 'POST', body: JSON.stringify(event) },
      true
    ),

  updateEvent: (id: string, updates: Partial<Omit<PTAEvent, 'id'>>) =>
    request<PTAEvent>(
      `/api/admin/events/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  deleteEvent: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/events/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  createCategory: (label: string, colorPresetId: string) =>
    request<EventCategoryItem>(
      '/api/admin/categories',
      { method: 'POST', body: JSON.stringify({ label, colorPresetId }) },
      true
    ),

  updateCategory: (id: string, label: string, colorPresetId: string) =>
    request<EventCategoryItem>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify({ label, colorPresetId }) },
      true
    ),

  deleteCategory: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  createFinanceCategory: (name: string) =>
    request<FinanceCategoryItem>(
      '/api/admin/finance-categories',
      { method: 'POST', body: JSON.stringify({ name }) },
      true
    ),

  updateFinanceCategory: (id: string, name: string) =>
    request<FinanceCategoryItem & { previousName?: string }>(
      `/api/admin/finance-categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify({ name }) },
      true
    ),

  deleteFinanceCategory: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/finance-categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  reorderFinanceCategories: (orderedIds: string[]) =>
    request<FinanceCategoryItem[]>(
      '/api/admin/finance-categories/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      true
    ),

  createPaymentMethod: (name: string) =>
    request<PaymentMethodItem>(
      '/api/admin/payment-methods',
      { method: 'POST', body: JSON.stringify({ name }) },
      true
    ),

  updatePaymentMethod: (id: string, name: string) =>
    request<PaymentMethodItem & { previousName?: string }>(
      `/api/admin/payment-methods/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify({ name }) },
      true
    ),

  deletePaymentMethod: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/payment-methods/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  reorderPaymentMethods: (orderedIds: string[]) =>
    request<PaymentMethodItem[]>(
      '/api/admin/payment-methods/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      true
    ),

  saveForm: (form: Omit<SignUpForm, 'id' | 'createdAt'> & { id?: string }) =>
    request<SignUpForm>(
      '/api/admin/forms',
      { method: 'POST', body: JSON.stringify(form) },
      true
    ),

  deleteForm: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/forms/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  getAdminSubmissions: () =>
    request<SignUpSubmission[]>('/api/admin/submissions', { method: 'GET' }, true),

  setSubmissionPaid: (id: string, isPaid: boolean) =>
    request<SignUpSubmission>(
      `/api/admin/submissions/${encodeURIComponent(id)}/paid`,
      { method: 'PUT', body: JSON.stringify({ isPaid }) },
      true
    ),

  deleteSubmission: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/submissions/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  createTransaction: (txn: Omit<FinanceTransaction, 'id'>) =>
    request<FinanceTransaction>(
      '/api/admin/transactions',
      { method: 'POST', body: JSON.stringify(txn) },
      true
    ),

  updateTransaction: (id: string, updates: Partial<Omit<FinanceTransaction, 'id'>>) =>
    request<FinanceTransaction>(
      `/api/admin/transactions/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  deleteTransaction: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/transactions/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  updateFinanceSettings: (updates: Partial<FinanceSettings>) =>
    request<FinanceSettings>(
      '/api/admin/finance-settings',
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  updateSchoolYear: (id: string, updates: Partial<Omit<SchoolYear, 'id'>>) =>
    request<SchoolYear>(
      `/api/admin/school-years/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  activateSchoolYear: (id: string) =>
    request<SchoolYear[]>(
      `/api/admin/school-years/${encodeURIComponent(id)}/activate`,
      { method: 'PUT' },
      true
    ),

  rolloverSchoolYear: (input: RolloverSchoolYearInput) =>
    request<SchoolYear[]>(
      '/api/admin/school-years/rollover',
      { method: 'POST', body: JSON.stringify(input) },
      true
    ),

  getTournaments: () =>
    request<Tournament[]>('/api/tournaments', { method: 'GET' }),

  createTournament: (input: {
    title: string;
    eventId?: string;
    teamsPerMatch?: number;
    advancersPerMatch?: number;
    teams: TournamentTeam[];
    matches: TournamentMatch[];
  }) =>
    request<Tournament>(
      '/api/admin/tournaments',
      { method: 'POST', body: JSON.stringify(input) },
      true
    ),

  updateTournament: (
    id: string,
    updates: {
      title?: string;
      eventId?: string | null;
      teamsPerMatch?: number;
      advancersPerMatch?: number;
      teams?: TournamentTeam[];
      matches?: TournamentMatch[];
    }
  ) =>
    request<Tournament>(
      `/api/admin/tournaments/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    ),

  deleteTournament: (id: string) =>
    request<{ ok: boolean }>(
      `/api/admin/tournaments/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),
};

