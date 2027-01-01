import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ApiError,
  getStoredAdminToken,
  ptaApi,
  setStoredAdminToken,
  type CreateAdminUserInput,
  type RolloverSchoolYearInput,
  type UpdateAdminUserInput,
} from '../api/client';
import {
  SEED_EVENTS,
  SEED_FINANCE_SETTINGS,
  SEED_SCHOOL_YEARS,
  SEED_SIGNUP_FORMS,
  SEED_SUBMISSIONS,
  SEED_TRANSACTIONS,
} from '../data/seedData';
import {
  ADMIN_ROLE_LABELS,
  CATEGORY_COLOR_PRESETS,
  DEFAULT_EVENT_CATEGORIES,
  DEFAULT_FINANCE_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  FALLBACK_CATEGORY_META,
  type AdminUser,
  type AuditLogEntry,
  type EventCategoryItem,
  type EventCategoryMeta,
  type FinanceCategoryItem,
  type FinanceSettings,
  type FinanceTransaction,
  type PaymentMethodItem,
  type PTAEvent,
  type SchoolYear,
  type SignUpForm,
  type SignUpSubmission,
  type Tournament,
  type TournamentMatch,
  type TournamentTeam,
  type VenmoHandleRecord,
} from '../types';
import { generateId } from '../utils/format';

const STORAGE_KEY = 'tcpc_k5_pta_state_v1';

interface PTAStoreState {
  events: PTAEvent[];
  eventCategories: EventCategoryItem[];
  financeCategories: FinanceCategoryItem[];
  paymentMethods: PaymentMethodItem[];
  signUpForms: SignUpForm[];
  submissions: SignUpSubmission[];
  transactions: FinanceTransaction[];
  schoolYears: SchoolYear[];
  financeSettings: FinanceSettings;
  recentVenmoHandles: VenmoHandleRecord[];
  tournaments: Tournament[];
}

export type BackendMode = 'connecting' | 'api' | 'local';

interface PTAContextValue extends PTAStoreState {
  backendMode: BackendMode;
  isLoading: boolean;
  isAdminAuthenticated: boolean;
  currentAdminUser: AdminUser | null;
  adminUsers: AdminUser[];
  auditLogs: AuditLogEntry[];
  isDevEnvironment: boolean;
  loginAdmin: (username: string, password: string) => Promise<void>;
  logoutAdmin: () => void;
  changeOwnPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshAdminUsers: () => Promise<void>;
  createAdminUser: (input: CreateAdminUserInput) => Promise<AdminUser>;
  updateAdminUser: (id: string, updates: UpdateAdminUserInput) => Promise<AdminUser>;
  deleteAdminUser: (id: string) => Promise<void>;
  refreshAuditLogs: () => Promise<void>;
  refreshData: () => Promise<void>;

  // Event CRUD
  addEvent: (event: Omit<PTAEvent, 'id'>) => Promise<PTAEvent>;
  updateEvent: (id: string, updates: Partial<Omit<PTAEvent, 'id'>>) => Promise<void>;
  deleteEvent: (id: string) => Promise<void>;

  // Event Category CRUD
  addEventCategory: (label: string, colorPresetId: string) => Promise<EventCategoryItem>;
  updateEventCategory: (
    id: string,
    label: string,
    colorPresetId: string
  ) => Promise<EventCategoryItem>;
  deleteEventCategory: (id: string) => Promise<void>;
  getCategoryMeta: (categoryId: string) => EventCategoryMeta;

  // Sign-Up Form CRUD
  saveSignUpForm: (
    form: Omit<SignUpForm, 'id' | 'createdAt'> & { id?: string }
  ) => Promise<SignUpForm>;
  deleteSignUpForm: (id: string) => Promise<void>;
  getFormByEventId: (eventId: string) => SignUpForm | undefined;

  // Sign-Up Submissions
  addSubmission: (
    submission: Omit<SignUpSubmission, 'id' | 'submittedAt'>
  ) => Promise<SignUpSubmission>;
  setSubmissionPaid: (id: string, isPaid: boolean) => Promise<void>;
  deleteSubmission: (id: string) => Promise<void>;
  refreshAdminSubmissions: () => Promise<void>;

  // Finance Categories & Payment Methods CRUD
  addFinanceCategory: (name: string) => Promise<FinanceCategoryItem>;
  updateFinanceCategory: (id: string, name: string) => Promise<FinanceCategoryItem>;
  deleteFinanceCategory: (id: string) => Promise<void>;
  reorderFinanceCategories: (orderedIds: string[]) => Promise<void>;
  addPaymentMethod: (name: string) => Promise<PaymentMethodItem>;
  updatePaymentMethod: (id: string, name: string) => Promise<PaymentMethodItem>;
  deletePaymentMethod: (id: string) => Promise<void>;
  reorderPaymentMethods: (orderedIds: string[]) => Promise<void>;

