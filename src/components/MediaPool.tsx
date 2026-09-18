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
      className="w-80 md:w-96 bg-card border-r border-border flex flex-col h-full shrink-0 select-none"
    >
      {/* Header */}
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-sm tracking-wide text-foreground flex items-center gap-2">
            <span>Media Pool</span>
            <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full font-mono">
              {mediaList.length}
            </span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Drag to timeline or click +</p>
        </div>
        <button
          onClick={onLoadSamples}
          title="Load sample media"
          className="text-xs text-primary hover:text-primary-foreground hover:bg-primary border border-border px-2.5 py-1 rounded-lg flex items-center gap-1.5 transition-colors font-medium"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Samples</span>
        </button>
      </div>

      {/* Upload Drop Zone - Compact and Space-Efficient */}
      <div className="px-3 pt-2.5 pb-2">
        <div
          id="drop-zone-area"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-lg px-3 py-2 flex items-center justify-between cursor-pointer transition-all duration-150 ${
            isDragOver
              ? 'border-primary bg-accent/50 ring-1 ring-primary/40'
              : 'border-border hover:border-primary/60 bg-secondary/35 hover:bg-secondary/65'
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
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-accent text-primary flex items-center justify-center shrink-0">
              <UploadCloud className="w-3.5 h-3.5" />
            </div>
            <div className="text-left min-w-0">
              <p className="text-xs font-semibold text-foreground leading-tight truncate">
                {isUploading ? 'Uploading & inspecting...' : 'Drop files or browse'}
              </p>
              <p className="text-[10px] text-muted-foreground leading-tight truncate">
                JPG, PNG, MP4, MP3, WAV
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded shrink-0 ml-2 transition-colors">
            Browse
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-3 pb-2 flex gap-1 border-b border-border">
        {(['all', 'image', 'video', 'audio'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`flex-1 py-1 text-xs rounded font-medium capitalize transition-colors ${
              filter === t
                ? 'bg-secondary text-foreground shadow-xs font-semibold'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'
            }`}
          >
            {t === 'all' ? 'All' : `${t}s`}
          </button>
        ))}
      </div>

      {/* Media Items List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filteredMedia.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-4 border border-dashed border-border rounded-lg">
            <Info className="w-6 h-6 text-muted-foreground mb-2" />
            <p className="text-xs text-muted-foreground">No media in this category.</p>
            <button
              onClick={onLoadSamples}
              className="mt-3 text-xs text-primary underline hover:opacity-80 font-medium"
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
                className="group relative bg-card hover:bg-secondary/20 border border-border hover:border-primary/40 rounded-lg p-2 flex items-center gap-3 transition-all cursor-grab active:cursor-grabbing shadow-xs"
              >
                {/* Thumbnail / Icon (keep dark video frame contrast inside thumbnail) */}
                <div className="w-14 h-11 rounded-md bg-neutral-900 shrink-0 flex items-center justify-center overflow-hidden border border-border">
                  {item.type === 'image' ? (
                    <img
                      src={item.url}
                      alt={item.originalName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : item.type === 'video' ? (
                    <div className="relative w-full h-full bg-neutral-950 flex items-center justify-center text-primary">
                      <Film className="w-5 h-5" />
                    </div>
                  ) : (
                    <div className="w-full h-full bg-neutral-900 flex items-center justify-center text-muted-foreground">
                      <Music className="w-5 h-5" />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-medium text-foreground truncate group-hover:text-primary transition-colors"
                    title={item.originalName}
                  >
                    {item.originalName}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    {/* Badge variants: image=accent, video=default(primary), audio=muted */}
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase tracking-wider ${
                        item.type === 'image'
                          ? 'bg-accent text-accent-foreground'
                          : item.type === 'video'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {item.type}
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">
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
                      className={`p-1.5 rounded-md text-xs flex items-center gap-1 transition-colors ${
                        isAudioActive
                          ? 'bg-accent text-accent-foreground border border-primary/30 font-medium'
                          : 'bg-secondary hover:bg-primary hover:text-primary-foreground text-secondary-foreground'
                      }`}
                    >
                      {isAudioActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
                      <span className="text-[10px]">{isAudioActive ? 'Active' : 'Use'}</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onAddToTimeline(item)}
                      title="Add to timeline sequence"
                      className="p-1.5 rounded-md bg-primary hover:bg-primary/90 text-primary-foreground transition-colors shadow-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => onDeleteMedia(item.id)}
                    title="Remove from pool"
                    className="p-1.5 rounded-md hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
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
