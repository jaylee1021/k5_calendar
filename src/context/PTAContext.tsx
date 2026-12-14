import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  SEED_EVENTS,
  SEED_FINANCE_SETTINGS,
  SEED_SIGNUP_FORMS,
  SEED_SUBMISSIONS,
  SEED_TRANSACTIONS,
} from '../data/seedData';
import type {
  FinanceSettings,
  FinanceTransaction,
  PTAEvent,
  SignUpForm,
  SignUpSubmission,
} from '../types';
import { generateId } from '../utils/format';

const STORAGE_KEY = 'oakridge_k5_pta_state_v1';

interface PTAStoreState {
  events: PTAEvent[];
  signUpForms: SignUpForm[];
  submissions: SignUpSubmission[];
  transactions: FinanceTransaction[];
  financeSettings: FinanceSettings;
}

interface PTAContextValue extends PTAStoreState {
  // Event CRUD
  addEvent: (event: Omit<PTAEvent, 'id'>) => PTAEvent;
  updateEvent: (id: string, updates: Partial<Omit<PTAEvent, 'id'>>) => void;
  deleteEvent: (id: string) => void;

  // Sign-Up Form CRUD
  saveSignUpForm: (form: Omit<SignUpForm, 'id' | 'createdAt'> & { id?: string }) => SignUpForm;
  deleteSignUpForm: (id: string) => void;
  getFormByEventId: (eventId: string) => SignUpForm | undefined;

  // Sign-Up Submissions
  addSubmission: (submission: Omit<SignUpSubmission, 'id' | 'submittedAt'>) => SignUpSubmission;
  deleteSubmission: (id: string) => void;

  // Finance CRUD
  addTransaction: (txn: Omit<FinanceTransaction, 'id'>) => FinanceTransaction;
  updateTransaction: (id: string, updates: Partial<Omit<FinanceTransaction, 'id'>>) => void;
  deleteTransaction: (id: string) => void;
  updateFinanceSettings: (updates: Partial<FinanceSettings>) => void;

  // Reset
  resetDemoData: () => void;
}

const defaultState: PTAStoreState = {
  events: SEED_EVENTS,
  signUpForms: SEED_SIGNUP_FORMS,
  submissions: SEED_SUBMISSIONS,
  transactions: SEED_TRANSACTIONS,
  financeSettings: SEED_FINANCE_SETTINGS,
};

function loadInitialState(): PTAStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState;
    const parsed = JSON.parse(raw) as Partial<PTAStoreState>;
    return {
      events: parsed.events ?? SEED_EVENTS,
      signUpForms: parsed.signUpForms ?? SEED_SIGNUP_FORMS,
      submissions: parsed.submissions ?? SEED_SUBMISSIONS,
      transactions: parsed.transactions ?? SEED_TRANSACTIONS,
      financeSettings: parsed.financeSettings ?? SEED_FINANCE_SETTINGS,
    };
  } catch {
    return defaultState;
  }
}

const PTAContext = createContext<PTAContextValue | null>(null);

export function PTAProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PTAStoreState>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const addEvent: PTAContextValue['addEvent'] = (eventData) => {
    const newEvent: PTAEvent = { ...eventData, id: generateId('evt') };
    setState((prev) => ({
      ...prev,
      events: [...prev.events, newEvent].sort((a, b) => a.date.localeCompare(b.date)),
    }));
    return newEvent;
  };

  const updateEvent: PTAContextValue['updateEvent'] = (id, updates) => {
    setState((prev) => ({
      ...prev,
      events: prev.events
        .map((e) => (e.id === id ? { ...e, ...updates } : e))
        .sort((a, b) => a.date.localeCompare(b.date)),
    }));
  };

  const deleteEvent: PTAContextValue['deleteEvent'] = (id) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      signUpForms: prev.signUpForms.filter((f) => f.eventId !== id),
      submissions: prev.submissions.filter((s) => s.eventId !== id),
    }));
  };

  const saveSignUpForm: PTAContextValue['saveSignUpForm'] = (formData) => {
    const existingById = formData.id ? state.signUpForms.find((f) => f.id === formData.id) : undefined;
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

  const deleteSignUpForm: PTAContextValue['deleteSignUpForm'] = (id) => {
    setState((prev) => ({
      ...prev,
      signUpForms: prev.signUpForms.filter((f) => f.id !== id),
      submissions: prev.submissions.filter((s) => s.formId !== id),
    }));
  };

  const getFormByEventId = (eventId: string) =>
    state.signUpForms.find((f) => f.eventId === eventId);

  const addSubmission: PTAContextValue['addSubmission'] = (subData) => {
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

  const deleteSubmission: PTAContextValue['deleteSubmission'] = (id) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.filter((s) => s.id !== id),
    }));
  };

  const addTransaction: PTAContextValue['addTransaction'] = (txnData) => {
    const created: FinanceTransaction = { ...txnData, id: generateId('txn') };
    setState((prev) => ({
      ...prev,
      transactions: [created, ...prev.transactions].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    return created;
  };

  const updateTransaction: PTAContextValue['updateTransaction'] = (id, updates) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions
        .map((t) => (t.id === id ? { ...t, ...updates } : t))
        .sort((a, b) => b.date.localeCompare(a.date)),
    }));
  };

  const deleteTransaction: PTAContextValue['deleteTransaction'] = (id) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  };

  const updateFinanceSettings: PTAContextValue['updateFinanceSettings'] = (updates) => {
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

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(defaultState);
  };

  return (
    <PTAContext.Provider
      value={{
        ...state,
        addEvent,
        updateEvent,
        deleteEvent,
        saveSignUpForm,
        deleteSignUpForm,
        getFormByEventId,
        addSubmission,
        deleteSubmission,
        addTransaction,
        updateTransaction,
        deleteTransaction,
        updateFinanceSettings,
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
