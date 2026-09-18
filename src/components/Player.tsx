import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Monitor,
  Smartphone,
  Square,
} from 'lucide-react';
import { TimelineClip, AudioTrackConfig, MediaItem, TextOverlay } from '../types';

interface PlayerProps {
  clips: TimelineClip[];
  audioConfig: AudioTrackConfig | null;
  audioMediaItem: MediaItem | null;
  textOverlays?: TextOverlay[];
  aspectRatio: '16:9' | '9:16' | '1:1';
  onAspectRatioChange: (ratio: '16:9' | '9:16' | '1:1') => void;
  totalDuration: number;
}

export const Player: React.FC<PlayerProps> = ({
  clips,
  audioConfig,
  audioMediaItem,
  textOverlays = [],
  aspectRatio,
  onAspectRatioChange,
  totalDuration,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const videoElementsMap = useRef<Map<string, HTMLVideoElement>>(new Map());
  const imagesMap = useRef<Map<string, HTMLImageElement>>(new Map());

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [volume, setVolume] = useState(0.8);

  const animationFrameId = useRef<number | null>(null);
  const lastTimestamp = useRef<number | null>(null);

  // Initialize audio element
  useEffect(() => {
    if (!audioElementRef.current) {
      audioElementRef.current = new Audio();
    }
    const audio = audioElementRef.current;

    if (audioMediaItem?.url) {
      audio.src = audioMediaItem.url;
      audio.loop = false; // Managed manually for precise trim start/end and looping
      audio.volume = isAudioMuted ? 0 : volume * (audioConfig?.volume ?? 1);
    } else {
      audio.removeAttribute('src');
      audio.pause();
    }

    return () => {
      audio.pause();
    };
  }, [audioMediaItem, audioConfig, isAudioMuted, volume]);

  // Preload images and prepare video elements
  useEffect(() => {
    clips.forEach((clip) => {
      if (clip.type === 'image' && !imagesMap.current.has(clip.url)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = clip.url;
        imagesMap.current.set(clip.url, img);
      } else if (clip.type === 'video' && !videoElementsMap.current.has(clip.url)) {
        const vid = document.createElement('video');
        vid.crossOrigin = 'anonymous';
        vid.src = clip.url;
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        videoElementsMap.current.set(clip.url, vid);
      }
    });
  }, [clips]);

  // Calculate resolution based on aspect ratio
  const getCanvasDimensions = useCallback(() => {
    switch (aspectRatio) {
      case '9:16':
        return { width: 720, height: 1280 };
      case '1:1':
        return { width: 1080, height: 1080 };
      case '16:9':
      default:
        return { width: 1280, height: 720 };
    }
  }, [aspectRatio]);

  // Render a frame at a specific timestamp
  const renderFrame = useCallback(
    (time: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height } = getCanvasDimensions();
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      // Background clear
      ctx.fillStyle = '#050608';
      ctx.fillRect(0, 0, width, height);

      if (clips.length === 0) {
        ctx.fillStyle = '#77726a';
        ctx.font = '500 22px "Red Hat Display", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Timeline is empty', width / 2, height / 2 - 16);
        ctx.font = '400 15px "Red Hat Display", sans-serif';
        ctx.fillStyle = '#524e47';
        ctx.fillText('Add clips from the Media Pool to preview', width / 2, height / 2 + 18);
        return;
      }

      // Find active clip at `time`
      let accumulatedTime = 0;
      let activeClip: TimelineClip | null = null;
      let clipLocalTime = 0;

      for (const clip of clips) {
        const clipDuration = Number(clip.duration) || 5;
        if (time >= accumulatedTime && time < accumulatedTime + clipDuration) {
          activeClip = clip;
          clipLocalTime = time - accumulatedTime;
          break;
        }
        accumulatedTime += clipDuration;
      }

      // If exact end reached, show last clip
      if (!activeClip && clips.length > 0) {
        activeClip = clips[clips.length - 1];
        clipLocalTime = activeClip.duration;
      }

      if (!activeClip) return;

      if (activeClip.type === 'image') {
        const img = imagesMap.current.get(activeClip.url);
        if (img && img.complete && img.naturalWidth > 0) {
          drawScaledMedia(ctx, img, width, height, activeClip.fit || 'contain');
        } else {
          // Loading fallback
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(0, 0, width, height);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '16px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`Loading image: ${activeClip.originalName}...`, width / 2, height / 2);
        }
      } else if (activeClip.type === 'video') {
        const vid = videoElementsMap.current.get(activeClip.url);
        if (vid) {
          // Respect trimStart and video looping when seeking
          const trimStart = Number(activeClip.trimStart) || 0;
          const segDuration = Math.max(
            0.2,
            typeof activeClip.trimEnd === 'number' && activeClip.trimEnd > trimStart
              ? activeClip.trimEnd - trimStart
              : (activeClip.sourceDuration || activeClip.duration || 5)
          );

          const localCycleTime = activeClip.loop
            ? clipLocalTime % segDuration
            : Math.min(clipLocalTime, segDuration);

          const targetVidTime = trimStart + localCycleTime;

          if (Math.abs(vid.currentTime - targetVidTime) > 0.3) {
            vid.currentTime = targetVidTime;
          }
          if (isPlaying && vid.paused) {
            vid.play().catch(() => {});
          } else if (!isPlaying && !vid.paused) {
            vid.pause();
          }

          if (vid.readyState >= 2) {
            drawScaledMedia(ctx, vid, width, height, activeClip.fit || 'contain');
          } else {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(0, 0, width, height);
            ctx.fillStyle = '#64748b';
            ctx.font = '16px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`Video: ${activeClip.originalName}`, width / 2, height / 2);
          }
        }
      }

      // Draw all active Text Overlays at current timestamp
      if (textOverlays && textOverlays.length > 0) {
        for (const overlay of textOverlays) {
          const startT = Math.max(0, overlay.startTime || 0);
          const endT = startT + Math.max(0.1, overlay.duration || 3);
          if (time >= startT && time <= endT) {
            drawTextOverlay(ctx, overlay, width, height);
          }
        }
      }
    },
    [clips, textOverlays, getCanvasDimensions, isPlaying]
  );

  // Helper to draw text overlay with accurate styling
  const drawTextOverlay = (
    ctx: CanvasRenderingContext2D,
    overlay: TextOverlay,
    canvasW: number,
    canvasH: number
  ) => {
    if (!overlay.text || !overlay.text.trim()) return;

    ctx.save();

    let fontFam = '"Plus Jakarta Sans", sans-serif';
    if (overlay.fontFamily === 'serif') fontFam = 'Georgia, "Playfair Display", serif';
    else if (overlay.fontFamily === 'monospace') fontFam = '"JetBrains Mono", Courier, monospace';
    else if (overlay.fontFamily === 'impact') fontFam = 'Impact, "Arial Black", sans-serif';
    else if (overlay.fontFamily === 'cursive') fontFam = '"Brush Script MT", cursive, sans-serif';

    const scale = canvasH / 1080;
    const fontSize = Math.max(16, Math.round((overlay.fontSize || 48) * scale));

    ctx.font = `bold ${fontSize}px ${fontFam}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let posX = canvasW / 2;
    let posY = canvasH / 2;

    if (overlay.position === 'top') {
      posY = canvasH * 0.12;
    } else if (overlay.position === 'bottom') {
      posY = canvasH * 0.88;
    } else if (
      overlay.position === 'custom' &&
      typeof overlay.xPercent === 'number' &&
      typeof overlay.yPercent === 'number'
    ) {
      posX = (canvasW * overlay.xPercent) / 100;
      posY = (canvasH * overlay.yPercent) / 100;
    }

    const textMetrics = ctx.measureText(overlay.text);
    const textW = textMetrics.width;
    const paddingX = 16 * scale;
    const paddingY = 8 * scale;

    // Background box
    if (overlay.backgroundColor && overlay.backgroundColor !== 'transparent') {
      ctx.fillStyle = overlay.backgroundColor.startsWith('#')
        ? `${overlay.backgroundColor}bb`
        : overlay.backgroundColor;
      const boxW = textW + paddingX * 2;
      const boxH = fontSize * 1.35 + paddingY * 2;
      const boxX = posX - boxW / 2;
      const boxY = posY - boxH / 2;

      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(boxX, boxY, boxW, boxH, 6 * scale);
      } else {
        ctx.rect(boxX, boxY, boxW, boxH);
      }
      ctx.fill();
    }

    // Drop shadow / border
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.lineWidth = Math.max(2, 4 * scale);
    ctx.strokeText(overlay.text, posX, posY);

    // Text fill
    ctx.fillStyle = overlay.color || '#ffffff';
    ctx.fillText(overlay.text, posX, posY);

    ctx.restore();
  };

  // Helper to draw media with contain / letterbox logic
  const drawScaledMedia = (
    ctx: CanvasRenderingContext2D,
    media: HTMLImageElement | HTMLVideoElement,
    canvasW: number,
    canvasH: number,
    fit: 'cover' | 'contain'
  ) => {
    const mw = media instanceof HTMLVideoElement ? media.videoWidth : media.naturalWidth;
    const mh = media instanceof HTMLVideoElement ? media.videoHeight : media.naturalHeight;
    if (!mw || !mh) return;

    const mediaAspect = mw / mh;
    const canvasAspect = canvasW / canvasH;

    let drawW: number;
    let drawH: number;
    let drawX: number;
    let drawY: number;

    if (fit === 'cover') {
      if (mediaAspect > canvasAspect) {
        drawH = canvasH;
        drawW = canvasH * mediaAspect;
      } else {
        drawW = canvasW;
        drawH = canvasW / mediaAspect;
      }
    } else {
      // Contain (preserve full content with black bars)
      if (mediaAspect > canvasAspect) {
        drawW = canvasW;
        drawH = canvasW / mediaAspect;
      } else {
        drawH = canvasH;
        drawW = canvasH * mediaAspect;
      }
    }

    drawX = (canvasW - drawW) / 2;
    drawY = (canvasH - drawH) / 2;

    ctx.drawImage(media, drawX, drawY, drawW, drawH);
  };

  // Helper to calculate target audio playback time with trimming and looping
  const getAudioTargetTime = useCallback(
    (timelineTime: number): number | null => {
      if (!audioConfig?.filename || !audioMediaItem) return null;
      const audioTrimStart = Math.max(0, audioConfig.trimStart || 0);
      const sourceDur = audioMediaItem.duration || audioConfig.sourceDuration || 60;
      const audioTrimEnd = (audioConfig.trimEnd !== undefined && audioConfig.trimEnd > audioTrimStart)
        ? audioConfig.trimEnd
        : sourceDur;
      const activeDur = Math.max(0.1, audioTrimEnd - audioTrimStart);

      if (audioConfig.loop) {
        return audioTrimStart + (timelineTime % activeDur);
      } else {
        if (timelineTime < activeDur) {
          return audioTrimStart + timelineTime;
        }
        return null;
      }
    },
    [audioConfig, audioMediaItem]
  );

  // Playback Loop
  const tick = useCallback(
    (timestamp: number) => {
      if (!lastTimestamp.current) {
        lastTimestamp.current = timestamp;
      }
      const delta = (timestamp - lastTimestamp.current) / 1000;
      lastTimestamp.current = timestamp;

      setCurrentTime((prev) => {
        const next = prev + delta;
        if (next >= totalDuration) {
          setIsPlaying(false);
          lastTimestamp.current = null;
          if (audioElementRef.current) audioElementRef.current.pause();
          return 0;
        }

        // Continuously synchronize audio
        if (audioElementRef.current && audioMediaItem) {
          const audio = audioElementRef.current;
          const target = getAudioTargetTime(next);
          if (target !== null) {
            if (Math.abs(audio.currentTime - target) > 0.35) {
              audio.currentTime = target;
            }
            if (audio.paused) {
              audio.play().catch(() => {});
            }
          } else {
            if (!audio.paused) {
              audio.pause();
            }
          }
        }

        return next;
      });

      animationFrameId.current = requestAnimationFrame(tick);
    },
    [totalDuration, audioMediaItem, getAudioTargetTime]
  );

  useEffect(() => {
    if (isPlaying && totalDuration > 0) {
      lastTimestamp.current = null;
      animationFrameId.current = requestAnimationFrame(tick);

      if (audioElementRef.current && audioMediaItem) {
        const audio = audioElementRef.current;
        const target = getAudioTargetTime(currentTime);
        if (target !== null) {
          audio.currentTime = target;
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      }
    } else {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
      lastTimestamp.current = null;
      if (audioElementRef.current) audioElementRef.current.pause();

      // Pause any running videos
      videoElementsMap.current.forEach((v) => v.pause());
    }

    return () => {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, [isPlaying, tick, totalDuration, audioMediaItem, getAudioTargetTime, currentTime]);

  // Re-render frame whenever currentTime, clips, or resolution change
  useEffect(() => {
    renderFrame(currentTime);
  }, [currentTime, renderFrame]);

  const handlePlayPause = () => {
    if (totalDuration <= 0) return;
    setIsPlaying((prev) => !prev);
  };

  const handleSeek = (time: number) => {
    const clamped = Math.max(0, Math.min(totalDuration, time));
    setCurrentTime(clamped);
    if (audioElementRef.current && audioMediaItem) {
      const target = getAudioTargetTime(clamped);
      if (target !== null) {
        audioElementRef.current.currentTime = target;
      }
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (audioElementRef.current) {
      const audioTrimStart = Math.max(0, audioConfig?.trimStart || 0);
      audioElementRef.current.currentTime = audioTrimStart;
      audioElementRef.current.pause();
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Keyboard shortcut listener (Space to play/pause)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(currentTime - 1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek(currentTime + 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  return (
    <div className="flex-1 flex flex-col bg-background items-center justify-center p-4 min-h-0 overflow-hidden">
      {/* Top Bar with Aspect Ratio Switcher */}
      <div className="w-full max-w-4xl flex items-center justify-between mb-3 px-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Preview Monitor
          </span>
          <span className="text-[11px] bg-muted text-muted-foreground px-2 py-0.5 rounded font-mono">
            {clips.length} clip{clips.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Aspect Ratio Buttons */}
        <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg shadow-xs">
          <button
            onClick={() => onAspectRatioChange('16:9')}
            title="16:9 Widescreen (YouTube, Desktop)"
            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1.5 transition-colors ${
              aspectRatio === '16:9'
                ? 'bg-secondary text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>16:9</span>
          </button>
          <button
            onClick={() => onAspectRatioChange('9:16')}
            title="9:16 Vertical (TikTok, Reels, Shorts)"
            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1.5 transition-colors ${
              aspectRatio === '9:16'
                ? 'bg-secondary text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>9:16</span>
          </button>
          <button
            onClick={() => onAspectRatioChange('1:1')}
            title="1:1 Square (Instagram)"
            className={`px-2.5 py-1 rounded text-xs flex items-center gap-1.5 transition-colors ${
              aspectRatio === '1:1'
                ? 'bg-secondary text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground hover:bg-secondary/40'
            }`}
          >
            <Square className="w-3.5 h-3.5" />
            <span>1:1</span>
          </button>
        </div>
      </div>

      {/* Video Canvas Container - framed in bg-card border border-border rounded-xl while keeping canvas near-black */}
      <div
        ref={containerRef}
        className={`relative bg-card rounded-xl border border-border p-1.5 shadow-md flex items-center justify-center transition-all ${
          aspectRatio === '9:16'
            ? 'h-[440px] max-h-[50vh] aspect-[9/16]'
            : aspectRatio === '1:1'
            ? 'h-[440px] max-h-[50vh] aspect-square'
            : 'w-full max-w-4xl aspect-[16/9] max-h-[52vh]'
        }`}
      >
        <div className="relative w-full h-full bg-[#0c0d0e] rounded-lg overflow-hidden flex items-center justify-center">
          <canvas ref={canvasRef} className="w-full h-full object-contain" />

          {/* Audio Track Indicator Pill */}
          {audioMediaItem && (
            <div className="absolute top-3 left-3 bg-card/90 backdrop-blur-md border border-border px-2.5 py-1 rounded-full flex items-center gap-1.5 text-xs text-foreground shadow-xs">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="truncate max-w-[140px] font-medium">{audioMediaItem.originalName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Player Controls */}
      <div className="w-full max-w-4xl mt-3 bg-card border border-border rounded-xl p-3 shadow-xs flex flex-col gap-2">
        {/* Scrubber */}
        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={Math.max(1, totalDuration)}
            step={0.05}
            value={currentTime}
            onChange={(e) => handleSeek(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary hover:opacity-90"
          />
        </div>

        {/* Control Buttons & Timestamp */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={handleReset}
              title="Reset to start"
              className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              id="player-play-btn"
              onClick={handlePlayPause}
              disabled={totalDuration <= 0}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="p-2 rounded-lg bg-primary hover:bg-primary/90 disabled:opacity-40 text-primary-foreground font-medium shadow-xs transition-all flex items-center justify-center"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="font-mono text-xs text-muted-foreground flex items-center gap-1">
              <span className="text-foreground font-semibold">{formatTime(currentTime)}</span>
              <span className="text-muted-foreground/60">/</span>
              <span className="text-muted-foreground">{formatTime(totalDuration)}</span>
            </div>
          </div>

          {/* Volume and Fullscreen */}
          <div className="flex items-center gap-3">
            {audioMediaItem && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <button
                  onClick={() => setIsAudioMuted(!isAudioMuted)}
                  className="p-1.5 hover:text-primary rounded transition-colors"
                >
                  {isAudioMuted ? (
                    <VolumeX className="w-4 h-4 text-destructive" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-primary" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isAudioMuted ? 0 : volume}
                  onChange={(e) => {
                    setVolume(parseFloat(e.target.value));
                    setIsAudioMuted(false);
                  }}
                  className="w-16 h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>
            )}

            <button
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
