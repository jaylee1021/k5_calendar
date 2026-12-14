import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  CalendarRange,
  CheckCircle2,
  DollarSign,
  Edit3,
  Save,
  Settings2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import {
  FINANCE_CATEGORIES,
  type FinanceCategory,
  type FinanceTransaction,
  type FinanceType,
  type PaymentMethod,
} from '../../types';
import { formatCurrency, formatDateShort } from '../../utils/format';

const PAYMENT_METHODS: PaymentMethod[] = [
  'Card / Square',
  'Check',
  'Online Portal',
  'Cash',
  'Bank Transfer',
];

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
    setTxnForm(emptyTxnForm);
  }, [activeYear.id]);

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
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Category
                  </label>
                  <select
                    value={txnForm.category}
                    onChange={(e) =>
                      setTxnForm({ ...txnForm, category: e.target.value as FinanceCategory })
                    }
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand-600"
                  >
                    {FINANCE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Payment Method
                  </label>
                  <select
                    value={txnForm.paymentMethod}
                    onChange={(e) =>
                      setTxnForm({ ...txnForm, paymentMethod: e.target.value as PaymentMethod })
                    }
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand-600"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                'Classroom Grants',
                'Community Events',
                'Student Enrichment',
                'Teacher Appreciation',
                'Spirit Wear',
                'Operations & Supplies',
              ] as FinanceCategory[]
            ).map((cat) => (
              <div key={cat}>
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
            ))}
          </div>
        </div>
      </form>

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
