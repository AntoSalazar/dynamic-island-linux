import { useCallback, useEffect, useRef, useState } from 'react';
import type { WheelEvent as ReactWheelEvent } from 'react';
import { AnimatePresence } from 'framer-motion';
import {
  IslandState,
  Reminder,
  ReminderCreatePayload,
  ReminderFireEvent,
  ReminderParseResult,
} from '../types';
import {
  DIMENSIONS,
  COMPACT_TIMER_DIMENSIONS,
  AUTO_COLLAPSE_DELAY,
  SUCCESS_STATE_DELAY,
  NOTIFICATION_AUTO_DISMISS_DELAY,
} from '../utils/constants';
import { formatReminderTime } from '../utils/time';
import { useMusicPlayer } from '../hooks/useMusicPlayer';
import { useProgress } from '../hooks/useProgress';
import { useReminders } from '../hooks/useReminders';
import { useNotifications } from '../hooks/useNotifications';
import { useTimer, parseTimerInput } from '../hooks/useTimer';
import { CompactView } from './CompactView';
import { MusicView } from './MusicView';
import { Expandable } from './ui/expandable';
import { IslandPager } from './ui/IslandPager';
import { useAlarmSound } from '../hooks/useAlarmSound';
import { NotificationToast } from './NotificationToast';
import { ReminderInput } from './reminders/ReminderInput';
import { ReminderConfirm } from './reminders/ReminderConfirm';
import { ReminderSuccess } from './reminders/ReminderSuccess';
import { ReminderNotification } from './reminders/ReminderNotification';
import { UpcomingList } from './reminders/UpcomingList';
import { TimerAlarm } from './timer/TimerAlarm';

const REMINDER_STATES = new Set<IslandState>([
  IslandState.NOTIFICATION,
  IslandState.REMINDER_INPUT,
  IslandState.REMINDER_CONFIRM,
  IslandState.REMINDER_SUCCESS,
  IslandState.UPCOMING,
]);

const PARSE_ERRORS: Record<string, string> = {
  empty_input: 'Type a reminder or a timer.',
  missing_task: 'Add what you want to be reminded about.',
  missing_time: 'Add a time, date, or duration.',
  invalid_time: 'That time could not be understood.',
  input_too_long: 'Keep it under 500 characters.',
  unavailable: 'Assistant is not available right now.',
};

function pageIndexForState(state: IslandState) {
  if (state === IslandState.REMINDER_INPUT || state === IslandState.REMINDER_CONFIRM || state === IslandState.REMINDER_SUCCESS) return 1;
  if (state === IslandState.UPCOMING) return 2;
  return 0;
}

function pageStatesFor(hasTrack: boolean) {
  return [
    hasTrack ? IslandState.MUSIC : IslandState.COMPACT,
    IslandState.REMINDER_INPUT,
    IslandState.UPCOMING,
  ];
}

