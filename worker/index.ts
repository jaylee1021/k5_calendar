import { Hono } from 'hono';
import {
  CATEGORY_COLOR_PRESETS,
  type FinanceCategory,
  type FinanceSettings,
  type FinanceTransaction,
  type PTAEvent,
  type SchoolYear,
  type SignUpForm,
} from '../src/types';
import {
  createAdminToken,
  extractBearerToken,
  getAdminPasscode,
  verifyAdminToken,
} from './auth';
import {
  generateServerId,
  getAllCategories,
  getAllSchoolYears,
  mapEventRow,
  mapFinanceSettingsRow,
  mapFormRow,
  mapSchoolYearRow,
  mapSubmissionRow,
  mapTransactionRow,
  type EventRow,
  type FinanceSettingsRow,
  type SchoolYearRow,
  type SignUpFormRow,
  type SubmissionRow,
  type TransactionRow,
} from './db';
import type { WorkerEnv } from './types';

const app = new Hono<{ Bindings: WorkerEnv }>();

// Health check
app.get('/api/health', (c) => {
  return c.json({ ok: true, service: 'tcpc-k5' });
});

// ============================================================================
// Auth
// ============================================================================
app.post('/api/auth/login', async (c) => {
  const body = await c.req.json<{ passcode?: string }>().catch(() => ({ passcode: '' }));
  const expected = getAdminPasscode(c.env);

  if (!expected) {
    return c.json(
      { error: 'Admin passcode is not configured on the server. Set ADMIN_PASSCODE via Wrangler secrets.' },
      500
    );
  }

  if (!body.passcode || body.passcode.trim() !== expected) {
    return c.json({ error: 'Invalid admin passcode.' }, 401);
  }

  const token = await createAdminToken(c.env);
  if (!token) {
    return c.json({ error: 'Unable to issue admin session token.' }, 500);
  }

  return c.json({ token });
});

app.get('/api/auth/verify', async (c) => {
  const token = extractBearerToken(c.req.header('Authorization'));
  const valid = await verifyAdminToken(token, c.env);
  return c.json({
    authenticated: valid,
    isDevEnvironment: c.env.APP_ENV === 'development',
  });
});

