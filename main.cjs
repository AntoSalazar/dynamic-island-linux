const { app, BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const dbus = require('dbus-next');
const { registerReminderIpc } = require('./main/reminders/ipc.cjs');

// Utility: Format time from microseconds
function formatTime(microseconds) {
  const seconds = Math.floor(microseconds / 1000000);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

let mainWindow;
let sessionBus;
let notificationMonitorBus = null;
let currentPlayer = null;
let currentPropsInterface = null;
let lastVolume = 0.5;
let reminderSystem = null;

// Dynamic Island dimensions
const ISLAND_WIDTH = 190;
const ISLAND_HEIGHT = 44;
const ISLAND_EXPANDED_WIDTH = 380;
const ISLAND_EXPANDED_HEIGHT = 200;

function createWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  // Position at top-center
  const x = Math.floor((width - ISLAND_WIDTH) / 2);
  const y = 10;

  mainWindow = new BrowserWindow({
    x,
    y,
    width: ISLAND_WIDTH,
    height: ISLAND_HEIGHT,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  // Load Vite dev server in development, or built files in production
  const isDev = process.argv.includes('--dev');

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  if (reminderSystem) reminderSystem.attachWindow(mainWindow);

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowed = isDev
      ? targetUrl.startsWith('http://localhost:5173')
      : targetUrl.startsWith('file://');
    if (!allowed) event.preventDefault();
  });
  mainWindow.webContents.on('console-message', (_e, level, message) => {
    console.log(`[renderer:${level}] ${message}`);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // Ignore mouse events on transparent areas
  mainWindow.setIgnoreMouseEvents(false);
}

// Handle window expansion/contraction
ipcMain.on('expand-island', (event, bounds) => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!bounds || !Number.isInteger(bounds.width) || !Number.isInteger(bounds.height)) return;

  const width = Math.min(Math.max(bounds.width, 120), 1000);
  const height = Math.min(Math.max(bounds.height, 40), 900);
  const primaryDisplay = screen.getPrimaryDisplay();
  const displayWidth = primaryDisplay.workAreaSize.width;
  const x = Math.floor((displayWidth - width) / 2);

  mainWindow.setBounds({
    x,
    y: 10,
    width,
    height,
  }, true);
});

// Media control handlers
ipcMain.handle('media-play-pause', async () => {
  if (!currentPlayer) return;
  try {
    await currentPlayer.PlayPause();
    console.log('⏯️  Play/Pause toggled');
  } catch (error) {
    console.error('Error toggling play/pause:', error);
  }
});

ipcMain.handle('media-pause', async () => {
  if (!currentPlayer) return { ok: false };
  try {
    await currentPlayer.Pause();
    return { ok: true };
  } catch (error) {
    console.error('Error pausing playback:', error);
    return { ok: false };
  }
});

ipcMain.handle('media-play', async () => {
  if (!currentPlayer) return { ok: false };
  try {
    await currentPlayer.Play();
    return { ok: true };
  } catch (error) {
    console.error('Error resuming playback:', error);
    return { ok: false };
  }
});

ipcMain.handle('media-next', async () => {
  if (!currentPlayer) return;
  try {
    await currentPlayer.Next();
    console.log('⏭️  Next track');
  } catch (error) {
    console.error('Error skipping to next:', error);
  }
});

ipcMain.handle('media-previous', async () => {
  if (!currentPlayer) return;
  try {
    await currentPlayer.Previous();
    console.log('⏮️  Previous track');
  } catch (error) {
    console.error('Error going to previous:', error);
  }
});

async function readVolume(propsInterface = currentPropsInterface) {
  if (!propsInterface) return { volume: 0, muted: true };
  try {
    const result = await propsInterface.Get('org.mpris.MediaPlayer2.Player', 'Volume');
    const volume = typeof result?.value === 'number' ? result.value : 0;
    if (volume > 0.02) lastVolume = volume;
    return { volume, muted: volume <= 0.02 };
  } catch (error) {
    console.error('Error reading playback volume:', error);
    return { volume: 0, muted: true };
  }
}

async function sendVolumeUpdate(propsInterface = currentPropsInterface) {
  const volume = await readVolume(propsInterface);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('volume-update', volume);
  }
}

