import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  ApiError,
  getStoredAdminToken,
  ptaApi,
  setStoredAdminToken,
  type RolloverSchoolYearInput,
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
  CATEGORY_COLOR_PRESETS,
  DEFAULT_EVENT_CATEGORIES,
  FALLBACK_CATEGORY_META,
  type EventCategoryItem,
  type EventCategoryMeta,
  type FinanceSettings,
  type FinanceTransaction,
  type PTAEvent,
  type SchoolYear,
  type SignUpForm,
  type SignUpSubmission,
} from '../types';
import { generateId } from '../utils/format';

const STORAGE_KEY = 'tcpc_k5_pta_state_v1';

interface PTAStoreState {
  events: PTAEvent[];
  eventCategories: EventCategoryItem[];
  signUpForms: SignUpForm[];
  submissions: SignUpSubmission[];
  transactions: FinanceTransaction[];
  schoolYears: SchoolYear[];
  financeSettings: FinanceSettings;
}

export type BackendMode = 'connecting' | 'api' | 'local';

interface PTAContextValue extends PTAStoreState {
  backendMode: BackendMode;
  isLoading: boolean;
  isAdminAuthenticated: boolean;
  isDevEnvironment: boolean;
  loginAdmin: (passcode: string) => Promise<void>;
  logoutAdmin: () => void;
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
  deleteSubmission: (id: string) => Promise<void>;
  refreshAdminSubmissions: () => Promise<void>;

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

  // Local demo reset
  resetDemoData: () => void;
}

const defaultState: PTAStoreState = {
  events: SEED_EVENTS,
  eventCategories: DEFAULT_EVENT_CATEGORIES,
  signUpForms: SEED_SIGNUP_FORMS,
  submissions: SEED_SUBMISSIONS,
  transactions: SEED_TRANSACTIONS,
  schoolYears: SEED_SCHOOL_YEARS,
  financeSettings: SEED_FINANCE_SETTINGS,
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
      signUpForms: parsed.signUpForms ?? SEED_SIGNUP_FORMS,
      submissions: parsed.submissions ?? SEED_SUBMISSIONS,
      transactions,
      schoolYears,
      financeSettings: parsed.financeSettings ?? SEED_FINANCE_SETTINGS,
    };
  } catch {
    return defaultState;
  }
}

const PTAContext = createContext<PTAContextValue | null>(null);

export function PTAProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PTAStoreState>(loadLocalState);
  const [backendMode, setBackendMode] = useState<BackendMode>('connecting');
  const [isLoading, setIsLoading] = useState(true);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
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
        signUpForms: data.signUpForms,
        submissions: data.submissions,
        transactions: data.transactions,
        schoolYears: loadedSchoolYears,
        financeSettings: data.financeSettings,
      });
      setIsAdminAuthenticated(data.isAdmin);
      setIsDevEnvironment(data.isDevEnvironment);
      setBackendMode('api');
    } catch {
      // Backend Worker not reachable (e.g. standalone `vite` dev without `wrangler dev`).
      // Fall back gracefully to local browser storage.
      setState(loadLocalState());
      setBackendMode('local');
      setIsDevEnvironment(true);
      setIsAdminAuthenticated(Boolean(getStoredAdminToken()));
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
    }
    throw err;
  };

  const loginAdmin = async (passcode: string) => {
    if (backendMode === 'local') {
      if (passcode.trim() !== 'tcpc-admin') {
        throw new Error('Invalid local admin passcode (use "tcpc-admin" in local offline mode).');
      }
      setStoredAdminToken('local-dev-token');
      setIsAdminAuthenticated(true);
      return;
    }

    const { token } = await ptaApi.login(passcode);
    setStoredAdminToken(token);
    setIsAdminAuthenticated(true);
    // Re-fetch bootstrap with admin token so private submission emails & answers populate
    await refreshData();
  };

  const logoutAdmin = () => {
    setStoredAdminToken(null);
    setIsAdminAuthenticated(false);
    if (backendMode === 'api') {
      void refreshData();
    }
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
        isDevEnvironment,
        loginAdmin,
        logoutAdmin,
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
        deleteSubmission,
        refreshAdminSubmissions,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        updateFinanceSettings,
        updateSchoolYear,
        activateSchoolYear,
        rolloverSchoolYear,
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