// ============================================================================
// Public Bootstrap (Privacy-Safe: omits parent emails & custom answers)
// ============================================================================
app.get('/api/bootstrap', async (c) => {
  const db = c.env.DB;
  const token = extractBearerToken(c.req.header('Authorization'));
  const isAdmin = await verifyAdminToken(token, c.env);

  const [eventsRes, categories, formsRes, subsRes, txnsRes, settingsRow, schoolYears] =
    await Promise.all([
      db.prepare('SELECT * FROM events ORDER BY date ASC, start_time ASC').all<EventRow>(),
      getAllCategories(db),
      db.prepare('SELECT * FROM signup_forms ORDER BY created_at ASC').all<SignUpFormRow>(),
      db.prepare('SELECT * FROM signup_submissions ORDER BY submitted_at DESC').all<SubmissionRow>(),
      db.prepare('SELECT * FROM finance_transactions ORDER BY date DESC, created_at DESC').all<TransactionRow>(),
      db.prepare('SELECT * FROM finance_settings WHERE id = 1').first<FinanceSettingsRow>(),
      getAllSchoolYears(db),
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
    signUpForms: (formsRes.results ?? []).map(mapFormRow),
    submissions: (subsRes.results ?? []).map((row) => mapSubmissionRow(row, isAdmin)),
    transactions: (txnsRes.results ?? []).map(mapTransactionRow),
    schoolYears,
    financeSettings,
    isAdmin,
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

  if (form.slots.length > 0) {
    if (!body.slotId) {
      return c.json({ error: 'Please choose a volunteer slot or RSVP option.' }, 400);
    }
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

  const token = extractBearerToken(c.req.header('Authorization'));
  const isAdmin = await verifyAdminToken(token, c.env);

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
  const token = extractBearerToken(c.req.header('Authorization'));
  const valid = await verifyAdminToken(token, c.env);
  if (!valid) {
    return c.json({ error: 'Admin authentication required.' }, 401);
  }
  await next();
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
  const grades = body.grades?.length ? body.grades : ['K', '1st', '2nd', '3rd', '4th', '5th'];
  const recurrenceJson = body.recurrence ? JSON.stringify(body.recurrence) : null;

  await db
    .prepare(
      `INSERT INTO events (id, title, date, end_date, all_day, start_time, end_time, location, category, grades_json, description, organizer, recurrence_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      recurrenceJson
    )
    .run();

  const row = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>();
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
  const recurrenceJson = merged.recurrence ? JSON.stringify(merged.recurrence) : null;

  await db
    .prepare(
      `UPDATE events
       SET title = ?, date = ?, end_date = ?, all_day = ?, start_time = ?, end_time = ?, location = ?, category = ?, grades_json = ?, description = ?, organizer = ?, recurrence_json = ?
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
      recurrenceJson,
      id
    )
    .run();

  const updated = await db.prepare('SELECT * FROM events WHERE id = ?').bind(id).first<EventRow>();
  return c.json(mapEventRow(updated!));
});

app.delete('/api/admin/events/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  await db.prepare('PRAGMA foreign_keys = ON').run();
  await db.prepare('DELETE FROM signup_submissions WHERE event_id = ?').bind(id).run();
  await db.prepare('DELETE FROM signup_forms WHERE event_id = ?').bind(id).run();
  await db.prepare('UPDATE finance_transactions SET event_id = NULL WHERE event_id = ?').bind(id).run();
  await db.prepare('DELETE FROM events WHERE id = ?').bind(id).run();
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

  await db.prepare('DELETE FROM event_categories WHERE id = ?').bind(id).run();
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

  if (existing) {
    await db
      .prepare(
        `UPDATE signup_forms
         SET title = ?, description = ?, is_open = ?, deadline = ?, slots_json = ?, fields_json = ?
         WHERE id = ?`
      )
      .bind(
        body.title.trim(),
        body.description ?? '',
        body.isOpen ? 1 : 0,
        body.deadline || null,
        JSON.stringify(body.slots ?? []),
        JSON.stringify(body.fields ?? []),
        existing.id
      )
      .run();

    const updated = await db
      .prepare('SELECT * FROM signup_forms WHERE id = ?')
      .bind(existing.id)
      .first<SignUpFormRow>();
    return c.json(mapFormRow(updated!));
  }

  const id = generateServerId('form');
  const createdAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO signup_forms (id, event_id, title, description, is_open, deadline, slots_json, fields_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
      createdAt
    )
    .run();

  const created = await db
    .prepare('SELECT * FROM signup_forms WHERE id = ?')
    .bind(id)
    .first<SignUpFormRow>();
  return c.json(mapFormRow(created!), 201);
});

app.delete('/api/admin/forms/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  await db.prepare('DELETE FROM signup_submissions WHERE form_id = ?').bind(id).run();
  await db.prepare('DELETE FROM signup_forms WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

app.get('/api/admin/submissions', async (c) => {
  const db = c.env.DB;
  const { results } = await db
    .prepare('SELECT * FROM signup_submissions ORDER BY submitted_at DESC')
    .all<SubmissionRow>();
  return c.json((results ?? []).map((r) => mapSubmissionRow(r, true)));
});

app.delete('/api/admin/submissions/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  await db.prepare('DELETE FROM signup_submissions WHERE id = ?').bind(id).run();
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
  return c.json(mapTransactionRow(updated!));
});

app.delete('/api/admin/transactions/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  await db.prepare('DELETE FROM finance_transactions WHERE id = ?').bind(id).run();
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
  return c.json(mapSchoolYearRow(updated!));
});

app.put('/api/admin/school-years/:id/activate', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT id FROM school_years WHERE id = ?')
    .bind(id)
    .first<{ id: string }>();

  if (!existing) return c.json({ error: 'School year not found.' }, 404);

  await db.batch([
    db.prepare('UPDATE school_years SET is_current = 0'),
    db.prepare('UPDATE school_years SET is_current = 1 WHERE id = ?').bind(id),
  ]);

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
  const schoolYears = await getAllSchoolYears(db);
  return c.json(schoolYears, 201);
});

// Unknown API routes return JSON 404
app.all('/api/*', (c) => {
  return c.json({ error: 'API endpoint not found.' }, 404);
});

export default app;

