import { Hono } from 'hono';
import {
  ADMIN_ROLE_LABELS,
  CATEGORY_COLOR_PRESETS,
  type AdminRole,
  type AdminUser,
  type FinanceCategory,
  type FinanceSettings,
  type FinanceTransaction,
  type PTAEvent,
  type SchoolYear,
  type SignUpForm,
  type TournamentMatch,
  type TournamentTeam,
} from '../src/types';
import {
  createAdminToken,
  extractBearerToken,
  getAdminPasscode,
  hashPassword,
  verifyAdminToken,
  verifyPassword,
} from './auth';
import {
  generateServerId,
  getAllCategories,
  getAllFinanceCategories,
  getAllPaymentMethods,
  getAllSchoolYears,
  getAllTournaments,
  getRecentVenmoHandles,
  logAudit,
  mapAdminUserRow,
  mapAuditLogRow,
  mapEventRow,
  mapFinanceSettingsRow,
  mapFormRow,
  mapSchoolYearRow,
  mapSubmissionRow,
  mapTournamentRow,
  mapTransactionRow,
  recordRecentVenmoHandle,
  type AdminUserRow,
  type AuditLogRow,
  type EventRow,
  type FinanceSettingsRow,
  type SchoolYearRow,
  type SignUpFormRow,
  type SubmissionRow,
  type TournamentRow,
  type TransactionRow,
} from './db';
import type { WorkerEnv } from './types';

const VALID_ROLES = new Set<AdminRole>([
  'super_admin',
  'k5_director',
  'president',
  'ow_vp',
  'km_vp',
  'finance',
  'secretary',
]);

const app = new Hono<{
  Bindings: WorkerEnv;
  Variables: { adminUser: AdminUser };
}>();

async function resolveActiveAdmin(
  authHeader: string | undefined,
  db: D1Database,
  env: WorkerEnv
): Promise<AdminUser | null> {
  const token = extractBearerToken(authHeader);
  const payload = await verifyAdminToken(token, env);
  if (!payload) return null;

  const row = await db
    .prepare('SELECT * FROM admin_users WHERE id = ? AND is_active = 1')
    .bind(payload.userId)
    .first<AdminUserRow>();

  return row ? mapAdminUserRow(row) : null;
}

async function ensureBootstrapSuperAdmin(db: D1Database, env: WorkerEnv): Promise<void> {
  const countRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM admin_users')
    .first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) > 0) return;

  const defaultPass = getAdminPasscode(env) || 'k5pta';
  const { hash, salt } = await hashPassword(defaultPass);
  await db
    .prepare(
      `INSERT OR IGNORE INTO admin_users (id, username, display_name, role, password_hash, password_salt, is_active)
       VALUES ('adm-superadmin', 'superadmin', 'Super Admin', 'super_admin', ?, ?, 1)`
    )
    .bind(hash, salt)
    .run();
}

// Health check
app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'tcpc-k5' });
});

