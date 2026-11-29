const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

test('main process keeps secure Electron settings', () => {
  const main = read('main.cjs');
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /autoplayPolicy:\s*'no-user-gesture-required'/);
  assert.doesNotMatch(main, /nodeIntegration:\s*true/);
  assert.doesNotMatch(main, /webSecurity:\s*false/);
});

test('existing MPRIS media integration remains wired', () => {
  const main = read('main.cjs');
  assert.match(main, /initDBus/);
  assert.match(main, /org\.mpris\.MediaPlayer2/);
  assert.match(main, /mainWindow\.webContents\.send\('music-update', trackInfo\)/);
  assert.match(main, /currentPlayer\.PlayPause\(\)/);
  assert.match(main, /currentPlayer\.Pause\(\)/);
  assert.match(main, /currentPlayer\.Next\(\)/);
  assert.match(main, /currentPlayer\.Previous\(\)/);
  assert.match(main, /media-toggle-mute/);
  assert.match(main, /org\.mpris\.MediaPlayer2\.Player',\s*'Volume'/);
  assert.match(main, /volume-update/);
});

test('existing notification listener remains available', () => {
  const preload = read('preload.js');
  assert.match(preload, /onNotification/);
  assert.match(preload, /onMusicUpdate/);
  assert.match(preload, /onVolumeUpdate/);
  assert.match(preload, /mediaPlayPause/);
  assert.match(preload, /mediaToggleMute/);
});

test('reminder IPC is registered in main and exposed narrowly in preload', () => {
  const main = read('main.cjs');
  const ipc = read(path.join('main', 'reminders', 'ipc.cjs'));
  const preload = read('preload.js');

  assert.match(main, /registerReminderIpc/);
  assert.match(ipc, /reminder:create/);
  assert.match(ipc, /assertValidSender/);
  assert.doesNotMatch(ipc, /media-play-pause/);
  assert.match(preload, /parseReminder/);
  assert.match(preload, /createReminder/);
  assert.match(preload, /snoozeReminder/);
  assert.doesNotMatch(preload, /require\(['"]fs['"]\)/);
  assert.doesNotMatch(preload, /contextBridge\.exposeInMainWorld\([^,]+,\s*ipcRenderer/);
});

test('React island still renders music and compact views', () => {
  const island = read(path.join('src', 'components', 'DynamicIsland.tsx'));
  assert.match(island, /<CompactView/);
  assert.match(island, /<MusicView/);
  assert.match(island, /onPlayPause=\{playPause\}/);
  assert.match(island, /onToggleMute=\{toggleMute\}/);
  assert.match(island, /volume=\{volume\.volume\}/);
  assert.match(island, /<ReminderNotification/);
  assert.match(island, /<UpcomingList/);
  const input = read(path.join('src', 'components', 'reminders', 'ReminderInput.tsx'));
  assert.match(input, /ComposerShell/);
});

test('island starts in the normal state and uses a dot pager for scrolling', () => {
  const island = read(path.join('src', 'components', 'DynamicIsland.tsx'));
  const upcoming = read(path.join('src', 'components', 'reminders', 'UpcomingList.tsx'));

  assert.match(island, /useState<IslandState>\(IslandState\.COMPACT\)/);
  assert.match(island, /<IslandPager/);
  assert.match(island, /onWheel=\{handleWheel\}/);
  assert.match(island, /goToPage/);
  assert.match(island, /onOpenNowPlaying/);
  assert.match(upcoming, /data-island-scroll/);
  const shell = read(path.join('src', 'components', 'reminders', 'ComposerShell.tsx'));
  assert.match(shell, /onOpenNowPlaying/);
  const controls = read(path.join('src', 'components', 'Controls.tsx'));
  assert.match(controls, /Volume2/);
  assert.match(controls, /VolumeX/);
  assert.match(controls, /volumePercent/);
  const input = read(path.join('src', 'components', 'reminders', 'ReminderInput.tsx'));
  assert.match(input, /<textarea/);
  assert.doesNotMatch(input, /EXAMPLES/);
});

test('reminder alarm pauses music, rings, and vibrates the island', () => {
  const main = read('main.cjs');
  const ipc = read(path.join('main', 'reminders', 'ipc.cjs'));
  const island = read(path.join('src', 'components', 'DynamicIsland.tsx'));
  const notification = read(path.join('src', 'components', 'reminders', 'ReminderNotification.tsx'));
  const hook = read(path.join('src', 'hooks', 'useAlarmSound.ts'));
  const css = read(path.join('src', 'styles', 'index.css'));

  assert.match(main, /onBeforeFire:\s*pauseMediaForReminder/);
  assert.match(ipc, /onBeforeFire/);
  assert.match(island, /playAlarm\(\)/);
  assert.match(island, /stopAlarm\(\)/);
  assert.match(island, /island-alarm/);
  assert.match(hook, /AudioContext/);
  assert.match(hook, /setInterval/);
  assert.match(notification, /repeat:\s*Infinity/);
  assert.match(css, /island-alarm-vibrate/);
});

test('saving a reminder uses the iOS Siri confirmation style', () => {
  const success = read(path.join('src', 'components', 'reminders', 'ReminderSuccess.tsx'));

  assert.match(success, /Siri/);
  assert.match(success, /Set a reminder for/);
  assert.match(success, /waveform/);
  assert.match(success, /animate=\{\{ rotate: 360/);
});
