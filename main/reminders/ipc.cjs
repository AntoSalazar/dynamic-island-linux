const path = require('path');
const {
  ipcMain,
  globalShortcut,
  powerMonitor,
  Notification,
} = require('electron');
const { parseReminder } = require('./parser.cjs');
const { ReminderStore } = require('./store.cjs');
const { ReminderScheduler } = require('./scheduler.cjs');
const { ReminderNotifier } = require('./native-notifications.cjs');
const {
  assertValidSender,
  validateId,
  normalizeCreatePayload,
  normalizePatch,
} = require('./validation.cjs');

const SHORTCUT = 'Ctrl+Alt+R';
const MAX_QUEUE = 50;

function registerReminderIpc(options) {
  const getMainWindow = options.getMainWindow;
  const userDataPath = options.userDataPath;
  const onBeforeFire = options.onBeforeFire;
  const onResolved = options.onResolved;
  const store = new ReminderStore({ dbPath: path.join(userDataPath, 'reminders.sqlite') });
  const queued = [];
  let rendererReady = false;

  const notifier = new ReminderNotifier({
    NotificationClass: Notification,
    onOpen: (id) => {
      const window = getMainWindow();
      if (window && !window.isDestroyed()) {
        window.show();
        window.focus();
      }
      send('reminder:open', { id });
    },
  });

  function send(channel, payload) {
    const window = getMainWindow();
    if (!window || window.isDestroyed() || !rendererReady) {
      queued.push({ channel, payload });
      if (queued.length > MAX_QUEUE) queued.shift();
      return false;
    }
    window.webContents.send(channel, payload);
    return true;
  }

  function flush() {
    while (queued.length) {
      const item = queued.shift();
      send(item.channel, item.payload);
    }
  }

  function attachWindow(window) {
    rendererReady = false;
    if (!window || window.isDestroyed()) return;
    window.webContents.once('did-finish-load', () => {
      rendererReady = true;
      flush();
    });
  }

  const scheduler = new ReminderScheduler({
    store,
    onEvent: (event) => {
      if (typeof onBeforeFire === 'function') {
        Promise.resolve(onBeforeFire(event)).catch((error) => {
          console.error('Reminder pre-fire handler failed:', error);
        });
      }
      send('reminder:fire', event);
      notifier.show(event);
    },
  });

  function requireSender(event) {
    const window = getMainWindow();
    if (!assertValidSender(event, window && !window.isDestroyed() ? window.webContents : null)) {
      throw new Error('unauthorized');
    }
  }

  function handle(channel, handler) {
    ipcMain.handle(channel, async (event, ...args) => {
      try {
        requireSender(event);
        return await handler(...args);
      } catch (error) {
        return { ok: false, error: error && error.message ? error.message : 'unknown_error' };
      }
    });
  }

  function broadcastChange() {
    send('reminder:changed', { reminders: store.list() });
  }

  handle('reminder:parse', async (input) => {
    if (typeof input !== 'string' || !input.trim() || input.length > 500) {
      return { ok: false, error: 'invalid_input' };
    }
    return parseReminder(input);
  });

  handle('reminder:list', async () => ({ ok: true, reminders: store.list() }));

  handle('reminder:create', async (payload) => {
    const reminder = store.create(normalizeCreatePayload(payload));
    scheduler.refresh(reminder.id);
    broadcastChange();
    return { ok: true, reminder };
  });

  handle('reminder:update', async (id, patch) => {
    if (!validateId(id)) throw new Error('invalid_id');
    const reminder = store.update(id, normalizePatch(patch));
    if (!reminder) throw new Error('not_found');
    scheduler.refresh(id);
    broadcastChange();
    return { ok: true, reminder };
  });

  handle('reminder:complete', async (id) => {
    if (!validateId(id)) throw new Error('invalid_id');
    const reminder = store.setStatus(id, 'completed');
    if (!reminder) throw new Error('not_found');
    scheduler.clearFor(id);
    broadcastChange();
    if (typeof onResolved === 'function') Promise.resolve(onResolved({ action: 'complete', id })).catch(() => {});
    return { ok: true, reminder };
  });

  handle('reminder:dismiss', async (id) => {
    if (!validateId(id)) throw new Error('invalid_id');
    const reminder = store.setStatus(id, 'dismissed');
    if (!reminder) throw new Error('not_found');
    scheduler.clearFor(id);
    broadcastChange();
    if (typeof onResolved === 'function') Promise.resolve(onResolved({ action: 'dismiss', id })).catch(() => {});
    return { ok: true, reminder };
  });

  handle('reminder:delete', async (id) => {
    if (!validateId(id)) throw new Error('invalid_id');
    const removed = store.remove(id);
    if (!removed) throw new Error('not_found');
    scheduler.clearFor(id);
    broadcastChange();
    return { ok: true };
  });

  handle('reminder:snooze', async (id, minutes) => {
    if (!validateId(id)) throw new Error('invalid_id');
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new Error('invalid_minutes');
    const reminder = store.snooze(id, Date.now() + minutes * 60 * 1000);
    if (!reminder) throw new Error('not_found');
    scheduler.refresh(id);
    broadcastChange();
    if (typeof onResolved === 'function') Promise.resolve(onResolved({ action: 'snooze', id })).catch(() => {});
    return { ok: true, reminder };
  });

  const resumeHandler = () => scheduler.handleResume();
  if (powerMonitor && typeof powerMonitor.on === 'function') {
    powerMonitor.on('resume', resumeHandler);
  }

  let shortcutRegistered = false;
  try {
    shortcutRegistered = globalShortcut.register(SHORTCUT, () => {
      const window = getMainWindow();
      if (!window || window.isDestroyed()) return;
      window.show();
      window.focus();
      send('reminder:open-composer', {});
    });
  } catch (error) {
    console.error('Could not register reminder shortcut:', error);
  }

  function stop() {
    scheduler.stop();
    if (powerMonitor && typeof powerMonitor.removeListener === 'function') {
      powerMonitor.removeListener('resume', resumeHandler);
    }
    if (shortcutRegistered) globalShortcut.unregister(SHORTCUT);
    store.close();
  }

  return {
    store,
    scheduler,
    notifier,
    attachWindow,
    start: () => scheduler.start(),
    stop,
  };
}

module.exports = { registerReminderIpc, SHORTCUT };
