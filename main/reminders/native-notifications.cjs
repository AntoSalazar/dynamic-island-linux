class ReminderNotifier {
  constructor(options = {}) {
    this.NotificationClass = options.NotificationClass || null;
    this.onOpen = options.onOpen || (() => {});
    this.shown = new Set();
  }

  isSupported() {
    return Boolean(this.NotificationClass && typeof this.NotificationClass.isSupported === 'function' && this.NotificationClass.isSupported());
  }

  show(event) {
    if (!event || !event.reminder || !this.isSupported()) return false;
    const key = `${event.reminder.id}:${event.firedAt}:${event.type}`;
    if (this.shown.has(key)) return false;
    this.shown.add(key);

    const title = event.missed ? 'You missed a reminder' : 'Reminder';
    const body = event.reminder.task;
    const notification = new this.NotificationClass({ title, body });

    if (typeof notification.on === 'function') {
      notification.on('click', () => this.onOpen(event.reminder.id));
    }
    notification.show();
    return true;
  }
}

module.exports = { ReminderNotifier };
