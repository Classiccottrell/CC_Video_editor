import React, { useState, useRef } from 'react';
import {
  Film,
  Music,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  Clock,
  Volume2,
  VolumeX,
  Repeat,
  Scissors,
  Type,
  Plus,
  Edit2,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { TimelineClip, AudioTrackConfig, MediaItem, TextOverlay } from '../types';
import { TrimInspector } from './TrimInspector';
import { AudioTrimInspector } from './AudioTrimInspector';

interface TimelineProps {
  clips: TimelineClip[];
  audioConfig: AudioTrackConfig | null;
  mediaPool: MediaItem[];
  textOverlays: TextOverlay[];
  onReorderClips: (startIndex: number, endIndex: number) => void;
  onUpdateClipDuration: (timelineId: string, duration: number) => void;
  onUpdateClipFit: (timelineId: string, fit: 'cover' | 'contain') => void;
  onUpdateClipTrim: (timelineId: string, trimStart: number, trimEnd: number) => void;
  onUpdateClipLoop?: (timelineId: string, loop: boolean, duration?: number) => void;
  onRemoveClip: (timelineId: string) => void;
  onDuplicateClip: (timelineId: string) => void;
  onSelectAudio: (mediaId: string) => void;
  onUpdateAudioConfig: (config: Partial<AudioTrackConfig>) => void;
  onDropMediaFromPool: (item: MediaItem) => void;
  onClearTimeline: () => void;
  onAddTextOverlay: () => void;
  onEditTextOverlay: (overlay: TextOverlay) => void;
  onRemoveTextOverlay: (id: string) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  clips,
  audioConfig,
  mediaPool,
  textOverlays,
  onReorderClips,
  onUpdateClipDuration,
  onUpdateClipFit,
  onUpdateClipTrim,
  onUpdateClipLoop,
  onRemoveClip,
  onDuplicateClip,
  onSelectAudio,
  onUpdateAudioConfig,
  onDropMediaFromPool,
  onClearTimeline,
  onAddTextOverlay,
  onEditTextOverlay,
  onRemoveTextOverlay,
}) => {
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [isDropTargetActive, setIsDropTargetActive] = useState(false);
  const [trimmingClipId, setTrimmingClipId] = useState<string | null>(null);
  const [isAudioTrimming, setIsAudioTrimming] = useState<boolean>(false);

  // Drag handle resizing & looping state
  const [resizingClipId, setResizingClipId] = useState<string | null>(null);
  const [resizingDuration, setResizingDuration] = useState<number | null>(null);
  const resizeStateRef = useRef<{
    clipId: string;
    startX: number;
    startDuration: number;
    segDuration: number;
    clipType: 'image' | 'video';
  } | null>(null);

  const visualDuration = clips.reduce((sum, c) => sum + (Number(c.duration) || 5), 0);
  const audioTracks = mediaPool.filter((m) => m.type === 'audio');
  const activeAudioMedia = mediaPool.find((m) => m.id === audioConfig?.mediaId) || null;

  // Audio track duration calculations
  const rawAudioDuration = activeAudioMedia?.duration || audioConfig?.sourceDuration || 0;
  const audioTrimStart = Math.max(0, audioConfig?.trimStart || 0);
  const audioTrimEnd =
    typeof audioConfig?.trimEnd === 'number' && audioConfig.trimEnd > audioTrimStart
      ? audioConfig.trimEnd
      : rawAudioDuration;
  const audioEffectiveDuration = Math.max(0.1, audioTrimEnd - audioTrimStart);
  const isAudioTrimmed =
    audioTrimStart > 0 || (rawAudioDuration > 0 && audioTrimEnd < rawAudioDuration - 0.2);

  // The entire timeline bar is the totality of the longest clip in the timeline (audio or video)
  const totalDuration = Math.max(visualDuration, activeAudioMedia ? audioEffectiveDuration : 0, 0.1);

  const trimmingClip = clips.find((c) => c.timelineId === trimmingClipId) || null;

  // Drag & drop handlers for clips
  const handleDragStart = (e: React.DragEvent, index: number) => {
    if (resizingClipId !== null) {
      e.preventDefault();
      return;
    }
    setDraggedIndex(index);
    e.dataTransfer.setData('text/plain', String(index));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDropTargetActive(true);
  };

  const handleDragLeave = () => {
    setIsDropTargetActive(false);
  };

  const handleDropOnLane = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDropTargetActive(false);

    // Check if dropping from Media Pool
    const rawData = e.dataTransfer.getData('application/json');
    if (rawData) {
      try {
        const item = JSON.parse(rawData) as MediaItem;
        if (item.type === 'audio') {
          onSelectAudio(item.id);
        } else {
          onDropMediaFromPool(item);
        }
        return;
      } catch (err) {
        console.error('Error parsing dropped media item:', err);
      }
    }

    // Reordering existing clip
    const dragIdxStr = e.dataTransfer.getData('text/plain');
    if (dragIdxStr !== '' && draggedIndex !== null) {
      const fromIndex = parseInt(dragIdxStr, 10);
      if (!isNaN(fromIndex)) {
        onReorderClips(fromIndex, clips.length - 1);
      }
    }
    setDraggedIndex(null);
  };

  const handleDropOnClip = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropTargetActive(false);

    const rawData = e.dataTransfer.getData('application/json');
    if (rawData) {
      try {
        const item = JSON.parse(rawData) as MediaItem;
        if (item.type === 'audio') {
          onSelectAudio(item.id);
        } else {
          onDropMediaFromPool(item);
        }
        return;
      } catch (err) {
        console.error('Error parsing dropped media item:', err);
      }
    }

    const dragIdxStr = e.dataTransfer.getData('text/plain');
    if (dragIdxStr !== '') {
      const fromIndex = parseInt(dragIdxStr, 10);
      if (!isNaN(fromIndex) && fromIndex !== targetIndex) {
        onReorderClips(fromIndex, targetIndex);
      }
    }
    setDraggedIndex(null);
  };

  // Interactive edge handle drag to resize & loop clip
  const handleStartResize = (e: React.PointerEvent, clip: TimelineClip) => {
    e.preventDefault();
    e.stopPropagation();

    const trimStart = Number(clip.trimStart) || 0;
    const hasTrimEnd = typeof clip.trimEnd === 'number' && clip.trimEnd > trimStart;
    const segDuration = hasTrimEnd
      ? Math.max(0.2, clip.trimEnd! - trimStart)
      : (clip.sourceDuration || clip.duration || 5);

    const startDuration = Number(clip.duration) || 5;

    resizeStateRef.current = {
      clipId: clip.timelineId,
      startX: e.clientX,
      startDuration,
      segDuration,
      clipType: clip.type,
    };

    setResizingClipId(clip.timelineId);
    setResizingDuration(startDuration);

    const handlePointerMove = (moveEvt: PointerEvent) => {
      if (!resizeStateRef.current) return;
      const { startX, startDuration, segDuration, clipType } = resizeStateRef.current;
      const dx = moveEvt.clientX - startX;
      // 18 pixels = 1 second for smooth, responsive drag
      const newDur = Math.max(0.5, Math.min(7200, startDuration + dx / 18));
      setResizingDuration(parseFloat(newDur.toFixed(1)));
    };

    const handlePointerUp = (upEvt: PointerEvent) => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);

      if (resizeStateRef.current) {
        const { clipId, startX, startDuration, segDuration, clipType } = resizeStateRef.current;
        const dx = upEvt.clientX - startX;
        const finalDur = Math.max(0.5, Math.min(7200, startDuration + dx / 18));
        const finalDurRounded = parseFloat(finalDur.toFixed(1));

        if (clipType === 'video') {
          if (finalDurRounded > segDuration + 0.1) {
            // Dragged beyond segment length: automatically loop and repeat!
            if (onUpdateClipLoop) {
              onUpdateClipLoop(clipId, true, finalDurRounded);
            }
          } else {
            // Within or below segment duration
            if (clip.loop && onUpdateClipLoop) {
              onUpdateClipLoop(clipId, false, finalDurRounded);
            } else {
              onUpdateClipDuration(clipId, finalDurRounded);
            }
          }
        } else {
          // Image clip duration update
          onUpdateClipDuration(clipId, finalDurRounded);
        }
      }

      resizeStateRef.current = null;
      setResizingClipId(null);
      setResizingDuration(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Helper to render procedural audio waveform bars
  const renderWaveformBars = (name: string, count: number = 60) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash << 5) - hash + name.charCodeAt(i);
      hash |= 0;
    }
    const bars: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = Math.abs(Math.sin((hash + i * 7) * 0.22)) * 0.7 + 0.3;
      const beat = Math.abs(Math.cos(i * 0.5)) * 0.4 + 0.6;
      bars.push(Math.max(16, Math.min(100, Math.round(p * beat * 100))));
    }
    return bars;
  };

  return (
    <div
      id="timeline-section"
      className="h-[410px] min-h-[360px] bg-neutral-900 border-t border-neutral-800 flex flex-col shrink-0 select-none"
    >
      {/* 1. Master Timeline Header & Controls */}
      <div className="h-10 px-4 border-b border-neutral-800 flex items-center justify-between shrink-0 bg-neutral-900/90">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-neutral-200 tracking-wide flex items-center gap-2">
            <span>Timeline</span>
            <span className="text-[11px] bg-neutral-800 text-indigo-300 font-mono px-2 py-0.5 rounded border border-neutral-700/60">
              {totalDuration.toFixed(1)}s total
            </span>
            {activeAudioMedia && (
              <span className="text-[11px] bg-emerald-950/80 text-emerald-300 font-mono px-2 py-0.5 rounded border border-emerald-800/80">
                {audioEffectiveDuration.toFixed(1)}s audio
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onAddTextOverlay}
            className="text-xs text-sky-300 hover:text-white bg-sky-950/60 hover:bg-sky-900 border border-sky-800/60 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <Type className="w-3.5 h-3.5 text-sky-400" />
            <span>+ Text</span>
          </button>

          {clips.length > 0 && (
            <button
              onClick={onClearTimeline}
              className="text-xs text-neutral-400 hover:text-red-400 hover:bg-neutral-800 px-2 py-1 rounded transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 2. Scrollable Multi-Track Lanes Container */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* If a video clip is currently being trimmed, show the dedicated TrimInspector! */}
        {trimmingClip && trimmingClip.type === 'video' && (
          <TrimInspector
            clip={trimmingClip}
            onUpdateTrim={onUpdateClipTrim}
            onUpdateLoop={onUpdateClipLoop}
            onClose={() => setTrimmingClipId(null)}
          />
        )}

        {/* ======================================================== */}
        {/* TRACK 1: VIDEO TRACK (V1)                                */}
        {/* ======================================================== */}
        <div className="bg-neutral-950/90 border border-indigo-900/40 hover:border-indigo-800/60 rounded-xl p-3 shadow-sm transition-colors">
          {/* Track Header */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-700/80 px-1.5 py-0.5 rounded tracking-wide font-mono">
                V1
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200">
                <Film className="w-3.5 h-3.5 text-indigo-400" />
                <span>VIDEO TRACK</span>
              </div>
              <span className="text-[11px] text-neutral-400 font-mono">
                ({clips.length} clip{clips.length === 1 ? '' : 's'} • {visualDuration.toFixed(1)}s)
              </span>
            </div>
          </div>

          {/* Visual Clips Lane */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDropOnLane}
            className={`flex items-center gap-3 min-h-[110px] overflow-x-auto pb-2 pt-1 px-1 rounded-lg transition-colors ${
              isDropTargetActive
                ? 'bg-indigo-950/30 border border-dashed border-indigo-500/60'
                : 'border border-transparent'
            }`}
          >
            {clips.length === 0 ? (
              <div className="flex-1 h-24 border-2 border-dashed border-neutral-800 hover:border-indigo-800/80 rounded-lg flex flex-col items-center justify-center text-xs text-neutral-400 gap-1.5 transition-colors">
                <Film className="w-5 h-5 text-neutral-600" />
                <span>Drag videos or images here from the Media Pool to build your video</span>
              </div>
            ) : (
              clips.map((clip, index) => {
                const isImage = clip.type === 'image';
                const isDraggingThis = draggedIndex === index;
                const isTrimmingThis = trimmingClipId === clip.timelineId;
                const isActivelyResizing = resizingClipId === clip.timelineId;

                const activeDuration =
                  isActivelyResizing && resizingDuration !== null
                    ? resizingDuration
                    : Number(clip.duration) || 5;

                const trimStart = Number(clip.trimStart) || 0;
                const hasTrimEnd = typeof clip.trimEnd === 'number' && clip.trimEnd > trimStart;
                const segDuration = hasTrimEnd
                  ? Math.max(0.2, clip.trimEnd! - trimStart)
                  : (clip.sourceDuration || clip.duration || 5);

                const isTrimmed =
                  !isImage &&
                  ((clip.trimStart && clip.trimStart > 0) ||
                    (clip.trimEnd && clip.sourceDuration && clip.trimEnd < clip.sourceDuration));

                // A clip is considered looped if loop is active and duration exceeds source segment
                const isLooped =
                  !isImage &&
                  (Boolean(clip.loop) || (isActivelyResizing && activeDuration > segDuration + 0.1));

                const repeatMultiplier = (activeDuration / segDuration).toFixed(1);
                const repeatCount = Math.max(1, Math.floor(activeDuration / segDuration));

                // Dynamic card width proportional to duration
                const cardWidth = Math.max(210, Math.min(520, Math.round(activeDuration * 22)));

                return (
                  <div
                    key={clip.timelineId}
                    draggable={!isActivelyResizing}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropOnClip(e, index)}
                    style={{ width: `${cardWidth}px` }}
                    className={`group relative flex flex-col h-28 bg-neutral-900 border rounded-xl overflow-hidden shrink-0 shadow-md transition-all cursor-grab active:cursor-grabbing ${
                      isActivelyResizing
                        ? 'ring-2 ring-indigo-400 border-indigo-400 bg-neutral-850 shadow-indigo-500/20'
                        : isTrimmingThis
                        ? 'ring-2 ring-indigo-500 border-indigo-500 bg-neutral-850'
                        : isDraggingThis
                        ? 'opacity-40 border-indigo-500'
                        : 'border-neutral-750 hover:border-indigo-500/80 hover:shadow-indigo-500/10'
                    }`}
                  >
                    {/* Floating Tooltip during live edge drag */}
                    {isActivelyResizing && (
                      <div className="absolute -top-7 right-1 bg-indigo-600 text-white text-[11px] font-mono font-semibold px-2 py-0.5 rounded shadow-lg flex items-center gap-1.5 z-30 pointer-events-none whitespace-nowrap animate-in fade-in">
                        {isLooped ? (
                          <Repeat className="w-3 h-3 text-indigo-200 animate-spin" />
                        ) : (
                          <Clock className="w-3 h-3 text-indigo-200" />
                        )}
                        <span>{activeDuration.toFixed(1)}s</span>
                        {isLooped && (
                          <span className="text-indigo-200 text-[10px]">
                            ({repeatMultiplier}x loop)
                          </span>
                        )}
                      </div>
                    )}

                    {/* Clip Card Header - Clean & Minimal */}
                    <div className="h-6 px-2 bg-neutral-950/90 border-b border-neutral-800 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-neutral-400 font-bold text-[10px]">
                          {index + 1}
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isImage ? 'bg-sky-400' : 'bg-indigo-400'
                          }`}
                        />
                        <span className="truncate text-neutral-200 font-medium max-w-[110px]" title={clip.originalName}>
                          {clip.originalName}
                        </span>
                      </div>

                      {/* Header Actions */}
                      <div className="flex items-center gap-1">
                        {isLooped && (
                          <span
                            className="text-[9px] bg-indigo-950 text-indigo-300 px-1 py-0.2 rounded border border-indigo-800 flex items-center gap-0.5 font-mono"
                            title={`Clip loops ${repeatMultiplier}x`}
                          >
                            <Repeat className="w-2.5 h-2.5 text-indigo-400" />
                            <span>{repeatMultiplier}x</span>
                          </span>
                        )}

                        <div className="flex items-center gap-0.5 opacity-60 group-hover:opacity-100 transition-opacity">
                          {index > 0 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onReorderClips(index, index - 1);
                              }}
                              title="Move left"
                              className="p-0.5 hover:text-white text-neutral-400"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                          )}
                          {index < clips.length - 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onReorderClips(index, index + 1);
                              }}
                              title="Move right"
                              className="p-0.5 hover:text-white text-neutral-400"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDuplicateClip(clip.timelineId);
                            }}
                            title="Duplicate clip"
                            className="p-0.5 hover:text-neutral-200 text-neutral-400"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveClip(clip.timelineId);
                            }}
                            title="Remove clip"
                            className="p-0.5 hover:text-red-400 text-neutral-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Clip Card Body - Streamlined */}
                    <div className="flex-1 p-2 flex items-center justify-between gap-2.5 min-w-0 pr-5">
                      {/* Thumbnail with Fit indicator */}
                      <div className="w-12 h-12 rounded-lg bg-black shrink-0 overflow-hidden border border-neutral-750 relative group/thumb">
                        {isImage ? (
                          <img
                            src={clip.url}
                            alt={clip.originalName}
                            className={`w-full h-full ${clip.fit === 'cover' ? 'object-cover' : 'object-contain'}`}
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-indigo-400 bg-neutral-950">
                            <Film className="w-5 h-5" />
                          </div>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateClipFit(clip.timelineId, clip.fit === 'cover' ? 'contain' : 'cover');
                          }}
                          title={`Click to change fit mode (currently ${clip.fit || 'contain'})`}
                          className="absolute inset-x-0 bottom-0 bg-black/80 hover:bg-black text-[9px] text-neutral-300 hover:text-white text-center py-0.5 uppercase font-mono tracking-wider transition-opacity opacity-0 group-hover/thumb:opacity-100"
                        >
                          {clip.fit || 'contain'}
                        </button>
                      </div>

                      {/* Details & Primary Controls */}
                      <div className="flex-1 flex flex-col justify-center gap-1.5 min-w-0">
                        {/* Duration badge with direct edit + Match Audio */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div
                            className="flex items-center gap-1 bg-neutral-950 border border-neutral-700/80 rounded px-1.5 py-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                            <input
                              type="number"
                              step="0.1"
                              min="0.5"
                              value={activeDuration.toFixed(1)}
                              title="Click to enter duration or loop length (seconds)"
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                if (!isNaN(val) && val > 0) {
                                  if (!isImage && val > segDuration + 0.05) {
                                    onUpdateClipLoop?.(clip.timelineId, true, val);
                                  } else {
                                    if (clip.loop && onUpdateClipLoop) {
                                      onUpdateClipLoop(clip.timelineId, false, val);
                                    } else {
                                      onUpdateClipDuration(clip.timelineId, val);
                                    }
                                  }
                                }
                              }}
                              className="w-11 bg-transparent text-xs font-mono text-indigo-300 font-semibold focus:outline-none focus:text-white"
                            />
                            <span className="text-[10px] text-neutral-400 font-mono">s</span>
                          </div>

                          {isTrimmed && (
                            <span className="text-[9px] bg-neutral-800 text-neutral-300 px-1 py-0.5 rounded border border-neutral-700">
                              Trimmed
                            </span>
                          )}

                          {activeAudioMedia && audioEffectiveDuration > 0 && Math.abs(activeDuration - audioEffectiveDuration) > 0.5 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onUpdateClipLoop && !isImage) {
                                  onUpdateClipLoop(
                                    clip.timelineId,
                                    true,
                                    parseFloat(audioEffectiveDuration.toFixed(1))
                                  );
                                } else {
                                  onUpdateClipDuration(
                                    clip.timelineId,
                                    parseFloat(audioEffectiveDuration.toFixed(1))
                                  );
                                }
                              }}
                              title={`Loop clip to match full audio track length (${audioEffectiveDuration.toFixed(1)}s)`}
                              className="text-[9px] bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/80 text-emerald-300 px-1.5 py-0.5 rounded font-mono transition-colors"
                            >
                              Match Audio
                            </button>
                          )}
                        </div>

                        {/* Primary Action Buttons */}
                        <div className="flex items-center gap-1.5">
                          {!isImage ? (
                            <>
                              <button
                                onClick={() =>
                                  setTrimmingClipId(
                                    trimmingClipId === clip.timelineId ? null : clip.timelineId
                                  )
                                }
                                title="Trim video clip start and end points"
                                className={`text-[10px] px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                  isTrimmingThis
                                    ? 'bg-indigo-600 text-white font-medium'
                                    : 'bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200'
                                }`}
                              >
                                <Scissors className="w-2.5 h-2.5" />
                                <span>Trim</span>
                              </button>

                              <button
                                onClick={() => {
                                  const nextLoop = !clip.loop;
                                  const newDur = nextLoop
                                    ? Math.max(clip.duration, parseFloat((segDuration * 2).toFixed(1)))
                                    : segDuration;
                                  if (onUpdateClipLoop) {
                                    onUpdateClipLoop(clip.timelineId, nextLoop, newDur);
                                  }
                                }}
                                title={clip.loop ? 'Turn off video loop' : 'Loop video clip'}
                                className={`text-[10px] px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                  clip.loop
                                    ? 'bg-indigo-600 text-white font-medium shadow-sm'
                                    : 'bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-300'
                                }`}
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                <span>{clip.loop ? 'Looped' : 'Loop'}</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-neutral-400 font-mono">
                              Static Frame
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Subtle Looping Indicator Strip */}
                    {isLooped && (
                      <div className="h-3 bg-indigo-950/80 border-t border-indigo-800/50 px-2 flex items-center justify-between text-[9px] text-indigo-300 font-mono shrink-0">
                        <span>Repeats {repeatMultiplier}x</span>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.min(6, repeatCount) }).map((_, i) => (
                            <span key={i} className="w-1 h-1 rounded-full bg-indigo-400" />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Drag Handle to Extend Duration & Loop Video */}
                    <div
                      onPointerDown={(e) => handleStartResize(e, clip)}
                      className="absolute top-0 right-0 w-4 h-full cursor-col-resize hover:bg-indigo-500/30 active:bg-indigo-500/50 flex items-center justify-center group/handle transition-colors z-20"
                      title="Drag right edge to extend duration or loop video"
                    >
                      <div className="w-1.5 h-8 rounded-full bg-neutral-600 group-hover/handle:bg-indigo-400 group-hover/handle:w-2 transition-all flex flex-col items-center justify-center gap-0.5 shadow-sm">
                        <div className="w-0.5 h-0.5 rounded-full bg-white/90" />
                        <div className="w-0.5 h-0.5 rounded-full bg-white/90" />
                        <div className="w-0.5 h-0.5 rounded-full bg-white/90" />
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Audio Gap Indicator & Quick Loop Filler when audio is longer than visual track */}
            {activeAudioMedia && audioEffectiveDuration > visualDuration && (
              <div className="flex items-center justify-between gap-3 px-3 py-2 bg-emerald-950/40 border border-dashed border-emerald-800/70 rounded-xl text-emerald-300 text-xs shrink-0 self-center">
                <div className="flex flex-col">
                  <span className="font-semibold flex items-center gap-1.5 text-white">
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    Audio continues for +{(audioEffectiveDuration - visualDuration).toFixed(1)}s
                  </span>
                  <span className="text-[10px] text-emerald-400/80">
                    Audio total: {audioEffectiveDuration.toFixed(1)}s • Video total: {visualDuration.toFixed(1)}s
                  </span>
                </div>
                {clips.length > 0 && onUpdateClipLoop && (
                  <button
                    onClick={() => {
                      const lastClip = clips[clips.length - 1];
                      const otherClips = clips.slice(0, -1).reduce((s, c) => s + (Number(c.duration) || 5), 0);
                      const needed = Math.max(1, audioEffectiveDuration - otherClips);
                      onUpdateClipLoop(lastClip.timelineId, true, parseFloat(needed.toFixed(1)));
                    }}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm shrink-0"
                  >
                    ⟷ Loop Clip to Fill ({audioEffectiveDuration.toFixed(1)}s)
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ======================================================== */}
        {/* TRACK 2: TEXT OVERLAYS TRACK (T1)                        */}
        {/* ======================================================== */}
        <div className="bg-neutral-950/70 border border-sky-950/60 rounded-xl p-2.5 shadow-sm">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold bg-sky-950 text-sky-300 border border-sky-800/80 px-1.5 py-0.5 rounded tracking-wide font-mono">
                T1
              </span>
              <div className="flex items-center gap-1 text-xs font-semibold text-neutral-300">
                <Type className="w-3.5 h-3.5 text-sky-400" />
                <span>TEXT OVERLAYS</span>
              </div>
              <span className="text-[11px] text-neutral-400 font-mono">
                ({textOverlays.length})
              </span>
            </div>
            <button
              onClick={onAddTextOverlay}
              className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 font-medium"
            >
              <Plus className="w-3 h-3" />
              <span>Add Text</span>
            </button>
          </div>

          <div className="flex items-center gap-2 min-h-[42px] overflow-x-auto pb-1">
            {textOverlays.length === 0 ? (
              <div
                onClick={onAddTextOverlay}
                className="flex-1 h-10 border border-dashed border-neutral-800 hover:border-sky-800/60 rounded-lg flex items-center justify-center text-xs text-neutral-400 hover:text-sky-300 cursor-pointer gap-2 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-neutral-400" />
                <span>Add text overlay (e.g. Title, Caption, Subtitle)</span>
              </div>
            ) : (
              textOverlays.map((overlay) => (
                <div
                  key={overlay.id}
                  onClick={() => onEditTextOverlay(overlay)}
                  className="group flex items-center gap-2 bg-neutral-900 hover:bg-neutral-850 border border-neutral-700 hover:border-sky-500 rounded-lg px-3 py-1.5 shrink-0 cursor-pointer transition-all shadow-sm"
                >
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: overlay.color || '#ffffff' }}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs text-white font-medium truncate max-w-[130px]">
                      "{overlay.text}"
                    </span>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      {overlay.startTime.toFixed(1)}s -{' '}
                      {(overlay.startTime + overlay.duration).toFixed(1)}s ({overlay.position})
                    </span>
                  </div>

                  <div className="flex items-center gap-1 ml-1 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditTextOverlay(overlay);
                      }}
                      title="Edit text"
                      className="p-1 hover:text-sky-300 text-neutral-400"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTextOverlay(overlay.id);
                      }}
                      title="Delete overlay"
                      className="p-1 hover:text-red-400 text-neutral-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ======================================================== */}
        {/* TRACK 3: AUDIO TRACK (A1)                                */}
        {/* ======================================================== */}
        <div className="bg-neutral-950/90 border border-emerald-900/40 hover:border-emerald-800/60 rounded-xl p-3 shadow-sm transition-colors">
          {/* If audio trimmer is open, display AudioTrimInspector */}
          {isAudioTrimming && audioConfig?.filename && (
            <div className="mb-3">
              <AudioTrimInspector
                audioConfig={audioConfig}
                audioMediaItem={activeAudioMedia}
                onUpdateTrim={(start, end) => {
                  onUpdateAudioConfig({ trimStart: start, trimEnd: end });
                }}
                onClose={() => setIsAudioTrimming(false)}
              />
            </div>
          )}

          {/* Audio Track Header */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-700/80 px-1.5 py-0.5 rounded tracking-wide font-mono">
                A1
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-200 shrink-0">
                <Music className="w-3.5 h-3.5 text-emerald-400" />
                <span>AUDIO TRACK</span>
              </div>

              {activeAudioMedia && (
                <div className="flex items-center gap-1.5 font-mono text-[11px] truncate">
                  <span className="text-emerald-300 font-medium truncate max-w-[160px]">
                    {activeAudioMedia.originalName}
                  </span>
                  <span className="text-neutral-400 text-[10px]">
                    ({audioEffectiveDuration.toFixed(1)}s{isAudioTrimmed ? ' trimmed' : ''})
                  </span>
                  {audioConfig?.loop && (
                    <span className="text-emerald-400 text-[10px] bg-emerald-950 border border-emerald-800 px-1 py-0.2 rounded flex items-center gap-0.5">
                      <Repeat className="w-2.5 h-2.5" />
                      <span>Looped</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Quick Action Controls on Header */}
            <div className="flex items-center gap-1.5 shrink-0">
              {activeAudioMedia && (
                <>
                  <button
                    onClick={() => setIsAudioTrimming(!isAudioTrimming)}
                    className={`text-[10px] px-2 py-0.5 rounded flex items-center gap-1 transition-colors border ${
                      isAudioTrimming
                        ? 'bg-emerald-600 text-white border-emerald-500 font-medium'
                        : 'bg-neutral-900 text-emerald-300 border-neutral-700 hover:text-white hover:bg-neutral-800'
                    }`}
                    title="Trim audio start and end"
                  >
                    <Scissors className="w-2.5 h-2.5" />
                    <span>Trim</span>
                  </button>

                  <button
                    onClick={() => {
                      onSelectAudio('');
                      setIsAudioTrimming(false);
                    }}
                    title="Remove audio track"
                    className="p-1 text-neutral-400 hover:text-red-400 hover:bg-neutral-900 rounded transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* VISUAL AUDIO TIMELINE STRIP */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-lg p-2.5 flex flex-col gap-2">
            {activeAudioMedia && audioConfig ? (
              <div className="space-y-2">
                {/* Visual Audio Waveform Track Bar */}
                <div className="relative w-full h-11 bg-neutral-950 rounded-lg border border-emerald-950/80 overflow-hidden flex items-center">
                  {/* Waveform graphic */}
                  <div className="absolute inset-0 flex items-center px-3 opacity-90">
                    {renderWaveformBars(activeAudioMedia.originalName, 72).map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 mx-[1px] bg-emerald-500/70 hover:bg-emerald-400 rounded-sm transition-all"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>

                  {/* Audio Track Info Overlay */}
                  <div className="relative z-10 px-3 flex items-center justify-between w-full pointer-events-none">
                    <div className="bg-neutral-950/85 backdrop-blur-sm border border-emerald-800/60 rounded px-2 py-0.5 flex items-center gap-1.5 text-xs text-emerald-200">
                      <Music className="w-3 h-3 text-emerald-400" />
                      <span className="font-medium truncate max-w-[180px]">
                        {activeAudioMedia.originalName}
                      </span>
                    </div>

                    <div className="bg-neutral-950/85 backdrop-blur-sm border border-neutral-700/60 rounded px-2 py-0.5 text-[10px] font-mono text-neutral-300">
                      {audioConfig.loop
                        ? `Repeats across ${totalDuration.toFixed(1)}s`
                        : `${audioEffectiveDuration.toFixed(1)}s`}
                    </div>
                  </div>

                  {/* Silent region indicator if audio ends before video and looping is off */}
                  {!audioConfig.loop && audioEffectiveDuration < totalDuration && (
                    <div
                      className="absolute right-0 top-0 bottom-0 bg-neutral-900/90 border-l border-amber-600/60 flex items-center justify-center px-2 z-10"
                      style={{
                        width: `${Math.max(
                          20,
                          Math.min(60, ((totalDuration - audioEffectiveDuration) / totalDuration) * 100)
                        )}%`,
                      }}
                    >
                      <span className="text-[10px] text-amber-400 font-mono">
                        Silent Gap ({(totalDuration - audioEffectiveDuration).toFixed(1)}s)
                      </span>
                    </div>
                  )}
                </div>

                {/* Streamlined Audio Controls Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs pt-1 border-t border-neutral-800/80">
                  {/* Audio Track Selector */}
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <select
                      value={audioConfig?.mediaId || ''}
                      onChange={(e) => {
                        onSelectAudio(e.target.value);
                        setIsAudioTrimming(false);
                      }}
                      className="w-full bg-neutral-950 border border-neutral-700 text-xs text-neutral-200 rounded-lg px-2.5 py-1 focus:border-emerald-500 focus:outline-none"
                    >
                      {audioTracks.map((track) => (
                        <option key={track.id} value={track.id}>
                          🎵 {track.originalName} ({track.duration ? `${track.duration.toFixed(0)}s` : 'Audio'})
                        </option>
                      ))}
                      <option value="">(Remove audio / Silent)</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Loop toggle button */}
                    <button
                      onClick={() => onUpdateAudioConfig({ loop: !audioConfig.loop })}
                      className={`text-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors border ${
                        audioConfig.loop
                          ? 'bg-emerald-600 text-white border-emerald-500 font-medium'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white hover:bg-neutral-900'
                      }`}
                      title={audioConfig.loop ? 'Audio loops continuously across timeline' : 'Audio plays once'}
                    >
                      <Repeat className="w-3 h-3" />
                      <span>{audioConfig.loop ? 'Looped' : 'Loop Track'}</span>
                    </button>

                    {/* Volume Slider */}
                    <div className="flex items-center gap-1.5 bg-neutral-950 border border-neutral-800 px-2 py-1 rounded-lg">
                      <button
                        onClick={() => onUpdateAudioConfig({ muted: !audioConfig.muted })}
                        className="text-neutral-400 hover:text-white"
                        title={audioConfig.muted ? 'Unmute' : 'Mute'}
                      >
                        {audioConfig.muted ? (
                          <VolumeX className="w-3.5 h-3.5 text-red-400" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={audioConfig.muted ? 0 : audioConfig.volume}
                        onChange={(e) =>
                          onUpdateAudioConfig({
                            volume: parseFloat(e.target.value),
                            muted: false,
                          })
                        }
                        className="w-16 h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                      />
                      <span className="font-mono text-[10px] text-neutral-300 w-7 text-right">
                        {Math.round((audioConfig.muted ? 0 : audioConfig.volume) * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* No audio selected prompt */
              <div className="flex items-center justify-between gap-3 p-1.5">
                <div className="flex items-center gap-2 text-xs text-neutral-400">
                  <Music className="w-4 h-4 text-neutral-500" />
                  <span>No background audio assigned</span>
                </div>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onSelectAudio(e.target.value);
                  }}
                  className="bg-neutral-950 border border-neutral-700 hover:border-emerald-600 text-xs text-neutral-300 rounded-lg px-3 py-1 focus:border-emerald-500 focus:outline-none transition-colors"
                >
                  <option value="">+ Choose background audio...</option>
                  {audioTracks.map((track) => (
                    <option key={track.id} value={track.id}>
                      🎵 {track.originalName} ({track.duration ? `${track.duration.toFixed(0)}s` : 'Audio'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

