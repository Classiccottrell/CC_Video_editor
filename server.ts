import express from "express";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";
import multer from "multer";
import { accessControl } from "./server-access.js";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

app.use(accessControl);
const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const EXPORT_DIR = path.join(process.cwd(), "exports");
const SAMPLE_DIR = path.join(process.cwd(), "public", "samples");

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(EXPORT_DIR)) fs.mkdirSync(EXPORT_DIR, { recursive: true });

app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Configure multer storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const uniquePrefix = Date.now() + "-" + Math.round(Math.random() * 1e6);
    const sanitized = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    cb(null, `${uniquePrefix}_${sanitized}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024 }, // 250MB limit
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "Video Editor Engine",
    engine: "FFmpeg",
    timestamp: new Date().toISOString(),
  });
});

// File upload endpoint
app.post("/api/upload", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const file = req.file;
    const ext = path.extname(file.originalname).toLowerCase();

    let mediaType: "image" | "video" | "audio" = "video";
    if ([".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext)) {
      mediaType = "image";
    } else if ([".mp3", ".wav", ".m4a", ".ogg", ".aac", ".flac"].includes(ext)) {
      mediaType = "audio";
    }

    // Default duration & dimensions
    let duration = mediaType === "image" ? 5.0 : 0.0;
    let width: number | null = mediaType === "image" ? 1920 : null;
    let height: number | null = mediaType === "image" ? 1080 : null;

    // Use ffprobe to extract true media metadata if available
    try {
      const probeRes = await new Promise<string>((resolve, reject) => {
        const p = spawn("ffprobe", [
          "-v", "error",
          "-show_entries", "format=duration:stream=width,height",
          "-of", "default=noprint_wrappers=1",
          file.path,
        ]);
        let out = "";
        p.stdout.on("data", (d) => (out += d.toString()));
        p.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`ffprobe code ${code}`))));
        p.on("error", reject);
      });

      probeRes.split("\n").forEach((line) => {
        const [k, v] = line.trim().split("=");
        if (k === "duration" && v && v !== "N/A") {
          duration = Math.round(parseFloat(v) * 100) / 100;
        } else if (k === "width" && v && !width) {
          width = parseInt(v, 10);
        } else if (k === "height" && v && !height) {
          height = parseInt(v, 10);
        }
      });
    } catch (probeErr) {
      console.warn("ffprobe inspection note:", probeErr);
    }

    res.json({
      success: true,
      id: path.basename(file.filename, ext),
      filename: file.filename,
      originalName: file.originalname,
      type: mediaType,
      size: file.size,
      duration,
      width,
      height,
      url: `/uploads/${file.filename}`,
    });
  } catch (err: any) {
    console.error("Upload error:", err);
    res.status(500).json({ error: err.message || "Failed to process upload" });
  }
});

// Timeline Video Render Export with Long-Form (30m+) Support & Progression Logging
export interface ExportLogEntry {
  timestamp: string;
  level: "info" | "progress" | "warn" | "error";
  stage: "init" | "filter" | "encode" | "finalize" | "done" | "error";
  message: string;
}

interface ExportJob {
  id: string;
  status: "processing" | "completed" | "failed" | "cancelled";
  stage: "initializing" | "analyzing" | "encoding" | "finalizing" | "completed" | "failed" | "cancelled";
  progress: number; // 0 - 100
  currentTime: number; // in seconds
  totalDuration: number; // in seconds
  frame: number;
  totalFrames: number;
  fps: number;
  speed: string; // e.g. "6.2x"
  bitrate: string;
  etaSeconds: number;
  filename?: string;
  downloadUrl?: string;
  fileSizeMb?: number;
  error?: string;
  process?: any;
  startedAt: number;
  updatedAt: number;
  logs: ExportLogEntry[];
}

const exportJobs = new Map<string, ExportJob>();

function addJobLog(
  job: ExportJob,
  level: "info" | "progress" | "warn" | "error",
  stage: "init" | "filter" | "encode" | "finalize" | "done" | "error",
  message: string
) {
  const now = new Date();
  const timeStr = now.toTimeString().split(" ")[0] + "." + Math.floor(now.getMilliseconds() / 100);
  const entry: ExportLogEntry = { timestamp: timeStr, level, stage, message };
  job.logs.push(entry);
  if (job.logs.length > 250) {
    job.logs.shift();
  }
}

// Cleanup older jobs periodically (older than 2 hours)
setInterval(() => {
  const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, job] of exportJobs.entries()) {
    if (job.updatedAt < twoHoursAgo) {
      exportJobs.delete(id);
    }
  }
}, 30 * 60 * 1000);

app.post("/api/export", async (req, res) => {
  try {
    const { clips, audioTrack, resolution, fps = 30, textOverlays = [], preset: customPreset } = req.body;

    if (!clips || !Array.isArray(clips) || clips.length === 0) {
      return res.status(400).json({ error: "No clips provided in timeline." });
    }

    const targetWidth = resolution?.width || 1920;
    const targetHeight = resolution?.height || 1080;
    const targetFps = fps || 30;

    const exportId = `export_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const outputFilename = `${exportId}.mp4`;
    const outputPath = path.join(EXPORT_DIR, outputFilename);

    // Compute total durations
    const visualDuration = clips.reduce((sum: number, c: any) => sum + (parseFloat(c.duration) || 5), 0);
    const rawAudioDuration = audioTrack?.sourceDuration ? parseFloat(audioTrack.sourceDuration) : 0;
    const audioTrimStart = Math.max(0, parseFloat(audioTrack?.trimStart || 0));
    const audioTrimEnd =
      audioTrack?.trimEnd && parseFloat(audioTrack.trimEnd) > audioTrimStart
        ? parseFloat(audioTrack.trimEnd)
        : rawAudioDuration;
    const audioDuration = Math.max(0, audioTrimEnd - audioTrimStart);

    // Total target duration: totality of the longest element (audio or video)
    const targetTotalDuration = Math.max(visualDuration, audioDuration, 0.1);
    const totalFrames = Math.max(1, Math.round(targetTotalDuration * targetFps));

    console.log(
      `Starting long-form export ${exportId}: totalDuration=${targetTotalDuration.toFixed(1)}s (${(
        targetTotalDuration / 60
      ).toFixed(1)}m), ${clips.length} clips, ${textOverlays?.length || 0} overlays`
    );

    const job: ExportJob = {
      id: exportId,
      status: "processing",
      stage: "analyzing",
      progress: 0,
      currentTime: 0,
      totalDuration: targetTotalDuration,
      frame: 0,
      totalFrames,
      fps: targetFps,
      speed: "0x",
      bitrate: "0 kbps",
      etaSeconds: Math.round(targetTotalDuration / 3),
      startedAt: Date.now(),
      updatedAt: Date.now(),
      logs: [],
    };
    exportJobs.set(exportId, job);

    addJobLog(
      job,
      "info",
      "init",
      `Export initialized: ${clips.length} clip(s), target duration ${targetTotalDuration.toFixed(1)}s (~${(
        targetTotalDuration / 60
      ).toFixed(1)} min), ~${totalFrames} frames.`
    );
    addJobLog(
      job,
      "info",
      "init",
      `Canvas target: ${targetWidth}x${targetHeight} @ ${targetFps} FPS (H.264 / AAC).`
    );

    // Prepare inputs and filter graph
    const ffmpegArgs: string[] = ["-y"];
    const filterComplex: string[] = [];
    let currentInputIdx = 0;

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      let filePath = path.join(UPLOAD_DIR, clip.filename);

      if (!fs.existsSync(filePath)) {
        const samplePath = path.join(SAMPLE_DIR, clip.filename);
        if (fs.existsSync(samplePath)) {
          filePath = samplePath;
        } else {
          job.status = "failed";
          job.stage = "failed";
          job.error = `Media asset not found: ${clip.filename}`;
          addJobLog(job, "error", "filter", job.error);
          return res.status(404).json({ error: job.error });
        }
      }

      if (clip.type === "image") {
        const dur = Math.max(0.5, parseFloat(clip.duration || 5));
        ffmpegArgs.push("-loop", "1", "-t", String(dur), "-i", filePath);
        filterComplex.push(
          `[${currentInputIdx}:v]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${targetFps}[v${i}]`
        );
        addJobLog(job, "info", "filter", `Configured image clip #${i + 1} (${clip.filename}): duration ${dur.toFixed(1)}s`);
        currentInputIdx++;
      } else {
        // Video clip trimming & looping support
        const trimStart = Math.max(0, parseFloat(clip.trimStart ?? 0));
        const hasTrimEnd = typeof clip.trimEnd === "number" && clip.trimEnd > trimStart;
        const targetDur = Math.max(0.2, parseFloat(clip.duration || 5));

        const segDur = hasTrimEnd
          ? Math.max(0.1, clip.trimEnd - trimStart)
          : Math.max(0.1, parseFloat(clip.sourceDuration || targetDur));
        const trimEnd = hasTrimEnd ? clip.trimEnd : trimStart + segDur;

        const isLooped = Boolean(clip.loop || targetDur > segDur + 0.05);

        if (isLooped) {
          if (trimStart <= 0.01 && !hasTrimEnd) {
            // Stream loop at demuxer level - zero memory overhead
            ffmpegArgs.push("-stream_loop", "-1", "-i", filePath);
            filterComplex.push(
              `[${currentInputIdx}:v]trim=duration=${targetDur.toFixed(3)},setpts=PTS-STARTPTS,` +
                `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,` +
                `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${targetFps}[v${i}]`
            );
          } else {
            // Trimmed loop - conservative buffer size to avoid OOM
            const loopFrames = Math.max(1, Math.min(240, Math.floor(segDur * targetFps)));
            ffmpegArgs.push("-i", filePath);
            filterComplex.push(
              `[${currentInputIdx}:v]trim=start=${trimStart.toFixed(3)}:end=${trimEnd.toFixed(3)},` +
                `setpts=PTS-STARTPTS,fps=${targetFps},` +
                `loop=loop=-1:size=${loopFrames}:start=0,` +
                `trim=duration=${targetDur.toFixed(3)},setpts=PTS-STARTPTS,` +
                `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,` +
                `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1[v${i}]`
            );
          }
          addJobLog(job, "info", "filter", `Configured looped video clip #${i + 1} (${clip.filename}): duration ${targetDur.toFixed(1)}s`);
        } else {
          ffmpegArgs.push("-i", filePath);
          filterComplex.push(
            `[${currentInputIdx}:v]trim=start=${trimStart.toFixed(3)}:end=${trimEnd.toFixed(3)},` +
              `setpts=PTS-STARTPTS,` +
              `scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,` +
              `pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${targetFps}[v${i}]`
          );
          addJobLog(job, "info", "filter", `Configured video clip #${i + 1} (${clip.filename}): ${trimStart.toFixed(1)}s -> ${trimEnd.toFixed(1)}s`);
        }
        currentInputIdx++;
      }
    }

    // Concat visual streams
    const vInputs = clips.map((_, i) => `[v${i}]`).join("");
    let currentVStream = "[concatv]";
    filterComplex.push(`${vInputs}concat=n=${clips.length}:v=1:a=0${currentVStream}`);

    // If visual clips are shorter than audio track, freeze-extend last frame without memory bloat
    if (visualDuration < targetTotalDuration - 0.1 && clips.length > 0) {
      const extendVStream = "[extendedv]";
      const padSec = targetTotalDuration - visualDuration;
      filterComplex.push(
        `${currentVStream}tpad=stop_mode=clone:stop_duration=${padSec.toFixed(3)},trim=duration=${targetTotalDuration.toFixed(3)},setpts=PTS-STARTPTS${extendVStream}`
      );
      currentVStream = extendVStream;
      addJobLog(job, "info", "filter", `Extended visual timeline to cover audio runtime (+${padSec.toFixed(1)}s).`);
    }

    // Text Overlays processing
    if (Array.isArray(textOverlays) && textOverlays.length > 0) {
      let tCounter = 0;
      for (const overlay of textOverlays) {
        if (!overlay || !overlay.text || !overlay.text.trim()) continue;

        const nextVStream = `[txtv${tCounter}]`;
        tCounter++;

        let fontFile = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf";
        if (overlay.fontFamily === "serif") {
          fontFile = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf";
        } else if (overlay.fontFamily === "monospace") {
          fontFile = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf";
        } else if (overlay.fontFamily === "impact") {
          fontFile = "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf";
        }

        let xExpr = "(w-text_w)/2";
        let yExpr = "(h-text_h)/2";
        if (overlay.position === "top") {
          yExpr = Math.round(targetHeight * 0.08).toString();
        } else if (overlay.position === "bottom") {
          yExpr = `h-text_h-${Math.round(targetHeight * 0.08)}`;
        } else if (overlay.position === "custom") {
          const xPct = typeof overlay.xPercent === "number" ? overlay.xPercent : 50;
          const yPct = typeof overlay.yPercent === "number" ? overlay.yPercent : 50;
          xExpr = `(w*${(xPct / 100).toFixed(3)})-text_w/2`;
          yExpr = `(h*${(yPct / 100).toFixed(3)})-text_h/2`;
        }

        const startT = Math.max(0, parseFloat(overlay.startTime || 0));
        const endT = startT + Math.max(0.1, parseFloat(overlay.duration || 3));
        const enableExpr = `between(t\\,${startT.toFixed(2)}\\,${endT.toFixed(2)})`;

        const cleanText = String(overlay.text)
          .replace(/\\/g, "\\\\")
          .replace(/'/g, "\\'")
          .replace(/:/g, "\\:")
          .replace(/%/g, "\\%");

        let fontColor = "white";
        if (overlay.color) {
          fontColor = overlay.color.startsWith("#")
            ? `0x${overlay.color.substring(1)}`
            : overlay.color;
        }

        const baseFontSize = Number(overlay.fontSize) || 48;
        const scaledFontSize = Math.max(16, Math.round(baseFontSize * (targetHeight / 1080)));

        let drawTextOpts = `fontfile='${fontFile}':text='${cleanText}':fontsize=${scaledFontSize}:fontcolor=${fontColor}:x=${xExpr}:y=${yExpr}:borderw=2:bordercolor=black@0.8:enable='${enableExpr}'`;

        if (overlay.backgroundColor && overlay.backgroundColor !== "transparent") {
          drawTextOpts += `:box=1:boxcolor=black@0.6:boxborderw=12`;
        }

        filterComplex.push(`${currentVStream}drawtext=${drawTextOpts}${nextVStream}`);
        currentVStream = nextVStream;
      }
      addJobLog(job, "info", "filter", `Compiled ${tCounter} text overlay layer(s).`);
    }

    // Audio input handling
    let hasAudio = false;
    const audioInputIndex = currentInputIdx;

    if (audioTrack && audioTrack.filename) {
      let audioPath = path.join(UPLOAD_DIR, audioTrack.filename);
      if (!fs.existsSync(audioPath)) {
        const sampleAudio = path.join(SAMPLE_DIR, audioTrack.filename);
        if (fs.existsSync(sampleAudio)) {
          audioPath = sampleAudio;
        }
      }

      if (fs.existsSync(audioPath)) {
        const volume = typeof audioTrack.volume === "number" ? audioTrack.volume : 1.0;
        const hasAudioTrimEnd = typeof audioTrack.trimEnd === "number" && audioTrack.trimEnd > audioTrimStart;

        if (audioTrack.loop) {
          ffmpegArgs.push("-stream_loop", "-1", "-i", audioPath);
          filterComplex.push(
            `[${audioInputIndex}:a]atrim=start=${audioTrimStart.toFixed(3)}:duration=${targetTotalDuration.toFixed(
              3
            )},asetpts=PTS-STARTPTS,volume=${volume},apad=whole_dur=${targetTotalDuration.toFixed(3)}[outa]`
          );
          addJobLog(job, "info", "filter", `Configured looped audio track: ${audioTrack.filename}`);
        } else {
          ffmpegArgs.push("-i", audioPath);
          let atrimFilter = `atrim=start=${audioTrimStart.toFixed(3)}`;
          if (hasAudioTrimEnd) {
            atrimFilter += `:end=${audioTrack.trimEnd.toFixed(3)}`;
          }
          atrimFilter += `,asetpts=PTS-STARTPTS,volume=${volume},apad=whole_dur=${targetTotalDuration.toFixed(3)}`;
          filterComplex.push(`[${audioInputIndex}:a]${atrimFilter}[outa]`);
          addJobLog(job, "info", "filter", `Configured audio track: ${audioTrack.filename}`);
        }
        hasAudio = true;
      }
    }

    if (!hasAudio) {
      filterComplex.push(`anullsrc=channel_layout=stereo:sample_rate=44100:duration=${targetTotalDuration.toFixed(3)}[outa]`);
      addJobLog(job, "info", "filter", "Configured standard silent stereo audio stream.");
    }

    const preset = customPreset || (targetTotalDuration >= 600 ? "veryfast" : "fast");

    ffmpegArgs.push("-filter_complex", filterComplex.join(";"));
    ffmpegArgs.push("-map", currentVStream);
    ffmpegArgs.push("-map", "[outa]");

    ffmpegArgs.push(
      "-progress", "pipe:1",
      "-c:v", "libx264",
      "-preset", preset,
      "-crf", "23",
      "-pix_fmt", "yuv420p",
      "-threads", "0",
      "-max_muxing_queue_size", "2048",
      "-c:a", "aac",
      "-b:a", "192k",
      "-t", targetTotalDuration.toFixed(3),
      "-movflags", "+faststart",
      outputPath
    );

    console.log(`FFmpeg spawn args for ${exportId}:`, ffmpegArgs.join(" "));

    const ffmpegProcess = spawn("ffmpeg", ffmpegArgs);
    job.process = ffmpegProcess;
    job.stage = "encoding";
    addJobLog(
      job,
      "info",
      "encode",
      `Encoding engine started with PID ${ffmpegProcess.pid}. Multi-threaded H.264 preset '${preset}'.`
    );

    let stdoutRemainder = "";
    let stderrRemainder = "";
    let lastLogFrame = 0;
    let lastLogTime = Date.now();

    ffmpegProcess.stdout.on("data", (data: Buffer) => {
      stdoutRemainder += data.toString();
      const lines = stdoutRemainder.split("\n");
      stdoutRemainder = lines.pop() || "";

      for (const line of lines) {
        const parts = line.trim().split("=");
        if (parts.length === 2) {
          const key = parts[0].trim();
          const val = parts[1].trim();

          if (key === "out_time_us") {
            const us = parseInt(val, 10);
            if (!isNaN(us)) {
              job.currentTime = Math.max(0, us / 1000000);
              job.progress = Math.min(99.5, Math.round((job.currentTime / targetTotalDuration) * 1000) / 10);
            }
          } else if (key === "out_time_ms") {
            const ms = parseInt(val, 10);
            if (!isNaN(ms) && !job.currentTime) {
              job.currentTime = Math.max(0, ms / 1000000);
              job.progress = Math.min(99.5, Math.round((job.currentTime / targetTotalDuration) * 1000) / 10);
            }
          } else if (key === "frame") {
            const f = parseInt(val, 10);
            if (!isNaN(f)) job.frame = f;
          } else if (key === "fps") {
            const parsedFps = parseFloat(val);
            if (!isNaN(parsedFps)) job.fps = parsedFps;
          } else if (key === "speed") {
            job.speed = val;
            const speedMultiplier = parseFloat(val.replace("x", ""));
            if (!isNaN(speedMultiplier) && speedMultiplier > 0) {
              const remainingSec = Math.max(0, targetTotalDuration - job.currentTime);
              job.etaSeconds = Math.round(remainingSec / speedMultiplier);
            }
          } else if (key === "bitrate") {
            job.bitrate = val;
          }
        }
      }

      job.updatedAt = Date.now();

      // Periodically log encoding heartbeat
      const now = Date.now();
      if (now - lastLogTime >= 3500 || (job.frame - lastLogFrame >= 120 && now - lastLogTime >= 2000)) {
        lastLogTime = now;
        lastLogFrame = job.frame;
        const etaText = job.etaSeconds ? `${Math.floor(job.etaSeconds / 60)}m ${job.etaSeconds % 60}s` : "calculating";
        addJobLog(
          job,
          "progress",
          "encode",
          `Frame ${job.frame}/${job.totalFrames} (${job.progress.toFixed(1)}%) • Speed: ${job.speed} • ${job.fps.toFixed(0)} FPS • ETA: ~${etaText}`
        );
      }
    });

    ffmpegProcess.stderr.on("data", (data: Buffer) => {
      stderrRemainder += data.toString();
      const lines = stderrRemainder.split("\n");
      stderrRemainder = lines.pop() || "";

      for (const line of lines) {
        const text = line.trim();
        if (!text) continue;
        if (text.startsWith("frame=") || text.startsWith("size=")) continue;
        if (text.includes("Error") || text.includes("Invalid") || text.includes("fail") || text.includes("cannot")) {
          addJobLog(job, "error", "encode", text);
        } else if (text.includes("warning") || text.includes("deprecated")) {
          addJobLog(job, "warn", "encode", text);
        }
      }
    });

    ffmpegProcess.on("close", (code) => {
      job.process = undefined;
      job.updatedAt = Date.now();

      if (code === 0 && fs.existsSync(outputPath)) {
        try {
          const stat = fs.statSync(outputPath);
          job.status = "completed";
          job.stage = "completed";
          job.progress = 100;
          job.currentTime = targetTotalDuration;
          job.frame = totalFrames;
          job.downloadUrl = `/exports/${outputFilename}`;
          job.filename = outputFilename;
          job.fileSizeMb = Math.round((stat.size / (1024 * 1024)) * 100) / 100;
          addJobLog(job, "info", "finalize", "Faststart container headers attached.");
          addJobLog(
            job,
            "info",
            "done",
            `Export successful! Total file size: ${job.fileSizeMb} MB (${formatJobDuration(targetTotalDuration)}).`
          );
          console.log(`Export ${exportId} completed successfully! Size: ${job.fileSizeMb}MB`);
        } catch (e: any) {
          job.status = "failed";
          job.stage = "failed";
          job.error = `Failed to stat output file: ${e.message}`;
          addJobLog(job, "error", "error", job.error);
        }
      } else if (job.status !== "cancelled") {
        job.status = "failed";
        job.stage = "failed";
        job.error = `FFmpeg exited with code ${code}. ${stderrRemainder.slice(-300)}`;
        addJobLog(job, "error", "error", job.error);
        console.error(`Export ${exportId} failed with code ${code}:\n`, stderrRemainder.slice(-1000));
      }
    });

    ffmpegProcess.on("error", (err) => {
      job.process = undefined;
      job.status = "failed";
      job.stage = "failed";
      job.error = err.message;
      job.updatedAt = Date.now();
      addJobLog(job, "error", "error", `Spawn error: ${err.message}`);
      console.error(`Export ${exportId} spawn error:`, err);
    });

    // Return immediate response with jobId for asynchronous polling (no connection timeout!)
    res.json({
      success: true,
      jobId: exportId,
      status: "processing",
      stage: "analyzing",
      totalDuration: targetTotalDuration,
      message: "Export rendering started in background",
    });
  } catch (err: any) {
    console.error("Export endpoint error:", err);
    res.status(500).json({ error: err.message || "Export initialization failed" });
  }
});

function formatJobDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  return `${mins}m ${secs}s`;
}

// Real-time Export Job Status Polling
app.get("/api/export/status/:jobId", (req, res) => {
  const job = exportJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: "Export job not found or expired" });
  }

  res.json({
    jobId: job.id,
    status: job.status,
    stage: job.stage,
    progress: job.progress,
    currentTime: job.currentTime,
    totalDuration: job.totalDuration,
    frame: job.frame,
    totalFrames: job.totalFrames,
    fps: job.fps,
    speed: job.speed,
    bitrate: job.bitrate,
    etaSeconds: job.etaSeconds,
    filename: job.filename,
    downloadUrl: job.downloadUrl,
    fileSizeMb: job.fileSizeMb,
    error: job.error,
    logs: job.logs,
  });
});

// Cancel active export job
app.post("/api/export/cancel/:jobId", (req, res) => {
  const job = exportJobs.get(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: "Export job not found" });
  }

  if (job.status === "processing" && job.process) {
    try {
      job.status = "cancelled";
      job.process.kill("SIGTERM");
      console.log(`Export job ${job.id} cancelled by user.`);
    } catch (e: any) {
      console.warn(`Error cancelling export job ${job.id}:`, e);
    }
  }

  res.json({ success: true, message: "Export cancelled" });
});

// Serve exported videos
app.get("/exports/:filename", (req, res) => {
  const filePath = path.join(EXPORT_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send("File not found");
  }
  res.download(filePath, req.params.filename);
});

app.get("/api/exports/:filename", (req, res) => {
  const filePath = path.join(EXPORT_DIR, req.params.filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).send("File not found");
  }
  res.download(filePath, req.params.filename);
});

// Serve uploaded files with streaming range support
app.use("/uploads", express.static(UPLOAD_DIR));
app.use("/api/uploads", express.static(UPLOAD_DIR));

// Start server with Vite middleware or static dist
async function startServer() {
  const isProduction =
    process.env.NODE_ENV === "production" ||
    process.argv[1]?.endsWith("dist/server.cjs") ||
    process.argv[1]?.endsWith("server.cjs");

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const host = process.env.HOST ?? "127.0.0.1";
  app.listen(PORT, host, () => {
    console.log(`Video Editor Server running on http://${host}:${PORT}`);
  });
}

startServer();
