import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownZA,
  ArrowRightCircle,
  ArrowUp,
  ArrowUpAZ,
  CalendarRange,
  CheckCircle2,
  DollarSign,
  Edit3,
  Plus,
  Save,
  Settings2,
  Star,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import {
  type FinanceCategory,
  type FinanceCategoryItem,
  type FinanceTransaction,
  type FinanceType,
  type PaymentMethod,
  type PaymentMethodItem,
} from '../../types';
import { formatCurrency, formatDateShort } from '../../utils/format';

const MANAGE_FINANCE_CATEGORIES_VALUE = '__manage_finance_categories__';
const MANAGE_PAYMENT_METHODS_VALUE = '__manage_payment_methods__';

const emptyTxnForm = {
  type: 'income' as FinanceType,
  date: new Date().toISOString().slice(0, 10),
  description: '',
  amount: '',
  category: 'Fundraising' as FinanceCategory,
  eventId: '',
  paymentMethod: 'Card / Square' as PaymentMethod,
  status: 'cleared' as 'cleared' | 'pending',
  notes: '',
};

function computeNextSchoolYear(yearId: string) {
  const match = yearId.match(/^(\d{4})-(\d{4})$/);
  if (match) {
    const nextStart = Number(match[1]) + 1;
    const nextEnd = Number(match[2]) + 1;
    return {
      newYearId: `${nextStart}-${nextEnd}`,
      label: `${nextStart}–${nextEnd}`,
      startDate: `${nextStart}-08-01`,
      endDate: `${nextEnd}-07-31`,
    };
  }
  const nowYear = new Date().getFullYear();
  return {
    newYearId: `${nowYear + 1}-${nowYear + 2}`,
    label: `${nowYear + 1}–${nowYear + 2}`,
    startDate: `${nowYear + 1}-08-01`,
    endDate: `${nowYear + 2}-07-31`,
  };
}