// ============================================================================
// Auth (Board Admin ID + Password)
// ============================================================================
app.post('/api/auth/login', async (c) => {
  const db = c.env.DB;
  await ensureBootstrapSuperAdmin(db, c.env);

  const body = await c.req
    .json<{ username?: string; password?: string }>()
    .catch(() => ({ username: '', password: '' }));

  const username = body.username?.trim();
  const password = body.password ?? '';

  if (!username || !password) {
    return c.json({ error: 'Username and password are required.' }, 400);
  }

  const row = await db
    .prepare('SELECT * FROM admin_users WHERE LOWER(username) = LOWER(?)')
    .bind(username)
    .first<AdminUserRow>();

  if (!row || !row.is_active) {
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  const ok = await verifyPassword(password, row.password_hash, row.password_salt);
  if (!ok) {
    return c.json({ error: 'Invalid username or password.' }, 401);
  }

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?')
    .bind(now, row.id)
    .run();

  const user = mapAdminUserRow({ ...row, last_login_at: now });
  const token = await createAdminToken(
    {
      userId: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    },
    c.env
  );

  if (!token) {
    return c.json({ error: 'Unable to issue admin session token.' }, 500);
  }

  return c.json({ token, user });
});

app.get('/api/auth/verify', async (c) => {
  const adminUser = await resolveActiveAdmin(
    c.req.header('Authorization'),
    c.env.DB,
    c.env
  );
  return c.json({
    authenticated: Boolean(adminUser),
    user: adminUser,
    isDevEnvironment: c.env.APP_ENV === 'development',
  });
});

// ============================================================================
// Public Bootstrap (Privacy-Safe: omits parent names, emails & custom answers)
// ============================================================================
app.get('/api/bootstrap', async (c) => {
  const db = c.env.DB;
  const adminUser = await resolveActiveAdmin(
    c.req.header('Authorization'),
    db,
    c.env
  );
  const isAdmin = Boolean(adminUser);

  const [eventsRes, categories, financeCategories, paymentMethods, formsRes, subsRes, txnsRes, settingsRow, schoolYears, recentVenmoHandles, tournaments] =
    await Promise.all([
      db.prepare('SELECT * FROM events ORDER BY date ASC, start_time ASC').all<EventRow>(),
      getAllCategories(db),
      getAllFinanceCategories(db),
      getAllPaymentMethods(db),
      db.prepare('SELECT * FROM signup_forms ORDER BY created_at ASC').all<SignUpFormRow>(),
      db.prepare('SELECT * FROM signup_submissions ORDER BY submitted_at DESC').all<SubmissionRow>(),
      db.prepare('SELECT * FROM finance_transactions ORDER BY date DESC, created_at DESC').all<TransactionRow>(),
      db.prepare('SELECT * FROM finance_settings WHERE id = 1').first<FinanceSettingsRow>(),
      getAllSchoolYears(db),
      getRecentVenmoHandles(db),
      getAllTournaments(db),
    ]);

  const currentYear = schoolYears.find((y) => y.isCurrent) ?? schoolYears[0];
  const financeSettings: FinanceSettings = currentYear
    ? {
        fiscalYear: `${currentYear.label} School Year`,
        startingBalance: currentYear.startingBalance,
        fundraisingGoal: currentYear.fundraisingGoal,
        fundraisingGoalLabel: currentYear.fundraisingGoalLabel,
        categoryBudgets: currentYear.categoryBudgets,
      }
    : mapFinanceSettingsRow(settingsRow);

  return c.json({
    events: (eventsRes.results ?? []).map(mapEventRow),
    eventCategories: categories,
    financeCategories,
    paymentMethods,
    signUpForms: (formsRes.results ?? []).map(mapFormRow),
    submissions: (subsRes.results ?? []).map((row) => mapSubmissionRow(row, isAdmin)),
    transactions: (txnsRes.results ?? []).map(mapTransactionRow),
    schoolYears,
    financeSettings,
    recentVenmoHandles,
    tournaments,
    isAdmin,
    currentAdminUser: adminUser,
    isDevEnvironment: c.env.APP_ENV === 'development',
  });
});

// ============================================================================
// Public Event Sign-Up Submission
// ============================================================================
app.post('/api/submissions', async (c) => {
  const db = c.env.DB;
  const body = await c.req
    .json<{
      formId?: string;
      eventId?: string;
      slotId?: string;
      respondentName?: string;
      respondentEmail?: string;
      responses?: Record<string, string | boolean>;
    }>()
    .catch(() => null);

  if (!body || !body.formId || !body.respondentName?.trim() || !body.respondentEmail?.trim()) {
    return c.json({ error: 'Name, email, and form ID are required.' }, 400);
  }

  const formRow = await db
    .prepare('SELECT * FROM signup_forms WHERE id = ?')
    .bind(body.formId)
    .first<SignUpFormRow>();

  if (!formRow) {
    return c.json({ error: 'Sign-up form not found.' }, 404);
  }

  const form = mapFormRow(formRow);
  if (!form.isOpen) {
    return c.json({ error: 'This sign-up form is currently closed.' }, 400);
  }
  const todayPacific = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
  }).format(new Date());
  if (form.deadline && form.deadline.trim() < todayPacific) {
    return c.json({ error: 'The sign-up deadline for this event has passed.' }, 400);
  }

  if (body.slotId) {
    const slot = form.slots.find((s) => s.id === body.slotId);
    if (!slot) {
      return c.json({ error: 'Selected slot does not exist.' }, 400);
    }
    if (typeof slot.capacity === 'number' && slot.capacity > 0) {
      const countRow = await db
        .prepare('SELECT COUNT(*) as cnt FROM signup_submissions WHERE form_id = ? AND slot_id = ?')
        .bind(form.id, slot.id)
        .first<{ cnt: number }>();

      if ((countRow?.cnt ?? 0) >= slot.capacity) {
        return c.json({ error: 'Sorry, that slot is already full. Please select another slot.' }, 409);
      }
    }
  }

  const id = generateServerId('sub');
  const submittedAt = new Date().toISOString();
  const cleanEmail = body.respondentEmail.trim();
  const cleanResponses = body.responses ?? {};

  await db
    .prepare(
      `INSERT INTO signup_submissions (id, form_id, event_id, slot_id, respondent_name, respondent_email, responses_json, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      form.id,
      form.eventId,
      body.slotId ?? null,
      body.respondentName.trim(),
      cleanEmail,
      JSON.stringify(cleanResponses),
      submittedAt
    )
    .run();

  const adminUser = await resolveActiveAdmin(
    c.req.header('Authorization'),
    db,
    c.env
  );
  const isAdmin = Boolean(adminUser);

  return c.json(
    {
      id,
      formId: form.id,
      eventId: form.eventId,
      slotId: body.slotId ?? undefined,
      respondentName: isAdmin ? body.respondentName.trim() : '',
      respondentEmail: isAdmin ? cleanEmail : '',
      responses: isAdmin ? cleanResponses : {},
      submittedAt,
    },
    201
  );
});

// ============================================================================
// Admin Auth Middleware
// ============================================================================
app.use('/api/admin/*', async (c, next) => {
  const adminUser = await resolveActiveAdmin(
    c.req.header('Authorization'),
    c.env.DB,
    c.env
  );
  if (!adminUser) {
    return c.json({ error: 'Admin authentication required.' }, 401);
  }
  c.set('adminUser', adminUser);
  await next();
});

// ============================================================================
// Admin: Self Password Change & Activity Audit Log
// ============================================================================
app.get('/api/admin/audit-logs', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 500'
  ).all<AuditLogRow>();
  return c.json((results ?? []).map(mapAuditLogRow));
});

app.put('/api/admin/me/password', async (c) => {
  const db = c.env.DB;
  const admin = c.get('adminUser');
  const body = await c.req
    .json<{ currentPassword?: string; newPassword?: string }>()
    .catch(() => ({ currentPassword: '', newPassword: '' }));

  if (!body.currentPassword || !body.newPassword || body.newPassword.length < 4) {
    return c.json(
      { error: 'Current password and a new password (at least 4 characters) are required.' },
      400
    );
  }

  const row = await db
    .prepare('SELECT * FROM admin_users WHERE id = ?')
    .bind(admin.id)
    .first<AdminUserRow>();
  if (!row) return c.json({ error: 'Account not found.' }, 404);

  const valid = await verifyPassword(body.currentPassword, row.password_hash, row.password_salt);
  if (!valid) {
    return c.json({ error: 'Current password is incorrect.' }, 400);
  }

  const { hash, salt } = await hashPassword(body.newPassword);
  await db
    .prepare('UPDATE admin_users SET password_hash = ?, password_salt = ? WHERE id = ?')
    .bind(hash, salt, admin.id)
    .run();

  await logAudit(db, admin, 'admin.password_change', 'admin_user', admin.id, `Changed own password`);
  return c.json({ ok: true });
});

// ============================================================================
// Super Admin: Manage Board Admin Users
// ============================================================================
app.get('/api/admin/users', async (c) => {
  const admin = c.get('adminUser');
  if (admin.role !== 'super_admin') {
    return c.json({ error: 'Only Super Admin can view and manage admin accounts.' }, 403);
  }

  const { results } = await c.env.DB.prepare(
    'SELECT * FROM admin_users ORDER BY created_at ASC'
  ).all<AdminUserRow>();
  return c.json((results ?? []).map(mapAdminUserRow));
});

app.post('/api/admin/users', async (c) => {
  const db = c.env.DB;
  const admin = c.get('adminUser');
  if (admin.role !== 'super_admin') {
    return c.json({ error: 'Only Super Admin can add board admin accounts.' }, 403);
  }

  const body = await c.req.json<{
    username?: string;
    displayName?: string;
    role?: AdminRole;
    password?: string;
  }>();

  const username = body.username?.trim();
  const displayName = body.displayName?.trim();
  const role = body.role;
  const password = body.password ?? '';

  if (!username || !displayName || !role || !VALID_ROLES.has(role) || password.length < 4) {
    return c.json(
      { error: 'Username, display name, valid role, and password (4+ chars) are required.' },
      400
    );
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return c.json(
      { error: 'Username can only contain letters, numbers, dots, hyphens, and underscores.' },
      400
    );
  }

  const dup = await db
    .prepare('SELECT id FROM admin_users WHERE LOWER(username) = LOWER(?)')
    .bind(username)
    .first<{ id: string }>();
  if (dup) {
    return c.json({ error: `Username "${username}" is already taken.` }, 409);
  }

  const id = generateServerId('adm');
  const { hash, salt } = await hashPassword(password);
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO admin_users (id, username, display_name, role, password_hash, password_salt, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .bind(id, username, displayName, role, hash, salt, createdAt)
    .run();

  const created = await db
    .prepare('SELECT * FROM admin_users WHERE id = ?')
    .bind(id)
    .first<AdminUserRow>();

  await logAudit(
    db,
    admin,
    'admin.create',
    'admin_user',
    id,
    `Added ${displayName} (@${username}) as ${ADMIN_ROLE_LABELS[role]}`
  );

  return c.json(mapAdminUserRow(created!), 201);
});

app.put('/api/admin/users/:id', async (c) => {
  const db = c.env.DB;
  const admin = c.get('adminUser');
  if (admin.role !== 'super_admin') {
    return c.json({ error: 'Only Super Admin can edit board admin accounts.' }, 403);
  }

  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT * FROM admin_users WHERE id = ?')
    .bind(id)
    .first<AdminUserRow>();
  if (!existing) return c.json({ error: 'Admin user not found.' }, 404);

  const updates = await c.req.json<{
    displayName?: string;
    role?: AdminRole;
    isActive?: boolean;
    password?: string;
  }>();

  const nextDisplayName = updates.displayName?.trim() || existing.display_name;
  const nextRole: AdminRole =
    updates.role && VALID_ROLES.has(updates.role)
      ? updates.role
      : (existing.role as AdminRole);
  const nextIsActive =
    typeof updates.isActive === 'boolean' ? updates.isActive : Boolean(existing.is_active);

  // Prevent removing or deactivating the last active super_admin
  if (existing.role === 'super_admin' && (!nextIsActive || nextRole !== 'super_admin')) {
    const otherSupers = await db
      .prepare("SELECT COUNT(*) as cnt FROM admin_users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
      .bind(id)
      .first<{ cnt: number }>();
    if ((otherSupers?.cnt ?? 0) === 0) {
      return c.json({ error: 'At least one active Super Admin must remain.' }, 400);
    }
  }

  let nextHash = existing.password_hash;
  let nextSalt = existing.password_salt;
  let passwordReset = false;
  if (updates.password && updates.password.length > 0) {
    if (updates.password.length < 4) {
      return c.json({ error: 'New password must be at least 4 characters.' }, 400);
    }
    const hashed = await hashPassword(updates.password);
    nextHash = hashed.hash;
    nextSalt = hashed.salt;
    passwordReset = true;
  }

  await db
    .prepare(
      `UPDATE admin_users
       SET display_name = ?, role = ?, is_active = ?, password_hash = ?, password_salt = ?
       WHERE id = ?`
    )
    .bind(nextDisplayName, nextRole, nextIsActive ? 1 : 0, nextHash, nextSalt, id)
    .run();

  const updated = await db
    .prepare('SELECT * FROM admin_users WHERE id = ?')
    .bind(id)
    .first<AdminUserRow>();

  const changes: string[] = [];
  if (nextDisplayName !== existing.display_name) changes.push(`name to ${nextDisplayName}`);
  if (nextRole !== existing.role) changes.push(`role to ${ADMIN_ROLE_LABELS[nextRole]}`);
  if (nextIsActive !== Boolean(existing.is_active)) {
    changes.push(nextIsActive ? 'reactivated' : 'deactivated');
  }
  if (passwordReset) changes.push('reset password');

  await logAudit(
    db,
    admin,
    'admin.update',
    'admin_user',
    id,
    `Updated @${existing.username}${changes.length ? ` (${changes.join(', ')})` : ''}`
  );

  return c.json(mapAdminUserRow(updated!));
});

app.delete('/api/admin/users/:id', async (c) => {
  const db = c.env.DB;
  const admin = c.get('adminUser');
  if (admin.role !== 'super_admin') {
    return c.json({ error: 'Only Super Admin can remove board admin accounts.' }, 403);
  }

  const id = c.req.param('id');
  if (id === admin.id) {
    return c.json({ error: 'You cannot delete your own currently signed-in account.' }, 400);
  }

  const existing = await db
    .prepare('SELECT * FROM admin_users WHERE id = ?')
    .bind(id)
    .first<AdminUserRow>();
  if (!existing) return c.json({ error: 'Admin user not found.' }, 404);

  if (existing.role === 'super_admin') {
    const otherSupers = await db
      .prepare("SELECT COUNT(*) as cnt FROM admin_users WHERE role = 'super_admin' AND is_active = 1 AND id != ?")
      .bind(id)
      .first<{ cnt: number }>();
    if ((otherSupers?.cnt ?? 0) === 0) {
      return c.json({ error: 'At least one active Super Admin must remain.' }, 400);
    }
  }

  await db.prepare('DELETE FROM admin_users WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    admin,
    'admin.delete',
    'admin_user',
    id,
    `Removed board admin ${existing.display_name} (@${existing.username})`
  );

  return c.json({ ok: true });
});

// ============================================================================
// Admin: Events CRUD
// ============================================================================
app.post('/api/admin/events', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Omit<PTAEvent, 'id'>>();

  if (!body.title?.trim() || !body.date || !body.location?.trim() || !body.category) {
    return c.json({ error: 'Title, date, location, and category are required.' }, 400);
  }

  const id = generateServerId('evt');
  const endDate = body.endDate && body.endDate > body.date ? body.endDate : null;
  const grades = Array.isArray(body.grades) ? body.grades : [];
  const cost = body.cost?.trim() || null;
  const recurrenceJson = body.recurrence ? JSON.stringify(body.recurrence) : null;

  await db
    .prepare(
      `INSERT INTO events (id, title, date, end_date, all_day, start_time, end_time, location, category, grades_json, description, organizer, cost, recurrence_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      body.title.trim(),
      body.date,
      endDate,
      body.allDay ? 1 : 0,
      body.startTime ?? '',
      body.endTime ?? '',
      body.location.trim(),
      body.category,
      JSON.stringify(grades),
      body.description?.trim() ?? '',
      body.organizer?.trim() || 'PTA Board',
      cost,
      recurrenceJson
    )
    .run();

  const row = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>();
  await logAudit(
    db,
    c.get('adminUser'),
    'event.create',
    'event',
    id,
    `Added event "${body.title.trim()}" (${body.date})`
  );
  return c.json(mapEventRow(row!), 201);
});

