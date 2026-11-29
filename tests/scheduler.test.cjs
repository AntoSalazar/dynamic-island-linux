const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { ReminderStore } = require('../main/reminders/store.cjs');
const { ReminderScheduler } = require('../main/reminders/scheduler.cjs');
const { normalizeCreatePayload } = require('../main/reminders/validation.cjs');

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function makeStore(t, inMemory = true) {
  if (inMemory) {
    const store = new ReminderStore({ dbPath: ':memory:' });
    t.after(() => store.close());
    return store;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dynamic-island-scheduler-'));
  const dbPath = path.join(dir, 'reminders.sqlite');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dbPath, dir };
}

function makeReminder(store, task, scheduledAt, extra = {}) {
  return store.create(normalizeCreatePayload({ task, scheduledAt, ...extra }));
}

function makeScheduler(store, events) {
  return new ReminderScheduler({
    store,
    missedThresholdMs: 60 * 1000,
    sweepIntervalMs: 1000,
    onEvent: (event) => events.push(event),
  });
}

test('fires a reminder at its scheduled time', async (t) => {
  const store = makeStore(t);
  const events = [];
  const scheduler = makeScheduler(store, events);
  t.after(() => scheduler.stop());

  const now = Date.now();
  makeReminder(store, 'Submit report', now + 40);
  scheduler.start();
  await wait(100);

  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'due');
  assert.equal(events[0].reminder.task, 'Submit report');
});

test('fires multiple reminders scheduled for the same time', async (t) => {
  const store = makeStore(t);
  const events = [];
  const scheduler = makeScheduler(store, events);
  t.after(() => scheduler.stop());

  const due = Date.now() + 50;
  makeReminder(store, 'First', due);
  makeReminder(store, 'Second', due);
  scheduler.start();
  await wait(120);

  assert.equal(events.length, 2);
  assert.deepEqual(events.map((event) => event.reminder.task).sort(), ['First', 'Second']);
});

test('recovers missed reminders once after restart', async (t) => {
  const store = makeStore(t);
  const events = [];
  const reminder = makeReminder(store, 'Missed task', Date.now() - 5 * 60 * 1000);

  const first = makeScheduler(store, events);
  first.start();
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'missed');
  assert.equal(events[0].reminder.id, reminder.id);
  first.stop();

  const second = makeScheduler(store, events);
  t.after(() => second.stop());
  second.start();
  second.sweep();
  assert.equal(events.length, 1);
});

test('prevents duplicate notifications for the same occurrence', async (t) => {
  const store = makeStore(t);
  const events = [];
  const scheduler = makeScheduler(store, events);
  t.after(() => scheduler.stop());

  makeReminder(store, 'Pay bills', Date.now() + 30);
  scheduler.start();
  await wait(80);
  scheduler.sweep();
  scheduler.sweep();
  assert.equal(events.length, 1);
});

test('reschedules future reminders from persistent storage after restart', async (t) => {
  const { dbPath } = makeStore(t, false);
  const firstStore = new ReminderStore({ dbPath });
  const reminder = makeReminder(firstStore, 'Restart task', Date.now() + 90);
  const firstEvents = [];
  const first = makeScheduler(firstStore, firstEvents);
  first.start();
  first.stop();
  firstStore.close();

  const secondStore = new ReminderStore({ dbPath });
  t.after(() => secondStore.close());
  const secondEvents = [];
  const second = makeScheduler(secondStore, secondEvents);
  t.after(() => second.stop());
  second.start();
  await wait(160);

  assert.equal(firstEvents.length, 0);
  assert.equal(secondEvents.length, 1);
  assert.equal(secondEvents[0].reminder.id, reminder.id);
});

test('notifies again when a snooze expires', async (t) => {
  const store = makeStore(t);
  const events = [];
  const scheduler = makeScheduler(store, events);
  t.after(() => scheduler.stop());

  const reminder = makeReminder(store, 'Snoozed task', Date.now() + 600000);
  store.snooze(reminder.id, Date.now() + 40);
  scheduler.start();
  await wait(100);

  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'snooze');
  assert.equal(store.get(reminder.id).snoozedAt, null);
});

test('generates the next daily occurrence without duplicate records', async (t) => {
  const store = makeStore(t);
  const events = [];
  const scheduler = makeScheduler(store, events);
  t.after(() => scheduler.stop());

  const scheduledAt = Date.now() + 40;
  const reminder = makeReminder(store, 'Daily study', scheduledAt, {
    recurrence: { frequency: 'daily', weekday: null, period: null },
  });
  scheduler.start();
  await wait(100);

  assert.equal(events.length, 1);
  assert.equal(store.list().length, 1);
  assert.ok(store.get(reminder.id).scheduledAt >= scheduledAt + 23 * 60 * 60 * 1000);
});
