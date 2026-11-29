import { useState } from 'react';
import { motion } from 'framer-motion';
import { Pause, Play, Plus, RotateCcw, Timer, X } from 'lucide-react';
import { TrackInfo } from '../../types';
import { ComposerShell } from '../reminders/ComposerShell';
import { formatTimer, parseTimerInput } from '../../hooks/useTimer';

interface TimerPanelProps {
  track: TrackInfo | null;
  pendingCount: number;
  onOpenNowPlaying: () => void;
  remainingMs: number;
  durationMs: number;
  running: boolean;
  onStart: (ms: number) => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onAddMinute: () => void;
  onClose: () => void;
}

const PRESETS = [
  { label: '5m', ms: 5 * 60_000 },
  { label: '10m', ms: 10 * 60_000 },
  { label: '25m', ms: 25 * 60_000 },
  { label: '1h', ms: 60 * 60_000 },
];

export function TimerPanel({
  track, pendingCount, onOpenNowPlaying,
  remainingMs, durationMs, running,
  onStart, onPause, onResume, onReset, onAddMinute, onClose,
}: TimerPanelProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const active = durationMs > 0 || remainingMs > 0;
  const progress = durationMs > 0 ? Math.max(0, Math.min(1, remainingMs / durationMs)) : 0;

  const submit = (value: string) => {
    const ms = parseTimerInput(value);
    if (!ms) { setError('Use 1h 3m 5s or 01:03:05'); return; }
    setError(null);
    setInput('');
    onStart(ms);
  };

  return (
    <ComposerShell track={track} pendingCount={pendingCount} onOpenNowPlaying={onOpenNowPlaying}>
      <motion.div
        className="w-full flex-1 min-h-0 flex flex-col pt-2 pl-8"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ duration: 0.24 }}
      >
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[16px] font-bold text-purple-400 leading-none truncate">Timer</span>
            <Timer size={14} className="text-purple-300 flex-shrink-0" />
          </div>
          <button type="button" onClick={(e) => { e.stopPropagation(); onClose(); }}
            className="h-9 w-9 rounded-full flex items-center justify-center bg-red-500 text-white hover:bg-red-600 transition-colors flex-shrink-0 ml-2" aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="mt-3 flex-1 min-h-0 flex flex-col items-center justify-center gap-3">
          <div className="text-[36px] font-bold text-white tabular-nums leading-none tracking-tight">
            {formatTimer(active ? remainingMs : 0)}
          </div>
          <div className="w-full max-w-[260px] h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-full transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
          </div>

          {active ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={(e) => { e.stopPropagation(); onAddMinute(); }}
                className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/15 text-white text-[11px] font-medium flex items-center gap-1 transition-colors">
                <Plus size={13} />1m
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); running ? onPause() : onResume(); }}
                className="h-10 w-10 rounded-full bg-purple-500 hover:bg-purple-400 text-white flex items-center justify-center transition-colors">
                {running ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); onReset(); }}
                className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/15 text-white text-[11px] font-medium flex items-center gap-1 transition-colors">
                <RotateCcw size={13} />Reset
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                {PRESETS.map((p) => (
                  <button key={p.label} type="button" onClick={(e) => { e.stopPropagation(); onStart(p.ms); }}
                    className="h-8 px-3 rounded-full bg-white/[0.07] border border-white/12 text-white/80 text-[11px] hover:bg-white/12 transition-colors">
                    {p.label}
                  </button>
                ))}
              </div>
              <form className="w-full max-w-[280px] flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); submit(input); }}>
                <input
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setError(null); }}
                  onClick={(e) => e.stopPropagation()}
                  placeholder="1h 3m 5s"
                  className="flex-1 h-9 rounded-full bg-white/[0.07] border border-white/12 px-3 text-[12px] text-white placeholder:text-white/35 outline-none focus:border-purple-400/50"
                />
                <button type="submit" onClick={(e) => e.stopPropagation()}
                  className="h-9 px-4 rounded-full bg-gradient-to-b from-purple-500 to-purple-600 text-white text-[12px] font-semibold">
                  Start
                </button>
              </form>
              {error && <div className="text-[10px] text-red-400">{error}</div>}
            </>
          )}
        </div>
      </motion.div>
    </ComposerShell>
  );
}