app.put('/api/admin/events/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>();
  if (!existing) return c.json({ error: 'Event not found.' }, 404);

  const updates = await c.req.json<Partial<Omit<PTAEvent, 'id'>>>();
  const merged = { ...mapEventRow(existing), ...updates };
  const endDate = merged.endDate && merged.endDate > merged.date ? merged.endDate : null;
  const cost = merged.cost?.trim() || null;
  const recurrenceJson = merged.recurrence ? JSON.stringify(merged.recurrence) : null;

  await db
    .prepare(
      `UPDATE events
       SET title = ?, date = ?, end_date = ?, all_day = ?, start_time = ?, end_time = ?, location = ?, category = ?, grades_json = ?, description = ?, organizer = ?, cost = ?, recurrence_json = ?
       WHERE id = ?`
    )
    .bind(
      merged.title.trim(),
      merged.date,
      endDate,
      merged.allDay ? 1 : 0,
      merged.startTime ?? '',
      merged.endTime ?? '',
      merged.location.trim(),
      merged.category,
      JSON.stringify(merged.grades),
      merged.description ?? '',
      merged.organizer || 'PTA Board',
      cost,
      recurrenceJson,
      id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>();
  await logAudit(
    db,
    c.get('adminUser'),
    'event.update',
    'event',
    id,
    `Updated event "${merged.title.trim()}"`
  );
  return c.json(mapEventRow(updated!));
});

