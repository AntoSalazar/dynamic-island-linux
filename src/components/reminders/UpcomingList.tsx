import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Clock3, Pause, Pencil, Play, Plus, RotateCcw, Timer, Trash2, X } from 'lucide-react';
import { Reminder, TrackInfo } from '../../types';
import { formatReminderTime, formatRelativeTime } from '../../utils/time';
import { TimerState, formatTimer } from '../../hooks/useTimer';
import { ComposerShell } from './ComposerShell';

interface UpcomingListProps {
  track: TrackInfo | null;
  pendingCount: number;
  onOpenNowPlaying: () => void;
  reminders: Reminder[];
  timer: TimerState;
  onClose: () => void;
  onComplete: (id: string) => void;
  onSnooze: (id: string, minutes: number) => void;
  onDelete: (id: string) => void;
  onEdit: (reminder: Reminder, text: string) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onAddTimerMinute: () => void;
}

type Tab = 'upcoming' | 'overdue' | 'completed';

export function UpcomingList({
  track,
  pendingCount,
  onOpenNowPlaying,
  reminders,
  timer,
  onClose,
  onComplete,
  onSnooze,
  onDelete,
  onEdit,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onAddTimerMinute,
}: UpcomingListProps) {
  const [tab, setTab] = useState<Tab>('upcoming');
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [now, setNow] = useState(Date.now());

  const groups = useMemo(() => {
    const upcoming: Reminder[] = [];
    const overdue: Reminder[] = [];
    const completed: Reminder[] = [];
    for (const reminder of reminders) {
      if (reminder.status === 'pending') {
        if (reminder.effectiveAt < now) overdue.push(reminder);
        else upcoming.push(reminder);
      } else {
        completed.push(reminder);
      }
    }
    const byTime = (a: Reminder, b: Reminder) => a.effectiveAt - b.effectiveAt;
    return {
      upcoming: upcoming.sort(byTime),
      overdue: overdue.sort(byTime),
      completed: completed.sort((a, b) => (b.completedAt || b.effectiveAt) - (a.completedAt || a.effectiveAt)),
    };
  }, [reminders, now]);

  const visible = groups[tab];

  return (
    <ComposerShell
      track={track}
      pendingCount={pendingCount}
      onOpenNowPlaying={onOpenNowPlaying}
    >
      <motion.div
        className="w-full flex-1 min-h-0 flex flex-col pt-2 pl-8"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.24 }}
        onAnimationComplete={() => setNow(Date.now())}
      >
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[16px] font-bold text-purple-400 leading-none truncate">My Stuff</span>
            <span className="text-[14px] leading-none flex-shrink-0">📋</span>
          </div>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
            className="h-9 w-9 rounded-full flex items-center justify-center bg-red-500 text-white hover:bg-red-600 transition-colors flex-shrink-0 ml-2"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="text-[10px] text-white/40 leading-tight mt-1 flex-shrink-0">
          {pendingCount} reminder{pendingCount === 1 ? '' : 's'}{timer.remainingMs > 0 || timer.running ? ' · timer running' : ''}
        </div>

        <div className="mt-3 relative rounded-full backdrop-blur-xl bg-white/[0.07] border border-white/15 p-1 flex shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_16px_rgba(0,0,0,0.2)] flex-shrink-0">
          {(['upcoming', 'overdue', 'completed'] as Tab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setTab(item);
                setNow(Date.now());
              }}
              className="relative flex-1 h-7 rounded-full text-[10px] capitalize transition-colors z-10 flex items-center justify-center"
            >
              {tab === item && (
                <motion.span
                  layoutId="reminder-tab-pill"
                  className="absolute inset-0 rounded-full bg-gradient-to-b from-purple-500/40 to-purple-600/25 border border-purple-400/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_2px_8px_rgba(168,85,247,0.3)]"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span
                className={`relative ${
                  tab === item ? 'text-white' : 'text-white/45 group-hover:text-white/80'
                }`}
              >
                {item} · {groups[item].length}
              </span>
            </button>
          ))}
        </div>

        <div
          data-island-scroll
          className="mt-3 flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-1.5"
          onClick={(event) => event.stopPropagation()}
          style={{ userSelect: 'text' }}
        >
          {(timer.remainingMs > 0 || timer.running || timer.durationMs > 0) && (
            <div className="rounded-2xl backdrop-blur-sm bg-purple-500/10 border border-purple-400/25 px-3 py-2 flex items-center gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div className="h-8 w-8 rounded-full bg-purple-500/20 text-purple-300 flex items-center justify-center flex-shrink-0">
                <Timer size={14} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] text-white font-medium">Timer</div>
                <div className="text-[11px] text-purple-200/80 tabular-nums">{formatTimer(timer.remainingMs)} {timer.running ? 'left' : 'paused'}</div>
              </div>
              <div className="flex items-center gap-0.5 flex-shrink-0">
                <button type="button" onClick={(e) => { e.stopPropagation(); onAddTimerMinute(); }} className="h-7 w-7 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10" aria-label="Add minute"><Plus size={12} /></button>
                <button type="button" onClick={(e) => { e.stopPropagation(); timer.running ? onPauseTimer() : onResumeTimer(); }} className="h-7 w-7 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10" aria-label={timer.running ? 'Pause timer' : 'Resume timer'}>{timer.running ? <Pause size={12} /> : <Play size={12} />}</button>
                <button type="button" onClick={(e) => { e.stopPropagation(); onResetTimer(); }} className="h-7 w-7 flex items-center justify-center rounded-full text-white/55 hover:text-red-300 hover:bg-white/10" aria-label="Reset timer"><RotateCcw size={12} /></button>
              </div>
            </div>
          )}
          <motion.div
            key={tab}
            className="flex flex-col gap-1.5 min-h-full"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
          >
          {visible.length === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center gap-1 text-center">
              <Clock3 size={18} className="text-white/25" />
              <span className="text-[11px] text-white/35">Nothing here yet</span>
            </div>
          )}

          {visible.map((reminder) => (
            <div
              key={reminder.id}
              className="rounded-2xl backdrop-blur-sm bg-white/[0.07] border border-white/12 px-3 py-2 flex flex-col gap-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            >
              {editing?.id === reminder.id ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={editing.text}
                    onChange={(event) => setEditing({ id: reminder.id, text: event.target.value })}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter' && editing.text.trim()) {
                        onEdit(reminder, editing.text.trim());
                        setEditing(null);
                      }
                      if (event.key === 'Escape') setEditing(null);
                    }}
                    className="flex-1 min-w-0 h-7 rounded-lg bg-black/30 border border-white/15 px-2 text-[11px] text-white outline-none focus:border-purple-400/60"
                  />
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (editing.text.trim()) {
                        onEdit(reminder, editing.text.trim());
                        setEditing(null);
                      }
                    }}
                    className="px-2 h-7 rounded-full bg-purple-500/80 text-white text-[10px]"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] text-white truncate">{reminder.task}</div>
                    <div className="text-[10px] text-white/45 flex items-center gap-1.5">
                      <Clock3 size={10} />
                      {formatReminderTime(reminder.effectiveAt, now)}
                      <span>· {formatRelativeTime(reminder.effectiveAt, now)}</span>
                      {reminder.recurrence && (
                        <span className="text-purple-300/70 capitalize">{reminder.recurrence.frequency}</span>
                      )}
                      {reminder.status === 'dismissed' && <span className="text-white/35">dismissed</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    {reminder.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onComplete(reminder.id);
                          }}
                          className="h-7 w-7 flex items-center justify-center rounded-full text-white/45 hover:text-emerald-300 hover:bg-white/10 transition-colors"
                          aria-label="Complete"
                        >
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            onSnooze(reminder.id, 10);
                            setNow(Date.now());
                          }}
                          className="h-7 w-7 flex items-center justify-center rounded-full text-white/45 hover:text-purple-300 hover:bg-white/10 transition-colors"
                          aria-label="Snooze"
                        >
                          <Clock3 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditing({ id: reminder.id, text: reminder.task });
                          }}
                          className="h-7 w-7 flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/10 transition-colors"
                          aria-label="Edit"
                        >
                          <Pencil size={11} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDelete(reminder.id);
                      }}
                      className="h-7 w-7 flex items-center justify-center rounded-full text-white/40 hover:text-red-300 hover:bg-white/10 transition-colors"
                      aria-label="Delete"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          </motion.div>
        </div>
      </motion.div>
    </ComposerShell>
  );
}
