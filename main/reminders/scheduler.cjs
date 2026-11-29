const { nextOccurrence } = require('./parser.cjs');

const MAX_TIMER_DELAY = 2147483000;

class ReminderScheduler {
  constructor(options) {
    if (!options || !options.store) throw new Error('store_required');
    this.store = options.store;
    this.now = options.now || (() => Date.now());
    this.onEvent = options.onEvent || (() => {});
    this.missedThresholdMs = options.missedThresholdMs || 60 * 1000;
    this.sweepIntervalMs = options.sweepIntervalMs || 30 * 1000;
    this.setTimer = options.setTimer || ((fn, delay) => setTimeout(fn, delay));
    this.clearTimer = options.clearTimer || ((timer) => clearTimeout(timer));
    this.setInterval = options.setInterval || ((fn, delay) => setInterval(fn, delay));
    this.clearInterval = options.clearInterval || ((timer) => clearInterval(timer));
    this.timers = new Map();
    this.sweepTimer = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.sweep();
    this.sweepTimer = this.setInterval(() => this.sweep(), this.sweepIntervalMs);
    if (this.sweepTimer && typeof this.sweepTimer.unref === 'function') this.sweepTimer.unref();
  }

  stop() {
    this.started = false;
    for (const entry of this.timers.values()) this.clearTimer(entry.timer);
    this.timers.clear();
    if (this.sweepTimer) this.clearInterval(this.sweepTimer);
    this.sweepTimer = null;
  }

  handleResume() {
    this.sweep();
  }

  refresh(id) {
    this.clearFor(id);
    const reminder = this.store.get(id);
    if (reminder) this.schedule(reminder);
  }

  clearFor(id) {
    const entry = this.timers.get(id);
    if (entry) {
      this.clearTimer(entry.timer);
      this.timers.delete(id);
    }
  }

  kindFor(reminder) {
    if (reminder.snoozedAt !== null) return 'snooze';
    const age = this.now() - reminder.effectiveAt;
    return age > this.missedThresholdMs ? 'missed' : 'due';
  }

  schedule(reminder) {
    if (!reminder || reminder.status !== 'pending') return;
    const due = reminder.effectiveAt;
    const existing = this.timers.get(reminder.id);
    if (existing && existing.due === due && existing.kind === this.kindFor(reminder)) return;
    this.clearFor(reminder.id);

    const kind = this.kindFor(reminder);
    const delay = due - this.now();
    if (delay <= 0) {
      this.fire(reminder.id, kind);
      return;
    }

    const timer = this.setTimer(() => this.onTimer(reminder.id, due, kind), Math.min(delay, MAX_TIMER_DELAY));
    if (timer && typeof timer.unref === 'function') timer.unref();
    this.timers.set(reminder.id, { timer, due, kind });
  }

  onTimer(id, due, kind) {
    this.clearFor(id);
    const reminder = this.store.get(id);
    if (!reminder || reminder.status !== 'pending') return;
    if (reminder.effectiveAt !== due || this.kindFor(reminder) !== kind) {
      this.schedule(reminder);
      return;
    }
    this.fire(id, kind);
  }

  sweep() {
    const reminders = this.store.listByStatus('pending');
    for (const reminder of reminders) {
      if (reminder.effectiveAt <= this.now()) {
        this.clearFor(reminder.id);
        this.fire(reminder.id, this.kindFor(reminder));
      } else {
        this.schedule(reminder);
      }
    }
    const pendingIds = new Set(reminders.map((reminder) => reminder.id));
    for (const id of [...this.timers.keys()]) {
      if (!pendingIds.has(id)) this.clearFor(id);
    }
  }

  fire(id, kind) {
    const reminder = this.store.get(id);
    if (!reminder || reminder.status !== 'pending') return false;

    const firedAt = kind === 'snooze' && reminder.snoozedAt !== null
      ? reminder.snoozedAt
      : reminder.scheduledAt;
    const delivered = this.store.markNotified(id, firedAt, kind);

    if (kind === 'snooze') this.store.clearSnooze(id);

    let nextReminder = this.store.get(id);
    if (nextReminder && nextReminder.recurrence) {
      const nextAt = nextOccurrence(firedAt, nextReminder.recurrence, new Date(this.now()));
      if (nextAt) {
        this.store.reschedule(id, nextAt);
        nextReminder = this.store.get(id);
      }
    }

    this.clearFor(id);
    if (nextReminder && nextReminder.status === 'pending' && nextReminder.effectiveAt > this.now()) {
      this.schedule(nextReminder);
    }

    if (!delivered) return false;

    const eventReminder = kind === 'snooze' ? { ...nextReminder, snoozedAt: firedAt } : reminder;
    try {
      this.onEvent({
        type: kind,
        missed: kind === 'missed',
        reminder: eventReminder,
        firedAt,
      });
    } catch (error) {
      console.error('Reminder event handler error:', error);
    }
    return true;
  }
}

module.exports = { ReminderScheduler };