app.delete('/api/admin/events/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT title FROM events WHERE id = ?')
    .bind(id)
    .first<{ title: string }>();
  await db.prepare('PRAGMA foreign_keys = ON').run();
  await db.prepare('DELETE FROM signup_submissions WHERE event_id = ?').bind(id).run();
  await db.prepare('DELETE FROM signup_forms WHERE event_id = ?').bind(id).run();
  await db.prepare('UPDATE finance_transactions SET event_id = NULL WHERE event_id = ?').bind(id).run();
  await db.prepare('DELETE FROM events WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'event.delete',
    'event',
    id,
    `Deleted event "${existing?.title ?? id}"`
  );
  return c.json({ ok: true });
});

// ============================================================================
// Admin: Event Categories
// ============================================================================
app.post('/api/admin/categories', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{ label?: string; colorPresetId?: string }>();
  const label = body.label?.trim();
  if (!label) return c.json({ error: 'Category label is required.' }, 400);

  const existing = await getAllCategories(db);
  const dup = existing.find((cat) => cat.label.toLowerCase() === label.toLowerCase());
  if (dup) return c.json(dup);

  const preset =
    CATEGORY_COLOR_PRESETS.find((p) => p.id === body.colorPresetId) ??
    CATEGORY_COLOR_PRESETS[0];

  const baseSlug =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'category';

  let id = baseSlug;
  let counter = 2;
  while (existing.some((cat) => cat.id === id)) {
    id = `${baseSlug}-${counter++}`;
  }

  await db
    .prepare(
      `INSERT INTO event_categories (id, label, bg, text, border, dot, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, label, preset.bg, preset.text, preset.border, preset.dot, existing.length + 1)
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.create',
    'category',
    id,
    `Added category "${label}"`
  );

  return c.json(
    {
      id,
      label,
      bg: preset.bg,
      text: preset.text,
      border: preset.border,
      dot: preset.dot,
    },
    201
  );
});

app.put('/api/admin/categories/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<{ label?: string; colorPresetId?: string }>();
  const label = body.label?.trim();
  if (!label) return c.json({ error: 'Category label is required.' }, 400);

  const all = await getAllCategories(db);
  const existing = all.find((cat) => cat.id === id);
  if (!existing) return c.json({ error: 'Category not found.' }, 404);

  const dup = all.find(
    (cat) => cat.id !== id && cat.label.toLowerCase() === label.toLowerCase()
  );
  if (dup) return c.json({ error: 'Another category with that name already exists.' }, 409);

  const preset = body.colorPresetId
    ? CATEGORY_COLOR_PRESETS.find((p) => p.id === body.colorPresetId)
    : undefined;

  const updated = {
    id,
    label,
    bg: preset?.bg ?? existing.bg,
    text: preset?.text ?? existing.text,
    border: preset?.border ?? existing.border,
    dot: preset?.dot ?? existing.dot,
  };

  await db
    .prepare(
      `UPDATE event_categories
       SET label = ?, bg = ?, text = ?, border = ?, dot = ?
       WHERE id = ?`
    )
    .bind(updated.label, updated.bg, updated.text, updated.border, updated.dot, id)
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.update',
    'category',
    id,
    `Updated category "${updated.label}"`
  );

  return c.json(updated);
});

app.delete('/api/admin/categories/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');

  const countRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM event_categories')
    .first<{ cnt: number }>();

  if ((countRow?.cnt ?? 0) <= 1) {
    return c.json({ error: 'At least one event category must remain.' }, 400);
  }

  const existingCat = await db
    .prepare('SELECT label FROM event_categories WHERE id = ?')
    .bind(id)
    .first<{ label: string }>();

  await db.prepare('DELETE FROM event_categories WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'category.delete',
    'category',
    id,
    `Removed category "${existingCat?.label ?? id}"`
  );
  return c.json({ ok: true });
});

// ============================================================================
// Admin: Sign-Up Forms CRUD & Submissions Roster
// ============================================================================
app.post('/api/admin/forms', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Omit<SignUpForm, 'id' | 'createdAt'> & { id?: string }>();

  if (!body.eventId || !body.title?.trim()) {
    return c.json({ error: 'Event ID and form title are required.' }, 400);
  }

  const existing = await db
    .prepare('SELECT * FROM signup_forms WHERE event_id = ?')
    .bind(body.eventId)
    .first<SignUpFormRow>();

  const cleanPayment =
    body.payment && body.payment.enabled && body.payment.venmoHandle?.trim()
      ? {
          enabled: true,
          venmoHandle: `@${body.payment.venmoHandle.trim().replace(/^@+/, '')}`,
          recipientName: body.payment.recipientName?.trim() || undefined,
          amount:
            typeof body.payment.amount === 'number' && body.payment.amount > 0
              ? Math.round(body.payment.amount * 100) / 100
              : undefined,
          amountNote: body.payment.amountNote?.trim() || undefined,
          memo: body.payment.memo?.trim() || undefined,
          memoFieldId: body.payment.memoFieldId?.trim() || undefined,
          last4Digits: body.payment.last4Digits?.trim() || undefined,
          customQrDataUrl:
            body.payment.customQrDataUrl && body.payment.customQrDataUrl.startsWith('data:image/')
              ? body.payment.customQrDataUrl
              : undefined,
        }
      : null;

  const paymentJson = cleanPayment ? JSON.stringify(cleanPayment) : null;

  if (cleanPayment) {
    await recordRecentVenmoHandle(
      db,
      cleanPayment.venmoHandle,
      cleanPayment.recipientName,
      cleanPayment.last4Digits
    );
  }

  if (existing) {
    await db
      .prepare(
        `UPDATE signup_forms
         SET title = ?, description = ?, is_open = ?, deadline = ?, slots_json = ?, fields_json = ?, payment_json = ?
         WHERE id = ?`
      )
      .bind(
        body.title.trim(),
        body.description ?? '',
        body.isOpen ? 1 : 0,
        body.deadline || null,
        JSON.stringify(body.slots ?? []),
        JSON.stringify(body.fields ?? []),
        paymentJson,
        existing.id
      )
      .run();

    const updated = await db
      .prepare('SELECT * FROM signup_forms WHERE id = ?')
      .bind(existing.id)
      .first<SignUpFormRow>();
    await logAudit(
      db,
      c.get('adminUser'),
      'form.update',
      'form',
      existing.id,
      `Updated sign-up form "${body.title.trim()}"`
    );
    return c.json(mapFormRow(updated!));
  }

  const id = generateServerId('form');
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO signup_forms (id, event_id, title, description, is_open, deadline, slots_json, fields_json, payment_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      body.eventId,
      body.title.trim(),
      body.description ?? '',
      body.isOpen ? 1 : 0,
      body.deadline || null,
      JSON.stringify(body.slots ?? []),
      JSON.stringify(body.fields ?? []),
      paymentJson,
      createdAt
    )
    .run();

  const created = await db
    .prepare('SELECT * FROM signup_forms WHERE id = ?')
    .bind(id)
    .first<SignUpFormRow>();
  await logAudit(
    db,
    c.get('adminUser'),
    'form.create',
    'form',
    id,
    `Created sign-up form "${body.title.trim()}"`
  );
  return c.json(mapFormRow(created!), 201);
});

app.delete('/api/admin/forms/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existingForm = await db
    .prepare('SELECT title FROM signup_forms WHERE id = ?')
    .bind(id)
    .first<{ title: string }>();
  await db.prepare('DELETE FROM signup_submissions WHERE form_id = ?').bind(id).run();
  await db.prepare('DELETE FROM signup_forms WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'form.delete',
    'form',
    id,
    `Deleted sign-up form "${existingForm?.title ?? id}"`
  );
  return c.json({ ok: true });
});

app.get('/api/admin/submissions', async (c) => {
  const db = c.env.DB;
  const { results } = await db
    .prepare('SELECT * FROM signup_submissions ORDER BY submitted_at DESC')
    .all<SubmissionRow>();
  return c.json((results ?? []).map((r) => mapSubmissionRow(r, true)));
});

app.put('/api/admin/submissions/:id/paid', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT * FROM signup_submissions WHERE id = ?')
    .bind(id)
    .first<SubmissionRow>();
  if (!existing) return c.json({ error: 'Sign-up submission not found.' }, 404);

  const body = await c.req.json<{ isPaid?: boolean }>().catch(() => ({ isPaid: undefined }));
  const nextPaid = typeof body.isPaid === 'boolean' ? body.isPaid : !Boolean(existing.is_paid);
  const paidAt = nextPaid ? new Date().toISOString() : null;

  await db
    .prepare('UPDATE signup_submissions SET is_paid = ?, paid_at = ? WHERE id = ?')
    .bind(nextPaid ? 1 : 0, paidAt, id)
    .run();

  const updated = await db
    .prepare('SELECT * FROM signup_submissions WHERE id = ?')
    .bind(id)
    .first<SubmissionRow>();

  await logAudit(
    db,
    c.get('adminUser'),
    'submission.payment',
    'submission',
    id,
    `Marked ${existing.respondent_name} as ${nextPaid ? 'Paid' : 'Unpaid'}`
  );

  return c.json(mapSubmissionRow(updated!, true));
});

app.delete('/api/admin/submissions/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existingSub = await db
    .prepare('SELECT respondent_name FROM signup_submissions WHERE id = ?')
    .bind(id)
    .first<{ respondent_name: string }>();
  await db.prepare('DELETE FROM signup_submissions WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'submission.delete',
    'submission',
    id,
    `Removed sign-up from ${existingSub?.respondent_name ?? 'participant'}`
  );
  return c.json({ ok: true });
});

// ============================================================================
// Admin: Finance Categories CRUD
// ============================================================================
app.post('/api/admin/finance-categories', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{ name?: string }>().catch(() => ({ name: '' }));
  const name = body.name?.trim();
  if (!name) return c.json({ error: 'Category name is required.' }, 400);

  const existing = await getAllFinanceCategories(db);
  const dup = existing.find((cat) => cat.name.toLowerCase() === name.toLowerCase());
  if (dup) return c.json(dup);

  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'finance-category';
  let id = baseSlug;
  let counter = 2;
  while (existing.some((cat) => cat.id === id)) {
    id = `${baseSlug}-${counter++}`;
  }

  await db
    .prepare('INSERT INTO finance_categories (id, name, sort_order) VALUES (?, ?, ?)')
    .bind(id, name, existing.length + 1)
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.create',
    'category',
    id,
    `Added finance category "${name}"`
  );

  return c.json({ id, name }, 201);
});

app.put('/api/admin/finance-categories/reorder', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{ orderedIds?: string[] }>().catch(() => ({ orderedIds: [] }));
  const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds : [];
  if (orderedIds.length === 0) {
    return c.json({ error: 'orderedIds array is required.' }, 400);
  }

  const statements = orderedIds.map((id, idx) =>
    db.prepare('UPDATE finance_categories SET sort_order = ? WHERE id = ?').bind(idx + 1, id)
  );
  await db.batch(statements);

  await logAudit(
    db,
    c.get('adminUser'),
    'category.reorder',
    'category',
    null,
    'Reordered finance categories'
  );

  return c.json(await getAllFinanceCategories(db));
});

app.put('/api/admin/finance-categories/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<{ name?: string }>().catch(() => ({ name: '' }));
  const nextName = body.name?.trim();
  if (!nextName) return c.json({ error: 'Category name is required.' }, 400);

  const all = await getAllFinanceCategories(db);
  const existing = all.find((cat) => cat.id === id);
  if (!existing) return c.json({ error: 'Finance category not found.' }, 404);

  const dup = all.find(
    (cat) => cat.id !== id && cat.name.toLowerCase() === nextName.toLowerCase()
  );
  if (dup) {
    return c.json({ error: 'Another finance category with that name already exists.' }, 409);
  }

  await db
    .prepare('UPDATE finance_categories SET name = ? WHERE id = ?')
    .bind(nextName, id)
    .run();

  // Keep existing transactions and school-year budgets synced with the renamed category
  if (existing.name !== nextName) {
    await db
      .prepare('UPDATE finance_transactions SET category = ? WHERE category = ?')
      .bind(nextName, existing.name)
      .run();

    const years = await getAllSchoolYears(db);
    for (const yr of years) {
      if (existing.name in yr.categoryBudgets) {
        const nextBudgets: Partial<Record<FinanceCategory, number>> = {
          ...yr.categoryBudgets,
        };
        const val = nextBudgets[existing.name];
        delete nextBudgets[existing.name];
        nextBudgets[nextName] = val;
        await db
          .prepare('UPDATE school_years SET category_budgets_json = ? WHERE id = ?')
          .bind(JSON.stringify(nextBudgets), yr.id)
          .run();
      }
    }
  }

  await logAudit(
    db,
    c.get('adminUser'),
    'category.update',
    'category',
    id,
    `Renamed finance category "${existing.name}" to "${nextName}"`
  );

  return c.json({ id, name: nextName, previousName: existing.name });
});

app.delete('/api/admin/finance-categories/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');

  const countRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM finance_categories')
    .first<{ cnt: number }>();

  if ((countRow?.cnt ?? 0) <= 1) {
    return c.json({ error: 'At least one finance category must remain.' }, 400);
  }

  const existing = await db
    .prepare('SELECT name FROM finance_categories WHERE id = ?')
    .bind(id)
    .first<{ name: string }>();

  await db.prepare('DELETE FROM finance_categories WHERE id = ?').bind(id).run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.delete',
    'category',
    id,
    `Removed finance category "${existing?.name ?? id}"`
  );

  return c.json({ ok: true });
});

// ============================================================================
// Admin: Payment Methods CRUD
// ============================================================================
app.post('/api/admin/payment-methods', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{ name?: string }>().catch(() => ({ name: '' }));
  const name = body.name?.trim();
  if (!name) return c.json({ error: 'Payment method name is required.' }, 400);

  const existing = await getAllPaymentMethods(db);
  const dup = existing.find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (dup) return c.json(dup);

  const baseSlug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'payment-method';
  let id = baseSlug;
  let counter = 2;
  while (existing.some((m) => m.id === id)) {
    id = `${baseSlug}-${counter++}`;
  }

  await db
    .prepare('INSERT INTO payment_methods (id, name, sort_order) VALUES (?, ?, ?)')
    .bind(id, name, existing.length + 1)
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.create',
    'category',
    id,
    `Added payment method "${name}"`
  );

  return c.json({ id, name }, 201);
});

app.put('/api/admin/payment-methods/reorder', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{ orderedIds?: string[] }>().catch(() => ({ orderedIds: [] }));
  const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds : [];
  if (orderedIds.length === 0) {
    return c.json({ error: 'orderedIds array is required.' }, 400);
  }

  const statements = orderedIds.map((id, idx) =>
    db.prepare('UPDATE payment_methods SET sort_order = ? WHERE id = ?').bind(idx + 1, id)
  );
  await db.batch(statements);

  await logAudit(
    db,
    c.get('adminUser'),
    'category.reorder',
    'category',
    null,
    'Reordered payment methods'
  );

  return c.json(await getAllPaymentMethods(db));
});

app.put('/api/admin/payment-methods/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<{ name?: string }>().catch(() => ({ name: '' }));
  const nextName = body.name?.trim();
  if (!nextName) return c.json({ error: 'Payment method name is required.' }, 400);

  const all = await getAllPaymentMethods(db);
  const existing = all.find((m) => m.id === id);
  if (!existing) return c.json({ error: 'Payment method not found.' }, 404);

  const dup = all.find(
    (m) => m.id !== id && m.name.toLowerCase() === nextName.toLowerCase()
  );
  if (dup) {
    return c.json({ error: 'Another payment method with that name already exists.' }, 409);
  }

  await db
    .prepare('UPDATE payment_methods SET name = ? WHERE id = ?')
    .bind(nextName, id)
    .run();

  if (existing.name !== nextName) {
    await db
      .prepare('UPDATE finance_transactions SET payment_method = ? WHERE payment_method = ?')
      .bind(nextName, existing.name)
      .run();
  }

  await logAudit(
    db,
    c.get('adminUser'),
    'category.update',
    'category',
    id,
    `Renamed payment method "${existing.name}" to "${nextName}"`
  );

  return c.json({ id, name: nextName, previousName: existing.name });
});

app.delete('/api/admin/payment-methods/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');

  const countRow = await db
    .prepare('SELECT COUNT(*) as cnt FROM payment_methods')
    .first<{ cnt: number }>();

  if ((countRow?.cnt ?? 0) <= 1) {
    return c.json({ error: 'At least one payment method must remain.' }, 400);
  }

  const existing = await db
    .prepare('SELECT name FROM payment_methods WHERE id = ?')
    .bind(id)
    .first<{ name: string }>();

  await db.prepare('DELETE FROM payment_methods WHERE id = ?').bind(id).run();

  await logAudit(
    db,
    c.get('adminUser'),
    'category.delete',
    'category',
    id,
    `Removed payment method "${existing?.name ?? id}"`
  );

  return c.json({ ok: true });
});

// ============================================================================
// Admin: Finance CRUD & Settings
// ============================================================================
app.post('/api/admin/transactions', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Omit<FinanceTransaction, 'id'>>();

  if (!body.description?.trim() || !body.date || typeof body.amount !== 'number' || body.amount <= 0) {
    return c.json({ error: 'Date, description, and positive amount are required.' }, 400);
  }

  const id = generateServerId('txn');
  const schoolYears = await getAllSchoolYears(db);
  const defaultYearId =
    schoolYears.find((y) => y.isCurrent)?.id ?? schoolYears[0]?.id ?? '2026-2027';
  const schoolYearId = body.schoolYearId || defaultYearId;

  await db
    .prepare(
      `INSERT INTO finance_transactions (id, school_year_id, date, description, type, category, amount, event_id, payment_method, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      schoolYearId,
      body.date,
      body.description.trim(),
      body.type,
      body.category,
      Math.round(body.amount * 100) / 100,
      body.eventId || null,
      body.paymentMethod,
      body.status,
      body.notes?.trim() || null
    )
    .run();

  const created = await db
    .prepare('SELECT * FROM finance_transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRow>();
  const roundedAmt = (Math.round(body.amount * 100) / 100).toFixed(2);
  await logAudit(
    db,
    c.get('adminUser'),
    'transaction.create',
    'transaction',
    id,
    `Recorded ${body.type} $${roundedAmt} — ${body.description.trim()}`
  );
  return c.json(mapTransactionRow(created!), 201);
});

app.put('/api/admin/transactions/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT * FROM finance_transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRow>();
  if (!existing) return c.json({ error: 'Transaction not found.' }, 404);

  const updates = await c.req.json<Partial<Omit<FinanceTransaction, 'id'>>>();
  const merged = { ...mapTransactionRow(existing), ...updates };

  await db
    .prepare(
      `UPDATE finance_transactions
       SET school_year_id = ?, date = ?, description = ?, type = ?, category = ?, amount = ?, event_id = ?, payment_method = ?, status = ?, notes = ?
       WHERE id = ?`
    )
    .bind(
      merged.schoolYearId || '2026-2027',
      merged.date,
      merged.description.trim(),
      merged.type,
      merged.category,
      Math.round(Number(merged.amount) * 100) / 100,
      merged.eventId || null,
      merged.paymentMethod,
      merged.status,
      merged.notes?.trim() || null,
      id
    )
    .run();

  const updated = await db
    .prepare('SELECT * FROM finance_transactions WHERE id = ?')
    .bind(id)
    .first<TransactionRow>();
  const roundedAmt = (Math.round(Number(merged.amount) * 100) / 100).toFixed(2);
  await logAudit(
    db,
    c.get('adminUser'),
    'transaction.update',
    'transaction',
    id,
    `Updated transaction "${merged.description.trim()}" ($${roundedAmt})`
  );
  return c.json(mapTransactionRow(updated!));
});

