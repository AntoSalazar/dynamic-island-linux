const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const {
  validateId,
  validateStoredReminder,
  normalizeMetadata,
} = require('./validation.cjs');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS schema_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('version', '1');

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  task TEXT NOT NULL CHECK (length(task) > 0 AND length(task) <= 500),
  scheduled_at INTEGER NOT NULL CHECK (scheduled_at > 0),
  created_at INTEGER NOT NULL CHECK (created_at > 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'dismissed')),
  snoozed_at INTEGER CHECK (snoozed_at IS NULL OR snoozed_at > 0),
  last_notified_at INTEGER CHECK (last_notified_at IS NULL OR last_notified_at > 0),
  completed_at INTEGER CHECK (completed_at IS NULL OR completed_at > 0),
  metadata TEXT NOT NULL DEFAULT '{}',
  recurrence TEXT CHECK (recurrence IS NULL OR recurrence IN ('daily', 'weekly', 'monthly')),
  recurrence_weekday INTEGER CHECK (recurrence_weekday IS NULL OR (recurrence_weekday >= 0 AND recurrence_weekday <= 6)),
  recurrence_period TEXT
);

CREATE INDEX IF NOT EXISTS idx_reminders_status_scheduled
  ON reminders (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_reminders_effective_due
  ON reminders (status, COALESCE(snoozed_at, scheduled_at));
CREATE INDEX IF NOT EXISTS idx_reminders_created
  ON reminders (created_at DESC);

CREATE TABLE IF NOT EXISTS notification_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reminder_id TEXT NOT NULL,
  fired_at INTEGER NOT NULL CHECK (fired_at > 0),
  kind TEXT NOT NULL CHECK (kind IN ('due', 'missed', 'snooze')),
  created_at INTEGER NOT NULL CHECK (created_at > 0),
  UNIQUE (reminder_id, fired_at, kind),
  FOREIGN KEY (reminder_id) REFERENCES reminders (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notification_events_lookup
  ON notification_events (reminder_id, fired_at);
`;

function parseMetadata(value) {
  try {
    const parsed = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function toReminder(row) {
  return {
    id: row.id,
    task: row.task,
    scheduledAt: Number(row.scheduled_at),
    createdAt: Number(row.created_at),
    status: row.status,
    snoozedAt: row.snoozed_at === null || row.snoozed_at === undefined ? null : Number(row.snoozed_at),
    lastNotifiedAt: row.last_notified_at === null || row.last_notified_at === undefined ? null : Number(row.last_notified_at),
    completedAt: row.completed_at === null || row.completed_at === undefined ? null : Number(row.completed_at),
    metadata: parseMetadata(row.metadata),
    recurrence: row.recurrence ? {
      frequency: row.recurrence,
      weekday: row.recurrence_weekday === null || row.recurrence_weekday === undefined ? null : Number(row.recurrence_weekday),
      period: row.recurrence_period || null,
    } : null,
    effectiveAt: Number(row.snoozed_at ?? row.scheduled_at),
  };
}

class ReminderStore {
  constructor(options = {}) {
    const dbPath = options.dbPath || ':memory:';
    this.dbPath = dbPath;
    this.now = options.now || (() => Date.now());

    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
    }

    this.db = new DatabaseSync(dbPath);
    try {
      this.db.exec('PRAGMA foreign_keys = ON');
      this.db.exec('PRAGMA busy_timeout = 5000');
      if (dbPath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
      this.db.exec(SCHEMA);
      if (dbPath !== ':memory:') {
        try { fs.chmodSync(dbPath, 0o600); } catch {}
      }
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  create(reminder) {
    const metadata = normalizeMetadata(reminder.metadata);
    if (metadata === null) throw new Error('invalid_metadata');
    const recurrence = reminder.recurrence || null;
    this.db.prepare(`
      INSERT INTO reminders (
        id, task, scheduled_at, created_at, status, snoozed_at,
        last_notified_at, completed_at, metadata, recurrence,
        recurrence_weekday, recurrence_period
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reminder.id,
      reminder.task,
      reminder.scheduledAt,
      reminder.createdAt,
      reminder.status,
      reminder.snoozedAt,
      reminder.lastNotifiedAt,
      reminder.completedAt,
      metadata,
      recurrence ? recurrence.frequency : null,
      recurrence ? recurrence.weekday : null,
      recurrence ? recurrence.period : null,
    );
    return this.get(reminder.id);
  }

  get(id) {
    if (!validateId(id)) return null;
    const row = this.db.prepare('SELECT * FROM reminders WHERE id = ?').get(id);
    return row ? toReminder(row) : null;
  }

  list() {
    const rows = this.db.prepare(`
      SELECT * FROM reminders
      ORDER BY COALESCE(snoozed_at, scheduled_at) ASC, created_at ASC
    `).all();
    return rows.filter(validateStoredReminder).map(toReminder);
  }

  listByStatus(status) {
    const rows = this.db.prepare(`
      SELECT * FROM reminders
      WHERE status = ?
      ORDER BY COALESCE(snoozed_at, scheduled_at) ASC, created_at ASC
    `).all(status);
    return rows.filter(validateStoredReminder).map(toReminder);
  }

  update(id, patch) {
    const current = this.get(id);
    if (!current) return null;
    const task = patch.task !== undefined ? patch.task : current.task;
    const scheduledAt = patch.scheduledAt !== undefined ? patch.scheduledAt : current.scheduledAt;
    const metadata = patch.metadata !== undefined ? normalizeMetadata(patch.metadata) : normalizeMetadata(current.metadata);
    const recurrence = patch.recurrence !== undefined ? patch.recurrence : current.recurrence;
    if (metadata === null) throw new Error('invalid_metadata');

    this.db.prepare(`
      UPDATE reminders
      SET task = ?, scheduled_at = ?, metadata = ?, recurrence = ?,
          recurrence_weekday = ?, recurrence_period = ?
      WHERE id = ?
    `).run(
      task,
      scheduledAt,
      metadata,
      recurrence ? recurrence.frequency : null,
      recurrence ? recurrence.weekday : null,
      recurrence ? recurrence.period : null,
      id,
    );
    return this.get(id);
  }

  reschedule(id, scheduledAt) {
    const result = this.db.prepare(`
      UPDATE reminders SET scheduled_at = ?, snoozed_at = NULL WHERE id = ?
    `).run(scheduledAt, id);
    return result.changes > 0 ? this.get(id) : null;
  }

  setStatus(id, status) {
    const timestamp = this.now();
    let completedAt = null;
    if (status === 'completed') completedAt = timestamp;
    const result = this.db.prepare(`
      UPDATE reminders SET status = ?, completed_at = ? WHERE id = ?
    `).run(status, completedAt, id);
    return result.changes > 0 ? this.get(id) : null;
  }

  snooze(id, snoozedAt) {
    const result = this.db.prepare(`
      UPDATE reminders SET snoozed_at = ?, status = 'pending' WHERE id = ?
    `).run(snoozedAt, id);
    return result.changes > 0 ? this.get(id) : null;
  }

  clearSnooze(id) {
    const result = this.db.prepare('UPDATE reminders SET snoozed_at = NULL WHERE id = ?').run(id);
    return result.changes > 0 ? this.get(id) : null;
  }

  markNotified(id, firedAt, kind) {
    const createdAt = this.now();
    const result = this.db.prepare(`
      INSERT OR IGNORE INTO notification_events (reminder_id, fired_at, kind, created_at)
      VALUES (?, ?, ?, ?)
    `).run(id, firedAt, kind, createdAt);
    if (result.changes === 0) return false;
    this.db.prepare('UPDATE reminders SET last_notified_at = ? WHERE id = ?').run(createdAt, id);
    return true;
  }

  hasNotification(id, firedAt, kind) {
    const row = this.db.prepare(`
      SELECT 1 FROM notification_events
      WHERE reminder_id = ? AND fired_at = ? AND kind = ? LIMIT 1
    `).get(id, firedAt, kind);
    return Boolean(row);
  }

  remove(id) {
    const result = this.db.prepare('DELETE FROM reminders WHERE id = ?').run(id);
    return result.changes > 0;
  }

  close() {
    if (this.db && this.db.open !== false) this.db.close();
  }
}

module.exports = { ReminderStore, toReminder };
