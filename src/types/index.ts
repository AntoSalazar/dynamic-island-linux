export interface TrackInfo {
  title: string;
  artist: string;
  album: string;
  artUrl: string;
  playing: boolean;
  position: number; // microseconds
  length: number; // microseconds
}

export interface NotificationInfo {
  title: string;
  body: string;
  appName?: string;
  appIcon?: string | null;
  id?: number;
}

export interface VolumeInfo {
  volume: number;
  muted: boolean;
}

export type ReminderStatus = 'pending' | 'completed' | 'dismissed';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';

export interface ReminderRecurrence {
  frequency: RecurrenceFrequency;
  weekday: number | null;
  period: string | null;
}

export interface Reminder {
  id: string;
  task: string;
  scheduledAt: number;
  createdAt: number;
  status: ReminderStatus;
  snoozedAt: number | null;
  lastNotifiedAt: number | null;
  completedAt: number | null;
  metadata: Record<string, unknown>;
  recurrence: ReminderRecurrence | null;
  effectiveAt: number;
}

export interface ReminderCandidate {
  at: number;
  atText: string;
  confidence: number;
}

export interface ReminderParseResult {
  ok: boolean;
  error?: string;
  task?: string;
  scheduledAt?: number;
  candidates?: ReminderCandidate[];
  ambiguous?: boolean;
  recurrence?: ReminderRecurrence | null;
  interpretation?: string;
}

export interface ReminderCreatePayload {
  task: string;
  scheduledAt: number;
  metadata?: Record<string, unknown>;
  recurrence?: ReminderRecurrence | null;
}

export interface ReminderUpdatePayload {
  task?: string;
  scheduledAt?: number;
  metadata?: Record<string, unknown>;
  recurrence?: ReminderRecurrence | null;
}

export interface ReminderFireEvent {
  type: 'due' | 'missed' | 'snooze';
  missed: boolean;
  reminder: Reminder;
  firedAt: number;
}

export interface ReminderChangedEvent {
  reminders: Reminder[];
}

export enum IslandState {
  COMPACT = 'compact',
  MUSIC = 'music',
  NOTIFICATION = 'notification',
  REMINDER_INPUT = 'reminder-input',
  REMINDER_CONFIRM = 'reminder-confirm',
  REMINDER_SUCCESS = 'reminder-success',
  UPCOMING = 'upcoming',
  TIMER = 'timer',
}

export interface IslandDimensions {
  width: number;
  height: number;
}

export interface ElectronAPI {
  expandIsland: (width: number, height: number) => void;
  onMusicUpdate: (callback: (track: TrackInfo) => void) => () => void;
  onVolumeUpdate: (callback: (volume: VolumeInfo) => void) => () => void;
  onNotification: (callback: (notification: NotificationInfo) => void) => () => void;
  mediaPlayPause: () => Promise<void>;
  mediaPause: () => Promise<{ ok: boolean }>;
  mediaPlay: () => Promise<{ ok: boolean }>;
  mediaNext: () => Promise<void>;
  mediaPrevious: () => Promise<void>;
  mediaToggleMute: () => Promise<{ ok: boolean; volume?: number; muted?: boolean }>;
  mediaSetVolume: (volume: number) => Promise<{ ok: boolean; volume?: number; muted?: boolean }>;
  parseReminder: (input: string) => Promise<ReminderParseResult>;
  createReminder: (payload: ReminderCreatePayload) => Promise<{ ok: boolean; reminder?: Reminder; error?: string }>;
  listReminders: () => Promise<{ ok: boolean; reminders: Reminder[]; error?: string }>;
  updateReminder: (id: string, patch: ReminderUpdatePayload) => Promise<{ ok: boolean; reminder?: Reminder; error?: string }>;
  completeReminder: (id: string) => Promise<{ ok: boolean; error?: string }>;
  dismissReminder: (id: string) => Promise<{ ok: boolean; error?: string }>;
  deleteReminder: (id: string) => Promise<{ ok: boolean; error?: string }>;
  snoozeReminder: (id: string, minutes: number) => Promise<{ ok: boolean; error?: string }>;
  onReminderFire: (callback: (event: ReminderFireEvent) => void) => () => void;
  onRemindersChanged: (callback: (event: ReminderChangedEvent) => void) => () => void;
  onReminderOpen: (callback: (event: { id: string }) => void) => () => void;
  onOpenReminderComposer: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