app.delete('/api/admin/transactions/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existingTxn = await db
    .prepare('SELECT description, amount FROM finance_transactions WHERE id = ?')
    .bind(id)
    .first<{ description: string; amount: number }>();
  await db.prepare('DELETE FROM finance_transactions WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'transaction.delete',
    'transaction',
    id,
    `Deleted transaction "${existingTxn?.description ?? id}"`
  );
  return c.json({ ok: true });
});

app.put('/api/admin/finance-settings', async (c) => {
  const db = c.env.DB;
  const existingRow = await db
    .prepare('SELECT * FROM finance_settings WHERE id = 1')
    .first<FinanceSettingsRow>();
  const current = mapFinanceSettingsRow(existingRow);
  const updates = await c.req.json<Partial<FinanceSettings>>();

  const merged: FinanceSettings = {
    ...current,
    ...updates,
    categoryBudgets: updates.categoryBudgets
      ? { ...current.categoryBudgets, ...updates.categoryBudgets }
      : current.categoryBudgets,
  };

  await db
    .prepare(
      `INSERT INTO finance_settings (id, fiscal_year, starting_balance, fundraising_goal, fundraising_goal_label, category_budgets_json)
       VALUES (1, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         fiscal_year = excluded.fiscal_year,
         starting_balance = excluded.starting_balance,
         fundraising_goal = excluded.fundraising_goal,
         fundraising_goal_label = excluded.fundraising_goal_label,
         category_budgets_json = excluded.category_budgets_json`
    )
    .bind(
      merged.fiscalYear,
      merged.startingBalance,
      merged.fundraisingGoal,
      merged.fundraisingGoalLabel,
      JSON.stringify(merged.categoryBudgets)
    )
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'school_year.update',
    'school_year',
    merged.fiscalYear,
    `Updated finance settings for ${merged.fiscalYear}`
  );

  return c.json(merged);
});

