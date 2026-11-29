import { useCallback, useEffect, useState } from 'react';
import {
  Reminder,
  ReminderCreatePayload,
  ReminderFireEvent,
  ReminderParseResult,
  ReminderUpdatePayload,
} from '../types';

interface ActionResult {
  ok: boolean;
  reminder?: Reminder;
  error?: string;
}

const unavailable: ActionResult = { ok: false, error: 'unavailable' };

export function useReminders() {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [fireEvent, setFireEvent] = useState<ReminderFireEvent | null>(null);
  const [openRequestId, setOpenRequestId] = useState<string | null>(null);
  const [composerToken, setComposerToken] = useState(0);

  useEffect(() => {
    if (!window.electronAPI) return undefined;

    const unsubscribers = [
      window.electronAPI.onRemindersChanged((event) => setReminders(event.reminders || [])),
      window.electronAPI.onReminderFire((event) => setFireEvent(event)),
      window.electronAPI.onReminderOpen((event) => setOpenRequestId(event.id)),
      window.electronAPI.onOpenReminderComposer(() => setComposerToken((token) => token + 1)),
    ];

    window.electronAPI.listReminders()
      .then((result) => {
        if (result.ok) setReminders(result.reminders || []);
      })
      .catch(() => {});

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, []);

  const parseReminder = useCallback(async (input: string): Promise<ReminderParseResult> => {
    try {
      return await window.electronAPI.parseReminder(input);
    } catch {
      return { ok: false, error: 'unavailable' };
    }
  }, []);

  const createReminder = useCallback(async (payload: ReminderCreatePayload) => {
    try {
      return await window.electronAPI.createReminder(payload);
    } catch {
      return unavailable;
    }
  }, []);

  const updateReminder = useCallback(async (id: string, patch: ReminderUpdatePayload) => {
    try {
      return await window.electronAPI.updateReminder(id, patch);
    } catch {
      return unavailable;
    }
  }, []);

  const completeReminder = useCallback(async (id: string) => {
    try {
      return await window.electronAPI.completeReminder(id);
    } catch {
      return unavailable;
    }
  }, []);

  const dismissReminder = useCallback(async (id: string) => {
    try {
      return await window.electronAPI.dismissReminder(id);
    } catch {
      return unavailable;
    }
  }, []);

  const deleteReminder = useCallback(async (id: string) => {
    try {
      return await window.electronAPI.deleteReminder(id);
    } catch {
      return unavailable;
    }
  }, []);

  const snoozeReminder = useCallback(async (id: string, minutes: number) => {
    try {
      return await window.electronAPI.snoozeReminder(id, minutes);
    } catch {
      return unavailable;
    }
  }, []);

  return {
    reminders,
    fireEvent,
    clearFireEvent: useCallback(() => setFireEvent(null), []),
    openRequestId,
    clearOpenRequest: useCallback(() => setOpenRequestId(null), []),
    composerToken,
    parseReminder,
    createReminder,
    updateReminder,
    completeReminder,
    dismissReminder,
    deleteReminder,
    snoozeReminder,
    setReminders,
  };
}
