import { useState } from 'react';
import {
  CheckCircle2,
  DollarSign,
  Edit3,
  Save,
  Settings2,
  Trash2,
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
  date: '2026-12-12',
  description: '',
  amount: '',
  category: 'Fundraising' as FinanceCategory,
  eventId: '',
  paymentMethod: 'Card / Square' as PaymentMethod,
  status: 'cleared' as 'cleared' | 'pending',
  notes: '',
};

export function AdminFinanceTab() {
  const {
    transactions,
    events,
    financeSettings,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    updateFinanceSettings,
  } = usePTA();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [txnForm, setTxnForm] = useState(emptyTxnForm);
  const [toast, setToast] = useState<string | null>(null);

  // Settings local form
  const [startingBalance, setStartingBalance] = useState(String(financeSettings.startingBalance));
  const [fundraisingGoal, setFundraisingGoal] = useState(String(financeSettings.fundraisingGoal));
  const [goalLabel, setGoalLabel] = useState(financeSettings.fundraisingGoalLabel);
  const [budgets, setBudgets] = useState<Partial<Record<FinanceCategory, number>>>(
    financeSettings.categoryBudgets
  );

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const handleTxnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(txnForm.amount);
    if (!txnForm.description.trim() || isNaN(numericAmount) || numericAmount <= 0) return;

    const payload = {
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
        showToast(`Recorded ${payload.type} of ${formatCurrency(payload.amount)}.`);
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
      await updateFinanceSettings({
        startingBalance: parseFloat(startingBalance) || 0,
        fundraisingGoal: parseFloat(fundraisingGoal) || 0,
        fundraisingGoalLabel: goalLabel.trim() || 'Annual Fundraising Goal',
        categoryBudgets: budgets,
      });
      showToast('Updated fiscal year budgets and fundraising goal.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update settings.');
    }
  };

  return (
    <div className="space-y-6">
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
                {editingId ? 'Edit Transaction' : 'Record Finance Entry'}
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
                {editingId ? 'Save Transaction Changes' : 'Add to Finance Ledger'}
              </button>
            </form>
          </div>
        </div>

        {/* Recent Transactions Manager */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Manage Ledger Entries ({transactions.length})
            </h2>
            <p className="text-xs text-slate-500">
              Click status pills to mark pending entries cleared, or edit/delete entries.
            </p>

            <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {transactions.map((txn) => (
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
                            deleteTransaction(txn.id);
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
            </div>
          </div>
        </div>
      </div>

      {/* Annual Goals & Category Budgets */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-brand-700" />
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Fiscal Year Goal & Category Budgets
              </h3>
              <p className="text-xs text-slate-500">
                Configure starting balance, fundraising target, and approved spending budgets shown on the Finance page.
              </p>
            </div>
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            <Save className="h-3.5 w-3.5" />
            Save Budget Settings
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
    </div>
  );
}