// ============================================================================
// Admin: School Years & Year-End Rollover
// ============================================================================
app.put('/api/admin/school-years/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT * FROM school_years WHERE id = ?')
    .bind(id)
    .first<SchoolYearRow>();

  if (!existing) return c.json({ error: 'School year not found.' }, 404);

  const current = mapSchoolYearRow(existing);
  const updates = await c.req.json<Partial<Omit<SchoolYear, 'id'>>>();

  const merged: SchoolYear = {
    ...current,
    ...updates,
    categoryBudgets: updates.categoryBudgets
      ? { ...current.categoryBudgets, ...updates.categoryBudgets }
      : current.categoryBudgets,
  };

  await db
    .prepare(
      `UPDATE school_years
       SET label = ?, start_date = ?, end_date = ?, starting_balance = ?, fundraising_goal = ?, fundraising_goal_label = ?, category_budgets_json = ?
       WHERE id = ?`
    )
    .bind(
      merged.label.trim(),
      merged.startDate,
      merged.endDate,
      Math.round(Number(merged.startingBalance) * 100) / 100,
      Math.round(Number(merged.fundraisingGoal) * 100) / 100,
      merged.fundraisingGoalLabel.trim(),
      JSON.stringify(merged.categoryBudgets),
      id
    )
    .run();

  const updated = await db
    .prepare('SELECT * FROM school_years WHERE id = ?')
    .bind(id)
    .first<SchoolYearRow>();
  await logAudit(
    db,
    c.get('adminUser'),
    'school_year.update',
    'school_year',
    id,
    `Updated ${merged.label.trim()} budgets & goal`
  );
  return c.json(mapSchoolYearRow(updated!));
});

