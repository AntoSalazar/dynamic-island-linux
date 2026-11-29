import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Flag, Loader2, Sparkles, Timer, X } from 'lucide-react';
import { TrackInfo } from '../../types';
import { ComposerShell } from './ComposerShell';

interface ReminderInputProps {
  track: TrackInfo | null;
  pendingCount: number;
  onOpenNowPlaying: () => void;
  initialValue?: string;
  error?: string | null;
  busy?: boolean;
  onSubmit: (input: string) => void;
  onCancel: () => void;
  onOpenUpcoming: () => void;
}

export function ReminderInput({
  track,
  pendingCount,
  onOpenNowPlaying,
  initialValue = '',
  error = null,
  busy = false,
  onSubmit,
  onCancel,
  onOpenUpcoming,
}: ReminderInputProps) {
  const [value, setValue] = useState(initialValue);
  const [showHint, setShowHint] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setValue(initialValue);
  }, [initialValue]);

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 150);
    return () => window.clearTimeout(timer);
  }, []);

  const canSubmit = Boolean(value.trim()) && !busy;

  const submit = () => {
    if (canSubmit) onSubmit(value.trim());
  };

  return (
    <ComposerShell
      track={track}
      pendingCount={pendingCount}
      onOpenNowPlaying={onOpenNowPlaying}
    >
      <div className="w-full flex-1 min-h-0 flex flex-col pt-2 pl-8">
        <div className="flex items-center justify-between flex-shrink-0">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenUpcoming();
            }}
            className="flex items-center gap-1.5 group min-w-0"
            aria-label="View reminders and timers"
            title="My reminders"
          >
            <span className="text-[16px] font-bold text-purple-400 leading-none truncate">Ask Luwa</span>
            <Sparkles size={14} className="text-purple-300 flex-shrink-0" />
            <ChevronDown
              size={14}
              className="text-purple-400/70 group-hover:text-purple-300 transition-colors flex-shrink-0"
            />
          </button>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onCancel();
            }}
            className="h-9 w-9 rounded-full flex items-center justify-center bg-red-500 text-white hover:bg-red-600 transition-colors flex-shrink-0 ml-2"
            aria-label="Cancel"
          >
            <X size={16} />
          </button>
        </div>

        <div className="mt-4 flex-1 min-h-0 flex flex-col">
          <textarea
            ref={inputRef}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
              if (event.key === 'Escape') onCancel();
            }}
            placeholder="Remind me… or set a timer…"
            title="Enter to send · Shift + Enter for a new line"
            className="w-full flex-1 min-h-[46px] resize-none bg-transparent text-[15px] leading-snug text-white placeholder:text-purple-400/60 outline-none"
            style={{ userSelect: 'text' }}
          />
          {error ? (
            <span className="text-[11px] text-red-400 leading-tight flex-shrink-0">{error}</span>
          ) : showHint ? (
            <span className="text-[11px] text-purple-300/80 leading-tight flex-shrink-0">
              Reminder: “call mom tomorrow 5pm” · Timer: “timer 1h 3m 5s”
            </span>
          ) : !value ? (
            <span className="text-[13px] text-white/30 leading-tight flex-shrink-0">Reminders and timers in one place</span>
          ) : null}
        </div>

        <div className="mt-2 flex items-end justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-1 rounded-full bg-white/10 px-1.5 py-1 border border-white/10 shadow-[0_2px_8px_rgba(0,0,0,0.3)]">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setShowHint((visible) => !visible);
                inputRef.current?.focus();
              }}
              className="h-8 w-8 rounded-[10px] flex items-center justify-center bg-purple-500 text-white hover:bg-purple-400 transition-colors"
              aria-label="Examples"
              title="Examples"
            >
              <Sparkles size={15} />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setValue((v) => (v.trim() ? v : 'timer 10m'));
                inputRef.current?.focus();
              }}
              className="h-8 w-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="Timer example"
              title="Timer example"
            >
              <Timer size={15} />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onOpenUpcoming();
              }}
              className="h-8 w-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="My reminders"
              title="My reminders"
            >
              <Flag size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              submit();
            }}
            disabled={!canSubmit}
            aria-label="Send"
            title="Send"
            className={`h-11 w-11 rounded-full flex items-center justify-center transition-all ${
              canSubmit
                ? 'bg-gradient-to-b from-purple-500 to-purple-600 text-white shadow-[0_4px_12px_rgba(168,85,247,0.4)] hover:scale-105'
                : 'bg-white/15 text-white/50'
            }`}
          >
            {busy ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Check size={18} strokeWidth={2.5} />
            )}
          </button>
        </div>
      </div>
    </ComposerShell>
  );
}
