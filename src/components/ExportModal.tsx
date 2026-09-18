import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  X,
  CheckCircle2,
  AlertCircle,
  Film,
  Loader2,
  Sparkles,
  Zap,
  Gauge,
  Clock,
  StopCircle,
  ChevronDown,
  ChevronUp,
  Sliders,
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

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  clips,
  audioConfig,
  textOverlays = [],
  aspectRatio,
}) => {
  const [resolutionPreset, setResolutionPreset] = useState<'1080p' | '720p' | '480p'>('1080p');
  const [fps, setFps] = useState<number>(30);
  const [renderPreset, setRenderPreset] = useState<'veryfast' | 'fast' | 'ultrafast'>('veryfast');
  const [isRendering, setIsRendering] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [renderedTime, setRenderedTime] = useState(0);
  const [totalRenderDuration, setTotalRenderDuration] = useState(0);
  const [renderSpeed, setRenderSpeed] = useState('0x');
  const [renderFps, setRenderFps] = useState(0);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const pollIntervalRef = useRef<any>(null);

  // Calculate project duration
  const visualDuration = clips.reduce((sum, c) => sum + (Number(c.duration) || 5), 0);
  const audioDuration = audioConfig?.sourceDuration ? Number(audioConfig.sourceDuration) : 0;
  const audioTrimStart = Math.max(0, Number(audioConfig?.trimStart || 0));
  const audioTrimEnd = audioConfig?.trimEnd ? Number(audioConfig.trimEnd) : audioDuration;
  const effectiveAudioDuration = Math.max(0, audioTrimEnd - audioTrimStart);
  const projectedTotalDuration = Math.max(visualDuration, effectiveAudioDuration, 0.1);

  const isLongVideo = projectedTotalDuration >= 1800; // >= 30 minutes
  const isMediumVideo = projectedTotalDuration >= 300 && projectedTotalDuration < 1800;

  useEffect(() => {
    // If long video (>30m), default preset to 720p and veryfast for high performance
    if (projectedTotalDuration >= 1800 && resolutionPreset === '1080p') {
      setResolutionPreset('720p');
    }
  }, [projectedTotalDuration]);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const getTargetResolution = () => {
    if (aspectRatio === '9:16') {
      if (resolutionPreset === '480p') return { width: 480, height: 854 };
      if (resolutionPreset === '720p') return { width: 720, height: 1280 };
      return { width: 1080, height: 1920 };
    }
    if (aspectRatio === '1:1') {
      if (resolutionPreset === '480p') return { width: 480, height: 480 };
      if (resolutionPreset === '720p') return { width: 720, height: 720 };
      return { width: 1080, height: 1080 };
    }
    // 16:9
    if (resolutionPreset === '480p') return { width: 854, height: 480 };
    if (resolutionPreset === '720p') return { width: 1280, height: 720 };
    return { width: 1920, height: 1080 };
  };

  const handleStartExport = async () => {
    if (clips.length === 0) {
      setError('Timeline is empty! Add at least one image or video clip.');
      return;
    }

    setIsRendering(true);
    setProgress(0);
    setRenderedTime(0);
    setTotalRenderDuration(projectedTotalDuration);
    setRenderSpeed('0x');
    setRenderFps(0);
    setEtaSeconds(Math.round(projectedTotalDuration / 4));
    setStatusMessage(
      projectedTotalDuration >= 1800
        ? 'Initiating 30min+ high-throughput FFmpeg render pipeline...'
        : 'Initializing video encoding engine...'
    );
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
      preset: renderPreset,
    };

    try {
      const response = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with ${response.status}`);
      }

      const initialData = await response.json();
      const jobId = initialData.jobId;

      if (!jobId) {
        // Direct response fallback
        setRenderResult({
          filename: initialData.filename,
          downloadUrl: initialData.downloadUrl,
          fileSizeMb: initialData.fileSizeMb || 0,
          duration: initialData.duration || projectedTotalDuration,
        });
        setProgress(100);
        setIsRendering(false);
        return;
      }

      setActiveJobId(jobId);
      setStatusMessage('Rendering video frames with multi-threaded H.264...');

      // Start real-time status polling (no connection timeouts!)
      pollIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`/api/export/status/${jobId}`);
          if (!statusRes.ok) return;

          const jobData = await statusRes.json();

          if (jobData.totalDuration) {
            setTotalRenderDuration(jobData.totalDuration);
          }
          if (typeof jobData.currentTime === 'number') {
            setRenderedTime(jobData.currentTime);
          }
          if (typeof jobData.progress === 'number') {
            setProgress(Math.round(jobData.progress * 10) / 10);
          }
          if (jobData.speed) {
            setRenderSpeed(jobData.speed);
          }
          if (typeof jobData.fps === 'number') {
            setRenderFps(Math.round(jobData.fps));
          }
          if (typeof jobData.etaSeconds === 'number') {
            setEtaSeconds(jobData.etaSeconds);
          }

          if (jobData.status === 'completed') {
            clearInterval(pollIntervalRef.current);
            setProgress(100);
            setIsRendering(false);
            setActiveJobId(null);
            setStatusMessage('Render completed successfully!');
            setRenderResult({
              filename: jobData.filename,
              downloadUrl: jobData.downloadUrl,
              fileSizeMb: jobData.fileSizeMb || 0,
              duration: jobData.totalDuration || projectedTotalDuration,
            });
          } else if (jobData.status === 'failed') {
            clearInterval(pollIntervalRef.current);
            setIsRendering(false);
            setActiveJobId(null);
            setError(jobData.error || 'Video rendering failed');
          } else if (jobData.status === 'cancelled') {
            clearInterval(pollIntervalRef.current);
            setIsRendering(false);
            setActiveJobId(null);
            setError('Export was cancelled.');
          }
        } catch (pollErr) {
          console.warn('Job status poll error:', pollErr);
        }
      }, 1000);
    } catch (err: any) {
      console.error('Export failed:', err);
      setError(err.message || 'Export failed. Please check server logs or media files.');
      setIsRendering(false);
    }
  };

  const handleCancelExport = async () => {
    if (!activeJobId) {
      setIsRendering(false);
      return;
    }
    try {
      await fetch(`/api/export/cancel/${activeJobId}`, { method: 'POST' });
    } catch (e) {
      console.warn('Cancel error:', e);
    }
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    setIsRendering(false);
    setActiveJobId(null);
    setStatusMessage('Export cancelled');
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
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-neutral-100 text-sm">Export Video</h3>
                {isLongVideo && (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    30min+ Mode
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400">
                High-performance MP4 export with streaming loop optimization
              </p>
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
              {/* Long Video Notice Banner */}
              {isLongVideo && (
                <div className="p-3 bg-indigo-950/40 border border-indigo-500/30 rounded-xl flex items-start gap-2.5 text-xs text-indigo-200">
                  <Zap className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-white">Long-Form Project ({formatDuration(projectedTotalDuration)}):</span>
                    <p className="text-indigo-300/90 text-[11px] mt-0.5">
                      Demuxer-level stream looping and zero-timeout background processing are enabled. Even 30 to 120-minute videos render safely without browser disconnections.
                    </p>
                  </div>
                </div>
              )}

              {/* Settings */}
              <div className="space-y-4">
                {/* Resolution */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="text-xs font-medium text-neutral-300">
                      Output Resolution
                    </label>
                    {isLongVideo && (
                      <span className="text-[11px] text-amber-400/90">720p recommended for faster 30m+ renders</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setResolutionPreset('1080p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '1080p'
                          ? 'border-indigo-500 bg-indigo-950/30 text-white'
                          : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">1080p FHD</div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">High Quality</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolutionPreset('720p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '720p'
                          ? 'border-indigo-500 bg-indigo-950/30 text-white'
                          : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span>720p HD</span>
                        <span className="text-[9px] text-emerald-400 font-normal">Fast</span>
                      </div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">Recommended</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolutionPreset('480p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '480p'
                          ? 'border-indigo-500 bg-indigo-950/30 text-white'
                          : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="text-xs font-semibold">480p SD</div>
                      <div className="text-[10px] text-neutral-500 mt-0.5">Ultra Fast Draft</div>
                    </button>
                  </div>
                </div>

                {/* Collapsible Advanced Settings (Framerate & Speed) */}
                <div className="border border-neutral-800/80 rounded-lg overflow-hidden bg-neutral-950/40">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    disabled={isRendering}
                    className="w-full px-3 py-2 flex items-center justify-between text-xs text-neutral-400 hover:text-neutral-200 transition-colors"
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      <Sliders className="w-3.5 h-3.5 text-neutral-500" />
                      <span>Advanced Settings</span>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        ({fps} FPS • {renderPreset})
                      </span>
                    </div>
                    {showAdvanced ? (
                      <ChevronUp className="w-3.5 h-3.5 text-neutral-500" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="p-3 pt-1 border-t border-neutral-800/80 grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-medium text-neutral-300 block mb-1">
                          Frame Rate
                        </label>
                        <div className="flex gap-1.5">
                          {[24, 30, 60].map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setFps(f)}
                              disabled={isRendering}
                              className={`flex-1 py-1 text-xs rounded-lg border font-mono transition-all ${
                                fps === f
                                  ? 'border-indigo-500 bg-indigo-950/30 text-white font-semibold'
                                  : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-neutral-300 block mb-1">
                          Encoding Speed
                        </label>
                        <select
                          value={renderPreset}
                          onChange={(e) => setRenderPreset(e.target.value as any)}
                          disabled={isRendering}
                          className="w-full bg-neutral-950/50 border border-neutral-800 rounded-lg px-2 py-1 text-xs text-neutral-200 focus:outline-none focus:border-indigo-500"
                        >
                          <option value="ultrafast">Ultra Fast (Max Speed)</option>
                          <option value="veryfast">Very Fast (Recommended)</option>
                          <option value="fast">Fast (Balanced)</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Timeline Summary Box */}
                <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex justify-between text-neutral-400">
                    <span>Visual Clips:</span>
                    <span className="text-neutral-200 font-medium font-mono">
                      {clips.length} clip{clips.length === 1 ? '' : 's'} ({formatDuration(visualDuration)})
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>Audio Track:</span>
                    <span className="text-emerald-400 font-medium truncate max-w-[200px]">
                      {audioConfig?.filename
                        ? `${audioConfig.filename} (${formatDuration(effectiveAudioDuration)})`
                        : 'None (Silent Audio)'}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400 pt-1 border-t border-neutral-800/80">
                    <span className="font-semibold text-neutral-300">Total Export Duration:</span>
                    <span className="text-indigo-400 font-bold font-mono text-sm">
                      {formatDuration(projectedTotalDuration)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Progress and status if rendering */}
              {isRendering && (
                <div className="space-y-3 pt-2 bg-neutral-950/80 border border-indigo-500/20 rounded-xl p-3.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="flex items-center gap-2 text-neutral-200 font-medium">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                      <span>{statusMessage}</span>
                    </span>
                    <span className="font-mono text-indigo-400 font-bold text-sm">{progress}%</span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 transition-all duration-300 ease-out"
                      style={{ width: `${Math.max(2, progress)}%` }}
                    />
                  </div>

                  {/* Live Render Metrics (Real-time time rendered, speed, ETA) */}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono text-neutral-400">
                    <div className="bg-neutral-900/80 p-1.5 rounded border border-neutral-800/60">
                      <div className="text-[9px] text-neutral-500 uppercase flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" /> Rendered
                      </div>
                      <div className="text-neutral-200 font-medium mt-0.5">
                        {formatDuration(renderedTime)} / {formatDuration(totalRenderDuration || projectedTotalDuration)}
                      </div>
                    </div>

                    <div className="bg-neutral-900/80 p-1.5 rounded border border-neutral-800/60">
                      <div className="text-[9px] text-neutral-500 uppercase flex items-center gap-1">
                        <Gauge className="w-2.5 h-2.5" /> Speed
                      </div>
                      <div className="text-neutral-200 font-medium mt-0.5">
                        {renderSpeed !== '0x' ? renderSpeed : `${renderFps} fps`}
                      </div>
                    </div>

                    <div className="bg-neutral-900/80 p-1.5 rounded border border-neutral-800/60">
                      <div className="text-[9px] text-neutral-500 uppercase flex items-center gap-1">
                        <Zap className="w-2.5 h-2.5" /> ETA
                      </div>
                      <div className="text-neutral-200 font-medium mt-0.5">
                        {etaSeconds !== null && etaSeconds > 0
                          ? `~${formatDuration(etaSeconds)}`
                          : progress > 90
                          ? 'Finishing...'
                          : 'Calculating...'}
                      </div>
                    </div>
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
              <div className="flex items-center justify-between gap-3 pt-2">
                {isRendering ? (
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="px-3 py-2 text-xs font-medium text-red-400 hover:text-red-300 hover:bg-red-950/30 rounded-lg border border-red-900/50 flex items-center gap-1.5 transition-colors"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>Cancel Render</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                  >
                    Close
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStartExport}
                  disabled={isRendering || clips.length === 0}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg shadow-lg shadow-indigo-600/20 flex items-center gap-2 transition-all ml-auto"
                >
                  {isRendering ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Exporting ({progress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>
                        Start Export {isLongVideo ? `(${formatDuration(projectedTotalDuration)})` : ''}
                      </span>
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
                  Successfully rendered {formatDuration(renderResult.duration)} with H.264 & AAC encoding.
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
                <span>Duration: {formatDuration(renderResult.duration)}</span>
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
