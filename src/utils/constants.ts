import { IslandDimensions, IslandState } from '../types';

export const DIMENSIONS: Record<IslandState, IslandDimensions> = {
  [IslandState.COMPACT]: { width: 190, height: 44 },
  [IslandState.MUSIC]: { width: 380, height: 200 },
  [IslandState.NOTIFICATION]: { width: 420, height: 64 },
  [IslandState.REMINDER_INPUT]: { width: 440, height: 280 },
  [IslandState.REMINDER_CONFIRM]: { width: 440, height: 390 },
  [IslandState.REMINDER_SUCCESS]: { width: 470, height: 150 },
  [IslandState.UPCOMING]: { width: 470, height: 400 },
  [IslandState.TIMER]: { width: 440, height: 280 },
};

export const COMPACT_TIMER_DIMENSIONS: IslandDimensions = { width: 230, height: 44 };

export const ANIMATION_DURATION = 0.5;
export const AUTO_COLLAPSE_DELAY = 3000;
export const PROGRESS_UPDATE_INTERVAL = 1000;
export const SUCCESS_STATE_DELAY = 2200;
export const NOTIFICATION_AUTO_DISMISS_DELAY = 60000;
export const TOAST_DIMENSIONS: IslandDimensions = { width: 380, height: 80 };
export const TOAST_DISMISS_DELAY = 4000;
