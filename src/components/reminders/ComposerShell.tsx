import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { TrackInfo } from '../../types';
import { CompactView } from '../CompactView';

interface ComposerShellProps {
  track: TrackInfo | null;
  pendingCount: number;
  onOpenNowPlaying: () => void;
  children: ReactNode;
}

const shellVariants = {
  hidden: {},
  visible: {},
  exit: {},
};

const pillVariants = {
  hidden: { y: 14, scale: 0.94, opacity: 0 },
  visible: {
    y: 0,
    scale: 1,
    opacity: 1,
    transition: { type: 'spring' as const, stiffness: 280, damping: 24 },
  },
  exit: { y: 8, opacity: 0, transition: { duration: 0.18 } },
};

const panelVariants = {
  hidden: { y: -10, opacity: 0 },
  visible: {
    y: 0,
    opacity: 1,
    transition: { delay: 0.05, duration: 0.24, ease: [0.25, 0.1, 0.25, 1] as [number, number, number, number] },
  },
  exit: { y: -6, opacity: 0, transition: { duration: 0.16 } },
};

export function ComposerShell({ track, pendingCount, onOpenNowPlaying, children }: ComposerShellProps) {
  return (
    <motion.div
      className="w-full h-full flex flex-col gap-2"
      variants={shellVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
    >
      <motion.button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpenNowPlaying();
        }}
        className="h-11 w-full flex-shrink-0 rounded-[22px] overflow-hidden bg-black border border-white/10 shadow-[0_2px_10px_rgba(0,0,0,0.45)] hover:border-white/20 transition-colors"
        variants={pillVariants}
        aria-label="Back to now playing"
        title="Back to now playing"
      >
        <CompactView track={track} isVisible={true} pendingCount={pendingCount} />
      </motion.button>

      <motion.div
        className="relative flex-1 min-h-0 overflow-hidden flex flex-col rounded-[22px] border border-white/12 bg-gradient-to-b from-white/[0.11] to-white/[0.04] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_8px_24px_rgba(0,0,0,0.28)] px-3 pb-2.5 pt-3"
        variants={panelVariants}
      >
        <div className="absolute left-1/2 top-1.5 h-1 w-8 -translate-x-1/2 rounded-full bg-white/25" />
        {children}
      </motion.div>
    </motion.div>
  );
}
