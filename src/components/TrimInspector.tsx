import React, { useState, useEffect } from 'react';
import {
  Scissors,
  RotateCcw,
  Check,
  X,
  Play,
  Pause,
  Clock,
  Film,
  Repeat,
} from 'lucide-react';
import { TimelineClip } from '../types';

interface TrimInspectorProps {
  clip: TimelineClip;
  onUpdateTrim: (timelineId: string, trimStart: number, trimEnd: number) => void;
  onUpdateLoop?: (timelineId: string, loop: boolean, duration?: number) => void;
  onClose: () => void;
}

export const TrimInspector: React.FC<TrimInspectorProps> = ({
  clip,
  onUpdateTrim,
  onUpdateLoop,
  onClose,
}) => {
  const maxDuration = clip.sourceDuration || clip.duration || 10;
  const initialStart = clip.trimStart || 0;
  const initialEnd = clip.trimEnd !== undefined ? clip.trimEnd : maxDuration;

  const [trimStart, setTrimStart] = useState<number>(initialStart);
  const [trimEnd, setTrimEnd] = useState<number>(initialEnd);
  const [isLooping, setIsLooping] = useState<boolean>(Boolean(clip.loop));
  const [targetDuration, setTargetDuration] = useState<number>(clip.duration || (initialEnd - initialStart));

  useEffect(() => {
    setTrimStart(clip.trimStart || 0);
    setTrimEnd(clip.trimEnd !== undefined ? clip.trimEnd : maxDuration);
    setIsLooping(Boolean(clip.loop));
    setTargetDuration(clip.duration || (clip.trimEnd ? clip.trimEnd - (clip.trimStart || 0) : maxDuration));
  }, [clip, maxDuration]);

  const activeDuration = Math.max(0.1, trimEnd - trimStart);
  const trimmedOff = Math.max(0, maxDuration - activeDuration);

  const handleStartChange = (val: number) => {
    const clamped = Math.min(Math.max(0, val), trimEnd - 0.2);
    setTrimStart(parseFloat(clamped.toFixed(2)));
  };

  const handleEndChange = (val: number) => {
    const clamped = Math.max(Math.min(maxDuration, val), trimStart + 0.2);
    setTrimEnd(parseFloat(clamped.toFixed(2)));
  };

  const handleApply = () => {
    onUpdateTrim(clip.timelineId, trimStart, trimEnd);
    if (onUpdateLoop) {
      onUpdateLoop(clip.timelineId, isLooping, isLooping ? targetDuration : (trimEnd - trimStart));
    }
    onClose();
  };

  const handleReset = () => {
    setTrimStart(0);
    setTrimEnd(maxDuration);
    setIsLooping(false);
    setTargetDuration(maxDuration);
    onUpdateTrim(clip.timelineId, 0, maxDuration);
    if (onUpdateLoop) {
      onUpdateLoop(clip.timelineId, false, maxDuration);
    }
  };

  // Percentages for the dual range track
  const startPercent = Math.min(100, Math.max(0, (trimStart / maxDuration) * 100));
  const endPercent = Math.min(100, Math.max(0, (trimEnd / maxDuration) * 100));
  const widthPercent = Math.max(0, endPercent - startPercent);

  const loopsRequired = activeDuration > 0 ? (targetDuration / activeDuration).toFixed(1) : '1.0';

  return (
    <div className="bg-card border border-border rounded-xl p-4 shadow-sm mb-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
            <Scissors className="w-4 h-4 text-primary" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">Video Trimming & Looping:</span>
              <span className="text-xs text-primary font-medium truncate max-w-[200px]">
                {clip.originalName}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Adjust handles to trim in/out points, or loop clip for extended playback
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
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
            <span>Apply</span>
          </button>
          <button
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Dual Handle Timeline Visual Scrubber */}
      <div className="mt-4 space-y-3">
        <div className="relative h-14 bg-secondary/30 rounded-lg border border-border p-1 flex items-center overflow-hidden">
          {/* Background filmstrip simulation ticks */}
          <div className="absolute inset-0 flex justify-between px-2 items-center opacity-20 pointer-events-none">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="w-0.5 h-6 bg-foreground" />
            ))}
          </div>

          {/* Left Dimmed Area (Trimmed Out) */}
          <div
            className="absolute top-0 bottom-0 left-0 bg-background/80 border-r border-dashed border-destructive/60 pointer-events-none"
            style={{ width: `${startPercent}%` }}
          />

          {/* Active Highlighted Range */}
          <div
            className="absolute top-1 bottom-1 bg-accent/60 border-t-2 border-b-2 border-primary rounded pointer-events-none"
            style={{ left: `${startPercent}%`, width: `${widthPercent}%` }}
          />

          {/* Right Dimmed Area (Trimmed Out) */}
          <div
            className="absolute top-0 bottom-0 right-0 bg-background/80 border-l border-dashed border-destructive/60 pointer-events-none"
            style={{ width: `${100 - endPercent}%` }}
          />

          {/* Trim Start Range Input Handle */}
          <input
            type="range"
            min={0}
            max={maxDuration}
            step={0.1}
            value={trimStart}
            onChange={(e) => handleStartChange(parseFloat(e.target.value))}
            className="absolute inset-0 w-full opacity-0 cursor-ew-resize z-20 pointer-events-auto"
            title="Drag to trim start"
          />

          {/* Visual Indicator of Start Handle */}
          <div
            className="absolute top-0 bottom-0 w-3 bg-primary rounded-l cursor-ew-resize flex items-center justify-center shadow-xs pointer-events-none z-10 -ml-1.5"
            style={{ left: `${startPercent}%` }}
          >
            <div className="w-0.5 h-4 bg-primary-foreground rounded-full" />
          </div>

          {/* Visual Indicator of End Handle */}
          <div
            className="absolute top-0 bottom-0 w-3 bg-primary rounded-r cursor-ew-resize flex items-center justify-center shadow-xs pointer-events-none z-10 -ml-1.5"
            style={{ left: `${endPercent}%` }}
          >
            <div className="w-0.5 h-4 bg-primary-foreground rounded-full" />
          </div>
        </div>

        {/* Precise Numerical Sliders & Readout */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {/* Start Handle Control */}
          <div className="bg-secondary/30 border border-border rounded-lg p-2.5">
            <div className="flex items-center justify-between text-muted-foreground mb-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-primary" />
                <span>Trim Start</span>
              </span>
              <span className="font-mono text-primary font-semibold">{trimStart.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={trimStart}
              onChange={(e) => handleStartChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>

          {/* End Handle Control */}
          <div className="bg-secondary/30 border border-border rounded-lg p-2.5">
            <div className="flex items-center justify-between text-muted-foreground mb-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-destructive" />
                <span>Trim End</span>
              </span>
              <span className="font-mono text-foreground font-semibold">{trimEnd.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={trimEnd}
              onChange={(e) => handleEndChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>

          {/* Summary Box */}
          <div className="bg-secondary/30 border border-border rounded-lg p-2.5 flex flex-col justify-center">
            <div className="flex justify-between items-center text-muted-foreground">
              <span>Segment Cycle:</span>
              <span className="font-mono text-primary font-bold text-sm">
                {activeDuration.toFixed(1)}s
              </span>
            </div>
            <div className="flex justify-between items-center text-[10px] text-muted-foreground mt-1">
              <span>Original: {maxDuration.toFixed(1)}s</span>
              <span>Trimmed out: -{trimmedOff.toFixed(1)}s</span>
            </div>
          </div>
        </div>

        {/* Video Looping Options */}
        <div className="bg-secondary/20 border border-border rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-foreground hover:text-primary font-medium">
              <input
                type="checkbox"
                checked={isLooping}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsLooping(checked);
                  if (checked && targetDuration <= activeDuration) {
                    setTargetDuration(parseFloat((activeDuration * 2).toFixed(1)));
                  }
                }}
                className="rounded border-border bg-card text-primary focus:ring-primary"
              />
              <Repeat className={`w-3.5 h-3.5 ${isLooping ? 'text-primary' : 'text-muted-foreground'}`} />
              <span>Loop Video Clip</span>
            </label>

            {isLooping && (
              <span className="text-[11px] text-accent-foreground bg-accent border border-border px-2 py-0.5 rounded">
                Plays ~{loopsRequired}x repeats
              </span>
            )}
          </div>

          {isLooping && (
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-[11px]">Total Loop Duration:</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={activeDuration}
                  max={60}
                  step={0.5}
                  value={targetDuration}
                  onChange={(e) => setTargetDuration(Math.max(activeDuration, parseFloat(e.target.value) || activeDuration))}
                  className="w-16 bg-card border border-border text-xs text-foreground font-mono text-center rounded py-1 focus:border-primary focus:outline-none"
                />
                <span className="text-[10px] text-muted-foreground">sec</span>
              </div>

              {/* Multiplier shortcuts */}
              <div className="flex items-center gap-1">
                {[2, 3, 4].map((mult) => (
                  <button
                    key={mult}
                    onClick={() => setTargetDuration(parseFloat((activeDuration * mult).toFixed(1)))}
                    className="text-[10px] bg-card hover:bg-secondary text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded border border-border transition-colors"
                  >
                    {mult}x
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