export function DynamicIsland() {
  const [state, setState] = useState<IslandState>(IslandState.COMPACT);
  const [manuallyCollapsed, setManuallyCollapsed] = useState(false);
  const [draftInput, setDraftInput] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedDraft, setParsedDraft] = useState<ReminderParseResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<{ task: string; atText: string } | null>(null);
  const [activeReminder, setActiveReminder] = useState<ReminderFireEvent | null>(null);
  const [timerAlarm, setTimerAlarm] = useState<{ durationMs: number } | null>(null);
  const pausedByTimerRef = useRef(false);

  const autoCollapseRef = useRef<number | null>(null);
  const successTimerRef = useRef<number | null>(null);
  const notificationTimerRef = useRef<number | null>(null);
  const stateRef = useRef<IslandState>(IslandState.COMPACT);
  const lastComposerTokenRef = useRef(0);
  const processedFireEventRef = useRef<string | null>(null);
  const processedOpenIdRef = useRef<string | null>(null);
  const wheelLockRef = useRef(0);

  const { currentTrack, volume, playPause, next, previous, toggleMute, setVolumeLevel, pause, play } = useMusicPlayer();
  const { play: playAlarm, stop: stopAlarm } = useAlarmSound();
  const position = useProgress(currentTrack);
  const {
    reminders,
    fireEvent,
    clearFireEvent,
    openRequestId,
    clearOpenRequest,
    composerToken,
    parseReminder,
    createReminder,
    updateReminder,
    completeReminder,
    dismissReminder,
    deleteReminder,
    snoozeReminder,
  } = useReminders();
  const { toast, dismissToast } = useNotifications();
  const timer = useTimer(() => {});
  const timerDoneHandledRef = useRef(false);

  const clearAutoCollapse = useCallback(() => {
    if (autoCollapseRef.current !== null) window.clearTimeout(autoCollapseRef.current);
    autoCollapseRef.current = null;
  }, []);

  const clearSuccessTimer = useCallback(() => {
    if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    successTimerRef.current = null;
  }, []);

  const clearNotificationTimer = useCallback(() => {
    if (notificationTimerRef.current !== null) window.clearTimeout(notificationTimerRef.current);
    notificationTimerRef.current = null;
  }, []);

  const changeState = useCallback((newState: IslandState) => {
    if (stateRef.current === newState) return;
    if (newState !== IslandState.REMINDER_SUCCESS) clearSuccessTimer();
    if (newState !== IslandState.NOTIFICATION) clearNotificationTimer();
    clearAutoCollapse();
    stateRef.current = newState;
    setState(newState);
  }, [clearAutoCollapse, clearNotificationTimer, clearSuccessTimer]);

  const returnToDefault = useCallback(() => {
    if (currentTrack && currentTrack.playing && !manuallyCollapsed) {
      changeState(IslandState.MUSIC);
    } else {
      changeState(IslandState.COMPACT);
    }
  }, [changeState, currentTrack, manuallyCollapsed]);

  const openComposer = useCallback((value = '') => {
    setDraftInput(value);
    setParseError(null);
    setParsedDraft(null);
    changeState(IslandState.REMINDER_INPUT);
  }, [changeState]);

  const closeReminderView = useCallback(() => {
    setParseError(null);
    setParsedDraft(null);
    setActiveReminder(null);
    stopAlarm();
    returnToDefault();
  }, [returnToDefault, stopAlarm]);

  const goToPage = useCallback((index: number) => {
    const pages = pageStatesFor(Boolean(currentTrack));
    const clamped = Math.max(0, Math.min(pages.length - 1, index));
    const target = pages[clamped];
    if (target === IslandState.REMINDER_INPUT) {
      openComposer(draftInput);
      return;
    }
    changeState(target);
  }, [changeState, currentTrack, draftInput, openComposer]);

  const openNowPlaying = useCallback(() => goToPage(0), [goToPage]);

  const handleWheel = useCallback((event: ReactWheelEvent<HTMLDivElement>) => {
    if (state === IslandState.NOTIFICATION || state === IslandState.REMINDER_CONFIRM) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 420) return;

    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (Math.abs(delta) < 6) return;
    const direction = delta > 0 ? 1 : -1;

    const target = event.target as HTMLElement;
    const scrollContainer = target.closest?.('[data-island-scroll]') as HTMLElement | null;
    if (scrollContainer) {
      const atTop = scrollContainer.scrollTop <= 0;
      const atBottom = scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 1;
      if ((direction > 0 && !atBottom) || (direction < 0 && !atTop)) return;
    }

    const currentIndex = pageIndexForState(state);
    const nextIndex = Math.max(0, Math.min(2, currentIndex + direction));
    if (nextIndex === currentIndex) return;

    wheelLockRef.current = now;
    goToPage(nextIndex);
  }, [goToPage, state]);

  useEffect(() => {
    if (!currentTrack) return;
    if (currentTrack.playing && state === IslandState.COMPACT && !manuallyCollapsed) {
      changeState(IslandState.MUSIC);
      setManuallyCollapsed(false);
    } else if (!currentTrack.playing && state === IslandState.MUSIC) {
      clearAutoCollapse();
      autoCollapseRef.current = window.setTimeout(() => {
        changeState(IslandState.COMPACT);
        setManuallyCollapsed(false);
      }, AUTO_COLLAPSE_DELAY);
    }
  }, [changeState, clearAutoCollapse, currentTrack, manuallyCollapsed, state]);

  useEffect(() => {
    if (!fireEvent) return;
    const key = `${fireEvent.reminder.id}:${fireEvent.firedAt}:${fireEvent.type}`;
    if (processedFireEventRef.current === key) {
      clearFireEvent();
      return;
    }
    processedFireEventRef.current = key;
    setActiveReminder(fireEvent);
    changeState(IslandState.NOTIFICATION);
    playAlarm();
    clearFireEvent();
    clearNotificationTimer();
    notificationTimerRef.current = window.setTimeout(() => {
      setActiveReminder(null);
      stopAlarm();
      returnToDefault();
    }, NOTIFICATION_AUTO_DISMISS_DELAY);
  }, [changeState, clearFireEvent, clearNotificationTimer, fireEvent, playAlarm, returnToDefault, stopAlarm]);

  useEffect(() => {
    if (!openRequestId) return;
    if (processedOpenIdRef.current === openRequestId) {
      clearOpenRequest();
      return;
    }
    const reminder = reminders.find((item) => item.id === openRequestId);
    processedOpenIdRef.current = openRequestId;
    clearOpenRequest();
    if (!reminder) return;
    setActiveReminder({
      type: reminder.effectiveAt < Date.now() ? 'missed' : 'due',
      missed: reminder.effectiveAt < Date.now(),
      reminder,
      firedAt: reminder.effectiveAt,
    });
    changeState(IslandState.NOTIFICATION);
  }, [changeState, clearOpenRequest, openRequestId, reminders]);

  useEffect(() => {
    if (composerToken === 0 || composerToken === lastComposerTokenRef.current) return;
    lastComposerTokenRef.current = composerToken;
    openComposer('');
  }, [composerToken, openComposer]);

  useEffect(() => () => {
    clearAutoCollapse();
    clearSuccessTimer();
    clearNotificationTimer();
  }, [clearAutoCollapse, clearNotificationTimer, clearSuccessTimer]);

  const saveReminder = useCallback(async (payload: ReminderCreatePayload) => {
    const result = await createReminder(payload);
    if (!result.ok || !result.reminder) {
      setParseError(result.error || 'Could not save the reminder.');
      changeState(IslandState.REMINDER_INPUT);
      return;
    }
    setSuccess({
      task: result.reminder.task,
      atText: formatReminderTime(result.reminder.scheduledAt),
    });
    changeState(IslandState.REMINDER_SUCCESS);
    clearSuccessTimer();
    successTimerRef.current = window.setTimeout(() => {
      setSuccess(null);
      returnToDefault();
    }, SUCCESS_STATE_DELAY);
  }, [changeState, clearSuccessTimer, createReminder, returnToDefault]);

  const handleInputSubmit = useCallback(async (input: string) => {
    const raw = input.trim();
    if (!raw) return;
    setBusy(true);
    setParseError(null);

    const isTimerIntent = /\b(timer|countdown|stopwatch)\b/i.test(raw);
    const timerSource = raw
      .replace(/\b(set\s+(a\s+)?)?(timer|countdown)\b/gi, ' ')
      .replace(/\b(for|in)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim() || raw;
    const timerMs = parseTimerInput(timerSource) ?? parseTimerInput(raw);

    if (timerMs && (isTimerIntent || !/\b(remind|reminder|at\s+\d|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(raw) || /^\d/.test(raw))) {
      timerDoneHandledRef.current = false;
      timer.start(timerMs, raw);
      setBusy(false);
      setDraftInput('');
      returnToDefault();
      return;
    }

    const parsed = await parseReminder(raw);
    setBusy(false);

    if (!parsed.ok || !parsed.task || !parsed.scheduledAt) {
      if (timerMs) {
        timerDoneHandledRef.current = false;
        timer.start(timerMs, raw);
        setDraftInput('');
        returnToDefault();
        return;
      }
      setParseError(PARSE_ERRORS[parsed.error || ''] || 'Try a reminder ("remind me to call at 5pm") or a timer ("timer 10m").');
      return;
    }

    setDraftInput(raw);
    if (parsed.ambiguous && parsed.candidates && parsed.candidates.length > 1) {
      setParsedDraft(parsed);
      changeState(IslandState.REMINDER_CONFIRM);
      return;
    }

    await saveReminder({
      task: parsed.task,
      scheduledAt: parsed.scheduledAt,
      recurrence: parsed.recurrence || null,
    });
  }, [changeState, parseReminder, returnToDefault, saveReminder, timer]);

  const handleConfirmSave = useCallback(async (candidateIndex: number) => {
    if (!parsedDraft || !parsedDraft.task) return;
    const candidate = parsedDraft.candidates?.[candidateIndex];
    if (!candidate) return;
    await saveReminder({
      task: parsedDraft.task,
      scheduledAt: candidate.at,
      recurrence: parsedDraft.recurrence || null,
    });
    setParsedDraft(null);
  }, [parsedDraft, saveReminder]);

  const handleDone = useCallback(async () => {
    if (!activeReminder) return;
    await completeReminder(activeReminder.reminder.id);
    clearNotificationTimer();
    closeReminderView();
  }, [activeReminder, clearNotificationTimer, closeReminderView, completeReminder]);

  const handleSnooze = useCallback(async (minutes: number) => {
    if (!activeReminder) return;
    await snoozeReminder(activeReminder.reminder.id, minutes);
    clearNotificationTimer();
    closeReminderView();
  }, [activeReminder, clearNotificationTimer, closeReminderView, snoozeReminder]);

  const handleDismiss = useCallback(async () => {
    if (!activeReminder) return;
    await dismissReminder(activeReminder.reminder.id);
    clearNotificationTimer();
    closeReminderView();
  }, [activeReminder, clearNotificationTimer, closeReminderView, dismissReminder]);

  const handleReschedule = useCallback(() => {
    if (!activeReminder) return;
    clearNotificationTimer();
    stopAlarm();
    openComposer(activeReminder.reminder.task);
  }, [activeReminder, clearNotificationTimer, openComposer, stopAlarm]);

  const handleEdit = useCallback(async (reminder: Reminder, text: string) => {
    const parsed = await parseReminder(text);
    if (!parsed.ok || !parsed.task || !parsed.scheduledAt) return;
    await updateReminder(reminder.id, {
      task: parsed.task,
      scheduledAt: parsed.scheduledAt,
      recurrence: parsed.recurrence || null,
    });
  }, [parseReminder, updateReminder]);

  const stopTimerAlarm = useCallback(() => {
    setTimerAlarm(null);
    timerDoneHandledRef.current = false;
    stopAlarm();
    if (pausedByTimerRef.current) {
      pausedByTimerRef.current = false;
      play().catch(() => {});
    }
  }, [play, stopAlarm]);

  const handleTimerDone = useCallback(() => {
    const durationMs = timer.timer.durationMs || 0;
    clearNotificationTimer();
    setActiveReminder(null);
    setTimerAlarm({ durationMs });
    changeState(IslandState.NOTIFICATION);
    stopAlarm();
    playAlarm();
    if (currentTrack?.playing) {
      pausedByTimerRef.current = true;
      pause().catch(() => {});
    }
  }, [changeState, clearNotificationTimer, currentTrack?.playing, pause, playAlarm, stopAlarm, timer.timer.durationMs]);

  useEffect(() => {
    const done = !timer.timer.running && timer.timer.remainingMs === 0 && timer.timer.durationMs > 0;
    if (done && !timerDoneHandledRef.current && !timerAlarm) {
      timerDoneHandledRef.current = true;
      handleTimerDone();
    }
    if (!done) timerDoneHandledRef.current = false;
  }, [handleTimerDone, timer.timer.durationMs, timer.timer.remainingMs, timer.timer.running, timerAlarm]);

  const handleClick = useCallback(() => {
    if (REMINDER_STATES.has(state)) return;
    if (state === IslandState.COMPACT && currentTrack) {
      changeState(IslandState.MUSIC);
      setManuallyCollapsed(false);
    } else if (state === IslandState.MUSIC) {
      changeState(IslandState.COMPACT);
      setManuallyCollapsed(true);
    } else if (state === IslandState.COMPACT) {
      openComposer('');
    }
  }, [changeState, currentTrack, openComposer, state]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !REMINDER_STATES.has(state)) return;
      if (state === IslandState.NOTIFICATION) {
        clearNotificationTimer();
      }
      closeReminderView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearNotificationTimer, closeReminderView, state]);

