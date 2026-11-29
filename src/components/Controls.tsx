import { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, SkipBack, SkipForward, Cast, Volume2, VolumeX } from 'lucide-react';

interface ControlsProps {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  onPlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
}

const buttonVariants = {
  rest: { scale: 1 },
  hover: { scale: 1.05 },
  tap: { scale: 0.95 },
};

export function Controls({
  isPlaying,
  isMuted,
  volume,
  onPlayPause,
  onPrevious,
  onNext,
  onToggleMute,
  onVolumeChange,
}: ControlsProps) {
  const [hovered, setHovered] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const volumePercent = Math.max(0, Math.min(100, Math.round((isMuted ? 0 : volume) * 100)));

  const setFromPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onVolumeChange(ratio);
  };

  return (
    <div className="flex items-center justify-between mt-auto pb-0.5">
      <div
        className="w-14 flex flex-col items-center gap-1 flex-shrink-0"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={(e) => e.stopPropagation()}
      >
        <motion.button
          variants={buttonVariants}
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute();
          }}
          className="h-8 w-8 rounded-full flex items-center justify-center text-white/70 hover:text-white transition-colors hover:bg-white/10"
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          title={isMuted ? 'Unmute' : 'Mute'}
        >
          {isMuted || volumePercent === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </motion.button>

        <div className="h-4 flex items-center justify-center w-full">
          <AnimatePresence mode="wait" initial={false}>
            {hovered ? (
              <motion.div
                key="slider"
                ref={trackRef}
                className="w-12 h-1.5 rounded-full bg-white/15 relative cursor-pointer overflow-hidden"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 2 }}
                onMouseDown={(e) => { e.stopPropagation(); setFromPointer(e.clientX); }}
                onMouseMove={(e) => { if (e.buttons === 1) setFromPointer(e.clientX); }}
                onClick={(e) => { e.stopPropagation(); setFromPointer(e.clientX); }}
              >
                <div className="absolute inset-y-0 left-0 bg-white/80 rounded-full" style={{ width: `${volumePercent}%` }} />
              </motion.div>
            ) : (
              <motion.span
                key="pct"
                className="text-[9px] text-white/45 leading-none"
                initial={{ opacity: 0, y: -2 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -2 }}
              >
                {isMuted ? 'Muted' : `${volumePercent}%`}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-1 justify-center">
        <motion.button
          variants={buttonVariants}
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          onClick={(e) => {
            e.stopPropagation();
            onPrevious();
          }}
          className="w-10 h-10 rounded-full flex items-center justify-center text-white transition-colors hover:bg-white/10"
        >
          <SkipBack size={20} />
        </motion.button>

        <motion.button
          variants={buttonVariants}
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          onClick={(e) => {
            e.stopPropagation();
            onPlayPause();
          }}
          className="w-12 h-12 rounded-full flex items-center justify-center text-white bg-white/15 hover:bg-white/25 transition-colors"
        >
          {isPlaying ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
        </motion.button>

        <motion.button
          variants={buttonVariants}
          initial="rest"
          whileHover="hover"
          whileTap="tap"
          onClick={(e) => {
            e.stopPropagation();
            onNext();
          }}
          className="w-10 h-10 rounded-full flex items-center justify-center text-white transition-colors hover:bg-white/10"
        >
          <SkipForward size={20} />
        </motion.button>
      </div>

      <motion.button
        variants={buttonVariants}
        initial="rest"
        whileHover="hover"
        whileTap="tap"
        onClick={(e) => e.stopPropagation()}
        className="w-10 h-10 rounded-full flex items-center justify-center text-white/70 hover:text-white transition-colors hover:bg-white/10 flex-shrink-0"
      >
        <Cast size={18} />
      </motion.button>
    </div>
  );
}