app.put('/api/admin/school-years/:id/activate', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT id, label FROM school_years WHERE id = ?')
    .bind(id)
    .first<{ id: string; label: string }>();

  if (!existing) return c.json({ error: 'School year not found.' }, 404);

  await db.batch([
    db.prepare('UPDATE school_years SET is_current = 0'),
    db.prepare('UPDATE school_years SET is_current = 1 WHERE id = ?').bind(id),
  ]);

  await logAudit(
    db,
    c.get('adminUser'),
    'school_year.activate',
    'school_year',
    id,
    `Set ${existing.label} as active school year`
  );

  const schoolYears = await getAllSchoolYears(db);
  return c.json(schoolYears);
});

app.post('/api/admin/school-years/rollover', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{
    sourceSchoolYearId?: string;
    newYearId?: string;
    label?: string;
    startDate?: string;
    endDate?: string;
    startingBalance?: number;
    fundraisingGoal?: number;
    fundraisingGoalLabel?: string;
    copyBudgets?: boolean;
    categoryBudgets?: Partial<Record<FinanceCategory, number>>;
    setAsCurrent?: boolean;
  }>();

  const newYearId = body.newYearId?.trim();
  const label = body.label?.trim();
  if (!newYearId || !label || !body.startDate || !body.endDate) {
    return c.json(
      { error: 'New school year ID, label, start date, and end date are required.' },
      400
    );
  }

  const dup = await db
    .prepare('SELECT id FROM school_years WHERE id = ?')
    .bind(newYearId)
    .first<{ id: string }>();
  if (dup) {
    return c.json({ error: `School year "${label}" already exists.` }, 409);
  }

  let sourceRow: SchoolYearRow | null = null;
  if (body.sourceSchoolYearId) {
    sourceRow = await db
      .prepare('SELECT * FROM school_years WHERE id = ?')
      .bind(body.sourceSchoolYearId)
      .first<SchoolYearRow>();
  }

  let carryOver = typeof body.startingBalance === 'number' ? body.startingBalance : 0;
  if (typeof body.startingBalance !== 'number' && sourceRow) {
    const totals = await db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expense
         FROM finance_transactions
         WHERE school_year_id = ?`
      )
      .bind(sourceRow.id)
      .first<{ total_income: number; total_expense: number }>();
    carryOver =
      Number(sourceRow.starting_balance) +
      Number(totals?.total_income ?? 0) -
      Number(totals?.total_expense ?? 0);
  }

  const sourceYear = sourceRow ? mapSchoolYearRow(sourceRow) : null;
  const budgets = body.categoryBudgets
    ? body.categoryBudgets
    : body.copyBudgets !== false && sourceYear
    ? sourceYear.categoryBudgets
    : {};

  const shouldActivate = body.setAsCurrent !== false;
  const statements = [];
  if (shouldActivate) {
    statements.push(db.prepare('UPDATE school_years SET is_current = 0'));
  }
  statements.push(
    db
      .prepare(
        `INSERT INTO school_years (
          id, label, start_date, end_date, is_current,
          starting_balance, fundraising_goal, fundraising_goal_label, category_budgets_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        newYearId,
        label,
        body.startDate,
        body.endDate,
        shouldActivate ? 1 : 0,
        Math.round(carryOver * 100) / 100,
        Math.round(Number(body.fundraisingGoal ?? sourceYear?.fundraisingGoal ?? 20000) * 100) / 100,
        body.fundraisingGoalLabel?.trim() ||
          sourceYear?.fundraisingGoalLabel ||
          'Annual Fundraising Goal',
        JSON.stringify(budgets)
      )
  );

  await db.batch(statements);
  await logAudit(
    db,
    c.get('adminUser'),
    'school_year.rollover',
    'school_year',
    newYearId,
    `Rolled over to ${label} (starting balance $${(Math.round(carryOver * 100) / 100).toFixed(2)})`
  );
  const schoolYears = await getAllSchoolYears(db);
  return c.json(schoolYears, 201);
});

