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
  Terminal,
  Copy,
  Check,
  Activity,
  Layers,
} from 'lucide-react';
import {
  TimelineClip,
  AudioTrackConfig,
  RenderResult,
  TextOverlay,
  ExportLogEntry,
  ExportStage,
} from '../types';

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
  const [stage, setStage] = useState<ExportStage>('initializing');
  const [progress, setProgress] = useState(0);
  const [renderedTime, setRenderedTime] = useState(0);
  const [totalRenderDuration, setTotalRenderDuration] = useState(0);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);
  const [renderSpeed, setRenderSpeed] = useState('0x');
  const [renderFps, setRenderFps] = useState(0);
  const [bitrate, setBitrate] = useState<string>('0 kbps');
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [logs, setLogs] = useState<ExportLogEntry[]>([]);
  const [isLogExpanded, setIsLogExpanded] = useState(true);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [renderResult, setRenderResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const pollIntervalRef = useRef<any>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll log console
  useEffect(() => {
    if (isLogExpanded && logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isLogExpanded]);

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

  const handleCopyLogs = () => {
    const text = logs
      .map((l) => `[${l.timestamp}] [${l.stage.toUpperCase()}] ${l.message}`)
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopiedLogs(true);
    setTimeout(() => setCopiedLogs(false), 2000);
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
    setCurrentFrame(0);
    setTotalFrames(Math.max(1, Math.round(projectedTotalDuration * fps)));
    setRenderSpeed('0x');
    setRenderFps(0);
    setBitrate('0 kbps');
    setEtaSeconds(Math.round(projectedTotalDuration / 4));
    setStage('analyzing');
    setStatusMessage(
      projectedTotalDuration >= 1800
        ? 'Configuring 30min+ long-form pipeline and building filtergraph...'
        : 'Initializing FFmpeg encoding pipeline...'
    );
    setLogs([
      {
        timestamp: new Date().toTimeString().split(' ')[0],
        level: 'info',
        stage: 'init',
        message: `Client export dispatched. Target length: ${formatDuration(projectedTotalDuration)} (${clips.length} clip(s)).`,
      },
    ]);
    setIsLogExpanded(true);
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

      // Start real-time status polling (every 850ms)
      pollIntervalRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`/api/export/status/${jobId}`);
          if (!statusRes.ok) return;

          const jobData = await statusRes.json();

          if (jobData.stage) {
            setStage(jobData.stage);
          }
          if (jobData.totalDuration) {
            setTotalRenderDuration(jobData.totalDuration);
          }
          if (typeof jobData.currentTime === 'number') {
            setRenderedTime(jobData.currentTime);
          }
          if (typeof jobData.frame === 'number') {
            setCurrentFrame(jobData.frame);
          }
          if (typeof jobData.totalFrames === 'number' && jobData.totalFrames > 0) {
            setTotalFrames(jobData.totalFrames);
          }
          if (typeof jobData.progress === 'number') {
            setProgress(Math.round(jobData.progress * 10) / 10);
          }
          if (jobData.speed) {
            setRenderSpeed(jobData.speed);
          }
          if (jobData.bitrate) {
            setBitrate(jobData.bitrate);
          }
          if (typeof jobData.fps === 'number') {
            setRenderFps(Math.round(jobData.fps));
          }
          if (typeof jobData.etaSeconds === 'number') {
            setEtaSeconds(jobData.etaSeconds);
          }
          if (Array.isArray(jobData.logs) && jobData.logs.length > 0) {
            setLogs(jobData.logs);
          }

          if (jobData.status === 'completed') {
            clearInterval(pollIntervalRef.current);
            setProgress(100);
            setIsRendering(false);
            setActiveJobId(null);
            setStage('completed');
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
            setStage('failed');
            setError(jobData.error || 'Video rendering failed');
            setIsLogExpanded(true);
          } else if (jobData.status === 'cancelled') {
            clearInterval(pollIntervalRef.current);
            setIsRendering(false);
            setActiveJobId(null);
            setStage('cancelled');
            setError('Export was cancelled.');
          }
        } catch (pollErr) {
          console.warn('Job status poll error:', pollErr);
        }
      }, 850);
    } catch (err: any) {
      console.error('Export failed:', err);
      setError(err.message || 'Export failed. Please check server logs or media files.');
      setIsRendering(false);
      setIsLogExpanded(true);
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
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
              <Film className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-serif font-semibold text-foreground text-base">Export Video</h3>
                {isLongVideo && (
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-accent text-accent-foreground border border-border">
                    30min+ Mode
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                High-performance MP4 export with streaming loop optimization
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isRendering}
            className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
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
                <div className="p-3 bg-accent border border-border rounded-xl flex items-start gap-2.5 text-xs text-accent-foreground">
                  <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-foreground">Long-Form Project ({formatDuration(projectedTotalDuration)}):</span>
                    <p className="text-muted-foreground text-[11px] mt-0.5">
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
                    <label className="text-xs font-medium text-foreground">
                      Output Resolution
                    </label>
                    {isLongVideo && (
                      <span className="text-[11px] text-amber-700">720p recommended for faster 30m+ renders</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setResolutionPreset('1080p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '1080p'
                          ? 'border-primary bg-accent text-foreground font-semibold shadow-xs'
                          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      <div className="text-xs font-semibold">1080p FHD</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">High Quality</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolutionPreset('720p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '720p'
                          ? 'border-primary bg-accent text-foreground font-semibold shadow-xs'
                          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      <div className="text-xs font-semibold flex items-center justify-between">
                        <span>720p HD</span>
                        <span className="text-[9px] text-primary font-normal">Fast</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">Recommended</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResolutionPreset('480p')}
                      disabled={isRendering}
                      className={`p-2 rounded-lg border text-left transition-all ${
                        resolutionPreset === '480p'
                          ? 'border-primary bg-accent text-foreground font-semibold shadow-xs'
                          : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                    >
                      <div className="text-xs font-semibold">480p SD</div>
                      <div className="text-[10px] text-muted-foreground mt-0.5">Ultra Fast Draft</div>
                    </button>
                  </div>
                </div>

                {/* Collapsible Advanced Settings (Framerate & Speed) */}
                <div className="border border-border rounded-lg overflow-hidden bg-secondary/30">
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(!showAdvanced)}
                    disabled={isRendering}
                    className="w-full px-3 py-2 flex items-center justify-between text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      <Sliders className="w-3.5 h-3.5 text-muted-foreground" />
                      <span>Advanced Settings</span>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        ({fps} FPS • {renderPreset})
                      </span>
                    </div>
                    {showAdvanced ? (
                      <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="p-3 pt-1 border-t border-border grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-medium text-foreground block mb-1">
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
                                  ? 'border-primary bg-primary text-primary-foreground font-semibold'
                                  : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-medium text-foreground block mb-1">
                          Encoding Speed
                        </label>
                        <select
                          value={renderPreset}
                          onChange={(e) => setRenderPreset(e.target.value as any)}
                          disabled={isRendering}
                          className="w-full bg-card border border-border rounded-lg px-2 py-1 text-xs text-foreground focus:outline-none focus:border-primary"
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
                <div className="bg-secondary/40 border border-border rounded-lg p-3 text-xs space-y-1.5">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Visual Clips:</span>
                    <span className="text-foreground font-medium font-mono">
                      {clips.length} clip{clips.length === 1 ? '' : 's'} ({formatDuration(visualDuration)})
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Audio Track:</span>
                    <span className="text-foreground font-medium truncate max-w-[200px]">
                      {audioConfig?.filename
                        ? `${audioConfig.filename} (${formatDuration(effectiveAudioDuration)})`
                        : 'None (Silent Audio)'}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground pt-1 border-t border-border">
                    <span className="font-semibold text-foreground">Total Export Duration:</span>
                    <span className="text-primary font-bold font-mono text-sm">
                      {formatDuration(projectedTotalDuration)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Progress, Telemetry, and Progression Steps if Rendering */}
              {isRendering && (
                <div className="space-y-4 pt-1">
                  {/* Progression Milestone Steps */}
                  <div className="bg-secondary/40 border border-border rounded-xl p-3">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <Layers className="w-3 h-3 text-primary" />
                      <span>Pipeline Progression</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                      {[
                        { key: 'analyzing' as const, label: '1. Filtergraph' },
                        { key: 'encoding' as const, label: '2. Encoding' },
                        { key: 'finalizing' as const, label: '3. Faststart' },
                        { key: 'completed' as const, label: '4. Ready' },
                      ].map((step) => {
                        const stageOrder: Record<string, number> = {
                          initializing: 1,
                          analyzing: 1,
                          encoding: 2,
                          finalizing: 3,
                          completed: 4,
                          failed: 0,
                          cancelled: 0,
                        };
                        const targetOrder: Record<string, number> = {
                          analyzing: 1,
                          encoding: 2,
                          finalizing: 3,
                          completed: 4,
                        };
                        const currentOrd = stageOrder[stage] || 1;
                        const thisOrd = targetOrder[step.key];

                        let pillClass = 'bg-card text-muted-foreground border-border';
                        if (currentOrd === thisOrd) {
                          pillClass = 'bg-primary text-primary-foreground border-primary font-bold shadow-xs animate-pulse';
                        } else if (currentOrd > thisOrd) {
                          pillClass = 'bg-accent text-accent-foreground border-primary/40 font-semibold';
                        }
                        return (
                          <div
                            key={step.key}
                            className={`py-1.5 px-1 rounded-md border text-center transition-all ${pillClass}`}
                          >
                            {step.label}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Main Progress Bar & Status */}
                  <div className="space-y-2.5 bg-secondary/50 border border-border rounded-xl p-3.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="flex items-center gap-2 text-foreground font-medium truncate max-w-[340px]">
                        <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
                        <span className="truncate">{statusMessage}</span>
                      </span>
                      <span className="font-mono text-primary font-bold text-base">{progress}%</span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-3 bg-muted rounded-full overflow-hidden p-0.5 border border-border/50">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300 ease-out shadow-xs"
                        style={{ width: `${Math.max(2, progress)}%` }}
                      />
                    </div>

                    {/* Live Render Telemetry Metrics */}
                    <div className="grid grid-cols-4 gap-2 pt-1 text-[11px] font-mono">
                      <div className="bg-card p-2 rounded-lg border border-border">
                        <div className="text-[9px] text-muted-foreground uppercase flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5 text-primary" /> Time
                        </div>
                        <div className="text-foreground font-medium mt-0.5 truncate">
                          {formatDuration(renderedTime)} / {formatDuration(totalRenderDuration || projectedTotalDuration)}
                        </div>
                      </div>

                      <div className="bg-card p-2 rounded-lg border border-border">
                        <div className="text-[9px] text-muted-foreground uppercase flex items-center gap-1">
                          <Activity className="w-2.5 h-2.5 text-primary" /> Frames
                        </div>
                        <div className="text-foreground font-medium mt-0.5 truncate">
                          {currentFrame} / {totalFrames || Math.round(totalRenderDuration * fps)}
                        </div>
                      </div>

                      <div className="bg-card p-2 rounded-lg border border-border">
                        <div className="text-[9px] text-muted-foreground uppercase flex items-center gap-1">
                          <Gauge className="w-2.5 h-2.5 text-primary" /> Speed
                        </div>
                        <div className="text-foreground font-medium mt-0.5 truncate">
                          {renderSpeed !== '0x' ? renderSpeed : `${renderFps} fps`}
                        </div>
                      </div>

                      <div className="bg-card p-2 rounded-lg border border-border">
                        <div className="text-[9px] text-muted-foreground uppercase flex items-center gap-1">
                          <Zap className="w-2.5 h-2.5 text-primary" /> ETA
                        </div>
                        <div className="text-foreground font-medium mt-0.5 truncate">
                          {etaSeconds !== null && etaSeconds > 0
                            ? `~${formatDuration(etaSeconds)}`
                            : progress > 92
                            ? 'Finalizing...'
                            : 'Calculating...'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Live FFmpeg Log Console */}
                  <div className="border border-border rounded-xl overflow-hidden bg-card">
                    <div className="px-3 py-2 bg-secondary/60 border-b border-border flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setIsLogExpanded(!isLogExpanded)}
                        className="flex items-center gap-2 text-xs font-semibold text-foreground hover:text-primary transition-colors"
                      >
                        <Terminal className="w-3.5 h-3.5 text-primary" />
                        <span>Live Export Logs ({logs.length})</span>
                        {isLogExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                        )}
                      </button>

                      {isLogExpanded && logs.length > 0 && (
                        <button
                          type="button"
                          onClick={handleCopyLogs}
                          className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-1 px-2 py-0.5 rounded hover:bg-secondary transition-colors"
                          title="Copy logs to clipboard"
                        >
                          {copiedLogs ? (
                            <>
                              <Check className="w-3 h-3 text-primary" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {isLogExpanded && (
                      <div className="p-3 bg-black/90 text-emerald-400 font-mono text-[11px] h-32 overflow-y-auto space-y-1 selection:bg-emerald-900 selection:text-white">
                        {logs.length === 0 ? (
                          <div className="text-zinc-500 italic">Waiting for engine output...</div>
                        ) : (
                          logs.map((log, idx) => {
                            let stageColor = 'text-blue-400';
                            if (log.stage === 'error') stageColor = 'text-red-400';
                            else if (log.stage === 'encode') stageColor = 'text-amber-400';
                            else if (log.stage === 'done') stageColor = 'text-green-400';

                            let levelBadge = 'text-zinc-400';
                            if (log.level === 'warn') levelBadge = 'text-yellow-300';
                            if (log.level === 'error') levelBadge = 'text-red-400 font-bold';

                            return (
                              <div key={idx} className="leading-relaxed flex items-start gap-1.5 break-all">
                                <span className="text-zinc-500 shrink-0">[{log.timestamp}]</span>
                                <span className={`uppercase font-bold text-[9px] shrink-0 ${stageColor}`}>
                                  [{log.stage}]
                                </span>
                                <span className={levelBadge}>{log.message}</span>
                              </div>
                            );
                          })
                        )}
                        <div ref={logsEndRef} />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Error box */}
              {error && (
                <div className="p-3.5 bg-destructive/10 border border-destructive/30 rounded-xl space-y-2 text-xs text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                    <span className="font-semibold">{error}</span>
                  </div>

                  {logs.length > 0 && (
                    <div className="pt-1">
                      <div className="text-[10px] font-bold uppercase text-destructive/80 mb-1">
                        Recent Log Output:
                      </div>
                      <div className="bg-black/90 p-2.5 rounded-lg font-mono text-[10px] text-red-300 max-h-24 overflow-y-auto">
                        {logs.slice(-5).map((l, i) => (
                          <div key={i}>
                            [{l.timestamp}] {l.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between gap-3 pt-2">
                {isRendering ? (
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="px-3.5 py-2 text-xs font-medium text-destructive hover:bg-destructive/10 rounded-lg border border-destructive/30 flex items-center gap-1.5 transition-colors"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>Cancel Render</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors"
                  >
                    Close
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStartExport}
                  disabled={isRendering || clips.length === 0}
                  className="px-5 py-2 text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 rounded-lg shadow-xs flex items-center gap-2 transition-all ml-auto active:scale-95"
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
              <div className="w-12 h-12 bg-accent text-primary rounded-full flex items-center justify-center mx-auto shadow-xs">
                <CheckCircle2 className="w-6 h-6" />
              </div>

              <div>
                <h4 className="text-base font-serif font-semibold text-foreground">Video Ready to Download!</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  Successfully rendered {formatDuration(renderResult.duration)} with H.264 & AAC encoding.
                </p>
              </div>

              {/* Video Preview */}
              <div className="rounded-xl overflow-hidden border border-border bg-black aspect-video max-h-56 mx-auto">
                <video
                  src={renderResult.downloadUrl}
                  controls
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Stats */}
              <div className="flex justify-center items-center gap-4 text-xs font-mono text-muted-foreground">
                <span>Duration: {formatDuration(renderResult.duration)}</span>
                <span>•</span>
                <span>Size: {renderResult.fileSizeMb} MB</span>
                <span>•</span>
                <span>MP4 format</span>
              </div>

              {/* Final Log review */}
              {logs.length > 0 && (
                <div className="text-left border border-border rounded-xl overflow-hidden bg-card">
                  <button
                    type="button"
                    onClick={() => setIsLogExpanded(!isLogExpanded)}
                    className="w-full px-3.5 py-2 bg-secondary/60 flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-primary" />
                      <span>View Final Export Logs ({logs.length})</span>
                    </span>
                    {isLogExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {isLogExpanded && (
                    <div className="p-3 bg-black/90 text-emerald-400 font-mono text-[10px] max-h-28 overflow-y-auto">
                      {logs.map((l, i) => (
                        <div key={i} className="flex gap-2">
                          <span className="text-zinc-500">[{l.timestamp}]</span>
                          <span className="text-zinc-300">{l.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Action buttons */}
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => setRenderResult(null)}
                  className="px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground rounded-lg transition-colors"
                >
                  Back to Settings
                </button>

                <a
                  href={renderResult.downloadUrl}
                  download={renderResult.filename}
                  className="px-5 py-2.5 text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary/90 rounded-lg shadow-xs flex items-center gap-2 transition-all no-underline"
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
