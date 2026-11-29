import { useCallback, useEffect, useRef, useState } from 'react';

export interface TimerState {
  durationMs: number;
  remainingMs: number;
  running: boolean;
  label: string;
  endsAt: number | null;
}

const STORAGE_KEY = 'dynamic-island-timer';

function loadTimer(): TimerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { durationMs: 0, remainingMs: 0, running: false, label: '', endsAt: null };
    const t = JSON.parse(raw) as TimerState;
    if (t.running && t.endsAt) {
      const rem = Math.max(0, t.endsAt - Date.now());
      return { ...t, remainingMs: rem, running: rem > 0, endsAt: rem > 0 ? t.endsAt : null };
    }
    return t;
  } catch {
    return { durationMs: 0, remainingMs: 0, running: false, label: '', endsAt: null };
  }
}

function saveTimer(t: TimerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(t)); } catch {}
}

export function parseTimerInput(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  // HH:MM:SS or MM:SS
  const colon = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colon) {
    if (colon[3] !== undefined) {
      const h = +colon[1], m = +colon[2], sec = +colon[3];
      if (m > 59 || sec > 59) return null;
      const ms = ((h * 60 + m) * 60 + sec) * 1000;
      return ms > 0 ? ms : null;
    }
    const m = +colon[1], sec = +colon[2];
    if (sec > 59) return null;
    const ms = (m * 60 + sec) * 1000;
    return ms > 0 ? ms : null;
  }
  // 1h 3m 5s / 1hr 3mins 5secs
  let total = 0;
  let matched = false;
  const re = /(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    matched = true;
    const val = parseFloat(m[1]);
    const unit = m[2];
    if (unit.startsWith('h')) total += val * 3600000;
    else if (unit.startsWith('m')) total += val * 60000;
    else total += val * 1000;
  }
  if (matched && total > 0) return Math.round(total);
  // plain number = minutes
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const mins = parseFloat(s);
    if (mins > 0) return Math.round(mins * 60000);
  }
  return null;
}

export function formatTimer(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useTimer(onFinish?: () => void) {
  const [timer, setTimer] = useState<TimerState>(loadTimer);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  useEffect(() => { saveTimer(timer); }, [timer]);

  useEffect(() => {
    if (!timer.running || !timer.endsAt) return;
    finishedRef.current = false;
    const tick = () => {
      const rem = Math.max(0, (timer.endsAt as number) - Date.now());
      if (rem <= 0) {
        if (!finishedRef.current) {
          finishedRef.current = true;
          setTimer((t) => ({ ...t, remainingMs: 0, running: false, endsAt: null }));
          onFinishRef.current?.();
        }
      } else {
        setTimer((t) => (t.running ? { ...t, remainingMs: rem } : t));
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [timer.running, timer.endsAt]);

  const start = useCallback((durationMs: number, label = '') => {
    const endsAt = Date.now() + durationMs;
    finishedRef.current = false;
    setTimer({ durationMs, remainingMs: durationMs, running: true, label, endsAt });
  }, []);

  const pause = useCallback(() => {
    setTimer((t) => {
      if (!t.running) return t;
      const rem = Math.max(0, (t.endsAt ?? Date.now()) - Date.now());
      return { ...t, remainingMs: rem, running: false, endsAt: null };
    });
  }, []);

  const resume = useCallback(() => {
    setTimer((t) => {
      if (t.running || t.remainingMs <= 0) return t;
      return { ...t, running: true, endsAt: Date.now() + t.remainingMs };
    });
  }, []);

  const reset = useCallback(() => {
    finishedRef.current = false;
    setTimer({ durationMs: 0, remainingMs: 0, running: false, label: '', endsAt: null });
  }, []);

  const addMinute = useCallback(() => {
    finishedRef.current = false;
    setTimer((t) => {
      if (t.durationMs <= 0 && t.remainingMs <= 0 && !t.running) return t;
      const add = 60000;
      if (t.running && t.endsAt) {
        return { ...t, durationMs: t.durationMs + add, remainingMs: t.remainingMs + add, endsAt: t.endsAt + add };
      }
      const remainingMs = t.remainingMs + add;
      return { ...t, durationMs: t.durationMs + add, remainingMs, running: true, endsAt: Date.now() + remainingMs };
    });
  }, []);

  return { timer, start, pause, resume, reset, addMinute };
}
