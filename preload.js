const { contextBridge, ipcRenderer } = require('electron');

function listen(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('electronAPI', {
  expandIsland: (width, height) => {
    ipcRenderer.send('expand-island', { width, height });
  },

  onMusicUpdate: (callback) => listen('music-update', callback),
  onVolumeUpdate: (callback) => listen('volume-update', callback),

  onNotification: (callback) => listen('notification', callback),

  mediaPlayPause: () => ipcRenderer.invoke('media-play-pause'),
  mediaPause: () => ipcRenderer.invoke('media-pause'),
  mediaPlay: () => ipcRenderer.invoke('media-play'),
  mediaNext: () => ipcRenderer.invoke('media-next'),
  mediaPrevious: () => ipcRenderer.invoke('media-previous'),
  mediaToggleMute: () => ipcRenderer.invoke('media-toggle-mute'),
  mediaSetVolume: (volume) => ipcRenderer.invoke('media-set-volume', volume),

  parseReminder: (input) => ipcRenderer.invoke('reminder:parse', input),
  createReminder: (payload) => ipcRenderer.invoke('reminder:create', payload),
  listReminders: () => ipcRenderer.invoke('reminder:list'),
  updateReminder: (id, patch) => ipcRenderer.invoke('reminder:update', id, patch),
  completeReminder: (id) => ipcRenderer.invoke('reminder:complete', id),
  dismissReminder: (id) => ipcRenderer.invoke('reminder:dismiss', id),
  deleteReminder: (id) => ipcRenderer.invoke('reminder:delete', id),
  snoozeReminder: (id, minutes) => ipcRenderer.invoke('reminder:snooze', id, minutes),

  onReminderFire: (callback) => listen('reminder:fire', callback),
  onRemindersChanged: (callback) => listen('reminder:changed', callback),
  onReminderOpen: (callback) => listen('reminder:open', callback),
  onOpenReminderComposer: (callback) => listen('reminder:open-composer', callback),
});
