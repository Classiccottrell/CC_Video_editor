import React, { useState } from 'react';
import {
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Film,
  Loader2,
  Sparkles,
  Settings2,
} from 'lucide-react';
import { TimelineClip, AudioTrackConfig, RenderResult, TextOverlay } from '../types';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  clips: TimelineClip[];
  audioConfig: AudioTrackConfig | null;
  textOverlays?: TextOverlay[];
  aspectRatio: '16:9' | '9:16' | '1:1';
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  clips,
  audioConfig,
  textOverlays = [],
  aspectRatio,
}) => {
  const [resolutionPreset, setResolutionPreset] = useState<'1080p' | '720p' | 'custom'>('1080p');
  const [fps, setFps] = useState<number>(30);
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const getTargetResolution = () => {
    if (aspectRatio === '9:16') {
      return resolutionPreset === '720p' ? { width: 720, height: 1280 } : { width: 1080, height: 1920 };
    }
    if (aspectRatio === '1:1') {
      return resolutionPreset === '720p' ? { width: 720, height: 720 } : { width: 1080, height: 1080 };
    }
    // 16:9
    return resolutionPreset === '720p' ? { width: 1280, height: 720 } : { width: 1920, height: 1080 };
  };

  const handleStartExport = async () => {
    if (clips.length === 0) {
      setError('Timeline is empty! Add at least one image or video clip.');
      return;
    }

    setIsRendering(true);
    setProgress(15);
    setStatusMessage('Preparing clips and engine sequence...');
    setError(null);
    setRenderResult(null);

    const resolution = getTargetResolution();

    const payload = {
      clips: clips.map((c) => ({
        id: c.timelineId,
        filename: c.filename,
        type: c.type,
        duration: Number(c.duration) || 5,
        fit: c.fit || 'contain',
        trimStart: c.trimStart,
        trimEnd: c.trimEnd,
        sourceDuration: c.sourceDuration,
        loop: Boolean(c.loop),
      })),
      audioTrack: audioConfig?.filename
        ? {
            filename: audioConfig.filename,
            volume: audioConfig.muted ? 0 : audioConfig.volume,
            loop: Boolean(audioConfig.loop),
            trimStart: audioConfig.trimStart,
            trimEnd: audioConfig.trimEnd,
            sourceDuration: audioConfig.sourceDuration,
          }
        : null,
      textOverlays: (textOverlays || []).map((t) => ({
        id: t.id,
        text: t.text,
        fontFamily: t.fontFamily,
        fontSize: t.fontSize,
        color: t.color,
        backgroundColor: t.backgroundColor,
        position: t.position,
        xPercent: t.xPercent,
        yPercent: t.yPercent,
        startTime: t.startTime,
        duration: t.duration,
      })),
      resolution,
      fps,
    };

    try {
      // Simulate stepped progress during backend processing
      const progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev < 80) return prev + 10;
          return prev;
        });
      }, 700);

      setStatusMessage('Encoding clips, standardizing durations & overlaying audio with FFmpeg...');

      const response = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      clearInterval(progressInterval);

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with ${response.status}`);
      }

      setProgress(100);
      setStatusMessage('Render completed successfully!');

      const data = await response.json();
      setRenderResult({
        filename: data.filename,
        downloadUrl: data.downloadUrl,
        fileSizeMb: data.fileSizeMb || 0,
        duration: data.duration || clips.reduce((acc, c) => acc + (Number(c.duration) || 5), 0),
      });
    } catch (err: any) {
      console.error('Export failed:', err);
      setError(err.message || 'Export failed. Please check server logs or media files.');
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-neutral-100 text-sm">Export Video</h3>
              <p className="text-xs text-neutral-400">Combine images, clips, and audio to MP4</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isRendering}
            className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5">
          {!renderResult ? (
            <>
              {/* Settings */}
              <div className="space-y-4">
                {/* Resolution */}
                <div>
                  <label className="text-xs font-medium text-neutral-300 block mb-1.5">
                    Output Resolution
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResolutionPreset('1080p')}
                      disabled={isRendering}
                      className={`p-2.5 rounded-lg border text-left transition-all ${
                        resolutionPreset === '1080p'
                          ? 'border-indigo-500 bg-indigo-950/30 text-white'
                          : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">1080p Full HD</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">
                        {aspectRatio === '9:16'
                          ? '1080 x 1920 (Vertical)'
                          : aspectRatio === '1:1'
                          ? '1080 x 1080 (Square)'
                          : '1920 x 1080 (16:9)'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolutionPreset('720p')}
                      disabled={isRendering}
                      className={`p-2.5 rounded-lg border text-left transition-all ${
                        resolutionPreset === '720p'
                          ? 'border-indigo-500 bg-indigo-950/30 text-white'
                          : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">720p HD</div>
                      <div className="text-[11px] text-neutral-500 mt-0.5">
                        {aspectRatio === '9:16'
                          ? '720 x 1280 (Fast)'
                          : aspectRatio === '1:1'
                          ? '720 x 720 (Fast)'
                          : '1280 x 720 (Fast)'}
                      </div>
                    </button>
                  </div>
                </div>

                {/* Framerate */}
                <div>
                  <label className="text-xs font-medium text-neutral-300 block mb-1.5">
                    Frame Rate (FPS)
                  </label>
                  <div className="flex gap-2">
                    {[30, 60].map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFps(f)}
                        disabled={isRendering}
                        className={`flex-1 py-2 text-xs rounded-lg border font-mono transition-all ${
                          fps === f
                            ? 'border-indigo-500 bg-indigo-950/30 text-white font-semibold'
                            : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                        }`}
                      >
                        {f} FPS
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timeline Summary Box */}
                <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex justify-between text-neutral-400">
                    <span>Visual Clips:</span>
                    <span className="text-neutral-200 font-medium font-mono">{clips.length}</span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Total Duration:</span>
                    <span className="text-neutral-200 font-medium font-mono">
                      {clips
                        .reduce((sum, c) => sum + (Number(c.duration) || 5), 0)
                        .toFixed(1)}
                      s
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Audio Track:</span>
                    <span className="text-emerald-400 font-medium truncate max-w-[200px]">
                      {audioConfig?.filename ? audioConfig.filename : 'None (Silent)'}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Text Overlays:</span>
                    <span className="text-indigo-400 font-medium font-mono">
                      {textOverlays.length} overlay{textOverlays.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Progress and status if rendering */}
              {isRendering && (
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between text-xs text-neutral-300">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                      <span>{statusMessage}</span>
                    </span>
                    <span className="font-mono text-indigo-400">{progress}%</span>
                  </div>
                  <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-300 ease-out"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Error box */}
              {error && (
                <div className="p-3 bg-red-950/40 border border-red-800/60 rounded-lg flex items-start gap-2 text-xs text-red-200">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isRendering}
                  className="px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartExport}
                  disabled={isRendering || clips.length === 0}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all"
                >
                  {isRendering ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Rendering Video...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Start Export</span>
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            /* Render Complete View */
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div>
                <h4 className="text-sm font-semibold text-white">Video Ready to Download!</h4>
                <p className="text-xs text-neutral-400 mt-1">
                  Successfully rendered with H.264 & AAC encoding.
                </p>
              </div>

              {/* Video Preview */}
              <div className="rounded-xl overflow-hidden border border-neutral-800 bg-black aspect-video max-h-56 mx-auto">
                <video
                  src={renderResult.downloadUrl}
                  controls
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Stats */}
              <div className="flex justify-center items-center gap-4 text-xs font-mono text-neutral-400">
                <span>Duration: {renderResult.duration.toFixed(1)}s</span>
                <span>•</span>
                <span>Size: {renderResult.fileSizeMb} MB</span>
                <span>•</span>
                <span>MP4 format</span>
              </div>

              {/* Action buttons */}
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => setRenderResult(null)}
                  className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white rounded-lg transition-colors"
                >
                  Back to Settings
                </button>

                <a
                  href={renderResult.downloadUrl}
                  download={renderResult.filename}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-lg shadow-emerald-600/20 flex items-center gap-2 transition-all no-underline"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Rendered MP4</span>
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
