import { useEffect, useState, useCallback } from 'react';
import { TrackInfo, VolumeInfo } from '../types';

export function useMusicPlayer() {
  const [currentTrack, setCurrentTrack] = useState<TrackInfo | null>(null);
  const [volume, setVolume] = useState<VolumeInfo>({ volume: 0.5, muted: false });

  useEffect(() => {
    if (!window.electronAPI) return undefined;

    const unsubscribeTrack = window.electronAPI.onMusicUpdate((track) => {
      setCurrentTrack(track);
    });
    const unsubscribeVolume = window.electronAPI.onVolumeUpdate((nextVolume) => {
      setVolume(nextVolume);
    });
    return () => {
      unsubscribeTrack();
      unsubscribeVolume();
    };
  }, []);

  const playPause = useCallback(async () => {
    await window.electronAPI.mediaPlayPause();
  }, []);

  const next = useCallback(async () => {
    await window.electronAPI.mediaNext();
  }, []);

  const previous = useCallback(async () => {
    await window.electronAPI.mediaPrevious();
  }, []);

  const toggleMute = useCallback(async () => {
    const result = await window.electronAPI.mediaToggleMute();
    if (result.ok && typeof result.volume === 'number') {
      setVolume({ volume: result.volume, muted: Boolean(result.muted) });
    }
  }, []);

  const setVolumeLevel = useCallback(async (value: number) => {
    const result = await window.electronAPI.mediaSetVolume(value);
    if (result.ok && typeof result.volume === 'number') {
      setVolume({ volume: result.volume, muted: Boolean(result.muted) });
    } else {
      setVolume((prev) => ({ volume: Math.max(0, Math.min(1, value)), muted: value <= 0 ? true : prev.muted && value > 0 ? false : prev.muted }));
    }
  }, []);

  const pause = useCallback(async () => { await window.electronAPI.mediaPause(); }, []);
  const play = useCallback(async () => { await window.electronAPI.mediaPlay(); }, []);

  return {
    currentTrack,
    volume,
    playPause,
    next,
    previous,
    toggleMute,
    setVolumeLevel,
    pause,
    play,
  };
}
