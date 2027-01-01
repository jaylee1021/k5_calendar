import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Pencil,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import {
  ADMIN_ROLE_LABELS,
  ADMIN_ROLES,
  type AdminRole,
  type AdminUser,
  type AuditEntityType,
} from '../../types';

const ROLE_BADGE_STYLES: Record<AdminRole, string> = {
  super_admin: 'bg-brand-900 text-gold-300 border-brand-800',
  k5_director: 'bg-purple-50 text-purple-800 border-purple-200',
  president: 'bg-amber-50 text-amber-900 border-amber-200',
  ow_vp: 'bg-sky-50 text-sky-800 border-sky-200',
  km_vp: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  finance: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  secretary: 'bg-rose-50 text-rose-800 border-rose-200',
};

const ENTITY_LABELS: Record<AuditEntityType, { label: string; style: string }> = {
  event: { label: 'Event', style: 'bg-sky-50 text-sky-800 border-sky-200' },
  category: { label: 'Category', style: 'bg-purple-50 text-purple-800 border-purple-200' },
  form: { label: 'Sign-Up Form', style: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  submission: { label: 'Sign-Up', style: 'bg-teal-50 text-teal-800 border-teal-200' },
  transaction: { label: 'Finance', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  school_year: { label: 'School Year', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  admin_user: { label: 'Board Admin', style: 'bg-slate-100 text-slate-700 border-slate-300' },
  tournament: { label: 'Tournament', style: 'bg-amber-50 text-amber-900 border-amber-300' },
};

const LOG_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

function formatDateTime(iso?: string): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function AdminTeamTab() {
  const {
    currentAdminUser,
    adminUsers,
    auditLogs,
    refreshAdminUsers,
    createAdminUser,
    updateAdminUser,
    deleteAdminUser,
    refreshAuditLogs,
  } = usePTA();

  const isSuperAdmin = currentAdminUser?.role === 'super_admin';

  // Add user form state
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<AdminRole>('president');
  const [password, setPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [userError, setUserError] = useState<string | null>(null);
  const [userNotice, setUserNotice] = useState<string | null>(null);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editRole, setEditRole] = useState<AdminRole>('president');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Activity log filters & pagination
  const [entityFilter, setEntityFilter] = useState<'all' | AuditEntityType>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);

  useEffect(() => {
    void refreshAuditLogs();
    if (isSuperAdmin) {
      void refreshAdminUsers();
    }
  }, [isSuperAdmin, refreshAdminUsers, refreshAuditLogs]);

  const activeSuperAdminCount = useMemo(
    () => adminUsers.filter((u) => u.role === 'super_admin' && u.isActive).length,
    [adminUsers]
  );

  const memberOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const log of auditLogs) {
      if (!map.has(log.adminName)) {
        map.set(log.adminName, ADMIN_ROLE_LABELS[log.adminRole] ?? log.adminRole);
      }
    }
    return Array.from(map.entries()).map(([name, roleLabel]) => ({ name, roleLabel }));
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;
      if (memberFilter !== 'all' && log.adminName !== memberFilter) return false;
      return true;
    });
  }, [auditLogs, entityFilter, memberFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [entityFilter, memberFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const paginatedLogs = useMemo(
    () => filteredLogs.slice(pageStartIndex, pageStartIndex + pageSize),
    [filteredLogs, pageStartIndex, pageSize]
  );

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    setUserNotice(null);

    const cleanName = displayName.trim();
    const cleanUser = username.trim();
    if (!cleanName || !cleanUser || password.length < 4) {
      setUserError('Please enter display name, username, and a password (at least 4 characters).');
      return;
    }

    setIsCreating(true);
    try {
      const created = await createAdminUser({
        displayName: cleanName,
        username: cleanUser,
        role,
        password,
      });
      setDisplayName('');
      setUsername('');
      setPassword('');
      setRole('president');
      setUserNotice(
        `Created account for ${created.displayName} (@${created.username}) — ${ADMIN_ROLE_LABELS[created.role]}.`
      );
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Failed to create board admin account.');
    } finally {
      setIsCreating(false);
    }
  };

  const openEditModal = (user: AdminUser) => {
    setEditingUser(user);
    setEditDisplayName(user.displayName);
    setEditRole(user.role);
    setEditIsActive(user.isActive);
    setEditPassword('');
    setShowEditPassword(false);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    if (!editDisplayName.trim()) {
      setEditError('Display name is required.');
      return;
    }
    if (editPassword.length > 0 && editPassword.length < 4) {
      setEditError('New password must be at least 4 characters.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const updated = await updateAdminUser(editingUser.id, {
        displayName: editDisplayName.trim(),
        role: editRole,
        isActive: editIsActive,
        password: editPassword.length > 0 ? editPassword : undefined,
      });
      setUserNotice(
        `Updated ${updated.displayName} (@${updated.username})${
          editPassword ? ' and reset password' : ''
        }.`
      );
      setEditingUser(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update admin account.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleToggleActive = async (user: AdminUser) => {
    setUserError(null);
    setUserNotice(null);
    try {
      const updated = await updateAdminUser(user.id, { isActive: !user.isActive });
      setUserNotice(
        updated.isActive
          ? `Reactivated @${updated.username}.`
          : `Deactivated @${updated.username}. They can no longer sign in.`
      );
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Failed to update account status.');
    }
  };

  const handleDeleteUser = async (user: AdminUser) => {
    setUserError(null);
    setUserNotice(null);
    if (
      !window.confirm(
        `Remove board admin account "${user.displayName}" (@${user.username})? Their past activity log entries will be kept for records.`
      )
    ) {
      return;
    }
    try {
      await deleteAdminUser(user.id);
      setUserNotice(`Removed @${user.username}.`);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Failed to remove admin account.');
    }
  };

  const handleRefreshLogs = async () => {
    setIsRefreshingLogs(true);
    try {
      await refreshAuditLogs();
      if (isSuperAdmin) {
        await refreshAdminUsers();
      }
    } finally {
      setIsRefreshingLogs(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Super Admin Section: Manage Board Admin Accounts */}
      {isSuperAdmin ? (
        <section className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
          <div className="flex flex-col justify-between gap-2 border-b border-[#EFEAE0] pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-brand-700" />
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Board Admin Accounts
                </h2>
                <span className="rounded-full bg-brand-900 px-2.5 py-0.5 text-[11px] font-bold text-gold-300">
                  Super Admin Only
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Add or remove PTA board members, assign roles, reset passwords, or deactivate accounts. Only admins have logins—parents browse freely without signing in.
              </p>
            </div>
            <div className="text-xs font-semibold text-slate-500">
              {adminUsers.length} {adminUsers.length === 1 ? 'account' : 'accounts'}
            </div>
          </div>

          {userNotice && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {userNotice}
              </span>
              <button
                type="button"
                onClick={() => setUserNotice(null)}
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {userError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {userError}
            </div>
          )}

          {/* Add New Admin Form */}
          <form
            onSubmit={handleCreateUser}
            className="mt-5 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] p-4"
          >
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              <UserPlus className="h-4 w-4 text-brand-700" />
              Add New Board Admin
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Display Name *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g., Sarah Kim"
                  className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Username (ID) *
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g., skim"
                  autoComplete="off"
                  className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Board Role *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as AdminRole)}
                  className="w-full rounded-lg border border-[#D6CFC2] bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Password (4+ chars) *
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Initial password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-[#D6CFC2] bg-white py-2 pl-3 pr-9 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={isCreating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {isCreating ? 'Adding...' : 'Add Admin Account'}
              </button>
            </div>
          </form>

          {/* Existing Accounts List */}
          <div className="mt-5 divide-y divide-[#EFEAE0] overflow-hidden rounded-xl border border-[#E7E2D8]">
            {adminUsers.map((user) => {
              const isSelf = user.id === currentAdminUser?.id;
              const isLastSuper =
                user.role === 'super_admin' && user.isActive && activeSuperAdminCount <= 1;

              return (
                <div
                  key={user.id}
                  className={`flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center ${
                    user.isActive ? 'bg-white' : 'bg-slate-50/80'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{user.displayName}</span>
                      <span className="font-mono text-xs text-slate-500">@{user.username}</span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          ROLE_BADGE_STYLES[user.role]
                        }`}
                      >
                        {ADMIN_ROLE_LABELS[user.role]}
                      </span>
                      {isSelf && (
                        <span className="rounded-full bg-gold-400/25 px-2 py-0.5 text-[10px] font-bold text-brand-900">
                          You
                        </span>
                      )}
                      {!user.isActive && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                          Disabled
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Last sign-in: <span className="font-medium text-slate-700">{formatDateTime(user.lastLoginAt)}</span>
                      {' · '}Added {formatDateTime(user.createdAt)}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(user)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit / Password
                    </button>

                    <button
                      type="button"
                      disabled={isSelf || isLastSuper}
                      onClick={() => void handleToggleActive(user)}
                      title={
                        isSelf
                          ? 'Cannot deactivate your own account'
                          : isLastSuper
                          ? 'At least one active Super Admin must remain'
                          : user.isActive
                          ? 'Deactivate account'
                          : 'Reactivate account'
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {user.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5 text-amber-600" />
                          Disable
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                          Enable
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isSelf || isLastSuper}
                      onClick={() => void handleDeleteUser(user)}
                      title={
                        isSelf
                          ? 'Cannot remove your own account'
                          : isLastSuper
                          ? 'At least one active Super Admin must remain'
                          : 'Remove account'
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-4 text-xs text-slate-600 shadow-xs">
          <strong className="text-slate-800">Board Admin Accounts:</strong> Only the{' '}
          <span className="font-semibold text-brand-800">Super Admin</span> can add, edit, or remove board accounts. You can change your own password anytime using the <strong>Change Password</strong> button above.
        </div>
      )}

      {/* Activity Audit Log (Visible to all signed-in board admins) */}
      <section className="rounded-2xl border border-[#E7E2D8] bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-3 border-b border-[#EFEAE0] pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-brand-700" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Board Activity Log
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                {filteredLogs.length}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Tracks every event, category, sign-up form, finance entry, and board account change along with who made it.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              aria-label="Filter activity by board member"
              className="rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-brand-600"
            >
              <option value="all">All Board Members</option>
              {memberOptions.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} ({m.roleLabel})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleRefreshLogs()}
              disabled={isRefreshingLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshingLogs ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Entity Filter Pills */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'All Activity' },
              { id: 'event', label: 'Events' },
              { id: 'category', label: 'Categories' },
              { id: 'form', label: 'Sign-Up Forms' },
              { id: 'submission', label: 'Sign-Ups' },
              { id: 'transaction', label: 'Finances' },
              { id: 'school_year', label: 'School Years' },
              { id: 'tournament', label: 'Tournaments' },
              { id: 'admin_user', label: 'Board Admins' },
            ] as const
          ).map((pill) => {
            const active = entityFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setEntityFilter(pill.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-brand-800 text-white shadow-xs'
                    : 'bg-[#F5F1E8] text-slate-600 hover:bg-[#EAE3D5]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Pagination & Page Size Toolbar */}
        {filteredLogs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-3 text-xs">
            <span className="text-slate-500">
              Showing{' '}
              <strong className="text-slate-700">
                {pageStartIndex + 1}–{Math.min(pageStartIndex + pageSize, filteredLogs.length)}
              </strong>{' '}
              of <strong className="text-slate-700">{filteredLogs.length}</strong>{' '}
              {filteredLogs.length === 1 ? 'entry' : 'entries'}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-slate-600">
                <span className="font-medium">Show:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="Entries per page"
                  className="rounded-lg border border-[#D6CFC2] bg-white px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-brand-600"
                >
                  {LOG_PAGE_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#D6CFC2] bg-white px-2 py-1 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="px-1 font-semibold text-slate-700 tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#D6CFC2] bg-white px-2 py-1 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Next page"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Log Entries */}
        {filteredLogs.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] py-10 text-center">
            <Activity className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-2 text-sm font-semibold text-slate-600">No activity recorded yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Actions like adding events, publishing sign-up forms, or logging finances will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-3 divide-y divide-[#EFEAE0] overflow-hidden rounded-xl border border-[#E7E2D8]">
              {paginatedLogs.map((log) => {
                const entityMeta = ENTITY_LABELS[log.entityType] ?? {
                  label: log.entityType,
                  style: 'bg-slate-100 text-slate-700 border-slate-200',
                };
                return (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 bg-white px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${entityMeta.style}`}
                        >
                          {entityMeta.label}
                        </span>
                        <span className="text-sm font-medium text-slate-900">{log.summary}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>by</span>
                        <span className="font-semibold text-slate-700">{log.adminName}</span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            ROLE_BADGE_STYLES[log.adminRole] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {ADMIN_ROLE_LABELS[log.adminRole] ?? log.adminRole}
                        </span>
                      </div>
                    </div>
                    <div className="shrink-0 text-xs text-slate-500 sm:text-right">
                      {formatDateTime(log.createdAt)}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-4 text-xs">
                <span className="text-slate-500">
                  Showing{' '}
                  <strong className="text-slate-700">
                    {pageStartIndex + 1}–{Math.min(pageStartIndex + pageSize, filteredLogs.length)}
                  </strong>{' '}
                  of <strong className="text-slate-700">{filteredLogs.length}</strong> entries
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <span className="px-2 font-semibold text-slate-700 tabular-nums">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Edit Admin Account Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Edit Board Admin
                </h3>
                <p className="font-mono text-xs text-slate-500">@{editingUser.username}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Board Role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as AdminRole)}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                >
                  {ADMIN_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Reset Password (Optional)
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leave blank to keep current password"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-[#D6CFC2] bg-white py-2 pl-9 pr-9 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-[#EFEAE0] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(e) => setEditIsActive(e.target.checked)}
                  disabled={editingUser.id === currentAdminUser?.id}
                  className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600"
                />
                <span className="font-medium">Account is active (can sign in)</span>
              </label>

              {editError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl border border-[#D6CFC2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

