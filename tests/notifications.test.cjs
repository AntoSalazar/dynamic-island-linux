const test = require('node:test');
const assert = require('node:assert/strict');
const { ReminderNotifier } = require('../main/reminders/native-notifications.cjs');

class FakeNotification {
  static shown = [];
  static isSupported() { return true; }

  constructor(options) {
    this.options = options;
    this.handlers = {};
  }

  on(event, handler) {
    this.handlers[event] = handler;
  }

  show() {
    FakeNotification.shown.push(this);
  }

  click() {
    this.handlers.click?.();
  }
}

function makeEvent() {
  return {
    type: 'due',
    missed: false,
    firedAt: 1700000000000,
    reminder: { id: 'a'.repeat(36), task: 'Submit report' },
  };
}

test('shows a native notification once per reminder occurrence', () => {
  FakeNotification.shown = [];
  const notifier = new ReminderNotifier({ NotificationClass: FakeNotification });
  const event = makeEvent();

  assert.equal(notifier.show(event), true);
  assert.equal(notifier.show(event), false);
  assert.equal(FakeNotification.shown.length, 1);
  assert.equal(FakeNotification.shown[0].options.title, 'Reminder');
  assert.equal(FakeNotification.shown[0].options.body, 'Submit report');
});

test('marks missed reminders clearly', () => {
  FakeNotification.shown = [];
  const notifier = new ReminderNotifier({ NotificationClass: FakeNotification });
  notifier.show({ ...makeEvent(), missed: true });
  assert.equal(FakeNotification.shown[0].options.title, 'You missed a reminder');
});

test('notification click opens the relevant reminder', () => {
  FakeNotification.shown = [];
  let openedId = null;
  const notifier = new ReminderNotifier({
    NotificationClass: FakeNotification,
    onOpen: (id) => { openedId = id; },
  });

  notifier.show(makeEvent());
  FakeNotification.shown[0].click();
  assert.equal(openedId, 'a'.repeat(36));
});

test('does nothing when native notifications are unsupported', () => {
  const notifier = new ReminderNotifier({ NotificationClass: null });
  assert.equal(notifier.isSupported(), false);
  assert.equal(notifier.show(makeEvent()), false);
});
