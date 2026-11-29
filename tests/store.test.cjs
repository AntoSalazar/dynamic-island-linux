const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ReminderStore } = require('../main/reminders/store.cjs');
const { normalizeCreatePayload, normalizePatch } = require('../main/reminders/validation.cjs');

function makeStore(t, name = 'reminders.sqlite') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dynamic-island-reminders-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dbPath: path.join(dir, name), dir };
}

function createPayload(task, scheduledAt = Date.now() + 60000) {
  return normalizeCreatePayload({ task, scheduledAt });
}

test('creates, lists, updates and deletes reminders', (t) => {
  const { dbPath } = makeStore(t);
  const store = new ReminderStore({ dbPath });
  t.after(() => store.close());

  const reminder = store.create(createPayload('Submit report'));
  assert.equal(reminder.task, 'Submit report');
  assert.equal(reminder.status, 'pending');
  assert.equal(store.get(reminder.id).id, reminder.id);

  const updated = store.update(reminder.id, normalizePatch({ task: 'Submit final report' }));
  assert.equal(updated.task, 'Submit final report');

  assert.equal(store.remove(reminder.id), true);
  assert.equal(store.get(reminder.id), null);
});

test('persists reminders across restart', (t) => {
  const { dbPath } = makeStore(t, 'persist.sqlite');
  const first = new ReminderStore({ dbPath });
  const reminder = first.create(createPayload('Call supervisor', Date.now() + 120000));
  first.close();

  const second = new ReminderStore({ dbPath });
  t.after(() => second.close());
  const reloaded = second.get(reminder.id);
  assert.equal(reloaded.task, 'Call supervisor');
  assert.equal(reloaded.scheduledAt, reminder.scheduledAt);
  assert.equal(second.list().length, 1);
});

test('stores completion, snooze and dismissal states', (t) => {
  const { dbPath } = makeStore(t, 'states.sqlite');
  const store = new ReminderStore({ dbPath, now: () => 1700000000000 });
  t.after(() => store.close());

  const reminder = store.create(createPayload('Read notes'));
  const snoozed = store.snooze(reminder.id, reminder.scheduledAt + 600000);
  assert.equal(snoozed.snoozedAt, reminder.scheduledAt + 600000);
  assert.equal(snoozed.effectiveAt, reminder.scheduledAt + 600000);

  const completed = store.setStatus(reminder.id, 'completed');
  assert.equal(completed.status, 'completed');
  assert.equal(completed.completedAt, 1700000000000);

  const dismissed = store.setStatus(reminder.id, 'dismissed');
  assert.equal(dismissed.status, 'dismissed');
  assert.deepEqual(store.listByStatus('pending'), []);
});

test('prevents duplicate notification records', (t) => {
  const { dbPath } = makeStore(t, 'dedupe.sqlite');
  const store = new ReminderStore({ dbPath, now: () => 1700000000000 });
  t.after(() => store.close());

  const reminder = store.create(createPayload('Pay bills'));
  assert.equal(store.markNotified(reminder.id, reminder.scheduledAt, 'due'), true);
  assert.equal(store.markNotified(reminder.id, reminder.scheduledAt, 'due'), false);
  assert.equal(store.hasNotification(reminder.id, reminder.scheduledAt, 'due'), true);
  assert.equal(store.get(reminder.id).lastNotifiedAt, 1700000000000);
});

test('creates constraints and indexes', (t) => {
  const { dbPath } = makeStore(t, 'schema.sqlite');
  const store = new ReminderStore({ dbPath });
  t.after(() => store.close());

  const indexes = store.db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name",
  ).all().map((row) => row.name);

  assert.ok(indexes.includes('idx_reminders_status_scheduled'));
  assert.ok(indexes.includes('idx_reminders_effective_due'));
  assert.ok(indexes.includes('idx_notification_events_lookup'));

  assert.throws(() => store.create({ ...createPayload('x'), status: 'invalid' }));
});