ipcMain.handle('media-toggle-mute', async () => {
  if (!currentPropsInterface) return { ok: false };
  try {
    const current = await readVolume(currentPropsInterface);
    const nextVolume = current.muted ? (lastVolume > 0.02 ? lastVolume : 0.5) : 0;
    await currentPropsInterface.Set(
      'org.mpris.MediaPlayer2.Player',
      'Volume',
      new dbus.Variant('d', nextVolume)
    );
    if (nextVolume > 0.02) lastVolume = nextVolume;
    console.log(nextVolume === 0 ? '🔇  Playback muted' : `🔊  Playback volume ${Math.round(nextVolume * 100)}%`);
    return { ok: true, volume: nextVolume, muted: nextVolume === 0 };
  } catch (error) {
    console.error('Error toggling playback mute:', error);
    return { ok: false };
  }
});

ipcMain.handle('media-set-volume', async (_event, value) => {
  if (!currentPropsInterface) return { ok: false };
  try {
    const nextVolume = Math.max(0, Math.min(1, Number(value)));
    if (!Number.isFinite(nextVolume)) return { ok: false };
    await currentPropsInterface.Set(
      'org.mpris.MediaPlayer2.Player',
      'Volume',
      new dbus.Variant('d', nextVolume)
    );
    if (nextVolume > 0.02) lastVolume = nextVolume;
    return { ok: true, volume: nextVolume, muted: nextVolume === 0 };
  } catch (error) {
    console.error('Error setting playback volume:', error);
    return { ok: false };
  }
});

let pausedByReminder = false;

async function pauseMediaForReminder() {
  if (!currentPlayer || !currentPropsInterface) return;
  try {
    const status = await currentPropsInterface.Get('org.mpris.MediaPlayer2.Player', 'PlaybackStatus');
    if (status.value === 'Playing') {
      await currentPlayer.Pause();
      pausedByReminder = true;
      console.log('⏸️  Playback paused for reminder');
    }
  } catch (error) {
    console.error('Error pausing playback for reminder:', error);
  }
}

async function resumeMediaAfterReminder() {
  if (!pausedByReminder || !currentPlayer) return;
  try {
    await currentPlayer.Play();
    pausedByReminder = false;
    console.log('▶️  Playback resumed after reminder');
  } catch (error) {
    console.error('Error resuming playback after reminder:', error);
  }
}

// Initialize D-Bus for Spotify/MPRIS
async function initDBus() {
  try {
    sessionBus = dbus.sessionBus();

    // Monitor MPRIS media players
    const obj = await sessionBus.getProxyObject('org.freedesktop.DBus', '/org/freedesktop/DBus');
    const dbusInterface = obj.getInterface('org.freedesktop.DBus');

    // Listen for new media players
    dbusInterface.on('NameOwnerChanged', (name, oldOwner, newOwner) => {
      if (name.startsWith('org.mpris.MediaPlayer2.')) {
        if (newOwner) {
          console.log('Media player started:', name);
          subscribeToPlayer(name);
        } else if (oldOwner) {
          console.log('Media player stopped:', name);
        }
      }
    });

    // Check for existing players
    const names = await dbusInterface.ListNames();
    const mediaPlayers = names.filter(name => name.startsWith('org.mpris.MediaPlayer2.'));

    console.log('Found media players:', mediaPlayers);

    if (mediaPlayers.length > 0) {
      // Prefer Spotify if available (case-insensitive)
      const spotify = mediaPlayers.find(name => name.toLowerCase().includes('spotify'));
      const playerToUse = spotify || mediaPlayers[0];
      console.log('Using player:', playerToUse);
      subscribeToPlayer(playerToUse);
    } else {
      console.log('No media players found. Waiting for players to start...');
    }
  } catch (error) {
    console.error('D-Bus initialization error:', error);
  }
}

// Subscribe to media player updates
async function subscribeToPlayer(busName) {
  try {
    const player = await sessionBus.getProxyObject(busName, '/org/mpris/MediaPlayer2');
    const playerInterface = player.getInterface('org.mpris.MediaPlayer2.Player');
    const propsInterface = player.getInterface('org.freedesktop.DBus.Properties');

    // Store for media controls
    currentPlayer = playerInterface;
    currentPropsInterface = propsInterface;

    // Send initial metadata with a small delay to let properties load
    setTimeout(() => {
      updateMetadata(playerInterface, propsInterface);
      sendVolumeUpdate(propsInterface);
    }, 100);

    // Listen for property changes
    propsInterface.on('PropertiesChanged', (iface, changedProps) => {
      if (iface === 'org.mpris.MediaPlayer2.Player') {
        console.log('Property changed:', Object.keys(changedProps));
        updateMetadata(playerInterface, propsInterface);
        sendVolumeUpdate(propsInterface);
      }
    });

    console.log('Successfully subscribed to:', busName);
  } catch (error) {
    console.error('Error subscribing to player:', error);
  }
}

