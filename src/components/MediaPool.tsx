import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Film,
  Image as ImageIcon,
  Music,
  Plus,
  Trash2,
  Sparkles,
  Info,
  CheckCircle2,
} from 'lucide-react';
import { MediaItem, MediaType } from '../types';

interface MediaPoolProps {
  mediaList: MediaItem[];
  onUpload: (files: FileList | File[]) => Promise<void>;
  onAddToTimeline: (item: MediaItem) => void;
  onSelectAudioTrack: (item: MediaItem) => void;
  onDeleteMedia: (id: string) => void;
  onLoadSamples: () => void;
  selectedAudioId?: string;
  isUploading: boolean;
}

export const MediaPool: React.FC<MediaPoolProps> = ({
  mediaList,
  onUpload,
  onAddToTimeline,
  onSelectAudioTrack,
  onDeleteMedia,
  onLoadSamples,
  selectedAudioId,
  isUploading,
}) => {
  const [filter, setFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredMedia = mediaList.filter((m) => {
    if (filter === 'all') return true;
    return m.type === filter;
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUpload(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleItemDragStart = (e: React.DragEvent, item: MediaItem) => {
    e.dataTransfer.setData('application/json', JSON.stringify(item));
    e.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <aside
      id="media-pool-sidebar"
      className="w-80 md:w-96 bg-neutral-900/90 border-r border-neutral-800 flex flex-col h-full shrink-0 select-none"
    >
      {/* Header */}
      <div className="p-4 border-b border-neutral-800 flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-sm tracking-wide text-neutral-100 flex items-center gap-2">
            <span>Media Pool</span>
            <span className="text-xs bg-neutral-800 text-neutral-400 px-2 py-0.5 rounded-full">
              {mediaList.length}
            </span>
          </h2>
          <p className="text-xs text-neutral-400 mt-0.5">Drag to timeline or click +</p>
        </div>
        <button
          onClick={onLoadSamples}
          title="Load sample media"
          className="text-xs text-indigo-400 hover:text-indigo-300 hover:bg-indigo-950/40 border border-indigo-900/50 px-2.5 py-1 rounded flex items-center gap-1.5 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Samples</span>
        </button>
      </div>

      {/* Upload Drop Zone */}
      <div className="p-3">
        <div
          id="drop-zone-area"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all duration-200 ${
            isDragOver
              ? 'border-indigo-500 bg-indigo-500/10'
              : 'border-neutral-700/80 hover:border-neutral-600 bg-neutral-950/50 hover:bg-neutral-950/80'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/mp3,audio/wav,audio/m4a,audio/ogg"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) onUpload(e.target.files);
            }}
          />
          <div className="w-9 h-9 mx-auto rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center mb-2">
            <UploadCloud className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-neutral-200">
            {isUploading ? 'Uploading & inspecting media...' : 'Drop files or browse'}
          </p>
          <p className="text-[11px] text-neutral-500 mt-1">
            JPG, PNG, MP4, MP3, WAV
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-3 pb-2 flex gap-1 border-b border-neutral-800">
        {(['all', 'image', 'video', 'audio'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`flex-1 py-1 text-xs rounded font-medium capitalize transition-colors ${
              filter === t
                ? 'bg-neutral-800 text-neutral-100 shadow-sm'
                : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/40'
            }`}
          >
            {t === 'all' ? 'All' : `${t}s`}
          </button>
        ))}
      </div>

      {/* Media Items List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredMedia.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-4 border border-dashed border-neutral-800 rounded-lg">
            <Info className="w-6 h-6 text-neutral-600 mb-2" />
            <p className="text-xs text-neutral-400">No media in this category.</p>
            <button
              onClick={onLoadSamples}
              className="mt-3 text-xs text-indigo-400 underline hover:text-indigo-300"
            >
              Load ready-to-edit samples
            </button>
          </div>
        ) : (
          filteredMedia.map((item) => {
            const isAudioActive = item.id === selectedAudioId;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => handleItemDragStart(e, item)}
                className="group relative bg-neutral-800/50 hover:bg-neutral-800/90 border border-neutral-800 hover:border-neutral-700 rounded-lg p-2 flex items-center gap-3 transition-all cursor-grab active:cursor-grabbing"
              >
                {/* Thumbnail / Icon */}
                <div className="w-14 h-11 rounded bg-black/60 shrink-0 flex items-center justify-center overflow-hidden border border-neutral-700/50">
                  {item.type === 'image' ? (
                    <img
                      src={item.url}
                      alt={item.originalName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : item.type === 'video' ? (
                    <div className="relative w-full h-full bg-neutral-950 flex items-center justify-center text-purple-400">
                      <Film className="w-5 h-5" />
                    </div>
                  ) : (
                    <div className="w-full h-full bg-neutral-950 flex items-center justify-center text-emerald-400">
                      <Music className="w-5 h-5" />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-medium text-neutral-200 truncate group-hover:text-white"
                    title={item.originalName}
                  >
                    {item.originalName}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase ${
                        item.type === 'image'
                          ? 'bg-blue-500/20 text-blue-300'
                          : item.type === 'video'
                          ? 'bg-purple-500/20 text-purple-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {item.type}
                    </span>
                    <span className="text-[11px] text-neutral-400 font-mono">
                      {item.duration > 0 ? `${item.duration.toFixed(1)}s` : '5.0s'}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1">
                  {item.type === 'audio' ? (
                    <button
                      onClick={() => onSelectAudioTrack(item)}
                      title={isAudioActive ? 'Active audio track' : 'Set as background music'}
                      className={`p-1.5 rounded text-xs flex items-center gap-1 transition-colors ${
                        isAudioActive
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-neutral-700/60 hover:bg-emerald-600 hover:text-white text-neutral-300'
                      }`}
                    >
                      {isAudioActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                      <span className="text-[10px]">{isAudioActive ? 'Active' : 'Use'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onAddToTimeline(item)}
                      title="Add to timeline sequence"
                      className="p-1.5 rounded bg-neutral-700/60 hover:bg-indigo-600 hover:text-white text-neutral-300 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => onDeleteMedia(item.id)}
                    title="Remove from pool"
                    className="p-1.5 rounded hover:bg-red-500/20 text-neutral-500 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
