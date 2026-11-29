import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bell, Timer } from 'lucide-react';
import { TrackInfo } from '../types';
import { CompactEqualizer } from './CompactEqualizer';
import { formatTimer } from '../hooks/useTimer';

interface CompactViewProps {
  track: TrackInfo | null;
  isVisible: boolean;
  pendingCount?: number;
  timerRemainingMs?: number | null;
  timerRunning?: boolean;
}

const CompactViewComponent = ({ track, pendingCount = 0, timerRemainingMs = null, timerRunning = false }: CompactViewProps) => {
  return (
    <motion.div
      className="w-full h-full flex items-center justify-center relative"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{
        duration: 0.4,
        ease: [0.25, 0.1, 0.25, 1]
      }}
    >
      <AnimatePresence mode="wait">
        {!track ? (
          <motion.div
            key="idle"
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="flex items-center justify-center gap-1.5"
          >
            <div
              className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-purple-500 to-pink-500"
              style={{ boxShadow: '0 0 12px rgba(168, 85, 247, 0.6)' }}
            />
            {timerRemainingMs != null && timerRemainingMs > 0 ? (
              <div className={`flex items-center gap-1 text-[11px] font-medium tabular-nums ${timerRunning ? 'text-purple-200' : 'text-white/60'}`}>
                <Timer size={11} className={timerRunning ? 'text-purple-300' : 'text-white/50'} />
                {formatTimer(timerRemainingMs)}
              </div>
            ) : pendingCount > 0 ? (
              <div className="flex items-center gap-0.5 text-[10px] text-purple-200/90">
                <Bell size={10} />
                {pendingCount}
              </div>
            ) : null}
          </motion.div>
        ) : (
          <motion.div
            key="music"
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="flex items-center gap-2.5 px-3 w-full"
          >
            {track.artUrl && (
              <img
                src={track.artUrl}
                alt="Album art"
                className="w-8 h-8 rounded-md object-cover shadow-md flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
              />
            )}
            <CompactEqualizer isPlaying={track.playing} />
            {timerRemainingMs != null && timerRemainingMs > 0 && (
              <div className={`ml-auto flex items-center gap-1 text-[10px] tabular-nums ${timerRunning ? 'text-purple-200/90' : 'text-white/55'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${timerRunning ? 'bg-purple-400 animate-pulse' : 'bg-white/35'}`} />
                {formatTimer(timerRemainingMs)}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export const CompactView = React.memo(CompactViewComponent);
