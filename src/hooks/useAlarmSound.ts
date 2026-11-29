import { useCallback, useEffect, useRef } from 'react';

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const scoped = window as typeof window & { webkitAudioContext?: AudioContextConstructor };
  return scoped.AudioContext || scoped.webkitAudioContext || null;
}

export function useAlarmSound() {
  const contextRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (contextRef.current) {
      void contextRef.current.close().catch(() => {});
      contextRef.current = null;
    }
  }, []);

  const play = useCallback(() => {
    stop();
    const AudioContextClass = getAudioContextConstructor();
    if (!AudioContextClass) return;

    const context = new AudioContextClass();
    contextRef.current = context;

    const chime = () => {
      if (context.state === 'suspended') {
        void context.resume().catch(() => {});
      }

      [784, 988, 1175].forEach((frequency, index) => {
        const start = context.currentTime + index * 0.16;
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);

        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.17);
      });
    };

    chime();
    intervalRef.current = window.setInterval(chime, 1500);
  }, [stop]);

  useEffect(() => () => stop(), [stop]);

  return { play, stop };
}