// Update and send metadata to renderer
async function updateMetadata(playerInterface, propsInterface) {
  try {
    // Use Properties interface to get values (more reliable than direct access)
    const metadata = await propsInterface.Get('org.mpris.MediaPlayer2.Player', 'Metadata');
    const playbackStatus = await propsInterface.Get('org.mpris.MediaPlayer2.Player', 'PlaybackStatus');

    if (!metadata || !metadata.value || Object.keys(metadata.value).length === 0) {
      console.log('No metadata available - player might be idle');
      return;
    }

    const metadataObj = metadata.value;

    // D-Bus variants need to be unwrapped - they're objects with .value property
    const getMetadataValue = (key) => {
      const value = metadataObj[key];
      if (!value) return null;
      // Handle D-Bus variant types
      return value.value !== undefined ? value.value : value;
    };

    const artist = getMetadataValue('xesam:artist');
    const title = getMetadataValue('xesam:title');

    // Only send update if we have at least a title
    if (!title) {
      console.log('No track title - waiting for playback');
      return;
    }

    // Get position and length for progress bar (convert BigInt to Number)
    const position = await propsInterface.Get('org.mpris.MediaPlayer2.Player', 'Position').catch(() => ({ value: 0 }));
    const length = getMetadataValue('mpris:length');

    // Convert BigInt to Number for JSON serialization
    const positionNum = typeof position.value === 'bigint' ? Number(position.value) : (position.value || 0);
    const lengthNum = typeof length === 'bigint' ? Number(length) : (length || 0);

    const trackInfo = {
      title: title,
      artist: Array.isArray(artist) ? artist[0] : (artist || 'Unknown Artist'),
      album: getMetadataValue('xesam:album') || '',
      artUrl: getMetadataValue('mpris:artUrl') || '',
      playing: playbackStatus.value === 'Playing',
      position: positionNum, // Position in microseconds
      length: lengthNum, // Length in microseconds
    };

    console.log('📀 Track info:', {
      title: trackInfo.title,
      artist: trackInfo.artist,
      playing: trackInfo.playing,
      progress: `${formatTime(positionNum)} / ${formatTime(lengthNum)}`
    });

    if (mainWindow) {
      mainWindow.webContents.send('music-update', trackInfo);
    }
  } catch (error) {
    console.error('Error getting metadata:', error.message);
  }
}

function unwrapVariant(value) {
  if (value && typeof value === 'object' && 'value' in value && 'signature' in value) {
    return value.value;
  }
  return value;
}

function resolveNotificationIcon(appIcon, hints) {
  try {
    if (appIcon && appIcon.startsWith('/')) {
      return fs.existsSync(appIcon) ? `file://${appIcon}` : null;
    }

    const imagePath = unwrapVariant(hints && hints['image-path']);
    if (typeof imagePath === 'string' && imagePath.startsWith('/') && fs.existsSync(imagePath)) {
      return `file://${imagePath}`;
    }

    const iconNames = [];
    if (appIcon && !appIcon.includes('/')) iconNames.push(appIcon);

    const desktopEntry = unwrapVariant(hints && hints['desktop-entry']);
    if (typeof desktopEntry === 'string' && desktopEntry) {
      const desktopFiles = [
        path.join('/usr/share/applications', `${desktopEntry}.desktop`),
        path.join(process.env.HOME || '', '.local/share/applications', `${desktopEntry}.desktop`),
      ];
      for (const desktopFile of desktopFiles) {
        if (!fs.existsSync(desktopFile)) continue;
        const content = fs.readFileSync(desktopFile, 'utf8');
        const match = content.match(/^Icon=(.+)$/m);
        if (match && match[1]) {
          const iconValue = match[1].trim();
          if (iconValue.startsWith('/')) {
            if (fs.existsSync(iconValue)) return `file://${iconValue}`;
          } else if (!iconNames.includes(iconValue)) {
            iconNames.push(iconValue);
          }
        }
        break;
      }
      if (!iconNames.includes(desktopEntry)) iconNames.push(desktopEntry);
    }

    if (!iconNames.length) return null;

    const iconDirs = [
      '/usr/share/pixmaps',
      '/usr/share/icons/hicolor/48x48/apps',
      '/usr/share/icons/hicolor/64x64/apps',
      '/usr/share/icons/hicolor/128x128/apps',
      '/usr/share/icons/hicolor/scalable/apps',
      path.join(process.env.HOME || '', '.local/share/icons/hicolor/48x48/apps'),
      path.join(process.env.HOME || '', '.local/share/icons/hicolor/64x64/apps'),
      path.join(process.env.HOME || '', '.local/share/icons/hicolor/scalable/apps'),
    ];
    const extensions = ['.png', '.svg', '.xpm'];
    for (const name of iconNames) {
      for (const dir of iconDirs) {
        for (const extension of extensions) {
          const candidate = path.join(dir, `${name}${extension}`);
          if (fs.existsSync(candidate)) return `file://${candidate}`;
        }
      }
    }
  } catch (error) {
    console.error('Icon resolve error:', error.message);
  }
  return null;
}

