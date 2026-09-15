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
} from 'lucide-react';
import { TimelineClip } from '../types';

interface TrimInspectorProps {
  clip: TimelineClip;
  onUpdateTrim: (timelineId: string, trimStart: number, trimEnd: number) => void;
  onClose: () => void;
}

export const TrimInspector: React.FC<TrimInspectorProps> = ({
  clip,
  onUpdateTrim,
  onClose,
}) => {
  const maxDuration = clip.sourceDuration || clip.duration || 10;
  const initialStart = clip.trimStart || 0;
  const initialEnd = clip.trimEnd !== undefined ? clip.trimEnd : maxDuration;

  const [trimStart, setTrimStart] = useState<number>(initialStart);
  const [trimEnd, setTrimEnd] = useState<number>(initialEnd);
  const [isPlayingSegment, setIsPlayingSegment] = useState(false);

  useEffect(() => {
    setTrimStart(clip.trimStart || 0);
    setTrimEnd(clip.trimEnd !== undefined ? clip.trimEnd : maxDuration);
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
    onClose();
  };

  const handleReset = () => {
    setTrimStart(0);
    setTrimEnd(maxDuration);
    onUpdateTrim(clip.timelineId, 0, maxDuration);
  };

  // Percentages for the dual range track
  const startPercent = Math.min(100, Math.max(0, (trimStart / maxDuration) * 100));
  const endPercent = Math.min(100, Math.max(0, (trimEnd / maxDuration) * 100));
  const widthPercent = Math.max(0, endPercent - startPercent);

  return (
    <div className="bg-neutral-900 border border-neutral-700/80 rounded-xl p-4 shadow-xl mb-3 animate-in fade-in slide-in-from-bottom-2 duration-150">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
            <Scissors className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white">Video Trimming:</span>
              <span className="text-xs text-indigo-300 font-medium truncate max-w-[200px]">
                {clip.originalName}
              </span>
            </div>
            <span className="text-[11px] text-neutral-400">
              Adjust handles at start and end to trim clip duration
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReset}
            className="text-xs text-neutral-400 hover:text-white bg-neutral-800 hover:bg-neutral-700 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <button
            onClick={handleApply}
            className="text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 px-3 py-1 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Apply Trim</span>
          </button>
          <button
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Dual Handle Timeline Visual Scrubber */}
      <div className="mt-4 space-y-3">
        <div className="relative h-14 bg-neutral-950 rounded-lg border border-neutral-800 p-1 flex items-center overflow-hidden">
          {/* Background filmstrip simulation ticks */}
          <div className="absolute inset-0 flex justify-between px-2 items-center opacity-10 pointer-events-none">
            {Array.from({ length: 24 }).map((_, i) => (
              <div key={i} className="w-0.5 h-6 bg-white" />
            ))}
          </div>

          {/* Left Dimmed Area (Trimmed Out) */}
          <div
            className="absolute top-0 bottom-0 left-0 bg-black/75 border-r border-dashed border-red-500/60 pointer-events-none"
            style={{ width: `${startPercent}%` }}
          />

          {/* Active Highlighted Range */}
          <div
            className="absolute top-1 bottom-1 bg-indigo-600/30 border-t-2 border-b-2 border-indigo-500 rounded pointer-events-none"
            style={{ left: `${startPercent}%`, width: `${widthPercent}%` }}
          />

          {/* Right Dimmed Area (Trimmed Out) */}
          <div
            className="absolute top-0 bottom-0 right-0 bg-black/75 border-l border-dashed border-red-500/60 pointer-events-none"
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
            className="absolute top-0 bottom-0 w-3 bg-indigo-500 rounded-l cursor-ew-resize flex items-center justify-center shadow-lg pointer-events-none z-10 -ml-1.5"
            style={{ left: `${startPercent}%` }}
          >
            <div className="w-0.5 h-4 bg-white rounded-full" />
          </div>

          {/* Visual Indicator of End Handle */}
          <div
            className="absolute top-0 bottom-0 w-3 bg-indigo-500 rounded-r cursor-ew-resize flex items-center justify-center shadow-lg pointer-events-none z-10 -ml-1.5"
            style={{ left: `${endPercent}%` }}
          >
            <div className="w-0.5 h-4 bg-white rounded-full" />
          </div>
        </div>

        {/* Precise Numerical Sliders & Readout */}
        <div className="grid grid-cols-3 gap-3 text-xs">
          {/* Start Handle Control */}
          <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Trim Start</span>
              </span>
              <span className="font-mono text-emerald-400 font-semibold">{trimStart.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={trimStart}
              onChange={(e) => handleStartChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>

          {/* End Handle Control */}
          <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-2.5">
            <div className="flex items-center justify-between text-neutral-400 mb-1">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-red-400" />
                <span>Trim End</span>
              </span>
              <span className="font-mono text-red-400 font-semibold">{trimEnd.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0}
              max={maxDuration}
              step={0.1}
              value={trimEnd}
              onChange={(e) => handleEndChange(parseFloat(e.target.value))}
              className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-red-500"
            />
          </div>

          {/* Summary Box */}
          <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-2.5 flex flex-col justify-center">
            <div className="flex justify-between items-center text-neutral-400">
              <span>Active Duration:</span>
              <span className="font-mono text-indigo-400 font-bold text-sm">
                {activeDuration.toFixed(1)}s
              </span>
            </div>
            <div className="flex justify-between items-center text-[10px] text-neutral-500 mt-1">
              <span>Original: {maxDuration.toFixed(1)}s</span>
              <span>Cut off: -{trimmedOff.toFixed(1)}s</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
