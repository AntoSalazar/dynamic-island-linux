import { motion } from 'framer-motion';
import { BellRing, Check } from 'lucide-react';
import { formatTimer } from '../../hooks/useTimer';

interface TimerAlarmProps {
  durationMs: number;
  onStop: () => void;
  onAddMinute: () => void;
}

export function TimerAlarm({ durationMs, onStop, onAddMinute }: TimerAlarmProps) {
  return (
    <motion.div
      className="w-full h-full flex items-center gap-2 px-1"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 300, damping: 26 }}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-300">
        <motion.span className="inline-flex" animate={{ rotate: [0, -8, 8, -8, 8, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}>
          <BellRing size={16} />
        </motion.span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-amber-300/90 font-semibold">
          <span className="truncate">Timer finished</span>
          <span className="text-white/35 normal-case tracking-normal">· {formatTimer(durationMs)}</span>
        </div>
        <div className="truncate text-[13px] font-medium text-white leading-tight">Time’s up</div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button type="button" onClick={(e) => { e.stopPropagation(); onAddMinute(); }}
          className="h-8 rounded-full bg-white/10 px-2.5 text-[11px] font-medium text-white hover:bg-white/15 transition-colors">
          +1m
        </button>
        <button type="button" onClick={(e) => { e.stopPropagation(); onStop(); }}
          className="h-8 w-8 flex items-center justify-center rounded-full bg-emerald-500/90 text-white hover:bg-emerald-500 transition-colors" aria-label="Stop">
          <Check size={14} />
        </button>
      </div>
    </motion.div>
  );
}
