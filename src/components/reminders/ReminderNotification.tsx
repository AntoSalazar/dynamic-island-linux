import { useState } from 'react';
import { motion } from 'framer-motion';
import { BellRing, Check, X } from 'lucide-react';
import { Reminder } from '../../types';
import { formatReminderTime } from '../../utils/time';

interface ReminderNotificationProps {
  reminder: Reminder;
  eventType: 'due' | 'missed' | 'snooze';
  firedAt: number;
  onDone: () => void;
  onSnooze: (minutes: number) => void;
  onDismiss: () => void;
  onReschedule: () => void;
}

export function ReminderNotification({
  reminder,
  eventType,
  firedAt,
  onDone,
  onSnooze,
  onDismiss,
  onReschedule: _onReschedule,
}: ReminderNotificationProps) {
  const [snoozed, setSnoozed] = useState(false);
  const heading =
    eventType === 'missed' ? 'Missed reminder' : eventType === 'snooze' ? 'Snooze finished' : 'Reminder due';
  const timeLabel = formatReminderTime(eventType === 'snooze' ? firedAt : reminder.scheduledAt);

  return (
    <motion.div
      className="w-full h-full flex items-center gap-2 px-1"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
        <motion.span
          className="inline-flex"
          animate={{ rotate: [0, -8, 8, -8, 8, 0] }}
          transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
        >
          <BellRing size={16} />
        </motion.span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-amber-300/90 font-semibold">
          <span className="truncate">{heading}</span>
          <span className="text-white/35 normal-case tracking-normal">· {timeLabel}</span>
        </div>
        <div className="truncate text-[13px] font-medium text-white leading-tight">{reminder.task}</div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          disabled={snoozed}
          onClick={(e) => {
            e.stopPropagation();
            if (snoozed) return;
            setSnoozed(true);
            setTimeout(() => onSnooze(10), 350);
          }}
          className={`h-8 rounded-full px-2.5 text-[11px] font-medium transition-colors ${snoozed ? 'bg-purple-500/30 text-purple-200' : 'bg-white/10 text-white hover:bg-white/15'}`}
          title="Snooze 10m"
        >
          {snoozed ? 'Snoozed' : '10m'}
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDone(); }}
          className="h-8 w-8 flex items-center justify-center rounded-full bg-emerald-500/90 text-white hover:bg-emerald-500 transition-colors"
          aria-label="Done"
          title="Done"
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDismiss(); }}
          className="h-8 w-8 flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors"
          aria-label="Dismiss"
          title="Dismiss"
        >
          <X size={14} />
        </button>
      </div>
    </motion.div>
  );
}