  // Finance & School Years CRUD
  currentSchoolYear: SchoolYear;
  addTransaction: (txn: Omit<FinanceTransaction, 'id'>) => Promise<FinanceTransaction>;
  updateTransaction: (
    id: string,
    updates: Partial<Omit<FinanceTransaction, 'id'>>
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  updateFinanceSettings: (updates: Partial<FinanceSettings>) => Promise<void>;
  updateSchoolYear: (
    id: string,
    updates: Partial<Omit<SchoolYear, 'id'>>
  ) => Promise<SchoolYear>;
  activateSchoolYear: (id: string) => Promise<void>;
  rolloverSchoolYear: (input: RolloverSchoolYearInput) => Promise<SchoolYear[]>;

  // Tournaments CRUD
  refreshTournaments: () => Promise<void>;
  createTournament: (input: {
    title: string;
    eventId?: string;
    teamsPerMatch?: number;
    advancersPerMatch?: number;
    teams: TournamentTeam[];
    matches: TournamentMatch[];
  }) => Promise<Tournament>;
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
  ) => Promise<Tournament>;
  deleteTournament: (id: string) => Promise<void>;

  // Local demo reset
  resetDemoData: () => void;
}

const DEFAULT_VENMO_HANDLES: VenmoHandleRecord[] = [
  {
    handle: '@TCPCk5',
    recipientName: 'TCPC K5',
    lastUsedAt: new Date().toISOString(),
  },
];

const defaultState: PTAStoreState = {
  events: SEED_EVENTS,
  eventCategories: DEFAULT_EVENT_CATEGORIES,
  financeCategories: DEFAULT_FINANCE_CATEGORIES,
  paymentMethods: DEFAULT_PAYMENT_METHODS,
  signUpForms: SEED_SIGNUP_FORMS,
  submissions: SEED_SUBMISSIONS,
  transactions: SEED_TRANSACTIONS,
  schoolYears: SEED_SCHOOL_YEARS,
  financeSettings: SEED_FINANCE_SETTINGS,
  recentVenmoHandles: DEFAULT_VENMO_HANDLES,
  tournaments: [],
};

function loadLocalState(): PTAStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<PTAStoreState>;
    const schoolYears =
      parsed.schoolYears && parsed.schoolYears.length > 0
        ? parsed.schoolYears
        : SEED_SCHOOL_YEARS;
    const defaultYearId =
      schoolYears.find((y) => y.isCurrent)?.id ?? schoolYears[0].id;
    const transactions = (parsed.transactions ?? SEED_TRANSACTIONS).map((t) => ({
      ...t,
      schoolYearId: t.schoolYearId || defaultYearId,
    }));
    return {
      events: parsed.events ?? SEED_EVENTS,
      eventCategories:
        parsed.eventCategories && parsed.eventCategories.length > 0
          ? parsed.eventCategories
          : DEFAULT_EVENT_CATEGORIES,
      financeCategories:
        parsed.financeCategories && parsed.financeCategories.length > 0
          ? parsed.financeCategories
          : DEFAULT_FINANCE_CATEGORIES,
      paymentMethods:
        parsed.paymentMethods && parsed.paymentMethods.length > 0
          ? parsed.paymentMethods
          : DEFAULT_PAYMENT_METHODS,
      signUpForms: parsed.signUpForms ?? SEED_SIGNUP_FORMS,
      submissions: parsed.submissions ?? SEED_SUBMISSIONS,
      transactions,
      schoolYears,
      financeSettings: parsed.financeSettings ?? SEED_FINANCE_SETTINGS,
      recentVenmoHandles:
        parsed.recentVenmoHandles && parsed.recentVenmoHandles.length > 0
          ? parsed.recentVenmoHandles
          : DEFAULT_VENMO_HANDLES,
      tournaments: Array.isArray(parsed.tournaments) ? parsed.tournaments : [],
    };
  } catch {
    return defaultState;
  }
}

const PTAContext = createContext<PTAContextValue | null>(null);

const LOCAL_SUPER_ADMIN: AdminUser = {
  id: 'adm-superadmin',
  username: 'superadmin',
  displayName: 'Super Admin',
  role: 'super_admin',
  isActive: true,
  createdAt: new Date().toISOString(),
};

