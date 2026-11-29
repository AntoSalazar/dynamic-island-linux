import { motion } from 'framer-motion';

interface ReminderSuccessProps {
  task: string;
  atText: string;
}

const waveform = [0, 0.12, 0.24, 0.08, 0.18, 0.04];

export function ReminderSuccess({ task, atText }: ReminderSuccessProps) {
  return (
    <motion.div
      className="w-full h-full flex items-center gap-3 px-1"
      initial={{ opacity: 0, y: 6, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
    >
      <div className="relative w-11 h-11 flex-shrink-0">
        <motion.span
          className="absolute inset-0 rounded-full bg-gradient-to-br from-fuchsia-500 via-purple-500 to-cyan-400 blur-[2px]"
          animate={{ rotate: 360, scale: [1, 1.08, 1] }}
          transition={{ rotate: { duration: 8, repeat: Infinity, ease: 'linear' }, scale: { duration: 1.6, repeat: Infinity } }}
        />
        <motion.span
          className="absolute inset-1 rounded-full bg-gradient-to-tl from-indigo-500 via-fuchsia-500 to-orange-300/80"
          animate={{ rotate: -360 }}
          transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
        />
        <span className="absolute inset-0 rounded-full border border-white/20" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] uppercase tracking-[0.16em] text-white/45 leading-tight">
          Luwa · Reminder set
        </div>
        <motion.div
          className="text-[14px] text-white/90 leading-snug line-clamp-2"
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.28 }}
        >
          Set a reminder for <span className="font-semibold text-white">{task}</span> at {atText}
        </motion.div>
      </div>

      <div className="h-7 flex items-center gap-0.5 flex-shrink-0">
        {waveform.map((delay, index) => (
          <motion.span
            key={index}
            className="w-[3px] rounded-full bg-gradient-to-t from-purple-400/60 to-cyan-200/90"
            initial={{ height: 4 }}
            animate={{ height: [4, 12, 6, 14, 5] }}
            transition={{ duration: 1.1, delay, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </div>
    </motion.div>
  );
}