export function AdminFinanceTab() {
  const {
    transactions,
    events,
    schoolYears,
    currentSchoolYear,
    financeCategories,
    paymentMethods,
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
    updateSchoolYear,
    activateSchoolYear,
    rolloverSchoolYear,
  } = usePTA();

  const [selectedYearId, setSelectedYearId] = useState<string>(currentSchoolYear.id);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [txnForm, setTxnForm] = useState(emptyTxnForm);
  const [toast, setToast] = useState<string | null>(null);

  // Manage Finance Categories modal state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [closeCatModalOnAdd, setCloseCatModalOnAdd] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [catNameInput, setCatNameInput] = useState('');
  const [catError, setCatError] = useState<string | null>(null);
  const [catNotice, setCatNotice] = useState<string | null>(null);

  // Manage Payment Methods modal state
  const [isMethodModalOpen, setIsMethodModalOpen] = useState(false);
  const [closeMethodModalOnAdd, setCloseMethodModalOnAdd] = useState(false);
  const [editingMethodId, setEditingMethodId] = useState<string | null>(null);
  const [methodNameInput, setMethodNameInput] = useState('');
  const [methodError, setMethodError] = useState<string | null>(null);
  const [methodNotice, setMethodNotice] = useState<string | null>(null);

  // Rollover modal state
  const [isRolloverOpen, setIsRolloverOpen] = useState(false);
  const [rolloverNewId, setRolloverNewId] = useState('');
  const [rolloverLabel, setRolloverLabel] = useState('');
  const [rolloverStartDate, setRolloverStartDate] = useState('');
  const [rolloverEndDate, setRolloverEndDate] = useState('');
  const [rolloverCarryOver, setRolloverCarryOver] = useState('0');
  const [rolloverGoal, setRolloverGoal] = useState('20000');
  const [rolloverGoalLabel, setRolloverGoalLabel] = useState('');
  const [rolloverCopyBudgets, setRolloverCopyBudgets] = useState(true);
  const [rolloverSetActive, setRolloverSetActive] = useState(true);
  const [rolloverError, setRolloverError] = useState<string | null>(null);
  const [isRollingOver, setIsRollingOver] = useState(false);

  useEffect(() => {
    if (!schoolYears.some((y) => y.id === selectedYearId)) {
      setSelectedYearId(currentSchoolYear.id);
    }
  }, [schoolYears, selectedYearId, currentSchoolYear.id]);

  const activeYear =
    schoolYears.find((y) => y.id === selectedYearId) ?? currentSchoolYear;

  const yearTransactions = useMemo(
    () => transactions.filter((t) => t.schoolYearId === activeYear.id),
    [transactions, activeYear.id]
  );

  const yearTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let pendingCount = 0;
    for (const t of yearTransactions) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
      if (t.status === 'pending') pendingCount++;
    }
    const endingBalance =
      Math.round((activeYear.startingBalance + income - expense) * 100) / 100;
    return { income, expense, endingBalance, pendingCount };
  }, [yearTransactions, activeYear.startingBalance]);

  // Settings local form synced to selected school year
  const [startingBalance, setStartingBalance] = useState(String(activeYear.startingBalance));
  const [fundraisingGoal, setFundraisingGoal] = useState(String(activeYear.fundraisingGoal));
  const [goalLabel, setGoalLabel] = useState(activeYear.fundraisingGoalLabel);
  const [budgets, setBudgets] = useState<Partial<Record<FinanceCategory, number>>>(
    activeYear.categoryBudgets
  );

  useEffect(() => {
    setStartingBalance(String(activeYear.startingBalance));
    setFundraisingGoal(String(activeYear.fundraisingGoal));
    setGoalLabel(activeYear.fundraisingGoalLabel);
    setBudgets(activeYear.categoryBudgets);
    setEditingId(null);
    setTxnForm({
      ...emptyTxnForm,
      category: financeCategories[0]?.name ?? emptyTxnForm.category,
      paymentMethod: paymentMethods[0]?.name ?? emptyTxnForm.paymentMethod,
    });
  }, [activeYear.id]);

  // Keep category & payment method selections valid if lists change
  useEffect(() => {
    if (
      financeCategories.length > 0 &&
      !editingId &&
      !financeCategories.some((c) => c.name === txnForm.category)
    ) {
      setTxnForm((prev) => ({ ...prev, category: financeCategories[0].name }));
    }
  }, [financeCategories, editingId, txnForm.category]);

  useEffect(() => {
    if (
      paymentMethods.length > 0 &&
      !editingId &&
      !paymentMethods.some((m) => m.name === txnForm.paymentMethod)
    ) {
      setTxnForm((prev) => ({ ...prev, paymentMethod: paymentMethods[0].name }));
    }
  }, [paymentMethods, editingId, txnForm.paymentMethod]);

  const openMethodModal = (closeOnAdd = false) => {
    setCloseMethodModalOnAdd(closeOnAdd);
    setEditingMethodId(null);
    setMethodNameInput('');
    setMethodError(null);
    setMethodNotice(null);
    setIsMethodModalOpen(true);
  };

  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = methodNameInput.trim();
    if (!trimmed) {
      setMethodError('Please enter a payment method name.');
      return;
    }
    if (
      paymentMethods.some(
        (m) => m.id !== editingMethodId && m.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setMethodError('A payment method with that name already exists.');
      return;
    }
    try {
      if (editingMethodId) {
        const oldName = paymentMethods.find((m) => m.id === editingMethodId)?.name;
        const updated = await updatePaymentMethod(editingMethodId, trimmed);
        if (oldName && txnForm.paymentMethod === oldName) {
          setTxnForm((prev) => ({ ...prev, paymentMethod: updated.name }));
        }
        setEditingMethodId(null);
        setMethodNameInput('');
        setMethodNotice(`Renamed to "${updated.name}".`);
        showToast(`Renamed payment method to "${updated.name}".`);
      } else {
        const created = await addPaymentMethod(trimmed);
        setMethodNameInput('');
        if (closeMethodModalOnAdd) {
          setTxnForm((prev) => ({ ...prev, paymentMethod: created.name }));
          setIsMethodModalOpen(false);
        } else {
          setMethodNotice(`Added "${created.name}".`);
        }
        showToast(`Added payment method "${created.name}".`);
      }
    } catch (err) {
      setMethodError(err instanceof Error ? err.message : 'Unable to save payment method.');
    }
  };

  const handleDeletePaymentMethod = async (method: PaymentMethodItem) => {
    if (paymentMethods.length <= 1) {
      setMethodError('At least one payment method must remain.');
      return;
    }
    const usageCount = transactions.filter((t) => t.paymentMethod === method.name).length;
    const msg =
      usageCount > 0
        ? `Remove "${method.name}" from the payment methods list? (${usageCount} existing transaction${
            usageCount === 1 ? '' : 's'
          } will keep their saved label.)`
        : `Remove payment method "${method.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await deletePaymentMethod(method.id);
      if (editingMethodId === method.id) {
        setEditingMethodId(null);
        setMethodNameInput('');
      }
      setMethodNotice(`Removed "${method.name}".`);
      showToast(`Removed payment method "${method.name}".`);
    } catch (err) {
      setMethodError(err instanceof Error ? err.message : 'Unable to remove payment method.');
    }
  };

  const paymentMethodSelectOptions = useMemo(() => {
    const names = paymentMethods.map((m) => m.name);
    if (txnForm.paymentMethod && !names.includes(txnForm.paymentMethod)) {
      return [...names, txnForm.paymentMethod];
    }
    return names;
  }, [paymentMethods, txnForm.paymentMethod]);

  const openCategoryModal = (closeOnAdd = false) => {
    setCloseCatModalOnAdd(closeOnAdd);
    setEditingCategoryId(null);
    setCatNameInput('');
    setCatError(null);
    setCatNotice(null);
    setIsCategoryModalOpen(true);
  };

  const handleSaveFinanceCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = catNameInput.trim();
    if (!trimmed) {
      setCatError('Please enter a category name.');
      return;
    }
    if (
      financeCategories.some(
        (c) => c.id !== editingCategoryId && c.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setCatError('A category with that name already exists.');
      return;
    }
    try {
      if (editingCategoryId) {
        const oldName = financeCategories.find((c) => c.id === editingCategoryId)?.name;
        const updated = await updateFinanceCategory(editingCategoryId, trimmed);
        if (oldName && txnForm.category === oldName) {
          setTxnForm((prev) => ({ ...prev, category: updated.name }));
        }
        if (oldName && oldName in budgets) {
          setBudgets((prev) => {
            const next = { ...prev };
            const val = next[oldName];
            delete next[oldName];
            next[updated.name] = val;
            return next;
          });
        }
        setEditingCategoryId(null);
        setCatNameInput('');
        setCatNotice(`Renamed to "${updated.name}".`);
        showToast(`Renamed finance category to "${updated.name}".`);
      } else {
        const created = await addFinanceCategory(trimmed);
        setCatNameInput('');
        if (closeCatModalOnAdd) {
          setTxnForm((prev) => ({ ...prev, category: created.name }));
          setIsCategoryModalOpen(false);
        } else {
          setCatNotice(`Added "${created.name}".`);
        }
        showToast(`Added finance category "${created.name}".`);
      }
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  };

  const handleDeleteFinanceCategory = async (cat: FinanceCategoryItem) => {
    if (financeCategories.length <= 1) {
      setCatError('At least one finance category must remain.');
      return;
    }
    const usageCount = transactions.filter((t) => t.category === cat.name).length;
    const msg =
      usageCount > 0
        ? `Remove "${cat.name}" from the category list? (${usageCount} existing transaction${
            usageCount === 1 ? '' : 's'
          } will keep their saved label.)`
        : `Remove finance category "${cat.name}"?`;
    if (!window.confirm(msg)) return;
    try {
      await deleteFinanceCategory(cat.id);
      if (editingCategoryId === cat.id) {
        setEditingCategoryId(null);
        setCatNameInput('');
      }
      setCatNotice(`Removed "${cat.name}".`);
      showToast(`Removed finance category "${cat.name}".`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to remove category.');
    }
  };

  const handleMoveFinanceCategory = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= financeCategories.length) return;
    const ids = financeCategories.map((c) => c.id);
    const tmp = ids[index];
    ids[index] = ids[target];
    ids[target] = tmp;
    try {
      await reorderFinanceCategories(ids);
      setCatNotice('Updated category order.');
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to reorder categories.');
    }
  };

  const handleSortFinanceCategories = async (dir: 'asc' | 'desc') => {
    const sorted = [...financeCategories].sort((a, b) =>
      dir === 'asc'
        ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        : b.name.localeCompare(a.name, undefined, { sensitivity: 'base' })
    );
    try {
      await reorderFinanceCategories(sorted.map((c) => c.id));
      setCatNotice(`Sorted categories ${dir === 'asc' ? 'A → Z' : 'Z → A'}.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Unable to sort categories.');
    }
  };

  const handleMovePaymentMethod = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= paymentMethods.length) return;
    const ids = paymentMethods.map((m) => m.id);
    const tmp = ids[index];
    ids[index] = ids[target];
    ids[target] = tmp;
    try {
      await reorderPaymentMethods(ids);
      setMethodNotice('Updated payment method order.');
    } catch (err) {
      setMethodError(err instanceof Error ? err.message : 'Unable to reorder payment methods.');
    }
  };

  const handleSortPaymentMethods = async (dir: 'asc' | 'desc') => {
    const sorted = [...paymentMethods].sort((a, b) =>
      dir === 'asc'
        ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        : b.name.localeCompare(a.name, undefined, { sensitivity: 'base' })
    );
    try {
      await reorderPaymentMethods(sorted.map((m) => m.id));
      setMethodNotice(`Sorted payment methods ${dir === 'asc' ? 'A → Z' : 'Z → A'}.`);
    } catch (err) {
      setMethodError(err instanceof Error ? err.message : 'Unable to sort payment methods.');
    }
  };

  const categorySelectOptions = useMemo(() => {
    const names = financeCategories.map((c) => c.name);
    if (txnForm.category && !names.includes(txnForm.category)) {
      return [...names, txnForm.category];
    }
    return names;
  }, [financeCategories, txnForm.category]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4500);
  };

  const handleTxnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(txnForm.amount);
    if (!txnForm.description.trim() || isNaN(numericAmount) || numericAmount <= 0) return;

    const payload = {
      schoolYearId: activeYear.id,
      type: txnForm.type,
      date: txnForm.date,
      description: txnForm.description.trim(),
      amount: Math.round(numericAmount * 100) / 100,
      category: txnForm.category,
      eventId: txnForm.eventId || undefined,
      paymentMethod: txnForm.paymentMethod,
      status: txnForm.status,
      notes: txnForm.notes.trim() || undefined,
    };

    try {
      if (editingId) {
        await updateTransaction(editingId, payload);
        showToast(`Updated transaction "${payload.description}".`);
        setEditingId(null);
      } else {
        await addTransaction(payload);
        showToast(
          `Recorded ${payload.type} of ${formatCurrency(payload.amount)} in ${activeYear.label}.`
        );
      }

      setTxnForm(emptyTxnForm);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save transaction.');
    }
  };

  const startEdit = (txn: FinanceTransaction) => {
    setEditingId(txn.id);
    setTxnForm({
      type: txn.type,
      date: txn.date,
      description: txn.description,
      amount: String(txn.amount),
      category: txn.category,
      eventId: txn.eventId ?? '',
      paymentMethod: txn.paymentMethod,
      status: txn.status,
      notes: txn.notes ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSchoolYear(activeYear.id, {
        startingBalance: parseFloat(startingBalance) || 0,
        fundraisingGoal: parseFloat(fundraisingGoal) || 0,
        fundraisingGoalLabel: goalLabel.trim() || 'Annual Fundraising Goal',
        categoryBudgets: budgets,
      });
      showToast(`Saved ${activeYear.label} budgets and fundraising goal.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update settings.');
    }
  };

  const handleActivateYear = async () => {
    try {
      await activateSchoolYear(activeYear.id);
      showToast(`${activeYear.label} is now the active school year across the site.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to activate school year.');
    }
  };

  const openRolloverModal = () => {
    // Suggest the year after the latest existing school year
    const latestYear = schoolYears[0] ?? activeYear;
    const next = computeNextSchoolYear(latestYear.id);
    setRolloverNewId(next.newYearId);
    setRolloverLabel(next.label);
    setRolloverStartDate(next.startDate);
    setRolloverEndDate(next.endDate);
    setRolloverCarryOver(yearTotals.endingBalance.toFixed(2));
    setRolloverGoal(String(activeYear.fundraisingGoal));
    setRolloverGoalLabel(activeYear.fundraisingGoalLabel);
    setRolloverCopyBudgets(true);
    setRolloverSetActive(true);
    setRolloverError(null);
    setIsRolloverOpen(true);
  };

  const handleRolloverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRollingOver) return;
    if (!rolloverNewId.trim() || !rolloverLabel.trim()) {
      setRolloverError('Please provide a valid school year label.');
      return;
    }

    setIsRollingOver(true);
    setRolloverError(null);
    try {
      await rolloverSchoolYear({
        sourceSchoolYearId: activeYear.id,
        newYearId: rolloverNewId.trim(),
        label: rolloverLabel.trim(),
        startDate: rolloverStartDate,
        endDate: rolloverEndDate,
        startingBalance: parseFloat(rolloverCarryOver) || 0,
        fundraisingGoal: parseFloat(rolloverGoal) || 0,
        fundraisingGoalLabel: rolloverGoalLabel.trim() || 'Annual Fundraising Goal',
        copyBudgets: rolloverCopyBudgets,
        setAsCurrent: rolloverSetActive,
      });
      setSelectedYearId(rolloverNewId.trim());
      setIsRolloverOpen(false);
      showToast(
        `Rolled over to ${rolloverLabel.trim()} with ${formatCurrency(parseFloat(rolloverCarryOver) || 0)} carry-over balance!`
      );
    } catch (err) {
      setRolloverError(err instanceof Error ? err.message : 'Unable to roll over school year.');
    } finally {
      setIsRollingOver(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* School Year Switcher & Rollover Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <CalendarRange className="h-5 w-5" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Managing School Year Finances
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <select
                aria-label="Manage school year"
                value={activeYear.id}
                onChange={(e) => setSelectedYearId(e.target.value)}
                className="rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-1 text-sm font-bold text-slate-900 outline-none focus:border-brand-600"
              >
                {schoolYears.map((yr) => (
                  <option key={yr.id} value={yr.id}>
                    {yr.label} School Year {yr.isCurrent ? '(Active)' : '(Archived)'}
                  </option>
                ))}
              </select>
              <span className="text-xs font-semibold text-slate-500">
                Balance:{' '}
                <strong className="text-slate-900">
                  {formatCurrency(yearTotals.endingBalance)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!activeYear.isCurrent && (
            <button
              type="button"
              onClick={handleActivateYear}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
            >
              <Star className="h-3.5 w-3.5" />
              Set as Active School Year
            </button>
          )}
          <button
            type="button"
            onClick={openRolloverModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
          >
            <ArrowRightCircle className="h-4 w-4 text-gold-300" />
            Roll Over to Next School Year
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Add / Edit Transaction Form */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-slate-900">
                <DollarSign className="h-5 w-5 text-brand-700" />
                {editingId ? 'Edit Transaction' : `Record Entry (${activeYear.label})`}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setTxnForm(emptyTxnForm);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>

            <form onSubmit={handleTxnSubmit} className="mt-4 space-y-4">
              {/* Income / Expense Toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FAF8F4] p-1">
                <button
                  type="button"
                  onClick={() => setTxnForm({ ...txnForm, type: 'income' })}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    txnForm.type === 'income'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  + Income / Deposit
                </button>
                <button
                  type="button"
                  onClick={() => setTxnForm({ ...txnForm, type: 'expense' })}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    txnForm.type === 'expense'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  − Expense / Grant
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Date <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={txnForm.date}
                    onChange={(e) => setTxnForm({ ...txnForm, date: e.target.value })}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Amount ($) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={txnForm.amount}
                    onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-bold outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Description <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={txnForm.description}
                  onChange={(e) => setTxnForm({ ...txnForm, description: e.target.value })}
                  placeholder="e.g., Book Fair Proceeds or 3rd Grade Art Supplies"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => openCategoryModal(false)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                  <select
                    value={txnForm.category}
                    onChange={(e) => {
                      if (e.target.value === MANAGE_FINANCE_CATEGORIES_VALUE) {
                        openCategoryModal(true);
                        return;
                      }
                      setTxnForm({ ...txnForm, category: e.target.value as FinanceCategory });
                    }}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand-600"
                  >
                    {categorySelectOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value={MANAGE_FINANCE_CATEGORIES_VALUE}>
                      + Add / manage categories...
                    </option>
                  </select>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Payment Method
                    </label>
                    <button
                      type="button"
                      onClick={() => openMethodModal(false)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-700 hover:underline"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  </div>
                  <select
                    value={txnForm.paymentMethod}
                    onChange={(e) => {
                      if (e.target.value === MANAGE_PAYMENT_METHODS_VALUE) {
                        openMethodModal(true);
                        return;
                      }
                      setTxnForm({ ...txnForm, paymentMethod: e.target.value as PaymentMethod });
                    }}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand-600"
                  >
                    {paymentMethodSelectOptions.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                    <option value={MANAGE_PAYMENT_METHODS_VALUE}>
                      + Add / manage methods...
                    </option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Link to Event (Optional)
                  </label>
                  <select
                    value={txnForm.eventId}
                    onChange={(e) => setTxnForm({ ...txnForm, eventId: e.target.value })}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs outline-none focus:border-brand-600"
                  >
                    <option value="">None</option>
                    {events.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    value={txnForm.status}
                    onChange={(e) =>
                      setTxnForm({
                        ...txnForm,
                        status: e.target.value as 'cleared' | 'pending',
                      })
                    }
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand-600"
                  >
                    <option value="cleared">Cleared</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Notes / Receipt Reference
                </label>
                <input
                  type="text"
                  value={txnForm.notes}
                  onChange={(e) => setTxnForm({ ...txnForm, notes: e.target.value })}
                  placeholder="Optional check # or breakdown"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm outline-none focus:border-brand-600"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800"
              >
                {editingId ? 'Save Transaction Changes' : `Add to ${activeYear.label} Ledger`}
              </button>
            </form>
          </div>
        </div>

        {/* Recent Transactions Manager */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {activeYear.label} Ledger Entries ({yearTransactions.length})
            </h2>
            <p className="text-xs text-slate-500">
              Click status pills to mark pending entries cleared, or edit/delete entries.
            </p>

            <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {yearTransactions.map((txn) => (
                <div
                  key={txn.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-500">
                        {formatDateShort(txn.date)}
                      </span>
                      <span className="rounded-full bg-[#EFEAE0] px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {txn.category}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateTransaction(txn.id, {
                            status: txn.status === 'cleared' ? 'pending' : 'cleared',
                          })
                        }
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold transition ${
                          txn.status === 'cleared'
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        }`}
                        title="Click to toggle cleared/pending"
                      >
                        {txn.status === 'cleared' ? 'Cleared' : 'Pending'}
                      </button>
                    </div>
                    <div className="mt-1 truncate text-sm font-bold text-slate-900">
                      {txn.description}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`font-bold tabular-nums ${
                        txn.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {txn.type === 'income' ? '+' : '-'}
                      {formatCurrency(txn.amount)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(txn)}
                        className="rounded-lg border border-[#E7E2D8] bg-white p-1.5 text-slate-600 hover:bg-[#F4F0E8]"
                        title="Edit transaction"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Delete "${txn.description}"?`)) {
                            void deleteTransaction(txn.id);
                          }
                        }}
                        className="rounded-lg border border-[#E7E2D8] bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete transaction"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {yearTransactions.length === 0 && (
                <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] p-8 text-center text-xs text-slate-500">
                  No transactions recorded yet for {activeYear.label}. Use the form on the left to add the first entry!
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Annual Goals & Category Budgets for Selected School Year */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-brand-700" />
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                {activeYear.label} Goal & Category Budgets
              </h3>
              <p className="text-xs text-slate-500">
                Configure starting carry-over balance, fundraising target, and approved spending budgets for {activeYear.label}.
              </p>
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
          >
            <Save className="h-3.5 w-3.5" />
            Save {activeYear.label} Budgets
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Starting Carry-Over Balance ($)
            </label>
            <input
              type="number"
              step="0.01"
              value={startingBalance}
              onChange={(e) => setStartingBalance(e.target.value)}
              className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Annual Fundraising Goal ($)
            </label>
            <input
              type="number"
              step="100"
              value={fundraisingGoal}
              onChange={(e) => setFundraisingGoal(e.target.value)}
              className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-semibold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Fundraising Goal Label
            </label>
            <input
              type="text"
              value={goalLabel}
              onChange={(e) => setGoalLabel(e.target.value)}
              className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="mt-5 border-t border-[#EFEAE0] pt-4">
          <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            Approved Annual Expense Budgets
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {financeCategories.map((catItem) => {
              const cat = catItem.name;
              return (
                <div key={catItem.id}>
                  <label className="mb-1 block truncate text-[11px] font-semibold text-slate-600">
                    {cat}
                  </label>
                  <input
                    type="number"
                    step="50"
                    min="0"
                    value={budgets[cat] ?? 0}
                    onChange={(e) =>
                      setBudgets((prev) => ({
                        ...prev,
                        [cat]: parseFloat(e.target.value) || 0,
                      }))
                    }
                    className="w-full rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-bold text-slate-800"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </form>

      {/* Manage Finance Categories Modal */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsCategoryModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="finance-categories-modal-title"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
              <h3
                id="finance-categories-modal-title"
                className="flex items-center gap-2 font-display text-lg font-bold text-slate-900"
              >
                <Tag className="h-4 w-4 text-brand-700" />
                Manage Finance Categories ({financeCategories.length})
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-[#EFEAE0] hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              {catNotice && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {catNotice}
                </div>
              )}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Current Categories
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleSortFinanceCategories('asc')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-[#EFEAE0]"
                      title="Sort alphabetically A to Z"
                    >
                      <ArrowUpAZ className="h-3.5 w-3.5 text-brand-700" />
                      A–Z
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSortFinanceCategories('desc')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-[#EFEAE0]"
                      title="Sort alphabetically Z to A"
                    >
                      <ArrowDownZA className="h-3.5 w-3.5 text-brand-700" />
                      Z–A
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-[#EFEAE0] overflow-hidden rounded-xl border border-[#E7E2D8]">
                  {financeCategories.map((cat, idx) => {
                    const count = transactions.filter((t) => t.category === cat.name).length;
                    const isOnlyOne = financeCategories.length <= 1;
                    const isBeingEdited = editingCategoryId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                          isBeingEdited ? 'bg-brand-50/60' : 'bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void handleMoveFinanceCategory(idx, -1)}
                              className="rounded p-1 text-slate-500 transition hover:bg-[#EFEAE0] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25"
                              title="Move up"
                              aria-label={`Move ${cat.name} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === financeCategories.length - 1}
                              onClick={() => void handleMoveFinanceCategory(idx, 1)}
                              className="rounded p-1 text-slate-500 transition hover:bg-[#EFEAE0] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25"
                              title="Move down"
                              aria-label={`Move ${cat.name} down`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="truncate text-xs font-bold text-slate-800">
                            {cat.name}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {count} {count === 1 ? 'entry' : 'entries'}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCategoryId(cat.id);
                              setCatNameInput(cat.name);
                              setCatError(null);
                              setCatNotice(null);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              isBeingEdited
                                ? 'border-brand-600 bg-brand-700 text-white'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isOnlyOne}
                            onClick={() => void handleDeleteFinanceCategory(cat)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              isOnlyOne
                                ? 'At least one category must remain'
                                : `Remove ${cat.name}`
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSaveFinanceCategory}
                className="space-y-3 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {editingCategoryId ? 'Rename Category' : 'Add New Category'}
                  </span>
                  {editingCategoryId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCategoryId(null);
                        setCatNameInput('');
                        setCatError(null);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={catNameInput}
                    onChange={(e) => {
                      setCatNameInput(e.target.value);
                      setCatError(null);
                    }}
                    placeholder="e.g., VBS, Field Trips, Food & Snacks"
                    className="flex-1 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
                  >
                    {editingCategoryId ? (
                      <>
                        <Edit3 className="h-3.5 w-3.5" />
                        Save
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </>
                    )}
                  </button>
                </div>

                {catError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {catError}
                  </div>
                )}
              </form>
            </div>

            <div className="flex shrink-0 items-center justify-end border-t border-[#EFEAE0] bg-[#FAF8F4] px-5 py-3">
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Payment Methods Modal */}
      {isMethodModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsMethodModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-methods-modal-title"
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
              <h3
                id="payment-methods-modal-title"
                className="flex items-center gap-2 font-display text-lg font-bold text-slate-900"
              >
                <DollarSign className="h-4 w-4 text-brand-700" />
                Manage Payment Methods ({paymentMethods.length})
              </h3>
              <button
                type="button"
                onClick={() => setIsMethodModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-[#EFEAE0] hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              {methodNotice && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {methodNotice}
                </div>
              )}

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Current Payment Methods
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleSortPaymentMethods('asc')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-[#EFEAE0]"
                      title="Sort alphabetically A to Z"
                    >
                      <ArrowUpAZ className="h-3.5 w-3.5 text-brand-700" />
                      A–Z
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSortPaymentMethods('desc')}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-[#EFEAE0]"
                      title="Sort alphabetically Z to A"
                    >
                      <ArrowDownZA className="h-3.5 w-3.5 text-brand-700" />
                      Z–A
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-[#EFEAE0] overflow-hidden rounded-xl border border-[#E7E2D8]">
                  {paymentMethods.map((method, idx) => {
                    const count = transactions.filter(
                      (t) => t.paymentMethod === method.name
                    ).length;
                    const isOnlyOne = paymentMethods.length <= 1;
                    const isBeingEdited = editingMethodId === method.id;
                    return (
                      <div
                        key={method.id}
                        className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                          isBeingEdited ? 'bg-brand-50/60' : 'bg-white'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => void handleMovePaymentMethod(idx, -1)}
                              className="rounded p-1 text-slate-500 transition hover:bg-[#EFEAE0] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25"
                              title="Move up"
                              aria-label={`Move ${method.name} up`}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === paymentMethods.length - 1}
                              onClick={() => void handleMovePaymentMethod(idx, 1)}
                              className="rounded p-1 text-slate-500 transition hover:bg-[#EFEAE0] hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-25"
                              title="Move down"
                              aria-label={`Move ${method.name} down`}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="truncate text-xs font-bold text-slate-800">
                            {method.name}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {count} {count === 1 ? 'entry' : 'entries'}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMethodId(method.id);
                              setMethodNameInput(method.name);
                              setMethodError(null);
                              setMethodNotice(null);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              isBeingEdited
                                ? 'border-brand-600 bg-brand-700 text-white'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#FAF8F4]'
                            }`}
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isOnlyOne}
                            onClick={() => void handleDeletePaymentMethod(method)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              isOnlyOne
                                ? 'At least one payment method must remain'
                                : `Remove ${method.name}`
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={handleSavePaymentMethod}
                className="space-y-3 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {editingMethodId ? 'Rename Payment Method' : 'Add New Payment Method'}
                  </span>
                  {editingMethodId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMethodId(null);
                        setMethodNameInput('');
                        setMethodError(null);
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Cancel edit
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={methodNameInput}
                    onChange={(e) => {
                      setMethodNameInput(e.target.value);
                      setMethodError(null);
                    }}
                    placeholder="e.g., Zelle, Venmo, Cash, Check"
                    className="flex-1 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
                  />
                  <button
                    type="submit"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
                  >
                    {editingMethodId ? (
                      <>
                        <Edit3 className="h-3.5 w-3.5" />
                        Save
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </>
                    )}
                  </button>
                </div>

                {methodError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    {methodError}
                  </div>
                )}
              </form>
            </div>

            <div className="flex shrink-0 items-center justify-end border-t border-[#EFEAE0] bg-[#FAF8F4] px-5 py-3">
              <button
                type="button"
                onClick={() => setIsMethodModalOpen(false)}
                className="rounded-xl bg-brand-900 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* School Year Rollover Modal */}
      {isRolloverOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => setIsRolloverOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rollover-modal-title"
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-brand-800 bg-brand-900 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <ArrowRightCircle className="h-5 w-5 text-gold-400" />
                <div>
                  <h3 id="rollover-modal-title" className="font-display text-lg font-bold">
                    Roll Over to Next School Year
                  </h3>
                  <p className="text-xs text-slate-300">
                    Carries over {activeYear.label}&apos;s ending balance and archives prior transactions cleanly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRolloverOpen(false)}
                className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRolloverSubmit} className="space-y-4 p-6">
              {/* Source year balance summary */}
              <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 text-xs">
                <div className="font-bold text-brand-900">
                  Carry-Over Summary from {activeYear.label}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-white p-2">
                    <div className="text-[10px] font-semibold text-slate-500">Starting</div>
                    <div className="font-bold text-slate-800">
                      {formatCurrency(activeYear.startingBalance)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2">
                    <div className="text-[10px] font-semibold text-slate-500">Net Activity</div>
                    <div className="font-bold text-emerald-700">
                      {yearTotals.income - yearTotals.expense >= 0 ? '+' : ''}
                      {formatCurrency(yearTotals.income - yearTotals.expense)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-white p-2 ring-1 ring-brand-200">
                    <div className="text-[10px] font-semibold text-brand-700">Ending Balance</div>
                    <div className="font-bold text-brand-900">
                      {formatCurrency(yearTotals.endingBalance)}
                    </div>
                  </div>
                </div>
                {yearTotals.pendingCount > 0 && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                    Note: {yearTotals.pendingCount} pending transaction
                    {yearTotals.pendingCount === 1 ? '' : 's'} in {activeYear.label}. You can adjust the carry-over balance below if needed.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    New School Year Label <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={rolloverLabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRolloverLabel(val);
                      setRolloverNewId(val.replace(/[–—\s]+/g, '-'));
                    }}
                    placeholder="2027–2028"
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-bold outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Starting Carry-Over ($) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={rolloverCarryOver}
                    onChange={(e) => setRolloverCarryOver(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-bold outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Fiscal Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={rolloverStartDate}
                    onChange={(e) => setRolloverStartDate(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Fiscal End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={rolloverEndDate}
                    onChange={(e) => setRolloverEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Fundraising Goal ($)
                  </label>
                  <input
                    type="number"
                    step="100"
                    value={rolloverGoal}
                    onChange={(e) => setRolloverGoal(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-brand-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Goal Label
                  </label>
                  <input
                    type="text"
                    value={rolloverGoalLabel}
                    onChange={(e) => setRolloverGoalLabel(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-sm outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] p-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={rolloverCopyBudgets}
                    onChange={(e) => setRolloverCopyBudgets(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-700"
                  />
                  Copy approved category budgets from {activeYear.label}
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={rolloverSetActive}
                    onChange={(e) => setRolloverSetActive(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-700"
                  />
                  Set {rolloverLabel || 'new year'} as the active school year (updates Navbar & default Finances view)
                </label>
              </div>

              {rolloverError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                  {rolloverError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#EFEAE0] pt-3">
                <button
                  type="button"
                  onClick={() => setIsRolloverOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-[#EFEAE0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRollingOver}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
                >
                  <ArrowRightCircle className="h-4 w-4 text-gold-300" />
                  {isRollingOver ? 'Rolling Over...' : 'Create & Roll Over Year'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