export function PTAProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PTAStoreState>(loadLocalState);
  const [backendMode, setBackendMode] = useState<BackendMode>('connecting');
  const [isLoading, setIsLoading] = useState(true);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [currentAdminUser, setCurrentAdminUser] = useState<AdminUser | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([LOCAL_SUPER_ADMIN]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [isDevEnvironment, setIsDevEnvironment] = useState(false);

  const refreshData = useCallback(async () => {
    try {
      const data = await ptaApi.bootstrap();
      const loadedSchoolYears =
        data.schoolYears && data.schoolYears.length > 0
          ? data.schoolYears
          : SEED_SCHOOL_YEARS;
      setState({
        events: data.events,
        eventCategories:
          data.eventCategories.length > 0 ? data.eventCategories : DEFAULT_EVENT_CATEGORIES,
        financeCategories:
          data.financeCategories && data.financeCategories.length > 0
            ? data.financeCategories
            : DEFAULT_FINANCE_CATEGORIES,
        paymentMethods:
          data.paymentMethods && data.paymentMethods.length > 0
            ? data.paymentMethods
            : DEFAULT_PAYMENT_METHODS,
        signUpForms: data.signUpForms,
        submissions: data.submissions,
        transactions: data.transactions,
        schoolYears: loadedSchoolYears,
        financeSettings: data.financeSettings,
        recentVenmoHandles:
          data.recentVenmoHandles && data.recentVenmoHandles.length > 0
            ? data.recentVenmoHandles
            : DEFAULT_VENMO_HANDLES,
        tournaments: Array.isArray(data.tournaments) ? data.tournaments : [],
      });
      setIsAdminAuthenticated(data.isAdmin);
      setCurrentAdminUser(data.currentAdminUser ?? null);
      setIsDevEnvironment(data.isDevEnvironment);
      setBackendMode('api');
    } catch {
      // Backend Worker not reachable (e.g. standalone `vite` dev without `wrangler dev`).
      // Fall back gracefully to local browser storage.
      setState(loadLocalState());
      setBackendMode('local');
      setIsDevEnvironment(true);
      const hasToken = Boolean(getStoredAdminToken());
      setIsAdminAuthenticated(hasToken);
      setCurrentAdminUser(hasToken ? LOCAL_SUPER_ADMIN : null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // Persist locally when running in standalone local fallback mode
  useEffect(() => {
    if (backendMode !== 'local') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state, backendMode]);

  const handleApiError = (err: unknown): never => {
    if (err instanceof ApiError && err.status === 401) {
      setStoredAdminToken(null);
      setIsAdminAuthenticated(false);
      setCurrentAdminUser(null);
    }
    throw err;
  };

  const loginAdmin = async (username: string, password: string) => {
    if (backendMode === 'local') {
      if (username.trim().toLowerCase() !== 'superadmin' || password !== 'k5pta') {
        throw new Error(
          'Invalid local credentials (use "superadmin" / "k5pta" in local offline mode).'
        );
      }
      setStoredAdminToken('local-dev-token');
      setIsAdminAuthenticated(true);
      setCurrentAdminUser(LOCAL_SUPER_ADMIN);
      return;
    }

    const { token, user } = await ptaApi.login(username.trim(), password);
    setStoredAdminToken(token);
    setIsAdminAuthenticated(true);
    setCurrentAdminUser(user);
    // Re-fetch bootstrap with admin token so private submission emails & answers populate
    await refreshData();
  };

  const logoutAdmin = () => {
    setStoredAdminToken(null);
    setIsAdminAuthenticated(false);
    setCurrentAdminUser(null);
    setAdminUsers([]);
    setAuditLogs([]);
    if (backendMode === 'api') {
      void refreshData();
    }
  };

  const changeOwnPassword = async (currentPassword: string, newPassword: string) => {
    if (backendMode === 'local') {
      if (newPassword.length < 4) {
        throw new Error('New password must be at least 4 characters.');
      }
      return;
    }
    try {
      await ptaApi.changeOwnPassword(currentPassword, newPassword);
    } catch (err) {
      return handleApiError(err);
    }
  };

  const refreshAuditLogs = useCallback(async () => {
    if (backendMode !== 'api' || !isAdminAuthenticated) return;
    try {
      const logs = await ptaApi.getAuditLogs();
      setAuditLogs(logs);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredAdminToken(null);
        setIsAdminAuthenticated(false);
        setCurrentAdminUser(null);
      }
    }
  }, [backendMode, isAdminAuthenticated]);

  const refreshAdminUsers = useCallback(async () => {
    if (backendMode !== 'api' || !isAdminAuthenticated || currentAdminUser?.role !== 'super_admin') {
      return;
    }
    try {
      const users = await ptaApi.getAdminUsers();
      setAdminUsers(users);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredAdminToken(null);
        setIsAdminAuthenticated(false);
        setCurrentAdminUser(null);
      }
    }
  }, [backendMode, isAdminAuthenticated, currentAdminUser?.role]);

  const createAdminUser: PTAContextValue['createAdminUser'] = async (input) => {
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createAdminUser(input);
        setAdminUsers((prev) => [...prev, created]);
        void refreshAuditLogs();
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }
    const created: AdminUser = {
      id: generateId('adm'),
      username: input.username.trim(),
      displayName: input.displayName.trim(),
      role: input.role,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    setAdminUsers((prev) => [...prev, created]);
    setAuditLogs((prev) => [
      {
        id: generateId('aud'),
        adminUserId: currentAdminUser?.id ?? 'adm-superadmin',
        adminName: currentAdminUser?.displayName ?? 'Super Admin',
        adminRole: currentAdminUser?.role ?? 'super_admin',
        action: 'admin.create',
        entityType: 'admin_user',
        entityId: created.id,
        summary: `Added ${created.displayName} (@${created.username}) as ${ADMIN_ROLE_LABELS[created.role]}`,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    return created;
  };

  const updateAdminUser: PTAContextValue['updateAdminUser'] = async (id, updates) => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateAdminUser(id, updates);
        setAdminUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
        if (currentAdminUser?.id === id) {
          setCurrentAdminUser(updated);
        }
        void refreshAuditLogs();
        return updated;
      } catch (err) {
        return handleApiError(err);
      }
    }
    let nextUser: AdminUser | null = null;
    setAdminUsers((prev) =>
      prev.map((u) => {
        if (u.id !== id) return u;
        nextUser = {
          ...u,
          displayName: updates.displayName?.trim() || u.displayName,
          role: updates.role ?? u.role,
          isActive: updates.isActive ?? u.isActive,
        };
        return nextUser;
      })
    );
    return nextUser ?? LOCAL_SUPER_ADMIN;
  };

  const deleteAdminUser: PTAContextValue['deleteAdminUser'] = async (id) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteAdminUser(id);
        setAdminUsers((prev) => prev.filter((u) => u.id !== id));
        void refreshAuditLogs();
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }
    setAdminUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const addEvent: PTAContextValue['addEvent'] = async (eventData) => {
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createEvent(eventData);
        setState((prev) => ({
          ...prev,
          events: [...prev.events, created].sort((a, b) => a.date.localeCompare(b.date)),
        }));
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const newEvent: PTAEvent = { ...eventData, id: generateId('evt') };
    setState((prev) => ({
      ...prev,
      events: [...prev.events, newEvent].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    return newEvent;
  };

  const updateEvent: PTAContextValue['updateEvent'] = async (id, updates) => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateEvent(id, updates);
        setState((prev) => ({
          ...prev,
          events: prev.events
            .map((e) => (e.id === id ? updated : e))
            .sort((a, b) => a.date.localeCompare(b.date)),
        }));
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }

    setState((prev) => ({
      ...prev,
      events: prev.events
        .map((e) => (e.id === id ? { ...e, ...updates } : e))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }));
  };

  const deleteEvent: PTAContextValue['deleteEvent'] = async (id) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteEvent(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      signUpForms: prev.signUpForms.filter((f) => f.eventId !== id),
      submissions: prev.submissions.filter((s) => s.eventId !== id),
    }));
  };

  const addEventCategory: PTAContextValue['addEventCategory'] = async (
    label,
    colorPresetId
  ) => {
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createCategory(label, colorPresetId);
        setState((prev) => ({
          ...prev,
          eventCategories: prev.eventCategories.some((c) => c.id === created.id)
            ? prev.eventCategories
            : [...prev.eventCategories, created],
        }));
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const trimmed = label.trim();
    const existing = state.eventCategories.find(
      (c) => c.label.toLowerCase() === trimmed.toLowerCase()
    );
    if (existing) return existing;

    const preset =
      CATEGORY_COLOR_PRESETS.find((p) => p.id === colorPresetId) ??
      CATEGORY_COLOR_PRESETS[0];

    const baseSlug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'category';

    let id = baseSlug;
    let counter = 2;
    while (state.eventCategories.some((c) => c.id === id)) {
      id = `${baseSlug}-${counter++}`;
    }

    const created: EventCategoryItem = {
      id,
      label: trimmed,
      bg: preset.bg,
      text: preset.text,
      border: preset.border,
      dot: preset.dot,
    };

    setState((prev) => ({
      ...prev,
      eventCategories: [...prev.eventCategories, created],
    }));

    return created;
  };

  const updateEventCategory: PTAContextValue['updateEventCategory'] = async (
    id,
    label,
    colorPresetId
  ) => {
    const trimmed = label.trim();
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateCategory(id, trimmed, colorPresetId);
        setState((prev) => ({
          ...prev,
          eventCategories: prev.eventCategories.map((c) => (c.id === id ? updated : c)),
        }));
        return updated;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const existing = state.eventCategories.find((c) => c.id === id);
    const preset = CATEGORY_COLOR_PRESETS.find((p) => p.id === colorPresetId);
    const updated: EventCategoryItem = {
      id,
      label: trimmed,
      bg: preset?.bg ?? existing?.bg ?? CATEGORY_COLOR_PRESETS[0].bg,
      text: preset?.text ?? existing?.text ?? CATEGORY_COLOR_PRESETS[0].text,
      border: preset?.border ?? existing?.border ?? CATEGORY_COLOR_PRESETS[0].border,
      dot: preset?.dot ?? existing?.dot ?? CATEGORY_COLOR_PRESETS[0].dot,
    };

    setState((prev) => ({
      ...prev,
      eventCategories: prev.eventCategories.map((c) => (c.id === id ? updated : c)),
    }));
    return updated;
  };

  const deleteEventCategory: PTAContextValue['deleteEventCategory'] = async (id) => {
    if (state.eventCategories.length <= 1) {
      throw new Error('At least one event category must remain.');
    }

    if (backendMode === 'api') {
      try {
        await ptaApi.deleteCategory(id);
      } catch (err) {
        return handleApiError(err);
      }
    }

    setState((prev) => ({
      ...prev,
      eventCategories: prev.eventCategories.filter((c) => c.id !== id),
    }));
  };

  const getCategoryMeta = (categoryId: string): EventCategoryMeta => {
    return (
      state.eventCategories.find((c) => c.id === categoryId) ?? {
        ...FALLBACK_CATEGORY_META,
        label: categoryId || FALLBACK_CATEGORY_META.label,
      }
    );
  };

  const upsertRecentVenmoHandleInState = (
    prevList: VenmoHandleRecord[],
    form: SignUpForm
  ): VenmoHandleRecord[] => {
    const p = form.payment;
    if (!p?.enabled || !p.venmoHandle?.trim()) return prevList;
    const clean = `@${p.venmoHandle.trim().replace(/^@+/, '')}`;
    const existing = prevList.find(
      (item) => item.handle.toLowerCase() === clean.toLowerCase()
    );
    const nextEntry: VenmoHandleRecord = {
      handle: clean,
      recipientName: p.recipientName?.trim() || existing?.recipientName,
      last4Digits: p.last4Digits?.trim() || existing?.last4Digits,
      lastUsedAt: new Date().toISOString(),
    };
    return [
      nextEntry,
      ...prevList.filter((item) => item.handle.toLowerCase() !== clean.toLowerCase()),
    ].slice(0, 12);
  };

  const saveSignUpForm: PTAContextValue['saveSignUpForm'] = async (formData) => {
    if (backendMode === 'api') {
      try {
        const saved = await ptaApi.saveForm(formData);
        setState((prev) => {
          const exists = prev.signUpForms.some((f) => f.id === saved.id);
          return {
            ...prev,
            signUpForms: exists
              ? prev.signUpForms.map((f) => (f.id === saved.id ? saved : f))
              : [...prev.signUpForms, saved],
            recentVenmoHandles: upsertRecentVenmoHandleInState(prev.recentVenmoHandles, saved),
          };
        });
        return saved;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const existingById = formData.id
      ? state.signUpForms.find((f) => f.id === formData.id)
      : undefined;
    const existingByEvent = state.signUpForms.find((f) => f.eventId === formData.eventId);
    const target = existingById ?? existingByEvent;

    if (target) {
      const updated: SignUpForm = {
        ...target,
        ...formData,
        id: target.id,
        createdAt: target.createdAt,
      };
      setState((prev) => ({
        ...prev,
        signUpForms: prev.signUpForms.map((f) => (f.id === target.id ? updated : f)),
        recentVenmoHandles: upsertRecentVenmoHandleInState(prev.recentVenmoHandles, updated),
      }));
      return updated;
    }

    const created: SignUpForm = {
      ...formData,
      id: generateId('form'),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      signUpForms: [...prev.signUpForms, created],
      recentVenmoHandles: upsertRecentVenmoHandleInState(prev.recentVenmoHandles, created),
    }));
    return created;
  };

  const deleteSignUpForm: PTAContextValue['deleteSignUpForm'] = async (id) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteForm(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      signUpForms: prev.signUpForms.filter((f) => f.id !== id),
      submissions: prev.submissions.filter((s) => s.formId !== id),
    }));
  };

  const getFormByEventId = (eventId: string) =>
    state.signUpForms.find((f) => f.eventId === eventId);

  const addSubmission: PTAContextValue['addSubmission'] = async (subData) => {
    if (backendMode === 'api') {
      const created = await ptaApi.submitSignUp(subData);
      setState((prev) => ({
        ...prev,
        submissions: [created, ...prev.submissions],
      }));
      return created;
    }

    const created: SignUpSubmission = {
      ...subData,
      id: generateId('sub'),
      submittedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      submissions: [created, ...prev.submissions],
    }));
    return created;
  };

  const setSubmissionPaid: PTAContextValue['setSubmissionPaid'] = async (id, isPaid) => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.setSubmissionPaid(id, isPaid);
        setState((prev) => ({
          ...prev,
          submissions: prev.submissions.map((s) => (s.id === id ? updated : s)),
        }));
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === id
          ? { ...s, isPaid, paidAt: isPaid ? new Date().toISOString() : undefined }
          : s
      ),
    }));
  };

  const deleteSubmission: PTAContextValue['deleteSubmission'] = async (id) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteSubmission(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.filter((s) => s.id !== id),
    }));
  };

  const refreshAdminSubmissions = useCallback(async () => {
    if (backendMode !== 'api' || !isAdminAuthenticated) return;
    try {
      const fullSubmissions = await ptaApi.getAdminSubmissions();
      setState((prev) => ({
        ...prev,
        submissions: fullSubmissions,
      }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredAdminToken(null);
        setIsAdminAuthenticated(false);
      }
    }
  }, [backendMode, isAdminAuthenticated]);

  const addFinanceCategory: PTAContextValue['addFinanceCategory'] = async (name) => {
    const trimmed = name.trim();
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createFinanceCategory(trimmed);
        setState((prev) => ({
          ...prev,
          financeCategories: prev.financeCategories.some((c) => c.id === created.id)
            ? prev.financeCategories
            : [...prev.financeCategories, created],
        }));
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const dup = state.financeCategories.find(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (dup) return dup;
    const baseSlug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'finance-category';
    let id = baseSlug;
    let counter = 2;
    while (state.financeCategories.some((c) => c.id === id)) {
      id = `${baseSlug}-${counter++}`;
    }
    const created: FinanceCategoryItem = { id, name: trimmed };
    setState((prev) => ({
      ...prev,
      financeCategories: [...prev.financeCategories, created],
    }));
    return created;
  };

  const updateFinanceCategory: PTAContextValue['updateFinanceCategory'] = async (id, name) => {
    const trimmed = name.trim();
    const existing = state.financeCategories.find((c) => c.id === id);
    const oldName = existing?.name;

    const applyRenameToState = (updated: FinanceCategoryItem, prevName?: string) => {
      setState((prev) => ({
        ...prev,
        financeCategories: prev.financeCategories.map((c) => (c.id === id ? updated : c)),
        transactions:
          prevName && prevName !== updated.name
            ? prev.transactions.map((t) =>
                t.category === prevName ? { ...t, category: updated.name } : t
              )
            : prev.transactions,
        schoolYears:
          prevName && prevName !== updated.name
            ? prev.schoolYears.map((yr) => {
                if (!(prevName in yr.categoryBudgets)) return yr;
                const nextBudgets = { ...yr.categoryBudgets };
                const val = nextBudgets[prevName];
                delete nextBudgets[prevName];
                nextBudgets[updated.name] = val;
                return { ...yr, categoryBudgets: nextBudgets };
              })
            : prev.schoolYears,
      }));
    };

    if (backendMode === 'api') {
      try {
        const res = await ptaApi.updateFinanceCategory(id, trimmed);
        const updated: FinanceCategoryItem = { id: res.id, name: res.name };
        applyRenameToState(updated, res.previousName ?? oldName);
        return updated;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const updated: FinanceCategoryItem = { id, name: trimmed };
    applyRenameToState(updated, oldName);
    return updated;
  };

  const deleteFinanceCategory: PTAContextValue['deleteFinanceCategory'] = async (id) => {
    if (state.financeCategories.length <= 1) {
      throw new Error('At least one finance category must remain.');
    }
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteFinanceCategory(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      financeCategories: prev.financeCategories.filter((c) => c.id !== id),
    }));
  };

  const reorderFinanceCategories: PTAContextValue['reorderFinanceCategories'] = async (
    orderedIds
  ) => {
    setState((prev) => {
      const byId = new Map(prev.financeCategories.map((c) => [c.id, c]));
      const reordered = orderedIds
        .map((id) => byId.get(id))
        .filter((c): c is FinanceCategoryItem => Boolean(c));
      const remaining = prev.financeCategories.filter((c) => !orderedIds.includes(c.id));
      return { ...prev, financeCategories: [...reordered, ...remaining] };
    });

    if (backendMode === 'api') {
      try {
        const saved = await ptaApi.reorderFinanceCategories(orderedIds);
        setState((prev) => ({ ...prev, financeCategories: saved }));
      } catch (err) {
        return handleApiError(err);
      }
    }
  };

  const addPaymentMethod: PTAContextValue['addPaymentMethod'] = async (name) => {
    const trimmed = name.trim();
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createPaymentMethod(trimmed);
        setState((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.some((m) => m.id === created.id)
            ? prev.paymentMethods
            : [...prev.paymentMethods, created],
        }));
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const dup = state.paymentMethods.find(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (dup) return dup;
    const baseSlug =
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'payment-method';
    let id = baseSlug;
    let counter = 2;
    while (state.paymentMethods.some((m) => m.id === id)) {
      id = `${baseSlug}-${counter++}`;
    }
    const created: PaymentMethodItem = { id, name: trimmed };
    setState((prev) => ({
      ...prev,
      paymentMethods: [...prev.paymentMethods, created],
    }));
    return created;
  };

  const updatePaymentMethod: PTAContextValue['updatePaymentMethod'] = async (id, name) => {
    const trimmed = name.trim();
    const existing = state.paymentMethods.find((m) => m.id === id);
    const oldName = existing?.name;

    const applyRenameToState = (updated: PaymentMethodItem, prevName?: string) => {
      setState((prev) => ({
        ...prev,
        paymentMethods: prev.paymentMethods.map((m) => (m.id === id ? updated : m)),
        transactions:
          prevName && prevName !== updated.name
            ? prev.transactions.map((t) =>
                t.paymentMethod === prevName ? { ...t, paymentMethod: updated.name } : t
              )
            : prev.transactions,
      }));
    };

    if (backendMode === 'api') {
      try {
        const res = await ptaApi.updatePaymentMethod(id, trimmed);
        const updated: PaymentMethodItem = { id: res.id, name: res.name };
        applyRenameToState(updated, res.previousName ?? oldName);
        return updated;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const updated: PaymentMethodItem = { id, name: trimmed };
    applyRenameToState(updated, oldName);
    return updated;
  };

  const deletePaymentMethod: PTAContextValue['deletePaymentMethod'] = async (id) => {
    if (state.paymentMethods.length <= 1) {
      throw new Error('At least one payment method must remain.');
    }
    if (backendMode === 'api') {
      try {
        await ptaApi.deletePaymentMethod(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      paymentMethods: prev.paymentMethods.filter((m) => m.id !== id),
    }));
  };

  const reorderPaymentMethods: PTAContextValue['reorderPaymentMethods'] = async (
    orderedIds
  ) => {
    setState((prev) => {
      const byId = new Map(prev.paymentMethods.map((m) => [m.id, m]));
      const reordered = orderedIds
        .map((id) => byId.get(id))
        .filter((m): m is PaymentMethodItem => Boolean(m));
      const remaining = prev.paymentMethods.filter((m) => !orderedIds.includes(m.id));
      return { ...prev, paymentMethods: [...reordered, ...remaining] };
    });

    if (backendMode === 'api') {
      try {
        const saved = await ptaApi.reorderPaymentMethods(orderedIds);
        setState((prev) => ({ ...prev, paymentMethods: saved }));
      } catch (err) {
        return handleApiError(err);
      }
    }
  };

  const addTransaction: PTAContextValue['addTransaction'] = async (txnData) => {
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createTransaction(txnData);
        setState((prev) => ({
          ...prev,
          transactions: [created, ...prev.transactions].sort((a, b) =>
            b.date.localeCompare(a.date)
          ),
        }));
        return created;
      } catch (err) {
        return handleApiError(err);
      }
    }

    const created: FinanceTransaction = { ...txnData, id: generateId('txn') };
    setState((prev) => ({
      ...prev,
      transactions: [created, ...prev.transactions].sort((a, b) =>
        b.date.localeCompare(a.date)
      ),
    }));
    return created;
  };

  const updateTransaction: PTAContextValue['updateTransaction'] = async (id, updates) => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateTransaction(id, updates);
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions
            .map((t) => (t.id === id ? updated : t))
            .sort((a, b) => b.date.localeCompare(a.date)),
        }));
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }

    setState((prev) => ({
      ...prev,
      transactions: prev.transactions
        .map((t) => (t.id === id ? { ...t, ...updates } : t))
        .sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const deleteTransaction: PTAContextValue['deleteTransaction'] = async (id) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteTransaction(id);
      } catch (err) {
        return handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const updateFinanceSettings: PTAContextValue['updateFinanceSettings'] = async (
    updates
  ) => {
    if (backendMode === 'api') {
      try {
        const saved = await ptaApi.updateFinanceSettings(updates);
        setState((prev) => ({
          ...prev,
          financeSettings: saved,
        }));
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }

    setState((prev) => ({
      ...prev,
      financeSettings: {
        ...prev.financeSettings,
        ...updates,
        categoryBudgets: updates.categoryBudgets
          ? { ...prev.financeSettings.categoryBudgets, ...updates.categoryBudgets }
          : prev.financeSettings.categoryBudgets,
      },
    }));
  };

  const currentSchoolYear: SchoolYear =
    state.schoolYears.find((y) => y.isCurrent) ??
    state.schoolYears[0] ??
    SEED_SCHOOL_YEARS[0];

  const updateSchoolYear: PTAContextValue['updateSchoolYear'] = async (id, updates) => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateSchoolYear(id, updates);
        setState((prev) => ({
          ...prev,
          schoolYears: prev.schoolYears.map((y) => (y.id === id ? updated : y)),
        }));
        return updated;
      } catch (err) {
        return handleApiError(err);
      }
    }

    let updatedYear: SchoolYear | null = null;
    setState((prev) => ({
      ...prev,
      schoolYears: prev.schoolYears.map((y) => {
        if (y.id !== id) return y;
        updatedYear = {
          ...y,
          ...updates,
          categoryBudgets: updates.categoryBudgets
            ? { ...y.categoryBudgets, ...updates.categoryBudgets }
            : y.categoryBudgets,
        };
        return updatedYear;
      }),
    }));
    return updatedYear ?? currentSchoolYear;
  };

  const activateSchoolYear: PTAContextValue['activateSchoolYear'] = async (id) => {
    if (backendMode === 'api') {
      try {
        const updatedYears = await ptaApi.activateSchoolYear(id);
        setState((prev) => ({ ...prev, schoolYears: updatedYears }));
        return;
      } catch (err) {
        return handleApiError(err);
      }
    }

    setState((prev) => ({
      ...prev,
      schoolYears: prev.schoolYears.map((y) => ({
        ...y,
        isCurrent: y.id === id,
      })),
    }));
  };

  const rolloverSchoolYear: PTAContextValue['rolloverSchoolYear'] = async (input) => {
    if (backendMode === 'api') {
      try {
        const updatedYears = await ptaApi.rolloverSchoolYear(input);
        setState((prev) => ({ ...prev, schoolYears: updatedYears }));
        return updatedYears;
      } catch (err) {
        return handleApiError(err);
      }
    }

    if (state.schoolYears.some((y) => y.id === input.newYearId)) {
      throw new Error(`School year "${input.label}" already exists.`);
    }

    const source = state.schoolYears.find((y) => y.id === input.sourceSchoolYearId);
    const shouldActivate = input.setAsCurrent !== false;
    const created: SchoolYear = {
      id: input.newYearId,
      label: input.label,
      startDate: input.startDate,
      endDate: input.endDate,
      isCurrent: shouldActivate,
      startingBalance: Math.round(input.startingBalance * 100) / 100,
      fundraisingGoal: Math.round(input.fundraisingGoal * 100) / 100,
      fundraisingGoalLabel: input.fundraisingGoalLabel,
      categoryBudgets: input.categoryBudgets
        ? input.categoryBudgets
        : input.copyBudgets && source
        ? { ...source.categoryBudgets }
        : {},
    };

    const nextYears = [
      created,
      ...state.schoolYears.map((y) => ({
        ...y,
        isCurrent: shouldActivate ? false : y.isCurrent,
      })),
    ].sort((a, b) => b.startDate.localeCompare(a.startDate));

    setState((prev) => ({ ...prev, schoolYears: nextYears }));
    return nextYears;
  };

  // --- Tournaments CRUD ---
  const refreshTournaments = useCallback(async () => {
    if (backendMode === 'local') return;
    try {
      const list = await ptaApi.getTournaments();
      setState((prev) => ({ ...prev, tournaments: list }));
    } catch {
      // ignore transient network errors on live refresh
    }
  }, [backendMode]);

  const createTournament = async (input: {
    title: string;
    eventId?: string;
    teamsPerMatch?: number;
    advancersPerMatch?: number;
    teams: TournamentTeam[];
    matches: TournamentMatch[];
  }): Promise<Tournament> => {
    if (backendMode === 'api') {
      try {
        const created = await ptaApi.createTournament(input);
        setState((prev) => ({
          ...prev,
          tournaments: [created, ...prev.tournaments],
        }));
        return created;
      } catch (err) {
        handleApiError(err);
      }
    }
    const now = new Date().toISOString();
    const created: Tournament = {
      id: generateId('trn'),
      title: input.title.trim(),
      eventId: input.eventId || undefined,
      teamsPerMatch: input.teamsPerMatch ?? 2,
      advancersPerMatch: input.advancersPerMatch ?? 1,
      teams: input.teams,
      matches: input.matches,
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      tournaments: [created, ...prev.tournaments],
    }));
    return created;
  };

  const updateTournament = async (
    id: string,
    updates: {
      title?: string;
      eventId?: string | null;
      teamsPerMatch?: number;
      advancersPerMatch?: number;
      teams?: TournamentTeam[];
      matches?: TournamentMatch[];
    }
  ): Promise<Tournament> => {
    if (backendMode === 'api') {
      try {
        const updated = await ptaApi.updateTournament(id, updates);
        setState((prev) => ({
          ...prev,
          tournaments: prev.tournaments.map((t) => (t.id === id ? updated : t)),
        }));
        return updated;
      } catch (err) {
        handleApiError(err);
      }
    }
    const existing = state.tournaments.find((t) => t.id === id);
    if (!existing) throw new Error('Tournament not found.');
    const updated: Tournament = {
      ...existing,
      title: updates.title !== undefined ? updates.title.trim() : existing.title,
      eventId:
        updates.eventId !== undefined
          ? updates.eventId || undefined
          : existing.eventId,
      teamsPerMatch: updates.teamsPerMatch ?? existing.teamsPerMatch ?? 2,
      advancersPerMatch: updates.advancersPerMatch ?? existing.advancersPerMatch ?? 1,
      teams: updates.teams ?? existing.teams,
      matches: updates.matches ?? existing.matches,
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      tournaments: prev.tournaments.map((t) => (t.id === id ? updated : t)),
    }));
    return updated;
  };

  const deleteTournament = async (id: string) => {
    if (backendMode === 'api') {
      try {
        await ptaApi.deleteTournament(id);
        setState((prev) => ({
          ...prev,
          tournaments: prev.tournaments.filter((t) => t.id !== id),
        }));
        return;
      } catch (err) {
        handleApiError(err);
      }
    }
    setState((prev) => ({
      ...prev,
      tournaments: prev.tournaments.filter((t) => t.id !== id),
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState);
  };

  return (
    <PTAContext.Provider
      value={{
        ...state,
        currentSchoolYear,
        backendMode,
        isLoading,
        isAdminAuthenticated,
        currentAdminUser,
        adminUsers,
        auditLogs,
        isDevEnvironment,
        loginAdmin,
        logoutAdmin,
        changeOwnPassword,
        refreshAdminUsers,
        createAdminUser,
        updateAdminUser,
        deleteAdminUser,
        refreshAuditLogs,
        refreshData,
        addEvent,
        updateEvent,
        deleteEvent,
        addEventCategory,
        updateEventCategory,
        deleteEventCategory,
        getCategoryMeta,
        saveSignUpForm,
        deleteSignUpForm,
        getFormByEventId,
        addSubmission,
        setSubmissionPaid,
        deleteSubmission,
        refreshAdminSubmissions,
        addFinanceCategory,
        updateFinanceCategory,
        deleteFinanceCategory,
        reorderFinanceCategories,
        addPaymentMethod,
        updatePaymentMethod,
        deletePaymentMethod,
        reorderPaymentMethods,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        updateFinanceSettings,
        updateSchoolYear,
        activateSchoolYear,
        rolloverSchoolYear,
        refreshTournaments,
        createTournament,
        updateTournament,
        deleteTournament,
        resetDemoData,
      }}
    >
      {children}
    </PTAContext.Provider>
  );
}

export function usePTA(): PTAContextValue {
  const ctx = useContext(PTAContext);
  if (!ctx) throw new Error('usePTA must be used inside PTAProvider');
  return ctx;
}