function isSelfNotification(appName, hints) {
  const senderPid = unwrapVariant(hints && hints['sender-pid']);
  if (typeof senderPid === 'number' && senderPid === process.pid) return true;
  const name = String(appName || '').toLowerCase();
  if (!name) return false;
  return name.includes('dynamic-island') || name === 'electron';
}

function handleNotificationMessage(message) {
  try {
    if (!message) return;
    if (message.interface === 'org.freedesktop.Notifications') {
      console.log('Monitor saw Notifications msg:', message.member, message.type);
    }
    if (message.type !== dbus.MessageType.METHOD_CALL) return;
    if (message.interface !== 'org.freedesktop.Notifications' || message.member !== 'Notify') return;
    if (!Array.isArray(message.body) || message.body.length < 5) return;

    const [appName, replacesId, appIcon, summary, body, , hintsRaw] = message.body;
    const hints = hintsRaw && typeof hintsRaw === 'object' ? hintsRaw : {};
    if (isSelfNotification(appName, hints)) return;

    let title = String(summary || '').trim();
    let text = String(body || '').trim();
    if (!title && !text) return;

    // Clean WhatsApp Web/Chrome notification bodies like "web.whatsapp.com\n\nActual message"
    const cleanedLines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !/^https?:\/\/\S+$/i.test(l) && !/^(web\.)?whatsapp\.com$/i.test(l));
    if (cleanedLines.length > 0) {
      text = cleanedLines.join(' ');
    }

    // If title is just the site origin, swap in body
    if (/^(web\.)?whatsapp\.com$/i.test(title) && text) {
      title = text;
      text = '';
    }

    const payload = {
      title: title || text,
      body: title && text && title !== text ? text : '',
      appName: String(appName || '').trim() || undefined,
      appIcon: resolveNotificationIcon(String(appIcon || ''), hints),
      id: typeof replacesId === 'number' && replacesId > 0 ? replacesId : Date.now(),
    };

    if (mainWindow && !mainWindow.isDestroyed()) {
      console.log(`Notification toast: ${payload.title}${payload.body ? ` — ${payload.body}` : ''}${payload.appName ? ` (${payload.appName})` : ''}`);
      mainWindow.webContents.send('notification', payload);
    }
  } catch (error) {
    console.error('Notification message error:', error.message);
  }
}

// Passive D-Bus monitor for OS notifications (does not replace the daemon)
// Uses a dedicated connection so MPRIS proxy traffic stays isolated.
async function initNotifications() {
  try {
    const monitorBus = dbus.sessionBus();

    const monitor = new dbus.Message({
      destination: 'org.freedesktop.DBus',
      path: '/org/freedesktop/DBus',
      interface: 'org.freedesktop.DBus.Monitoring',
      member: 'BecomeMonitor',
      signature: 'asu',
      body: [
        ["type='method_call',interface='org.freedesktop.Notifications',member='Notify'"],
        0,
      ],
    });

    await monitorBus.call(monitor);
    // In monitor mode: clear name so bus doesn't drop other-destination messages,
    // and no-op send so bus doesn't reply to monitored method calls (which kills connection).
    monitorBus.name = null;
    monitorBus.send = () => {};
    monitorBus.call = () => Promise.reject(new Error('Monitor bus is read-only'));
    monitorBus.on('message', handleNotificationMessage);
    monitorBus.on('error', (err) => console.error('Monitor bus error:', err.message));
    monitorBus._connection.on('error', (err) => console.error('Monitor connection error:', err.message));
    monitorBus._connection.on('end', () => console.error('Monitor connection ended'));
    notificationMonitorBus = monitorBus;
    console.log('OS notification monitor active');
  } catch (error) {
    console.error('Notification monitor error:', error.message);
  }
}

app.whenReady().then(() => {
  reminderSystem = registerReminderIpc({
    getMainWindow: () => mainWindow,
    userDataPath: app.getPath('userData'),
    onBeforeFire: pauseMediaForReminder,
    onResolved: () => resumeMediaAfterReminder(),
  });
  createWindow();
  reminderSystem.start();
  initDBus().finally(() => {
    initNotifications();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  if (reminderSystem) {
    reminderSystem.stop();
    reminderSystem = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
