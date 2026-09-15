import React from 'react';
import {
  Film,
  Image as ImageIcon,
  Music,
  Trash2,
  Copy,
  ChevronLeft,
  ChevronRight,
  Clock,
  Volume2,
  VolumeX,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { TimelineClip, AudioTrackConfig, MediaItem } from '../types';

interface TimelineProps {
  clips: TimelineClip[];
  audioConfig: AudioTrackConfig | null;
  mediaPool: MediaItem[];
  onReorderClips: (startIndex: number, endIndex: number) => void;
  onUpdateClipDuration: (timelineId: string, duration: number) => void;
  onUpdateClipFit: (timelineId: string, fit: 'cover' | 'contain') => void;
  onRemoveClip: (timelineId: string) => void;
  onDuplicateClip: (timelineId: string) => void;
  onSelectAudio: (mediaId: string) => void;
  onUpdateAudioConfig: (config: Partial<AudioTrackConfig>) => void;
  onDropMediaFromPool: (item: MediaItem) => void;
  onClearTimeline: () => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  clips,
  audioConfig,
  mediaPool,
  onReorderClips,
  onUpdateClipDuration,
  onUpdateClipFit,
  onRemoveClip,
  onDuplicateClip,
  onSelectAudio,
  onUpdateAudioConfig,
  onDropMediaFromPool,
  onClearTimeline,
}) => {
  const [draggedIndex, setDraggedIndex] = React.useState<number | null>(null);
  const [isDropTargetActive, setIsDropTargetActive] = React.useState(false);

  const totalDuration = clips.reduce((sum, c) => sum + (Number(c.duration) || 5), 0);
  const audioTracks = mediaPool.filter((m) => m.type === 'audio');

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
        // Find nearest position or append to end
        onReorderClips(fromIndex, clips.length - 1);
      }
    }
    setDraggedIndex(null);
  };

  const handleDropOnClip = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropTargetActive(false);

    // If dropped from Media Pool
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

    // Reordering within visual track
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
      className="h-72 bg-neutral-900 border-t border-neutral-800 flex flex-col shrink-0 select-none"
    >
      {/* Timeline Controls Header */}
      <div className="h-11 px-4 border-b border-neutral-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-neutral-200 uppercase tracking-wider flex items-center gap-2">
            <span>Timeline</span>
            <span className="text-[11px] bg-neutral-800 text-indigo-400 font-mono px-2 py-0.5 rounded">
              {totalDuration.toFixed(1)}s total
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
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
        {/* Visual Track (Images & Videos) */}
        <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
              <Film className="w-3.5 h-3.5 text-indigo-400" />
              <span>Visual Track ({clips.length} items)</span>
            </div>
            <span className="text-[11px] text-neutral-500">Drag cards horizontally to reorder</span>
          </div>

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDropOnLane}
            className={`flex items-center gap-2 min-h-[90px] overflow-x-auto pb-2 pt-1 px-1 rounded-lg transition-colors ${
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

                return (
                  <div
                    key={clip.timelineId}
                    draggable
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropOnClip(e, index)}
                    className={`group relative flex flex-col w-48 h-24 bg-neutral-800/90 border rounded-lg overflow-hidden shrink-0 shadow-sm transition-all cursor-grab active:cursor-grabbing ${
                      isDraggingThis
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

                      {/* Quick Shift buttons */}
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
                      <div className="w-12 h-12 rounded bg-black shrink-0 overflow-hidden border border-neutral-700">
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

                      {/* Duration & Fit settings */}
                      <div className="flex-1 flex flex-col justify-center gap-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                          {isImage ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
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
                            <span className="text-xs font-mono text-purple-300">
                              {clip.duration.toFixed(1)}s
                            </span>
                          )}
                        </div>

                        {/* Fit option */}
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() =>
                              onUpdateClipFit(
                                clip.timelineId,
                                clip.fit === 'cover' ? 'contain' : 'cover'
                              )
                            }
                            className="text-[10px] bg-neutral-900 border border-neutral-700 px-1.5 py-0.5 rounded text-neutral-300 hover:text-white capitalize"
                          >
                            {clip.fit || 'contain'}
                          </button>
                          <button
                            onClick={() => onDuplicateClip(clip.timelineId)}
                            title="Duplicate clip"
                            className="text-[10px] text-neutral-400 hover:text-neutral-200 p-0.5"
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

        {/* Audio Track Lane */}
        <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
              <Music className="w-3.5 h-3.5 text-emerald-400" />
              <span>Audio Track (Background Music)</span>
            </div>
            {audioConfig?.filename && (
              <button
                onClick={() => onSelectAudio('')}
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
                onChange={(e) => onSelectAudio(e.target.value)}
                className="flex-1 bg-neutral-950 border border-neutral-700 text-xs text-neutral-200 rounded-lg px-3 py-1.5 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">(No Background Audio - Silent / Keep Original)</option>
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