// ============================================================================
// Public & Admin: Tournaments (Interactive Brackets)
// ============================================================================
app.get('/api/tournaments', async (c) => {
  const tournaments = await getAllTournaments(c.env.DB);
  return c.json(tournaments);
});

app.post('/api/admin/tournaments', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<{
    title?: string;
    eventId?: string;
    teamsPerMatch?: number;
    advancersPerMatch?: number;
    teams?: TournamentTeam[];
    matches?: TournamentMatch[];
  }>();

  const title = body.title?.trim();
  if (!title) {
    return c.json({ error: 'Tournament title is required.' }, 400);
  }

  const id = generateServerId('trn');
  const now = new Date().toISOString();
  const teams = Array.isArray(body.teams) ? body.teams : [];
  const matches = Array.isArray(body.matches) ? body.matches : [];
  const eventId = body.eventId?.trim() || null;
  const teamsPerMatch =
    typeof body.teamsPerMatch === 'number' &&
    body.teamsPerMatch >= 2 &&
    body.teamsPerMatch <= 8
      ? Math.floor(body.teamsPerMatch)
      : 2;
  const advancersPerMatch =
    typeof body.advancersPerMatch === 'number' &&
    body.advancersPerMatch >= 1 &&
    body.advancersPerMatch < teamsPerMatch
      ? body.advancersPerMatch
      : 1;

  await db
    .prepare(
      `INSERT INTO tournaments (id, title, event_id, teams_per_match, advancers_per_match, teams_json, matches_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      title,
      eventId,
      teamsPerMatch,
      advancersPerMatch,
      JSON.stringify(teams),
      JSON.stringify(matches),
      now,
      now
    )
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'tournament.create',
    'tournament',
    id,
    `Created tournament "${title}" (${teams.length} teams, ${teamsPerMatch} per game)`
  );

  const created = await db
    .prepare('SELECT * FROM tournaments WHERE id = ?')
    .bind(id)
    .first<TournamentRow>();

  return c.json(mapTournamentRow(created!), 201);
});

app.put('/api/admin/tournaments/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existingRow = await db
    .prepare('SELECT * FROM tournaments WHERE id = ?')
    .bind(id)
    .first<TournamentRow>();

  if (!existingRow) {
    return c.json({ error: 'Tournament not found.' }, 404);
  }

  const existing = mapTournamentRow(existingRow);
  const body = await c.req.json<{
    title?: string;
    eventId?: string | null;
    teamsPerMatch?: number;
    advancersPerMatch?: number;
    teams?: TournamentTeam[];
    matches?: TournamentMatch[];
  }>();

  const nextTitle = body.title !== undefined ? body.title.trim() : existing.title;
  if (!nextTitle) {
    return c.json({ error: 'Tournament title cannot be empty.' }, 400);
  }

  const nextEventId =
    body.eventId !== undefined ? (body.eventId?.trim() || null) : existing.eventId ?? null;
  const nextTeamsPerMatch =
    body.teamsPerMatch !== undefined &&
    body.teamsPerMatch >= 2 &&
    body.teamsPerMatch <= 8
      ? Math.floor(body.teamsPerMatch)
      : existing.teamsPerMatch ?? 2;
  const rawAdvancers =
    body.advancersPerMatch !== undefined
      ? body.advancersPerMatch
      : existing.advancersPerMatch ?? 1;
  const nextAdvancersPerMatch =
    rawAdvancers >= 1 && rawAdvancers < nextTeamsPerMatch ? rawAdvancers : 1;
  const nextTeams = Array.isArray(body.teams) ? body.teams : existing.teams;
  const nextMatches = Array.isArray(body.matches) ? body.matches : existing.matches;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE tournaments
       SET title = ?, event_id = ?, teams_per_match = ?, advancers_per_match = ?, teams_json = ?, matches_json = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      nextTitle,
      nextEventId,
      nextTeamsPerMatch,
      nextAdvancersPerMatch,
      JSON.stringify(nextTeams),
      JSON.stringify(nextMatches),
      now,
      id
    )
    .run();

  await logAudit(
    db,
    c.get('adminUser'),
    'tournament.update',
    'tournament',
    id,
    `Updated tournament "${nextTitle}"`
  );

  const updated = await db
    .prepare('SELECT * FROM tournaments WHERE id = ?')
    .bind(id)
    .first<TournamentRow>();

  return c.json(mapTournamentRow(updated!));
});

app.delete('/api/admin/tournaments/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existingRow = await db
    .prepare('SELECT * FROM tournaments WHERE id = ?')
    .bind(id)
    .first<TournamentRow>();

  if (!existingRow) {
    return c.json({ error: 'Tournament not found.' }, 404);
  }

  await db.prepare('DELETE FROM tournaments WHERE id = ?').bind(id).run();
  await logAudit(
    db,
    c.get('adminUser'),
    'tournament.delete',
    'tournament',
    id,
    `Deleted tournament "${existingRow.title}"`
  );
  return c.json({ ok: true });
});

// Unknown API routes return JSON 404
app.all('/api/*', (c) => {
  return c.json({ error: 'API endpoint not found.' }, 404);
});

export default app;

