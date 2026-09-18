import React, { useState, useEffect, useRef } from 'react';
import {
  Scissors,
  RotateCcw,
  Check,
  X,
  Play,
  Pause,
  Clock,
  Music,
  Volume2,
} from 'lucide-react';
import { AudioTrackConfig, MediaItem } from '../types';

interface AudioTrimInspectorProps {
  audioConfig: AudioTrackConfig;
  audioMediaItem: MediaItem | null;
  onUpdateTrim: (trimStart: number, trimEnd: number) => void;
  onClose: () => void;
}

export const AudioTrimInspector: React.FC<AudioTrimInspectorProps> = ({
  audioConfig,
  audioMediaItem,
  onUpdateTrim,
  onClose,
}) => {
  const maxDuration = audioMediaItem?.duration || audioConfig.sourceDuration || 30;
  const initialStart = audioConfig.trimStart || 0;
  const initialEnd = audioConfig.trimEnd !== undefined ? audioConfig.trimEnd : maxDuration;

  const [trimStart, setTrimStart] = useState<number>(initialStart);
  const [trimEnd, setTrimEnd] = useState<number>(initialEnd);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setTrimStart(audioConfig.trimStart || 0);
    setTrimEnd(audioConfig.trimEnd !== undefined ? audioConfig.trimEnd : maxDuration);
  }, [audioConfig, maxDuration]);

  // Handle audio preview playback for the trimmed section
  useEffect(() => {
    if (!audioMediaItem?.url) return;

    if (!previewAudioRef.current) {
      previewAudioRef.current = new Audio(audioMediaItem.url);
    } else {
      previewAudioRef.current.src = audioMediaItem.url;
    }

    const audio = previewAudioRef.current;
    audio.volume = audioConfig.muted ? 0 : audioConfig.volume;

    const handleTimeUpdate = () => {
      if (audio.currentTime >= trimEnd) {
        if (audioConfig.loop) {
          audio.currentTime = trimStart;
        } else {
          audio.pause();
          setIsPlayingPreview(false);
        }
      }
    };

    const handleEnded = () => {
      setIsPlayingPreview(false);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
    };
  }, [audioMediaItem, trimStart, trimEnd, audioConfig.loop, audioConfig.volume, audioConfig.muted]);

  const togglePreview = () => {
    if (!previewAudioRef.current) return;
    const audio = previewAudioRef.current;

    if (isPlayingPreview) {
      audio.pause();
      setIsPlayingPreview(false);
    } else {
      audio.currentTime = trimStart;
      audio.play().then(() => {
        setIsPlayingPreview(true);
      }).catch((err) => {
        console.warn('Audio preview play error:', err);
      });
    }
  };

  const activeDuration = Math.max(0.1, trimEnd - trimStart);
  const trimmedOff = Math.max(0, maxDuration - activeDuration);

  const handleStartChange = (val: number) => {
    const clamped = Math.min(Math.max(0, val), trimEnd - 0.5);
    setTrimStart(parseFloat(clamped.toFixed(2)));
    if (previewAudioRef.current && isPlayingPreview) {
      previewAudioRef.current.currentTime = clamped;
    }
  };

  const handleEndChange = (val: number) => {
    const clamped = Math.max(Math.min(maxDuration, val), trimStart + 0.5);
    setTrimEnd(parseFloat(clamped.toFixed(2)));
  };

  const handleApply = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPlayingPreview(false);
    onUpdateTrim(trimStart, trimEnd);
    onClose();
  };

  const handleReset = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    setIsPlayingPreview(false);
    setTrimStart(0);
    setTrimEnd(maxDuration);
    onUpdateTrim(0, maxDuration);
  };

  const applyPreset = (start: number, end: number) => {
    const s = Math.max(0, Math.min(maxDuration, start));
    const e = Math.max(s + 0.5, Math.min(maxDuration, end));
    setTrimStart(parseFloat(s.toFixed(2)));
    setTrimEnd(parseFloat(e.toFixed(2)));
    if (previewAudioRef.current && isPlayingPreview) {
      previewAudioRef.current.currentTime = s;
    }
  };

  // Percentages for timeline track visual
  const startPercent = Math.min(100, Math.max(0, (trimStart / maxDuration) * 100));
  const endPercent = Math.min(100, Math.max(0, (trimEnd / maxDuration) * 100));
  const widthPercent = Math.max(0, endPercent - startPercent);

  // Generate stylized waveform bars for realistic visual feedback
  const waveformBars = [
    30, 45, 60, 80, 50, 70, 95, 85, 65, 40,
    55, 75, 90, 100, 70, 60, 85, 90, 65, 50,
    35, 60, 80, 70, 85, 95, 60, 40, 75, 90,
    65, 45, 80, 85, 70, 55, 40, 65, 85, 70
  ];

  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm mb-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
            <Scissors className="w-4 h-4 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">Trim Audio Track:</span>
              <span className="text-xs text-primary font-medium truncate max-w-[220px]">
                {audioMediaItem?.originalName || audioConfig.filename}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Select start and end points to use a specific portion of the background audio
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={togglePreview}
            className={`text-xs px-3 py-1 rounded-lg flex items-center gap-1.5 transition-colors border ${
              isPlayingPreview
                ? 'bg-primary text-primary-foreground border-primary font-medium shadow-xs'
                : 'bg-secondary hover:bg-muted text-primary border-border'
            }`}
            title="Preview trimmed audio segment"
          >
            {isPlayingPreview ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause Preview</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play Segment</span>
              </>
            )}
          </button>

          <button
            onClick={handleReset}
            className="text-xs text-muted-foreground hover:text-foreground bg-secondary hover:bg-muted px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors border border-border"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>

          <button
            onClick={handleApply}
            className="text-xs font-medium text-primary-foreground bg-primary hover:bg-primary/90 px-3 py-1 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Trim</span>
          </button>

          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground p-1 rounded-lg hover:bg-secondary ml-1 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Visual Scrubber & Waveform Track */}
      <div className="py-4">
        <div className="relative h-14 bg-secondary/30 rounded-lg border border-border overflow-hidden flex items-center px-1">
          {/* Waveform graphic bars */}
          <div className="absolute inset-0 flex items-center justify-between px-3 gap-0.5 opacity-30 pointer-events-none">
            {waveformBars.map((h, i) => (
              <div
                key={i}
                className="w-1 bg-primary rounded-full"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>

          {/* Shaded out region: Left (before trimStart) */}
          <div
            className="absolute top-0 bottom-0 left-0 bg-background/80 z-1 border-r border-destructive/50 flex items-center justify-center transition-all"
            style={{ width: `${startPercent}%` }}
          >
            {startPercent > 12 && (
              <span className="text-[10px] text-muted-foreground font-mono select-none">
                Trimmed ({trimStart.toFixed(1)}s)
              </span>
            )}
          </div>

          {/* Active highlighted region (between trimStart and trimEnd) */}
          <div
            className="absolute top-0 bottom-0 bg-accent/60 border-y-2 border-primary z-2 transition-all flex items-center justify-center"
            style={{
              left: `${startPercent}%`,
              width: `${widthPercent}%`,
            }}
          >
            <span className="text-[11px] font-mono font-semibold text-accent-foreground select-none">
              Active Track: {activeDuration.toFixed(1)}s
            </span>
          </div>

          {/* Shaded out region: Right (after trimEnd) */}
          <div
            className="absolute top-0 bottom-0 right-0 bg-background/80 z-1 border-l border-destructive/50 flex items-center justify-center transition-all"
            style={{ width: `${100 - endPercent}%` }}
          >
            {100 - endPercent > 12 && (
              <span className="text-[10px] text-muted-foreground font-mono select-none">
                Trimmed ({(maxDuration - trimEnd).toFixed(1)}s)
              </span>
            )}
          </div>

          {/* Start handle bar */}
          <div
            className="absolute top-0 bottom-0 w-2.5 bg-primary rounded-xs z-10 cursor-ew-resize shadow-xs flex items-center justify-center transition-all"
            style={{ left: `calc(${startPercent}% - 5px)` }}
          >
            <div className="w-0.5 h-6 bg-primary-foreground rounded-full" />
          </div>

          {/* End handle bar */}
          <div
            className="absolute top-0 bottom-0 w-2.5 bg-primary rounded-xs z-10 cursor-ew-resize shadow-xs flex items-center justify-center transition-all"
            style={{ left: `calc(${endPercent}% - 5px)` }}
          >
            <div className="w-0.5 h-6 bg-primary-foreground rounded-full" />
          </div>
        </div>

        {/* Dual Slider Controls */}
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground w-20 shrink-0 flex items-center gap-1">
              <span>Start Cut:</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0.1, trimEnd - 0.5)}
              step={0.1}
              value={trimStart}
              onChange={(e) => handleStartChange(parseFloat(e.target.value))}
              className="flex-1 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
            />
            <div className="flex items-center gap-1 w-24">
              <input
                type="number"
                min={0}
                max={Math.max(0, trimEnd - 0.5)}
                step={0.1}
                value={trimStart}
                onChange={(e) => handleStartChange(parseFloat(e.target.value) || 0)}
                className="w-16 bg-card border border-border text-xs text-primary font-mono text-center rounded py-1 focus:border-primary focus:outline-none"
              />
              <span className="text-[10px] text-muted-foreground">sec</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground w-20 shrink-0 flex items-center gap-1">
              <span>End Cut:</span>
            </span>
            <input
              type="range"
              min={trimStart + 0.5}
              max={maxDuration}
              step={0.1}
              value={trimEnd}
              onChange={(e) => handleEndChange(parseFloat(e.target.value))}
              className="flex-1 h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
            />
            <div className="flex items-center gap-1 w-24">
              <input
                type="number"
                min={trimStart + 0.5}
                max={maxDuration}
                step={0.1}
                value={trimEnd}
                onChange={(e) => handleEndChange(parseFloat(e.target.value) || maxDuration)}
                className="w-16 bg-card border border-border text-xs text-primary font-mono text-center rounded py-1 focus:border-primary focus:outline-none"
              />
              <span className="text-[10px] text-muted-foreground">sec</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Presets & Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs">
        {/* Quick presets */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">Presets:</span>
          <button
            onClick={() => applyPreset(0, maxDuration)}
            className="text-[11px] bg-card hover:bg-secondary text-muted-foreground hover:text-foreground px-2 py-0.5 rounded border border-border transition-colors"
          >
            Full Track
          </button>
          <button
            onClick={() => applyPreset(0, Math.min(10, maxDuration))}
            className="text-[11px] bg-card hover:bg-secondary text-muted-foreground hover:text-foreground px-2 py-0.5 rounded border border-border transition-colors"
          >
            First 10s
          </button>
          <button
            onClick={() => applyPreset(0, Math.min(30, maxDuration))}
            className="text-[11px] bg-card hover:bg-secondary text-muted-foreground hover:text-foreground px-2 py-0.5 rounded border border-border transition-colors"
          >
            First 30s
          </button>
          {maxDuration > 15 && (
            <button
              onClick={() => {
                const mid = maxDuration / 2;
                applyPreset(Math.max(0, mid - 7.5), Math.min(maxDuration, mid + 7.5));
              }}
              className="text-[11px] bg-card hover:bg-secondary text-muted-foreground hover:text-foreground px-2 py-0.5 rounded border border-border transition-colors"
            >
              Middle 15s
            </button>
          )}
        </div>

        {/* Readout stats */}
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span className="text-muted-foreground">
            Source: <strong className="text-foreground">{maxDuration.toFixed(1)}s</strong>
          </span>
          <span className="text-primary">
            Playable: <strong>{activeDuration.toFixed(1)}s</strong>
          </span>
          {trimmedOff > 0.05 && (
            <span className="text-muted-foreground">
              Cut out: <strong>{trimmedOff.toFixed(1)}s</strong>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
