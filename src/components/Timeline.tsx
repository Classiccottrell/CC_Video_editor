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
      className="h-[410px] min-h-[360px] bg-card border-t border-border flex flex-col shrink-0 select-none"
    >
      {/* 1. Master Timeline Header & Controls */}
      <div className="h-10 px-4 border-b border-border flex items-center justify-between shrink-0 bg-card">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-foreground tracking-wide flex items-center gap-2">
            <span>Timeline</span>
            <span className="text-[11px] bg-secondary text-foreground font-mono px-2 py-0.5 rounded border border-border font-medium">
              {totalDuration.toFixed(1)}s total
            </span>
            {activeAudioMedia && (
              <span className="text-[11px] bg-accent text-accent-foreground font-mono px-2 py-0.5 rounded border border-border font-medium">
                {audioEffectiveDuration.toFixed(1)}s audio
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onAddTextOverlay}
            className="text-xs text-primary hover:text-primary-foreground bg-accent hover:bg-primary border border-border px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors font-medium shadow-xs"
          >
            <Type className="w-3.5 h-3.5" />
            <span>+ Text</span>
          </button>

          {clips.length > 0 && (
            <button
              onClick={onClearTimeline}
              className="text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 px-2 py-1 rounded transition-colors"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* 2. Scrollable Multi-Track Lanes Container */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-background">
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
        <div className="bg-card border border-border rounded-xl p-3 shadow-xs transition-colors">
          {/* Track Header */}
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-bold bg-primary text-primary-foreground px-1.5 py-0.5 rounded tracking-wide font-mono">
                V1
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Film className="w-3.5 h-3.5 text-primary" />
                <span>VIDEO TRACK</span>
              </div>
              <span className="text-[11px] text-muted-foreground font-mono">
                ({clips.length} clip{clips.length === 1 ? '' : 's'} • {visualDuration.toFixed(1)}s)
              </span>
            </div>
          </div>

          {/* Visual Clips Lane */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDropOnLane}
            className={`flex items-center gap-3 min-h-[110px] overflow-x-auto pb-2 pt-1 px-1 rounded-lg transition-colors bg-secondary/30 ${
              isDropTargetActive
                ? 'border border-dashed border-primary bg-accent/40'
                : 'border border-transparent'
            }`}
          >
            {clips.length === 0 ? (
              <div className="flex-1 h-24 border-2 border-dashed border-border hover:border-primary/50 rounded-lg flex flex-col items-center justify-center text-xs text-muted-foreground gap-1.5 transition-colors">
                <Film className="w-5 h-5 text-muted-foreground" />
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
                    className={`group relative flex flex-col h-28 bg-card border rounded-xl overflow-hidden shrink-0 shadow-xs transition-all cursor-grab active:cursor-grabbing ${
                      isActivelyResizing
                        ? 'ring-2 ring-primary border-primary bg-secondary/30'
                        : isTrimmingThis
                        ? 'ring-2 ring-primary border-primary bg-secondary/30'
                        : isDraggingThis
                        ? 'opacity-40 border-primary'
                        : 'border-border hover:border-primary/50 hover:shadow-sm'
                    }`}
                  >
                    {/* Floating Tooltip during live edge drag */}
                    {isActivelyResizing && (
                      <div className="absolute -top-7 right-1 bg-primary text-primary-foreground text-[11px] font-mono font-semibold px-2 py-0.5 rounded shadow-md flex items-center gap-1.5 z-30 pointer-events-none whitespace-nowrap animate-in fade-in">
                        {isLooped ? (
                          <Repeat className="w-3 h-3 text-primary-foreground animate-spin" />
                        ) : (
                          <Clock className="w-3 h-3 text-primary-foreground" />
                        )}
                        <span>{activeDuration.toFixed(1)}s</span>
                        {isLooped && (
                          <span className="text-primary-foreground/80 text-[10px]">
                            ({repeatMultiplier}x loop)
                          </span>
                        )}
                      </div>
                    )}

                    {/* Clip Card Header - Clean & Minimal */}
                    <div className="h-6 px-2 bg-secondary/50 border-b border-border flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-muted-foreground font-bold text-[10px]">
                          {index + 1}
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isImage ? 'bg-primary/70' : 'bg-primary'
                          }`}
                        />
                        <span className="truncate text-foreground font-medium max-w-[110px]" title={clip.originalName}>
                          {clip.originalName}
                        </span>
                      </div>

                      {/* Header Actions */}
                      <div className="flex items-center gap-1">
                        {isLooped && (
                          <span
                            className="text-[9px] bg-accent text-accent-foreground px-1 py-0.2 rounded border border-border flex items-center gap-0.5 font-mono"
                            title={`Clip loops ${repeatMultiplier}x`}
                          >
                            <Repeat className="w-2.5 h-2.5" />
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
                              className="p-0.5 hover:text-foreground text-muted-foreground"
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
                              className="p-0.5 hover:text-foreground text-muted-foreground"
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
                            className="p-0.5 hover:text-foreground text-muted-foreground"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveClip(clip.timelineId);
                            }}
                            title="Remove clip"
                            className="p-0.5 hover:text-destructive text-muted-foreground"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Clip Card Body - Streamlined */}
                    <div className="flex-1 p-2 flex items-center justify-between gap-2.5 min-w-0 pr-5">
                      {/* Thumbnail with Fit indicator */}
                      <div className="w-12 h-12 rounded-lg bg-neutral-900 shrink-0 overflow-hidden border border-border relative group/thumb">
                        {isImage ? (
                          <img
                            src={clip.url}
                            alt={clip.originalName}
                            className={`w-full h-full ${clip.fit === 'cover' ? 'object-cover' : 'object-contain'}`}
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-primary bg-neutral-950">
                            <Film className="w-5 h-5" />
                          </div>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateClipFit(clip.timelineId, clip.fit === 'cover' ? 'contain' : 'cover');
                          }}
                          title={`Click to change fit mode (currently ${clip.fit || 'contain'})`}
                          className="absolute inset-x-0 bottom-0 bg-neutral-950/85 hover:bg-neutral-950 text-[9px] text-neutral-200 text-center py-0.5 uppercase font-mono tracking-wider transition-opacity opacity-0 group-hover/thumb:opacity-100"
                        >
                          {clip.fit || 'contain'}
                        </button>
                      </div>

                      {/* Details & Primary Controls */}
                      <div className="flex-1 flex flex-col justify-center gap-1.5 min-w-0">
                        {/* Duration badge with direct edit + Match Audio */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <div
                            className="flex items-center gap-1 bg-secondary/80 border border-border rounded px-1.5 py-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Clock className="w-3 h-3 text-muted-foreground shrink-0" />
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
                              className="w-11 bg-transparent text-xs font-mono text-foreground font-semibold focus:outline-none focus:text-primary"
                            />
                            <span className="text-[10px] text-muted-foreground font-mono">s</span>
                          </div>

                          {isTrimmed && (
                            <span className="text-[9px] bg-muted text-muted-foreground px-1 py-0.5 rounded border border-border">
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
                              className="text-[9px] bg-accent hover:bg-primary hover:text-primary-foreground border border-border text-accent-foreground px-1.5 py-0.5 rounded font-mono transition-colors font-medium"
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
                                    ? 'bg-primary text-primary-foreground font-medium'
                                    : 'bg-secondary hover:bg-muted border border-border text-foreground'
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
                                    ? 'bg-primary text-primary-foreground font-medium shadow-xs'
                                    : 'bg-secondary hover:bg-muted border border-border text-foreground'
                                }`}
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                <span>{clip.loop ? 'Looped' : 'Loop'}</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-muted-foreground font-mono">
                              Static Frame
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Subtle Looping Indicator Strip */}
                    {isLooped && (
                      <div className="h-3 bg-accent/60 border-t border-border px-2 flex items-center justify-between text-[9px] text-accent-foreground font-mono shrink-0">
                        <span>Repeats {repeatMultiplier}x</span>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: Math.min(6, repeatCount) }).map((_, i) => (
                            <span key={i} className="w-1 h-1 rounded-full bg-primary" />
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Drag Handle to Extend Duration & Loop Video */}
                    <div
                      onPointerDown={(e) => handleStartResize(e, clip)}
                      className="absolute top-0 right-0 w-4 h-full cursor-col-resize hover:bg-primary/20 active:bg-primary/40 flex items-center justify-center group/handle transition-colors z-20"
                      title="Drag right edge to extend duration or loop video"
                    >
                      <div className="w-1.5 h-8 rounded-full bg-muted-foreground/60 group-hover/handle:bg-primary group-hover/handle:w-2 transition-all flex flex-col items-center justify-center gap-0.5 shadow-xs">
                        <div className="w-0.5 h-0.5 rounded-full bg-white" />
                        <div className="w-0.5 h-0.5 rounded-full bg-white" />
                        <div className="w-0.5 h-0.5 rounded-full bg-white" />
                      </div>
                    </div>
                  </div>
                );
              })
            )}

            {/* Audio Gap Indicator & Quick Loop Filler when audio is longer than visual track */}
            {activeAudioMedia && audioEffectiveDuration > visualDuration && (
              <div className="flex items-center justify-between gap-3 px-3 py-2 bg-accent/40 border border-dashed border-border rounded-xl text-accent-foreground text-xs shrink-0 self-center">
                <div className="flex flex-col">
                  <span className="font-semibold flex items-center gap-1.5 text-foreground">
                    <Music className="w-3.5 h-3.5 text-primary" />
                    Audio continues for +{(audioEffectiveDuration - visualDuration).toFixed(1)}s
                  </span>
                  <span className="text-[10px] text-muted-foreground">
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
                    className="px-2.5 py-1 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg text-xs font-semibold transition-colors shadow-xs shrink-0"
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
        <div className="bg-card border border-border rounded-xl p-2.5 shadow-xs">
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold bg-accent text-accent-foreground border border-border px-1.5 py-0.5 rounded tracking-wide font-mono">
                T1
              </span>
              <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                <Type className="w-3.5 h-3.5 text-primary" />
                <span>TEXT OVERLAYS</span>
              </div>
              <span className="text-[11px] text-muted-foreground font-mono">
                ({textOverlays.length})
              </span>
            </div>
            <button
              onClick={onAddTextOverlay}
              className="text-[11px] text-primary hover:opacity-80 flex items-center gap-1 font-medium transition-opacity"
            >
              <Plus className="w-3 h-3" />
              <span>Add Text</span>
            </button>
          </div>

          <div className="flex items-center gap-2 min-h-[42px] overflow-x-auto pb-1">
            {textOverlays.length === 0 ? (
              <div
                onClick={onAddTextOverlay}
                className="flex-1 h-10 border border-dashed border-border hover:border-primary/60 rounded-lg flex items-center justify-center text-xs text-muted-foreground hover:text-primary cursor-pointer gap-2 transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-muted-foreground" />
                <span>Add text overlay (e.g. Title, Caption, Subtitle)</span>
              </div>
            ) : (
              textOverlays.map((overlay) => (
                <div
                  key={overlay.id}
                  onClick={() => onEditTextOverlay(overlay)}
                  className="group flex items-center gap-2 bg-secondary/50 hover:bg-secondary border border-border hover:border-primary/60 rounded-lg px-3 py-1.5 shrink-0 cursor-pointer transition-all shadow-xs"
                >
                  <div
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: overlay.color || '#2d2823' }}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs text-foreground font-medium truncate max-w-[130px]">
                      "{overlay.text}"
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono">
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
                      className="p-1 hover:text-foreground text-muted-foreground"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTextOverlay(overlay.id);
                      }}
                      title="Delete overlay"
                      className="p-1 hover:text-destructive text-muted-foreground"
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
        <div className="bg-card border border-border rounded-xl p-3 shadow-xs transition-colors">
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
              <span className="text-[10px] font-bold bg-muted text-muted-foreground border border-border px-1.5 py-0.5 rounded tracking-wide font-mono">
                A1
              </span>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground shrink-0">
                <Music className="w-3.5 h-3.5 text-primary" />
                <span>AUDIO TRACK</span>
              </div>

              {activeAudioMedia && (
                <div className="flex items-center gap-1.5 font-mono text-[11px] truncate">
                  <span className="text-foreground font-medium truncate max-w-[160px]">
                    {activeAudioMedia.originalName}
                  </span>
                  <span className="text-muted-foreground text-[10px]">
                    ({audioEffectiveDuration.toFixed(1)}s{isAudioTrimmed ? ' trimmed' : ''})
                  </span>
                  {audioConfig?.loop && (
                    <span className="text-accent-foreground text-[10px] bg-accent border border-border px-1 py-0.2 rounded flex items-center gap-0.5">
                      <Repeat className="w-2.5 h-2.5 text-primary" />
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
                        ? 'bg-primary text-primary-foreground border-primary font-medium'
                        : 'bg-secondary text-secondary-foreground border-border hover:bg-muted'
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
                    className="p-1 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* VISUAL AUDIO TIMELINE STRIP */}
          <div className="bg-secondary/40 border border-border rounded-lg p-2.5 flex flex-col gap-2">
            {activeAudioMedia && audioConfig ? (
              <div className="space-y-2">
                {/* Visual Audio Waveform Track Bar */}
                <div className="relative w-full h-11 bg-card rounded-lg border border-border overflow-hidden flex items-center">
                  {/* Waveform graphic */}
                  <div className="absolute inset-0 flex items-center px-3 opacity-90">
                    {renderWaveformBars(activeAudioMedia.originalName, 72).map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 mx-[1px] bg-primary/60 hover:bg-primary rounded-xs transition-all"
                        style={{ height: `${h}%` }}
                      />
                    ))}
                  </div>

                  {/* Audio Track Info Overlay */}
                  <div className="relative z-10 px-3 flex items-center justify-between w-full pointer-events-none">
                    <div className="bg-card/90 backdrop-blur-sm border border-border rounded px-2 py-0.5 flex items-center gap-1.5 text-xs text-foreground shadow-xs">
                      <Music className="w-3 h-3 text-primary" />
                      <span className="font-medium truncate max-w-[180px]">
                        {activeAudioMedia.originalName}
                      </span>
                    </div>

                    <div className="bg-card/90 backdrop-blur-sm border border-border rounded px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {audioConfig.loop
                        ? `Repeats across ${totalDuration.toFixed(1)}s`
                        : `${audioEffectiveDuration.toFixed(1)}s`}
                    </div>
                  </div>

                  {/* Silent region indicator if audio ends before video and looping is off */}
                  {!audioConfig.loop && audioEffectiveDuration < totalDuration && (
                    <div
                      className="absolute right-0 top-0 bottom-0 bg-secondary/90 border-l border-amber-600/60 flex items-center justify-center px-2 z-10"
                      style={{
                        width: `${Math.max(
                          20,
                          Math.min(60, ((totalDuration - audioEffectiveDuration) / totalDuration) * 100)
                        )}%`,
                      }}
                    >
                      <span className="text-[10px] text-amber-700 font-mono">
                        Silent Gap ({(totalDuration - audioEffectiveDuration).toFixed(1)}s)
                      </span>
                    </div>
                  )}
                </div>

                {/* Streamlined Audio Controls Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs pt-1 border-t border-border">
                  {/* Audio Track Selector */}
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <select
                      value={audioConfig?.mediaId || ''}
                      onChange={(e) => {
                        onSelectAudio(e.target.value);
                        setIsAudioTrimming(false);
                      }}
                      className="w-full bg-card border border-border text-xs text-foreground rounded-lg px-2.5 py-1 focus:border-primary focus:outline-none"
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
                          ? 'bg-primary text-primary-foreground border-primary font-medium shadow-xs'
                          : 'bg-card border-border text-muted-foreground hover:text-foreground hover:bg-secondary'
                      }`}
                      title={audioConfig.loop ? 'Audio loops continuously across timeline' : 'Audio plays once'}
                    >
                      <Repeat className="w-3 h-3" />
                      <span>{audioConfig.loop ? 'Looped' : 'Loop Track'}</span>
                    </button>

                    {/* Volume Slider */}
                    <div className="flex items-center gap-1.5 bg-card border border-border px-2 py-1 rounded-lg shadow-xs">
                      <button
                        onClick={() => onUpdateAudioConfig({ muted: !audioConfig.muted })}
                        className="text-muted-foreground hover:text-foreground"
                        title={audioConfig.muted ? 'Unmute' : 'Mute'}
                      >
                        {audioConfig.muted ? (
                          <VolumeX className="w-3.5 h-3.5 text-destructive" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-primary" />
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
                        className="w-16 h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                      <span className="font-mono text-[10px] text-muted-foreground w-7 text-right">
                        {Math.round((audioConfig.muted ? 0 : audioConfig.volume) * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* No audio selected prompt */
              <div className="flex items-center justify-between gap-3 p-1.5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Music className="w-4 h-4 text-muted-foreground" />
                  <span>No background audio assigned</span>
                </div>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) onSelectAudio(e.target.value);
                  }}
                  className="bg-card border border-border hover:border-primary text-xs text-foreground rounded-lg px-3 py-1 focus:border-primary focus:outline-none transition-colors"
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

