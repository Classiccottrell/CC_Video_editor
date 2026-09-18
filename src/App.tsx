import React, { useState, useMemo, useEffect } from 'react';
import {
  Film,
  Sparkles,
  Download,
  Terminal,
  RotateCcw,
  CheckCircle2,
  Moon,
  Sun,
} from 'lucide-react';
import { MediaItem, TimelineClip, AudioTrackConfig, TextOverlay } from './types';
import { INITIAL_SAMPLE_MEDIA } from './sampleData';
import { MediaPool } from './components/MediaPool';
import { Player } from './components/Player';
import { Timeline } from './components/Timeline';
import { ExportModal } from './components/ExportModal';
import { CodeViewerModal } from './components/CodeViewerModal';
import { TextOverlayModal } from './components/TextOverlayModal';

export default function App() {
  // Theme state: default to original refined light editorial theme ("bring it back")
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme_v2');
      if (saved) return saved === 'dark';
    }
    return false; // Default to light mode
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme_v2', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme_v2', 'light');
    }
  }, [isDarkMode]);

  // Media Pool State
  const [mediaList, setMediaList] = useState<MediaItem[]>(() => INITIAL_SAMPLE_MEDIA);
  const [isUploading, setIsUploading] = useState(false);

  // Timeline State (pre-populated with starter clips including video and image)
  const [timelineClips, setTimelineClips] = useState<TimelineClip[]>([
    {
      timelineId: 'tl_init_1',
      mediaId: 'sample_img_1',
      filename: 'cosmic_night.jpg',
      originalName: 'Cosmic Night Sky.jpg',
      type: 'image',
      duration: 5,
      url: '/samples/cosmic_night.jpg',
      fit: 'contain',
    },
    {
      timelineId: 'tl_init_2',
      mediaId: 'sample_vid_1',
      filename: 'countdown_test.mp4',
      originalName: 'Motion Graphic Pattern.mp4',
      type: 'video',
      duration: 5,
      sourceDuration: 5,
      trimStart: 0,
      trimEnd: 5,
      url: '/samples/countdown_test.mp4',
      fit: 'contain',
    },
    {
      timelineId: 'tl_init_3',
      mediaId: 'sample_img_3',
      filename: 'emerald_horizon.jpg',
      originalName: 'Emerald Horizon.jpg',
      type: 'image',
      duration: 5,
      url: '/samples/emerald_horizon.jpg',
      fit: 'contain',
    },
  ]);

  // Text Overlays State (pre-configured with starter intro title)
  const [textOverlays, setTextOverlays] = useState<TextOverlay[]>([
    {
      id: 'txt_starter_1',
      text: 'Summer Vibes 2026',
      fontFamily: 'sans-serif',
      fontSize: 52,
      color: '#ffffff',
      backgroundColor: 'rgba(0,0,0,0.65)',
      position: 'top',
      xPercent: 50,
      yPercent: 12,
      startTime: 0,
      duration: 4.5,
    },
  ]);

  const [isTextModalOpen, setIsTextModalOpen] = useState(false);
  const [editingOverlay, setEditingOverlay] = useState<TextOverlay | null>(null);

  // Audio Track State
  const [audioConfig, setAudioConfig] = useState<AudioTrackConfig | null>({
    mediaId: 'sample_aud_1',
    filename: 'ambient_chill.mp3',
    volume: 0.8,
    loop: true,
    muted: false,
  });

  // Player Settings
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');

  // Modals
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);

  // Active audio media item
  const activeAudioMedia = useMemo(() => {
    if (!audioConfig?.mediaId) return null;
    return mediaList.find((m) => m.id === audioConfig.mediaId) || null;
  }, [audioConfig, mediaList]);

  // Computed total timeline duration: totality of the longest clip (audio or video)
  const totalDuration = useMemo(() => {
    const visualDuration = timelineClips.reduce((sum, clip) => sum + (Number(clip.duration) || 5), 0);
    const rawAudioDuration = activeAudioMedia?.duration ? Number(activeAudioMedia.duration) : 0;
    const audioTrimStart = audioConfig?.trimStart || 0;
    const audioTrimEnd =
      audioConfig?.trimEnd && audioConfig.trimEnd > audioTrimStart
        ? audioConfig.trimEnd
        : rawAudioDuration;
    const audioDuration = Math.max(0, audioTrimEnd - audioTrimStart);
    return Math.max(visualDuration, audioDuration, 0.1);
  }, [timelineClips, activeAudioMedia, audioConfig]);

  // Upload handler for user files
  const handleUpload = async (files: FileList | File[]) => {
    setIsUploading(true);
    const newItems: MediaItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const isImg = ['jpg', 'jpeg', 'png', 'webp'].includes(ext);
      const isAud = ['mp3', 'wav', 'm4a', 'ogg', 'aac'].includes(ext);
      const mediaType = isImg ? 'image' : isAud ? 'audio' : 'video';

      const localBlobUrl = URL.createObjectURL(file);
      const tempId = `media_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      let item: MediaItem = {
        id: tempId,
        filename: file.name,
        originalName: file.name,
        type: mediaType,
        duration: isImg ? 5 : 0,
        url: localBlobUrl,
        size: file.size,
      };

      // Try uploading to backend server
      try {
        const formData = new FormData();
        formData.append('file', file);

        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (res.ok) {
          const data = await res.json();
          item = {
            ...item,
            filename: data.filename,
            duration: data.duration || item.duration,
            width: data.width,
            height: data.height,
            url: data.url,
          };
        }
      } catch (err) {
        console.warn('Backend upload skipped, using local URL preview:', err);
      }

      newItems.push(item);
    }

    setMediaList((prev) => [...newItems, ...prev]);
    setIsUploading(false);
  };

  // Add media to visual timeline
  const handleAddToTimeline = (mediaItem: MediaItem) => {
    if (mediaItem.type === 'audio') {
      handleSelectAudio(mediaItem.id);
      return;
    }

    const clipDuration = mediaItem.duration > 0 ? mediaItem.duration : 5;
    const newClip: TimelineClip = {
      timelineId: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      mediaId: mediaItem.id,
      filename: mediaItem.filename,
      originalName: mediaItem.originalName,
      type: mediaItem.type,
      duration: clipDuration,
      sourceDuration: mediaItem.type === 'video' ? clipDuration : undefined,
      trimStart: 0,
      trimEnd: mediaItem.type === 'video' ? clipDuration : undefined,
      url: mediaItem.url,
      fit: 'contain',
    };

    setTimelineClips((prev) => [...prev, newClip]);
  };

  // Reorder clips in timeline
  const handleReorderClips = (startIndex: number, endIndex: number) => {
    setTimelineClips((prev) => {
      const result = [...prev];
      const [removed] = result.splice(startIndex, 1);
      result.splice(endIndex, 0, removed);
      return result;
    });
  };

  // Update image duration
  const handleUpdateClipDuration = (timelineId: string, duration: number) => {
    setTimelineClips((prev) =>
      prev.map((c) => (c.timelineId === timelineId ? { ...c, duration: Math.max(0.5, duration) } : c))
    );
  };

  // Video trimming handler
  const handleUpdateClipTrim = (timelineId: string, trimStart: number, trimEnd: number) => {
    setTimelineClips((prev) =>
      prev.map((c) => {
        if (c.timelineId === timelineId) {
          const segDuration = Math.max(0.2, trimEnd - trimStart);
          // If looped, keep the existing extended duration if greater than segment duration
          const newDuration = c.loop && c.duration >= segDuration ? c.duration : segDuration;
          return {
            ...c,
            trimStart,
            trimEnd,
            duration: parseFloat(newDuration.toFixed(2)),
          };
        }
        return c;
      })
    );
  };

  // Video looping handler
  const handleUpdateClipLoop = (timelineId: string, loop: boolean, targetDuration?: number) => {
    setTimelineClips((prev) =>
      prev.map((c) => {
        if (c.timelineId === timelineId) {
          const segDur = (c.trimEnd !== undefined && c.trimStart !== undefined)
            ? Math.max(0.2, c.trimEnd - c.trimStart)
            : (c.sourceDuration || c.duration || 5);
          const newDur = targetDuration && targetDuration > 0
            ? targetDuration
            : (loop ? parseFloat((segDur * 2).toFixed(1)) : segDur);
          return {
            ...c,
            loop,
            duration: parseFloat(newDur.toFixed(2)),
          };
        }
        return c;
      })
    );
  };

  // Update clip fit (contain / cover)
  const handleUpdateClipFit = (timelineId: string, fit: 'cover' | 'contain') => {
    setTimelineClips((prev) =>
      prev.map((c) => (c.timelineId === timelineId ? { ...c, fit } : c))
    );
  };

  // Remove clip from timeline
  const handleRemoveClip = (timelineId: string) => {
    setTimelineClips((prev) => prev.filter((c) => c.timelineId !== timelineId));
  };

  // Duplicate clip
  const handleDuplicateClip = (timelineId: string) => {
    const target = timelineClips.find((c) => c.timelineId === timelineId);
    if (!target) return;
    const clone: TimelineClip = {
      ...target,
      timelineId: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    };
    const idx = timelineClips.findIndex((c) => c.timelineId === timelineId);
    setTimelineClips((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  // Text Overlay Handlers
  const handleAddTextOverlay = () => {
    setEditingOverlay(null);
    setIsTextModalOpen(true);
  };

  const handleEditTextOverlay = (overlay: TextOverlay) => {
    setEditingOverlay(overlay);
    setIsTextModalOpen(true);
  };

  const handleSaveTextOverlay = (saved: TextOverlay) => {
    setTextOverlays((prev) => {
      const idx = prev.findIndex((o) => o.id === saved.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [...prev, saved];
    });
  };

  const handleRemoveTextOverlay = (id: string) => {
    setTextOverlays((prev) => prev.filter((o) => o.id !== id));
  };

  // Audio track selector
  const handleSelectAudio = (mediaId: string) => {
    if (!mediaId) {
      setAudioConfig(null);
      return;
    }
    const item = mediaList.find((m) => m.id === mediaId);
    if (!item) return;

    setAudioConfig({
      mediaId: item.id,
      filename: item.filename,
      volume: 0.8,
      loop: true,
      muted: false,
      trimStart: 0,
      trimEnd: item.duration || 30,
      sourceDuration: item.duration || 30,
    });
  };

  // Update audio config
  const handleUpdateAudioConfig = (patch: Partial<AudioTrackConfig>) => {
    setAudioConfig((prev) => (prev ? { ...prev, ...patch } : null));
  };

  // Delete from Media Pool
  const handleDeleteMedia = (mediaId: string) => {
    setMediaList((prev) => prev.filter((m) => m.id !== mediaId));
    if (audioConfig?.mediaId === mediaId) {
      setAudioConfig(null);
    }
  };

  // Reload initial samples
  const handleLoadSamples = () => {
    setMediaList((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const additions = INITIAL_SAMPLE_MEDIA.filter((m) => !existingIds.has(m.id));
      return [...prev, ...additions];
    });
  };

  const handleClearTimeline = () => {
    setTimelineClips([]);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-background text-foreground overflow-hidden font-sans select-none">
      {/* Top Navbar */}
      <header className="h-14 bg-card border-b border-border px-4 flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-sm">
            <Film className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-serif font-semibold tracking-tight text-foreground flex items-center gap-2.5">
              <span>Video Editor</span>
              <span className="text-[10px] bg-muted text-muted-foreground border border-border px-2.5 py-0.5 rounded-full font-sans font-medium">
                Engine: FFmpeg / MoviePy
              </span>
            </h1>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            id="theme-toggle-btn"
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="text-xs bg-secondary hover:bg-muted text-secondary-foreground p-2 sm:px-3 sm:py-1.5 rounded-lg border border-border flex items-center gap-1.5 transition-colors"
            title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle theme"
          >
            {isDarkMode ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-slate-700" />
                <span className="hidden sm:inline">Dark Mode</span>
              </>
            )}
          </button>

          <button
            onClick={() => setIsCodeModalOpen(true)}
            className="text-xs bg-secondary hover:bg-muted text-secondary-foreground px-3 py-1.5 rounded-lg border border-border flex items-center gap-1.5 transition-colors"
          >
            <Terminal className="w-3.5 h-3.5 text-primary" />
            <span>Python Backend & Code</span>
          </button>

          <button
            id="btn-export-header"
            onClick={() => setIsExportModalOpen(true)}
            className="text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-1.5 rounded-lg shadow-sm flex items-center gap-2 transition-all active:scale-95"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Export Video</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Area (Media Pool on Left, Preview Player on Right) */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        <MediaPool
          mediaList={mediaList}
          onUpload={handleUpload}
          onAddToTimeline={handleAddToTimeline}
          onSelectAudioTrack={handleAddToTimeline}
          onDeleteMedia={handleDeleteMedia}
          onLoadSamples={handleLoadSamples}
          selectedAudioId={audioConfig?.mediaId}
          isUploading={isUploading}
        />

        <main className="flex-1 flex flex-col min-w-0 bg-background">
          <Player
            clips={timelineClips}
            audioConfig={audioConfig}
            audioMediaItem={activeAudioMedia}
            textOverlays={textOverlays}
            aspectRatio={aspectRatio}
            onAspectRatioChange={setAspectRatio}
            totalDuration={totalDuration}
          />
        </main>
      </div>

      {/* Bottom Timeline */}
      <Timeline
        clips={timelineClips}
        audioConfig={audioConfig}
        mediaPool={mediaList}
        textOverlays={textOverlays}
        onReorderClips={handleReorderClips}
        onUpdateClipDuration={handleUpdateClipDuration}
        onUpdateClipFit={handleUpdateClipFit}
        onUpdateClipTrim={handleUpdateClipTrim}
        onUpdateClipLoop={handleUpdateClipLoop}
        onRemoveClip={handleRemoveClip}
        onDuplicateClip={handleDuplicateClip}
        onSelectAudio={handleSelectAudio}
        onUpdateAudioConfig={handleUpdateAudioConfig}
        onDropMediaFromPool={handleAddToTimeline}
        onClearTimeline={handleClearTimeline}
        onAddTextOverlay={handleAddTextOverlay}
        onEditTextOverlay={handleEditTextOverlay}
        onRemoveTextOverlay={handleRemoveTextOverlay}
      />

      {/* Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        clips={timelineClips}
        audioConfig={audioConfig}
        textOverlays={textOverlays}
        aspectRatio={aspectRatio}
      />

      {/* Text Overlay Editor Modal */}
      <TextOverlayModal
        isOpen={isTextModalOpen}
        onClose={() => setIsTextModalOpen(false)}
        overlay={editingOverlay}
        totalDuration={totalDuration}
        onSave={handleSaveTextOverlay}
        onDelete={handleRemoveTextOverlay}
      />

      {/* Code & Local Python Instructions Modal */}
      <CodeViewerModal
        isOpen={isCodeModalOpen}
        onClose={() => setIsCodeModalOpen(false)}
      />
    </div>
  );
}
