import { motion } from 'framer-motion';

interface IslandPagerProps {
  count: number;
  activeIndex: number;
  onSelect: (index: number) => void;
}

const LABELS = ['Now playing', 'Assistant', 'My reminders'];

export function IslandPager({ count, activeIndex, onSelect }: IslandPagerProps) {
  return (
    <div
      className="absolute right-1 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-1 py-1"
      onClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          onClick={() => onSelect(index)}
          className="flex items-center justify-center w-3 h-3"
          aria-label={`Show ${LABELS[index] || `page ${index + 1}`}`}
          title={LABELS[index] || `Page ${index + 1}`}
        >
          <motion.span
            layoutId="island-pager-active"
            className={`block rounded-full transition-colors ${
              index === activeIndex ? 'bg-purple-300/90' : 'bg-white/25 hover:bg-white/50'
            }`}
            animate={{
              height: index === activeIndex ? 12 : 4,
              width: index === activeIndex ? 3 : 3,
            }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          />
        </button>
      ))}
    </div>
  );
}
