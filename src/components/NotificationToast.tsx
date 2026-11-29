import { useState } from 'react';
import { motion } from 'framer-motion';
import { NotificationInfo } from '../types';

interface NotificationToastProps {
  notification: NotificationInfo;
  onDismiss: () => void;
}

function hashName(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(index);
    hash |= 0;
  }
  return Math.abs(hash);
}

const AVATAR_GRADIENTS = [
  'from-purple-500 to-fuchsia-500',
  'from-sky-500 to-cyan-500',
  'from-emerald-500 to-teal-500',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-500',
];

export function NotificationToast({ notification, onDismiss }: NotificationToastProps) {
  const [iconFailed, setIconFailed] = useState(false);
  const label = notification.appName || notification.title || '?';
  const gradient = AVATAR_GRADIENTS[hashName(label) % AVATAR_GRADIENTS.length];
  const letter = label.trim().charAt(0).toUpperCase() || '?';
  const showImage = Boolean(notification.appIcon) && !iconFailed;

  return (
    <motion.div
      className="absolute inset-0 z-40 flex cursor-pointer select-none items-center"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
      onClick={(event) => {
        event.stopPropagation();
        onDismiss();
      }}
      onWheel={(event) => event.stopPropagation()}
      role="status"
      aria-live="polite"
    >
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[24px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: [0.8, 0] }}
        transition={{ duration: 1.15, ease: 'easeOut' }}
        style={{
          background:
            'radial-gradient(ellipse at 28% 50%, rgba(168,85,247,0.6) 0%, rgba(168,85,247,0.2) 45%, transparent 72%)',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[24px] bg-black/80 backdrop-blur-md"
      />

      <div className="relative z-10 flex w-full min-w-0 items-center gap-3 px-4">
        {showImage ? (
          <img
            src={notification.appIcon as string}
            alt=""
            className="h-9 w-9 flex-shrink-0 rounded-[10px] object-cover shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
            onError={() => setIconFailed(true)}
          />
        ) : (
          <div
            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br ${gradient} text-sm font-bold text-white shadow-[0_2px_10px_rgba(0,0,0,0.35)]`}
          >
            {letter}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-bold leading-tight text-white">
            {notification.title}
          </div>
          {notification.body ? (
            <div className="mt-0.5 truncate text-[11px] leading-tight text-white/70">
              {notification.body}
            </div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}
