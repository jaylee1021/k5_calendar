import { useEffect, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Cloud,
  DollarSign,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import { ADMIN_ROLE_LABELS } from '../../types';
import { AdminEventsTab } from './AdminEventsTab';
import { AdminFinanceTab } from './AdminFinanceTab';
import { AdminFormBuilderTab } from './AdminFormBuilderTab';
import { AdminTeamTab } from './AdminTeamTab';

export type AdminTab = 'events' | 'forms' | 'finance' | 'team';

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
    transactions,
    backendMode,
    isAdminAuthenticated,
    currentAdminUser,
    isDevEnvironment,
    loginAdmin,
    logoutAdmin,
    changeOwnPassword,
    resetDemoData,
  } = usePTA();

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [formTargetEventId, setFormTargetEventId] = useState<string | null>(
    initialFormEventId
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Change own password modal state
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState(false);
  const [isChangingPwd, setIsChangingPwd] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialFormEventId) {
      setFormTargetEventId(initialFormEventId);
    }
  }, [initialFormEventId]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [mobileMenuOpen]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password || isLoggingIn) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await loginAdmin(username.trim(), password);
      setUsername('');
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Invalid username or password.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 4) {
      setPwdError('New password must be at least 4 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('New password and confirmation do not match.');
      return;
    }
    setIsChangingPwd(true);
    try {
      await changeOwnPassword(currentPwd, newPwd);
      setPwdSuccess(true);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setIsChangingPwd(false);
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
              Sign in with your board admin ID and password to manage calendar events, build sign-up forms, view volunteer contact rosters, and update finances.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 p-6">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Admin ID (Username)
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  autoFocus
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="Enter your admin ID"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-600">
                Password
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setLoginError(null);
                  }}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {isDevEnvironment && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>Local dev Super Admin:</strong>{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold">
                  superadmin
                </code>{' '}
                /{' '}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold">
                  k5pta
                </code>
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
              {isLoggingIn ? 'Signing In...' : 'Sign In to Admin Portal'}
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

  const openChangePasswordModal = () => {
    setPwdError(null);
    setPwdSuccess(false);
    setCurrentPwd('');
    setNewPwd('');
    setConfirmPwd('');
    setShowChangePasswordModal(true);
  };

  const tabs: { id: AdminTab; label: string; icon: typeof CalendarPlus; count?: number }[] = [
    { id: 'events', label: 'Manage Calendar Events', icon: CalendarPlus, count: events.length },
    { id: 'forms', label: 'Sign-Up Form Builder', icon: ClipboardList, count: signUpForms.length },
    { id: 'finance', label: 'Manage Finances', icon: DollarSign, count: transactions.length },
    {
      id: 'team',
      label: currentAdminUser?.role === 'super_admin' ? 'Board & Activity' : 'Activity Log',
      icon: Users,
    },
  ];

  const activeTabMeta = tabs.find((t) => t.id === activeTab) ?? tabs[0];
  const ActiveTabIcon = activeTabMeta.icon;

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="rounded-2xl border border-brand-800 bg-brand-900 p-4 text-white shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold-400/20 px-3 py-1 text-xs font-bold text-gold-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {currentAdminUser
                  ? `${currentAdminUser.displayName} · ${ADMIN_ROLE_LABELS[currentAdminUser.role]}`
                  : 'PTA Board Admin Workspace'}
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
            <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Admin Portal
            </h1>
            <p className="mt-1 text-xs text-slate-300 sm:text-sm">
              Add events to the K5 calendar, build custom sign-up forms for any event, and manage PTA finances.
            </p>
          </div>

          {/* Desktop Account Actions */}
          <div className="hidden flex-wrap items-center gap-2.5 md:flex">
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
              onClick={openChangePasswordModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Change Password
            </button>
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

        {/* Mobile Combined Dropdown Menu (Tabs + Change Password + Sign Out) */}
        <div ref={mobileMenuRef} className="relative mt-4 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-expanded={mobileMenuOpen}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-gold-400 px-3.5 py-2.5 text-sm font-bold text-brand-900 shadow-xs transition hover:bg-gold-300"
          >
            <span className="flex min-w-0 items-center gap-2">
              <ActiveTabIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{activeTabMeta.label}</span>
              {typeof activeTabMeta.count === 'number' && (
                <span className="rounded-full bg-brand-900/15 px-2 py-0.5 text-[11px] font-bold text-brand-900">
                  {activeTabMeta.count}
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${
                mobileMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {mobileMenuOpen && (
            <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-xl border border-[#E7E2D8] bg-white text-slate-800 shadow-xl">
              <div className="border-b border-[#EFEAE0] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Admin Sections
              </div>
              <div className="p-1.5">
                {tabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        handleSelectTab(tab.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition ${
                        isActive
                          ? 'bg-brand-50 text-brand-900'
                          : 'text-slate-700 hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 ${isActive ? 'text-brand-700' : 'text-slate-400'}`}
                        />
                        <span>{tab.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {typeof tab.count === 'number' && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                            {tab.count}
                          </span>
                        )}
                        {isActive && <Check className="h-4 w-4 text-brand-700" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="border-t border-[#EFEAE0] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Account
              </div>
              <div className="p-1.5">
                {backendMode === 'local' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleReset();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                  >
                    <RotateCcw className="h-4 w-4 text-slate-400" />
                    Reset Demo Data
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openChangePasswordModal();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                >
                  <KeyRound className="h-4 w-4 text-slate-400" />
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logoutAdmin();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4 text-rose-600" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Admin Sub-Navigation */}
        <div className="mt-6 hidden flex-wrap gap-2 md:flex">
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
                {typeof tab.count === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isActive ? 'bg-brand-900/15 text-brand-900' : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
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
      {activeTab === 'team' && <AdminTeamTab />}

      {/* Change Own Password Modal */}
      {showChangePasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Change My Password
                </h3>
                {currentAdminUser && (
                  <p className="font-mono text-xs text-slate-500">
                    @{currentAdminUser.username} · {ADMIN_ROLE_LABELS[currentAdminUser.role]}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pwdSuccess ? (
              <div className="space-y-4 p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <div>
                  <h4 className="font-display text-lg font-bold text-slate-900">
                    Password Updated
                  </h4>
                  <p className="mt-1 text-xs text-slate-500">
                    Your password has been changed. Use your new password the next time you sign in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowChangePasswordModal(false)}
                  className="rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white hover:bg-brand-800"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleChangeOwnPassword} className="space-y-4 p-5">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPwd}
                    onChange={(e) => setCurrentPwd(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    New Password (4+ chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    autoComplete="new-password"
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    autoComplete="new-password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>

                {pwdError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                    {pwdError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowChangePasswordModal(false)}
                    className="rounded-xl border border-[#D6CFC2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isChangingPwd}
                    className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
                  >
                    {isChangingPwd ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