const toastMode = toast !== null;
const timerActive = timer.timer.remainingMs > 0 || timer.timer.running;
const timerCompact = timerActive && state === IslandState.COMPACT && !toastMode && !activeReminder && !timerAlarm;
const baseDims = DIMENSIONS[state];
// Pill-style toast overlay for OS notifications (same pill as alarm)
const pillToast = (toastMode && state !== IslandState.NOTIFICATION) || (timerAlarm !== null && state !== IslandState.NOTIFICATION);
const expandedSize = pillToast ? DIMENSIONS[IslandState.NOTIFICATION] : baseDims;
const collapsedSize = timerCompact ? COMPACT_TIMER_DIMENSIONS : DIMENSIONS[IslandState.COMPACT];
const isExpanded = state !== IslandState.COMPACT || pillToast;
const pendingCount = reminders.filter((reminder) => reminder.status === "pending").length;
const showPager = state !== IslandState.NOTIFICATION && !pillToast;
// Purple outline when toast is active, island-alarm for NOTIFICATION state
const islandClass = `${state === IslandState.NOTIFICATION ? 'island-alarm' : ''} ${pillToast ? 'notification-outline pulse-glow' : ''} bg-black`;

  return (
    <div className="w-full h-full flex items-start justify-center">
      <Expandable
        isExpanded={isExpanded}
        collapsedSize={collapsedSize}
        expandedSize={expandedSize}
        className={islandClass}
        onClick={handleClick}
        onWheel={handleWheel}
        borderRadius={{
          collapsed: '22px',
          expanded: (state === IslandState.NOTIFICATION || pillToast) ? '32px' : '24px',
        }}
      >
        <div className={`w-full h-full ${(state === IslandState.NOTIFICATION || pillToast) ? 'pr-1' : 'pr-3'}`}>
        <AnimatePresence mode="wait" initial={false}>
          {state === IslandState.COMPACT && (
            <CompactView
              key="compact"
              track={currentTrack}
              isVisible={true}
              pendingCount={pendingCount}
              timerRemainingMs={timerActive ? timer.timer.remainingMs : null}
              timerRunning={timer.timer.running}
            />
          )}

          {state === IslandState.MUSIC && currentTrack && (
            <MusicView
              key="music"
              track={currentTrack}
              position={position}
              isVisible={true}
              isMuted={volume.muted}
              volume={volume.volume}
              onPlayPause={playPause}
              onPrevious={previous}
              onNext={next}
              onToggleMute={toggleMute}
              onVolumeChange={setVolumeLevel}
            />
          )}

          {state === IslandState.NOTIFICATION && activeReminder && (
            <ReminderNotification
              key="notification"
              reminder={activeReminder.reminder}
              eventType={activeReminder.type}
              firedAt={activeReminder.firedAt}
              onDone={handleDone}
              onSnooze={handleSnooze}
              onDismiss={handleDismiss}
              onReschedule={handleReschedule}
            />
          )}

          {state === IslandState.NOTIFICATION && !activeReminder && timerAlarm && (
            <TimerAlarm
              key="timer-alarm"
              durationMs={timerAlarm.durationMs}
              onStop={() => { stopTimerAlarm(); timer.reset(); closeReminderView(); }}
              onAddMinute={() => { stopTimerAlarm(); timer.addMinute(); if (!timer.timer.running) timer.resume(); closeReminderView(); }}
            />
          )}

          {state === IslandState.REMINDER_INPUT && (
            <ReminderInput
              key="reminder-input"
              track={currentTrack}
              pendingCount={pendingCount}
              onOpenNowPlaying={openNowPlaying}
              initialValue={draftInput}
              error={parseError}
              busy={busy}
              onSubmit={handleInputSubmit}
              onCancel={closeReminderView}
              onOpenUpcoming={() => changeState(IslandState.UPCOMING)}
            />
          )}

          {state === IslandState.REMINDER_CONFIRM && parsedDraft && (
            <ReminderConfirm
              key="reminder-confirm"
              track={currentTrack}
              pendingCount={pendingCount}
              onOpenNowPlaying={openNowPlaying}
              task={parsedDraft.task || ''}
              candidates={parsedDraft.candidates || []}
              onSave={handleConfirmSave}
              onCancel={closeReminderView}
            />
          )}

          {state === IslandState.REMINDER_SUCCESS && success && (
            <ReminderSuccess key="reminder-success" task={success.task} atText={success.atText} />
          )}

          {state === IslandState.UPCOMING && (
            <UpcomingList
              key="upcoming"
              track={currentTrack}
              pendingCount={pendingCount}
              onOpenNowPlaying={openNowPlaying}
              reminders={reminders}
              timer={timer.timer}
              onClose={closeReminderView}
              onComplete={completeReminder}
              onSnooze={snoozeReminder}
              onDelete={deleteReminder}
              onEdit={handleEdit}
              onPauseTimer={timer.pause}
              onResumeTimer={timer.resume}
              onResetTimer={() => { timerDoneHandledRef.current = false; timer.reset(); }}
              onAddTimerMinute={timer.addMinute}
            />
          )}
        </AnimatePresence>
        </div>

        <AnimatePresence>
          {pillToast && timerAlarm && (
            <div key="timer-pill" className="absolute inset-0 z-30 flex items-center px-3 pointer-events-auto">
              <TimerAlarm
                durationMs={timerAlarm.durationMs}
                onStop={() => { stopTimerAlarm(); timer.reset(); }}
                onAddMinute={() => { stopTimerAlarm(); timer.addMinute(); if (!timer.timer.running) timer.resume(); }}
              />
            </div>
          )}
          {pillToast && !timerAlarm && toast && (
            <NotificationToast
              key={`${toast.id ?? 0}-${toast.title}-${toast.body}`}
              notification={toast}
              onDismiss={dismissToast}
            />
          )}
        </AnimatePresence>

        {showPager && (
          <IslandPager count={3} activeIndex={pageIndexForState(state)} onSelect={goToPage} />
        )}
      </Expandable>
    </div>
  );
}
