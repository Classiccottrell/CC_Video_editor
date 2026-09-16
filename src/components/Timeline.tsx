import React, { useState } from 'react';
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

  const totalDuration = clips.reduce((sum, c) => sum + (Number(c.duration) || 5), 0);
  const audioTracks = mediaPool.filter((m) => m.type === 'audio');
  const activeAudioMedia = mediaPool.find((m) => m.id === audioConfig?.mediaId) || null;

  const trimmingClip = clips.find((c) => c.timelineId === trimmingClipId) || null;

  const handleDragStart = (e: React.DragEvent, index: number) => {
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

  return (
    <div
      id="timeline-section"
      className="h-80 bg-neutral-900 border-t border-neutral-800 flex flex-col shrink-0 select-none"
    >
      {/* Timeline Controls Header */}
      <div className="h-10 px-4 border-b border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-neutral-200 uppercase tracking-wider flex items-center gap-2">
            <span>Timeline</span>
            <span className="text-[11px] bg-neutral-800 text-indigo-400 font-mono px-2 py-0.5 rounded">
              {totalDuration.toFixed(1)}s total
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onAddTextOverlay}
            className="text-xs text-indigo-300 hover:text-white bg-indigo-950/60 hover:bg-indigo-900 border border-indigo-800/60 px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            <Type className="w-3.5 h-3.5" />
            <span>+ Add Text Overlay</span>
          </button>

          {clips.length > 0 && (
            <button
              onClick={onClearTimeline}
              className="text-xs text-neutral-400 hover:text-red-400 hover:bg-neutral-800 px-2 py-1 rounded transition-colors"
            >
              Clear Timeline
            </button>
          )}
        </div>
      </div>

      {/* Tracks Container */}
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

        {/* 1. Visual Track (Images & Videos) */}
        <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
              <Film className="w-3.5 h-3.5 text-indigo-400" />
              <span>Visual Track ({clips.length} clips)</span>
            </div>
            <span className="text-[11px] text-neutral-500">
              Drag cards to reorder • Click scissors to trim video clips
            </span>
          </div>

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDropOnLane}
            className={`flex items-center gap-2 min-h-[96px] overflow-x-auto pb-2 pt-1 px-1 rounded-lg transition-colors ${
              isDropTargetActive
                ? 'bg-indigo-950/30 border border-dashed border-indigo-500/60'
                : 'border border-transparent'
            }`}
          >
            {clips.length === 0 ? (
              <div className="flex-1 h-20 border-2 border-dashed border-neutral-800 rounded-lg flex items-center justify-center text-xs text-neutral-500 gap-2">
                <span>Drag images or videos here from the Media Pool</span>
              </div>
            ) : (
              clips.map((clip, index) => {
                const isImage = clip.type === 'image';
                const isDraggingThis = draggedIndex === index;
                const isTrimmingThis = trimmingClipId === clip.timelineId;
                const isTrimmed =
                  !isImage &&
                  ((clip.trimStart && clip.trimStart > 0) ||
                    (clip.trimEnd && clip.sourceDuration && clip.trimEnd < clip.sourceDuration));

                return (
                  <div
                    key={clip.timelineId}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropOnClip(e, index)}
                    className={`group relative flex flex-col w-52 h-26 bg-neutral-800/90 border rounded-lg overflow-hidden shrink-0 shadow-sm transition-all cursor-grab active:cursor-grabbing ${
                      isTrimmingThis
                        ? 'ring-2 ring-indigo-500 border-indigo-500 bg-neutral-800'
                        : isDraggingThis
                        ? 'opacity-40 border-indigo-500'
                        : 'border-neutral-700 hover:border-indigo-500/80 hover:shadow-indigo-500/10'
                    }`}
                  >
                    {/* Header */}
                    <div className="h-6 px-2 bg-neutral-950/80 border-b border-neutral-700/60 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-neutral-500 font-bold">{index + 1}</span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isImage ? 'bg-blue-400' : 'bg-purple-400'
                          }`}
                        />
                        <span className="truncate text-neutral-200 font-medium max-w-[90px]">
                          {clip.originalName}
                        </span>
                      </div>

                      {/* Controls */}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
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
                            onRemoveClip(clip.timelineId);
                          }}
                          title="Remove clip"
                          className="p-0.5 hover:text-red-400 text-neutral-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="flex-1 p-2 flex items-center justify-between gap-2">
                      {/* Thumbnail */}
                      <div className="w-11 h-11 rounded bg-black shrink-0 overflow-hidden border border-neutral-700 relative">
                        {isImage ? (
                          <img
                            src={clip.url}
                            alt={clip.originalName}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-purple-400">
                            <Film className="w-4 h-4" />
                          </div>
                        )}
                      </div>

                      {/* Details & Trim Button */}
                      <div className="flex-1 flex flex-col justify-center gap-1 min-w-0">
                        {/* Duration or Trim status */}
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                          {isImage ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0.5}
                                max={30}
                                step={0.5}
                                value={clip.duration}
                                onChange={(e) =>
                                  onUpdateClipDuration(
                                    clip.timelineId,
                                    parseFloat(e.target.value) || 5
                                  )
                                }
                                className="w-12 bg-neutral-900 border border-neutral-700 text-xs font-mono text-center rounded text-white py-0.5 focus:border-indigo-500 focus:outline-none"
                              />
                              <span className="text-[10px] text-neutral-400">sec</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {clip.loop ? (
                                <div className="flex items-center gap-1" title="Adjust looped clip duration">
                                  <input
                                    type="number"
                                    min={0.5}
                                    max={60}
                                    step={0.5}
                                    value={clip.duration}
                                    onChange={(e) =>
                                      onUpdateClipDuration(
                                        clip.timelineId,
                                        Math.max(0.5, parseFloat(e.target.value) || 5)
                                      )
                                    }
                                    className="w-12 bg-neutral-900 border border-indigo-500/60 text-xs font-mono text-center rounded text-indigo-300 py-0.5 focus:border-indigo-400 focus:outline-none"
                                  />
                                  <span className="text-[10px] text-indigo-400 font-mono">sec</span>
                                </div>
                              ) : (
                                <span className="text-xs font-mono text-purple-300 font-semibold">
                                  {clip.duration.toFixed(1)}s
                                </span>
                              )}
                              {isTrimmed && (
                                <span className="text-[10px] bg-indigo-950 text-indigo-300 px-1 py-0.2 rounded border border-indigo-800">
                                  Trimmed
                                </span>
                              )}
                              {clip.loop && (
                                <span className="text-[10px] bg-indigo-900/60 text-indigo-200 px-1 py-0.2 rounded border border-indigo-700 flex items-center gap-0.5 font-medium">
                                  <Repeat className="w-2.5 h-2.5 text-indigo-300" />
                                  <span>Loop</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1">
                          {!isImage && (
                            <>
                              <button
                                onClick={() =>
                                  setTrimmingClipId(
                                    trimmingClipId === clip.timelineId ? null : clip.timelineId
                                  )
                                }
                                title="Trim video clip start and end"
                                className={`text-[10px] px-2 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                  isTrimmingThis
                                    ? 'bg-indigo-600 text-white font-medium'
                                    : 'bg-neutral-900 border border-neutral-700 text-indigo-300 hover:text-white hover:bg-neutral-800'
                                }`}
                              >
                                <Scissors className="w-2.5 h-2.5" />
                                <span>Trim</span>
                              </button>

                              <button
                                onClick={() => {
                                  const nextLoop = !clip.loop;
                                  const segDur = (clip.trimEnd !== undefined && clip.trimStart !== undefined)
                                    ? Math.max(0.2, clip.trimEnd - clip.trimStart)
                                    : (clip.sourceDuration || clip.duration || 5);
                                  const newDur = nextLoop
                                    ? Math.max(clip.duration, parseFloat((segDur * 2).toFixed(1)))
                                    : segDur;
                                  if (onUpdateClipLoop) {
                                    onUpdateClipLoop(clip.timelineId, nextLoop, newDur);
                                  }
                                }}
                                title={clip.loop ? 'Turn off video loop' : 'Loop video clip'}
                                className={`text-[10px] px-1.5 py-0.5 rounded flex items-center gap-1 transition-colors ${
                                  clip.loop
                                    ? 'bg-indigo-600 text-white font-medium shadow-sm'
                                    : 'bg-neutral-900 border border-neutral-700 text-neutral-400 hover:text-white hover:bg-neutral-800'
                                }`}
                              >
                                <Repeat className="w-2.5 h-2.5" />
                                <span>{clip.loop ? 'Looped' : 'Loop'}</span>
                              </button>
                            </>
                          )}

                          <button
                            onClick={() =>
                              onUpdateClipFit(
                                clip.timelineId,
                                clip.fit === 'cover' ? 'contain' : 'cover'
                              )
                            }
                            title="Toggle letterbox (contain) or crop (cover)"
                            className="text-[10px] bg-neutral-900 border border-neutral-700 px-1.5 py-0.5 rounded text-neutral-300 hover:text-white capitalize"
                          >
                            {clip.fit || 'contain'}
                          </button>

                          <button
                            onClick={() => onDuplicateClip(clip.timelineId)}
                            title="Duplicate clip"
                            className="text-[10px] text-neutral-400 hover:text-neutral-200 p-0.5 ml-auto"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* 2. Text Overlays Track */}
        <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
              <Type className="w-3.5 h-3.5 text-indigo-400" />
              <span>Text Overlays ({textOverlays.length})</span>
            </div>
            <button
              onClick={onAddTextOverlay}
              className="text-[11px] text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Add Text</span>
            </button>
          </div>

          <div className="flex items-center gap-2 min-h-[48px] overflow-x-auto pb-1">
            {textOverlays.length === 0 ? (
              <div
                onClick={onAddTextOverlay}
                className="flex-1 h-12 border border-dashed border-neutral-800 hover:border-neutral-700 rounded-lg flex items-center justify-center text-xs text-neutral-500 hover:text-neutral-400 cursor-pointer gap-2 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add text overlay (e.g. Title, Caption, Subtitles)</span>
              </div>
            ) : (
              textOverlays.map((overlay) => (
                <div
                  key={overlay.id}
                  onClick={() => onEditTextOverlay(overlay)}
                  className="group flex items-center gap-2 bg-neutral-900 hover:bg-neutral-850 border border-neutral-700 hover:border-indigo-500 rounded-lg px-3 py-2 shrink-0 cursor-pointer transition-all shadow-sm"
                >
                  <div
                    className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: overlay.color || '#ffffff' }}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs text-white font-medium truncate max-w-[140px]">
                      "{overlay.text}"
                    </span>
                    <span className="text-[10px] text-neutral-400 font-mono">
                      {overlay.startTime.toFixed(1)}s - {(overlay.startTime + overlay.duration).toFixed(1)}s ({overlay.position})
                    </span>
                  </div>

                  <div className="flex items-center gap-1 ml-2 opacity-60 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditTextOverlay(overlay);
                      }}
                      title="Edit text"
                      className="p-1 hover:text-indigo-300 text-neutral-400"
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

        {/* 3. Audio Track Lane */}
        <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3">
          {/* If audio trimmer is open, display AudioTrimInspector */}
          {isAudioTrimming && audioConfig?.filename && (
            <AudioTrimInspector
              audioConfig={audioConfig}
              audioMediaItem={activeAudioMedia}
              onUpdateTrim={(start, end) => {
                onUpdateAudioConfig({ trimStart: start, trimEnd: end });
              }}
              onClose={() => setIsAudioTrimming(false)}
            />
          )}

          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
              <Music className="w-3.5 h-3.5 text-emerald-400" />
              <span>Audio Track (Background Music)</span>
              {audioConfig?.filename && ((audioConfig.trimStart && audioConfig.trimStart > 0) || (audioConfig.trimEnd !== undefined && activeAudioMedia && audioConfig.trimEnd < activeAudioMedia.duration - 0.2)) && (
                <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.5 rounded font-mono">
                  Trimmed: {((audioConfig.trimEnd ?? activeAudioMedia?.duration ?? 30) - (audioConfig.trimStart || 0)).toFixed(1)}s
                </span>
              )}
            </div>
            {audioConfig?.filename && (
              <button
                onClick={() => {
                  onSelectAudio('');
                  setIsAudioTrimming(false);
                }}
                className="text-[11px] text-red-400 hover:underline"
              >
                Clear Audio
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 bg-neutral-900/80 border border-neutral-800 rounded-lg p-2.5">
            {/* Audio selector */}
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <select
                value={audioConfig?.mediaId || ''}
                onChange={(e) => {
                  onSelectAudio(e.target.value);
                  setIsAudioTrimming(false);
                }}
                className="flex-1 bg-neutral-950 border border-neutral-700 text-xs text-neutral-200 rounded-lg px-3 py-1.5 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">(No Background Audio - Silent / Original Audio)</option>
                {audioTracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    🎵 {track.originalName} ({track.duration ? `${track.duration.toFixed(0)}s` : 'Audio'})
                  </option>
                ))}
              </select>
            </div>

            {/* Audio Controls if audio selected */}
            {audioConfig?.filename && (
              <div className="flex items-center gap-4 text-xs">
                {/* Trim button */}
                <button
                  onClick={() => setIsAudioTrimming(!isAudioTrimming)}
                  className={`text-[11px] px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors border ${
                    isAudioTrimming
                      ? 'bg-emerald-600 text-white border-emerald-500 font-medium shadow-sm'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-700 hover:text-white hover:bg-neutral-800'
                  }`}
                  title="Trim audio track start and end"
                >
                  <Scissors className="w-3 h-3 text-emerald-400" />
                  <span>Trim</span>
                </button>

                {/* Loop toggle */}
                <label className="flex items-center gap-1.5 cursor-pointer text-neutral-300 hover:text-white">
                  <input
                    type="checkbox"
                    checked={audioConfig.loop}
                    onChange={(e) => onUpdateAudioConfig({ loop: e.target.checked })}
                    className="rounded border-neutral-700 bg-neutral-800 text-emerald-600 focus:ring-emerald-500"
                  />
                  <Repeat className="w-3 h-3 text-emerald-400" />
                  <span>Loop track</span>
                </label>

                {/* Volume slider */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onUpdateAudioConfig({ muted: !audioConfig.muted })}
                    className="text-neutral-400 hover:text-white"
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
                    className="w-20 h-1 bg-neutral-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                  />
                  <span className="font-mono text-[10px] text-neutral-400 w-8">
                    {Math.round((audioConfig.muted ? 0 : audioConfig.volume) * 100)}%
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
