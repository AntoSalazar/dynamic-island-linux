import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Clock3, X } from 'lucide-react';
import { ReminderCandidate, TrackInfo } from '../../types';
import { ComposerShell } from './ComposerShell';

interface ReminderConfirmProps {
  track: TrackInfo | null;
  pendingCount: number;
  onOpenNowPlaying: () => void;
  task: string;
  candidates: ReminderCandidate[];
  onSave: (candidateIndex: number) => void;
  onCancel: () => void;
}

export function ReminderConfirm({
  track,
  pendingCount,
  onOpenNowPlaying,
  task,
  candidates,
  onSave,
  onCancel,
}: ReminderConfirmProps) {
  const [selected, setSelected] = useState(0);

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
      >
        <div className="flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[16px] font-bold text-purple-400 leading-none truncate">Pick a time</span>
            <span className="text-[14px] leading-none flex-shrink-0">⏰</span>
          </div>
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

        <div className="text-[10px] text-white/40 leading-tight mt-1 flex-shrink-0 truncate">{task}</div>

        <div
          data-island-scroll
          className="mt-3 flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-1.5"
        >
          {candidates.map((candidate, index) => {
            const isSelected = selected === index;
            return (
              <button
                key={`${candidate.at}-${index}`}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setSelected(index);
                }}
                className={`w-full rounded-2xl backdrop-blur-sm border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${
                  isSelected
                    ? 'bg-purple-500/15 border-purple-400/40 text-white'
                    : 'bg-white/[0.07] border-white/12 text-white/80 hover:bg-white/10'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`h-8 w-8 rounded-full flex items-center justify-center flex-shrink-0 ${isSelected ? 'bg-purple-500/25 text-purple-200' : 'bg-white/10 text-white/50'}`}>
                    <Clock3 size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium truncate">{candidate.atText}</div>
                    {index === 0 && candidate.confidence >= 0.7 && (
                      <div className="text-[10px] text-purple-200/80 uppercase tracking-wide">Suggested</div>
                    )}
                  </div>
                </div>
                <span className={`h-6 w-6 rounded-full flex items-center justify-center flex-shrink-0 border ${isSelected ? 'bg-purple-500 border-purple-400 text-white' : 'border-white/20 text-transparent'}`}>
                  <Check size={12} />
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSave(selected);
          }}
          className="mt-2 h-9 w-full flex-shrink-0 rounded-full bg-gradient-to-b from-purple-500 to-purple-600 text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-[0_4px_12px_rgba(168,85,247,0.4)]"
        >
          <Check size={14} />
          Save Reminder
        </button>
      </motion.div>
    </ComposerShell>
  );
}
