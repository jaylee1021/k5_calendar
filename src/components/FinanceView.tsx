import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  Download,
  PiggyBank,
  Plus,
  Search,
  Target,
  Wallet,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import {
  type FinanceCategory,
  type FinanceType,
} from '../types';
import {
  downloadCSV,
  formatCurrency,
  formatCurrencyCompact,
  formatDateShort,
} from '../utils/format';

interface FinanceViewProps {
  onGoToAdminFinance: () => void;
}

export function FinanceView({ onGoToAdminFinance }: FinanceViewProps) {
  const {
    transactions,
    financeCategories,
    schoolYears,
    currentSchoolYear,
    events,
    isAdminAuthenticated,
  } = usePTA();

  const [selectedYearId, setSelectedYearId] = useState<string>(currentSchoolYear.id);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | FinanceType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FinanceCategory>('all');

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

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);

  const metrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpenses = 0;
    let incomeCount = 0;
    let expenseCount = 0;
    let pendingAmount = 0;

    for (const t of yearTransactions) {
      if (t.type === 'income') {
        totalIncome += t.amount;
        incomeCount++;
      } else {
        totalExpenses += t.amount;
        expenseCount++;
      }
      if (t.status === 'pending') {
        pendingAmount += t.type === 'income' ? t.amount : -t.amount;
      }
    }

    const currentBalance =
      activeYear.startingBalance + totalIncome - totalExpenses;
    const goalPct =
      activeYear.fundraisingGoal > 0
        ? Math.min(100, Math.round((totalIncome / activeYear.fundraisingGoal) * 100))
        : 0;

    return {
      totalIncome,
      totalExpenses,
      incomeCount,
      expenseCount,
      currentBalance,
      pendingAmount,
      goalPct,
    };
  }, [yearTransactions, activeYear]);

  // Monthly Cash Flow data
  const monthlySeries = useMemo(() => {
    const map = new Map<string, { monthKey: string; label: string; income: number; expense: number }>();

    for (const t of yearTransactions) {
      const monthKey = t.date.slice(0, 7); // YYYY-MM
      if (!map.has(monthKey)) {
        const [y, m] = monthKey.split('-').map(Number);
        const label = new Date(y, m - 1, 1).toLocaleDateString('en-US', {
          month: 'short',
          year: '2-digit',
        });
        map.set(monthKey, { monthKey, label, income: 0, expense: 0 });
      }
      const entry = map.get(monthKey)!;
      if (t.type === 'income') entry.income += t.amount;
      else entry.expense += t.amount;
    }

    return Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [yearTransactions]);

  const maxMonthlyValue = useMemo(() => {
    const maxVal = monthlySeries.reduce(
      (max, m) => Math.max(max, m.income, m.expense),
      100
    );
    return Math.ceil(maxVal / 500) * 500;
  }, [monthlySeries]);

  // Expense Budget vs Actual
  const categoryBreakdown = useMemo(() => {
    const spentByCategory: Partial<Record<FinanceCategory, number>> = {};
    for (const t of yearTransactions) {
      if (t.type === 'expense') {
        spentByCategory[t.category] = (spentByCategory[t.category] ?? 0) + t.amount;
      }
    }

    return Object.entries(activeYear.categoryBudgets)
      .filter(([, budget]) => typeof budget === 'number' && budget > 0)
      .map(([cat, budget]) => {
        const category = cat as FinanceCategory;
        const spent = spentByCategory[category] ?? 0;
        const pct = Math.round((spent / (budget as number)) * 100);
        return { category, budget: budget as number, spent, pct };
      })
      .sort((a, b) => b.spent - a.spent);
  }, [yearTransactions, activeYear.categoryBudgets]);

  const availableCategories = useMemo(() => {
    const names = new Set(financeCategories.map((c) => c.name));
    for (const t of yearTransactions) {
      if (t.category) names.add(t.category);
    }
    return Array.from(names);
  }, [financeCategories, yearTransactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearTransactions.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (q) {
        const linkedEventTitle = t.eventId ? eventMap.get(t.eventId)?.title ?? '' : '';
        const haystack = `${t.description} ${t.category} ${t.notes ?? ''} ${linkedEventTitle}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [yearTransactions, typeFilter, categoryFilter, searchQuery, eventMap]);

  const handleExportCSV = () => {
    const headers = [
      'School Year',
      'Date',
      'Description',
      'Type',
      'Category',
      'Amount',
      'Payment Method',
      'Status',
      'Linked Event',
      'Notes',
    ];
    const rows = filteredTransactions.map((t) => [
      activeYear.label,
      t.date,
      t.description,
      t.type,
      t.category,
      t.type === 'income' ? t.amount.toFixed(2) : (-t.amount).toFixed(2),
      t.paymentMethod,
      t.status,
      t.eventId ? eventMap.get(t.eventId)?.title ?? '' : '',
      t.notes ?? '',
    ]);
    downloadCSV(`tcpc-k5-pta-finances-${activeYear.id}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs md:flex-row md:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
              Financial Transparency · {activeYear.label} School Year
            </span>
            {!activeYear.isCurrent && (
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                Archived School Year
              </span>
            )}
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold text-slate-900">
            PTA Finances & Budget
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Every dollar raised goes directly toward K5 classrooms, enrichment programs, and community events.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-1.5">
            <CalendarRange className="h-4 w-4 text-brand-700" />
            <select
              aria-label="Select school year"
              value={activeYear.id}
              onChange={(e) => setSelectedYearId(e.target.value)}
              className="bg-transparent text-sm font-bold text-slate-800 outline-none"
            >
              {schoolYears.map((yr) => (
                <option key={yr.id} value={yr.id}>
                  {yr.label} {yr.isCurrent ? '(Current)' : ''}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-[#EFEAE0]"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={onGoToAdminFinance}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" />
              Add Finance Entry
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {activeYear.isCurrent ? 'Current Balance' : 'Ending Balance'}
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-bold text-slate-900">
            {formatCurrency(metrics.currentBalance)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Includes {formatCurrency(activeYear.startingBalance)} carry-over
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Income
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-bold text-emerald-700">
            +{formatCurrency(metrics.totalIncome)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {metrics.incomeCount} deposits & fundraisers
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Total Expenses
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 font-display text-3xl font-bold text-rose-700">
            -{formatCurrency(metrics.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {metrics.expenseCount} grants & school purchases
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Annual Goal
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Target className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold text-slate-900">
              {metrics.goalPct}%
            </span>
            <span className="text-xs font-semibold text-slate-500">
              of {formatCurrencyCompact(activeYear.fundraisingGoal)}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EFEAE0]">
            <div
              className="h-full rounded-full bg-gold-400 transition-all"
              style={{ width: `${metrics.goalPct}%` }}
            />
          </div>
          <div className="mt-1.5 truncate text-xs text-slate-500">
            {activeYear.fundraisingGoalLabel}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Income vs Expenses */}
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Monthly Cash Flow
              </h2>
              <p className="text-xs text-slate-500">
                Income raised vs. funds spent each month
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="h-2.5 w-2.5 rounded-xs bg-brand-600" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <span className="h-2.5 w-2.5 rounded-xs bg-coral-500" />
                Expenses
              </span>
            </div>
          </div>

          {monthlySeries.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No transactions recorded yet.
            </div>
          ) : (
            <>
              {/* Mobile View: Horizontal Monthly Bars (fits cleanly with zero overflow) */}
              <div className="mt-5 space-y-3 sm:hidden">
                {monthlySeries.map((m) => {
                  const incWidth =
                    m.income > 0 ? Math.max(4, Math.round((m.income / maxMonthlyValue) * 100)) : 0;
                  const expWidth =
                    m.expense > 0 ? Math.max(4, Math.round((m.expense / maxMonthlyValue) * 100)) : 0;
                  return (
                    <div
                      key={m.monthKey}
                      className="rounded-xl border border-[#EFEAE0] bg-[#FCFBF8] px-3 py-2.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800">{m.label}</span>
                        <span className="flex items-center gap-2 font-semibold tabular-nums">
                          <span className="text-brand-700">
                            +{formatCurrencyCompact(m.income)}
                          </span>
                          <span className="text-slate-300">/</span>
                          <span className="text-coral-500">
                            -{formatCurrencyCompact(m.expense)}
                          </span>
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
                          <div
                            className="h-full rounded-full bg-brand-600 transition-all"
                            style={{ width: `${incWidth}%` }}
                          />
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFEAE0]">
                          <div
                            className="h-full rounded-full bg-coral-500 transition-all"
                            style={{ width: `${expWidth}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tablet & Desktop View: Aligned Vertical Bar Chart with safe scroll */}
              <div className="mt-6 hidden overflow-x-auto pb-1 sm:block">
                <div className="flex min-w-full items-end gap-3">
                  {monthlySeries.map((m) => {
                    const incHeight = Math.max(
                      4,
                      Math.round((m.income / maxMonthlyValue) * 100)
                    );
                    const expHeight = Math.max(
                      4,
                      Math.round((m.expense / maxMonthlyValue) * 100)
                    );
                    return (
                      <div
                        key={m.monthKey}
                        className="flex min-w-[54px] flex-1 flex-col items-center"
                      >
                        <div className="flex h-44 w-full items-end justify-center gap-1.5 border-b border-[#EFEAE0] pb-1">
                          <div className="flex h-full w-full max-w-[26px] items-end">
                            <div
                              className="w-full rounded-t-md bg-brand-600 transition-all hover:bg-brand-700"
                              style={{ height: m.income > 0 ? `${incHeight}%` : '3px' }}
                              title={`Income: ${formatCurrency(m.income)}`}
                            />
                          </div>
                          <div className="flex h-full w-full max-w-[26px] items-end">
                            <div
                              className="w-full rounded-t-md bg-coral-500 transition-all hover:bg-coral-400"
                              style={{ height: m.expense > 0 ? `${expHeight}%` : '3px' }}
                              title={`Expenses: ${formatCurrency(m.expense)}`}
                            />
                          </div>
                        </div>
                        <div className="mt-2 text-center leading-tight">
                          <div className="whitespace-nowrap text-xs font-bold text-slate-700">
                            {m.label}
                          </div>
                          <div className="mt-0.5 whitespace-nowrap text-[10px] font-medium text-brand-700 tabular-nums">
                            +{formatCurrencyCompact(m.income)}
                          </div>
                          <div className="whitespace-nowrap text-[10px] font-medium text-coral-500 tabular-nums">
                            -{formatCurrencyCompact(m.expense)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Budget Utilization */}
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs lg:col-span-5">
          <div className="flex items-center gap-2">
            <PiggyBank className="h-5 w-5 text-brand-700" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Spending vs. Budget
              </h2>
              <p className="text-xs text-slate-500">
                Approved annual allocations by category
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {categoryBreakdown.map((item) => {
              const barColor =
                item.pct > 100
                  ? 'bg-rose-500'
                  : item.pct >= 80
                  ? 'bg-amber-500'
                  : 'bg-brand-600';
              return (
                <div key={item.category}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-800">{item.category}</span>
                    <span className="font-semibold text-slate-600">
                      {formatCurrencyCompact(item.spent)}{' '}
                      <span className="text-slate-400">
                        / {formatCurrencyCompact(item.budget)} ({item.pct}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EFEAE0]">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, item.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-[#EFEAE0] bg-[#FAF8F4] px-6 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Transaction Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Showing {filteredTransactions.length} of {yearTransactions.length} recorded transactions ({activeYear.label})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ledger..."
                className="w-48 rounded-xl border border-[#D6CFC2] bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-brand-600 sm:w-56"
              />
            </div>

            <div className="inline-flex rounded-xl border border-[#D6CFC2] bg-white p-0.5 text-xs">
              {(['all', 'income', 'expense'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-lg px-2.5 py-1 font-semibold capitalize transition ${
                    typeFilter === t
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'all' ? 'All' : t === 'income' ? 'Income' : 'Expenses'}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | FinanceCategory)
              }
              className="rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-600"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EFEAE0] bg-[#FCFBF8] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Description</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Method</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {filteredTransactions.map((txn) => {
                const linkedEvent = txn.eventId ? eventMap.get(txn.eventId) : undefined;
                return (
                  <tr key={txn.id} className="transition hover:bg-[#FCFBF8]">
                    <td className="whitespace-nowrap px-6 py-3.5 text-xs font-semibold text-slate-600">
                      {formatDateShort(txn.date)}
                      <span className="ml-1 text-slate-400">{txn.date.slice(0, 4)}</span>
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="font-semibold text-slate-900">{txn.description}</div>
                      {(txn.notes || linkedEvent) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          {linkedEvent && (
                            <span className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-800">
                              Event: {linkedEvent.title}
                            </span>
                          )}
                          {txn.notes && <span>{txn.notes}</span>}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3.5">
                      <span className="rounded-full bg-[#F4F0E8] px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {txn.category}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-6 py-3.5 text-xs text-slate-600">
                      {txn.paymentMethod}
                    </td>
                    <td className="whitespace-nowrap px-6 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          txn.status === 'cleared'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            txn.status === 'cleared' ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        {txn.status === 'cleared' ? 'Cleared' : 'Pending'}
                      </span>
                    </td>
                    <td
                      className={`whitespace-nowrap px-6 py-3.5 text-right font-bold tabular-nums ${
                        txn.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {txn.type === 'income' ? '+' : '-'}
                      {formatCurrency(txn.amount)}
                    </td>
                  </tr>
                );
              })}
              {filteredTransactions.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-500">
                    No matching transactions found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

