import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  ClipboardList,
  Cloud,
  DollarSign,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import { AdminEventsTab } from './AdminEventsTab';
import { AdminFinanceTab } from './AdminFinanceTab';
import { AdminFormBuilderTab } from './AdminFormBuilderTab';

export type AdminTab = 'events' | 'forms' | 'finance';

interface AdminPortalProps {
  initialTab?: AdminTab;
  initialFormEventId?: string | null;
  initialEditEventId?: string | null;
  scrollToSubmissions?: boolean;
  onTabChange?: (tab: AdminTab, formEventId?: string | null) => void;
  onOpenLiveSignUp?: (eventId: string) => void;
}

export function AdminPortal({
  initialTab = 'events',
  initialFormEventId = null,
  initialEditEventId = null,
  scrollToSubmissions = false,
  onTabChange,
  onOpenLiveSignUp,
}: AdminPortalProps) {
  const {
    events,
    signUpForms,
    submissions,
    transactions,
    backendMode,
    isAdminAuthenticated,
    isDevEnvironment,
    loginAdmin,
    logoutAdmin,
    resetDemoData,
  } = usePTA();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [formTargetEventId, setFormTargetEventId] = useState<string | null>(
    initialFormEventId
  );

  // Login state
  const [passcode, setPasscode] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialFormEventId) {
      setFormTargetEventId(initialFormEventId);
    }
  }, [initialFormEventId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim() || isLoggingIn) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await loginAdmin(passcode.trim());
      setPasscode('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (!isAdminAuthenticated) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-sm">
          <div className="border-b border-brand-800 bg-brand-900 px-6 py-6 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
                <img src="/logo.png" alt="TCPC K5 logo" className="h-full w-full object-contain" />
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-400/20 text-gold-300">
                <Lock className="h-5 w-5" />
              </div>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold">
              PTA Board Admin Sign-In
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Enter your TCPC K5 admin passcode to manage calendar events, build sign-up forms, view volunteer contact rosters, and update finances.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Admin Passcode
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  autoFocus
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="Enter admin passcode"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
              </div>
            </div>

            {isDevEnvironment && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>Local dev default passcode:</strong>{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold">
                  tcpc-admin
                </code>
                . In Cloudflare production, set{' '}
                <code className="font-mono">ADMIN_PASSCODE</code> with{' '}
                <code className="font-mono">wrangler secret put</code>.
              </div>
            )}

            {loginError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
            >
              {isLoggingIn ? 'Verifying...' : 'Unlock Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const handleSelectTab = (tab: AdminTab, eventId: string | null = null) => {
    setActiveTab(tab);
    if (eventId !== null) setFormTargetEventId(eventId);
    onTabChange?.(tab, eventId);
  };

  const handleOpenFormBuilderForEvent = (eventId: string) => {
    handleSelectTab('forms', eventId);
  };

  const handleReset = () => {
    if (
      window.confirm(
        'Reset all events, sign-up forms, submissions, and finances back to the original K5 PTA demo data?'
      )
    ) {
      resetDemoData();
    }
  };

  const tabs: { id: AdminTab; label: string; icon: typeof CalendarPlus; count: number }[] = [
    { id: 'events', label: 'Manage Calendar Events', icon: CalendarPlus, count: events.length },
    { id: 'forms', label: 'Sign-Up Form Builder', icon: ClipboardList, count: signUpForms.length },
    { id: 'finance', label: 'Manage Finances', icon: DollarSign, count: transactions.length },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="rounded-2xl border border-brand-800 bg-brand-900 p-6 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-400/20 px-3 py-1 text-xs font-bold text-gold-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                PTA Board Admin Workspace
              </span>
              {backendMode === 'api' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <Cloud className="h-3 w-3" />
                  Cloudflare D1 Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-300">
                  <HardDrive className="h-3 w-3" />
                  Local Browser Storage
                </span>
              )}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold text-white">
              Admin Portal
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Add events to the K5 calendar, build custom sign-up forms for any event, and manage PTA finances.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center">
              <div className="text-lg font-bold text-white">{submissions.length}</div>
              <div className="text-[11px] text-slate-300">Total Sign-Ups</div>
            </div>
            {backendMode === 'local' && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo Data
              </button>
            )}
            <button
              type="button"
              onClick={logoutAdmin}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Admin Sub-Navigation */}
        <div className="mt-6 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-gold-400 text-brand-900 shadow-sm'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isActive ? 'bg-brand-900/15 text-brand-900' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'events' && (
        <AdminEventsTab
          initialEditEventId={initialEditEventId}
          onOpenFormBuilderForEvent={handleOpenFormBuilderForEvent}
        />
      )}
      {activeTab === 'forms' && (
        <AdminFormBuilderTab
          preselectedEventId={formTargetEventId}
          scrollToSubmissions={scrollToSubmissions}
          onOpenLiveSignUp={onOpenLiveSignUp}
        />
      )}
      {activeTab === 'finance' && <AdminFinanceTab />}
    </div>
  );
}
