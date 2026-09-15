import express from "express";
import path from "path";
import fs from "fs";
import { spawn } from "child_process";
import multer from "multer";
import { createServer as createViteServer } from "vite";

const app = express();
const PORT = 3000;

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

// Timeline Video Render Export
app.post("/api/export", async (req, res) => {
  try {
    const { clips, audioTrack, resolution, fps = 30 } = req.body;

    if (!clips || !Array.isArray(clips) || clips.length === 0) {
      return res.status(400).json({ error: "No clips provided in timeline." });
    }

    const targetWidth = resolution?.width || 1920;
    const targetHeight = resolution?.height || 1080;
    const targetFps = fps || 30;

    const exportId = `export_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const outputFilename = `${exportId}.mp4`;
    const outputPath = path.join(EXPORT_DIR, outputFilename);

    console.log(`Starting export ${exportId} with ${clips.length} clips...`);

    // Prepare inputs and filter graph
    const ffmpegArgs: string[] = ["-y"];
    const filterComplex: string[] = [];
    let totalVisualDuration = 0;

    for (let i = 0; i < clips.length; i++) {
      const clip = clips[i];
      let filePath = path.join(UPLOAD_DIR, clip.filename);

      if (!fs.existsSync(filePath)) {
        const samplePath = path.join(SAMPLE_DIR, clip.filename);
        if (fs.existsSync(samplePath)) {
          filePath = samplePath;
        } else {
          return res.status(404).json({ error: `Media asset not found: ${clip.filename}` });
        }
      }

      const dur = Math.max(0.5, parseFloat(clip.duration || 5));
      totalVisualDuration += dur;

      if (clip.type === "image") {
        ffmpegArgs.push("-loop", "1", "-t", String(dur), "-i", filePath);
      } else {
        ffmpegArgs.push("-i", filePath);
      }

      // Scale, pad (letterbox/pillarbox) to target aspect ratio and uniform fps
      filterComplex.push(
        `[${i}:v]scale=${targetWidth}:${targetHeight}:force_original_aspect_ratio=decrease,pad=${targetWidth}:${targetHeight}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${targetFps}[v${i}]`
      );
    }

    // Concat visual streams
    const vInputs = clips.map((_, i) => `[v${i}]`).join("");
    filterComplex.push(`${vInputs}concat=n=${clips.length}:v=1:a=0[outv]`);

    // Audio input handling
    let hasAudio = false;
    const audioIndex = clips.length;

    if (audioTrack && audioTrack.filename) {
      let audioPath = path.join(UPLOAD_DIR, audioTrack.filename);
      if (!fs.existsSync(audioPath)) {
        const sampleAudio = path.join(SAMPLE_DIR, audioTrack.filename);
        if (fs.existsSync(sampleAudio)) {
          audioPath = sampleAudio;
        }
      }

      if (fs.existsSync(audioPath)) {
        ffmpegArgs.push("-i", audioPath);
        const volume = typeof audioTrack.volume === "number" ? audioTrack.volume : 1.0;
        if (audioTrack.loop) {
          filterComplex.push(`[${audioIndex}:a]aloop=loop=-1:size=2e+09,volume=${volume}[outa]`);
        } else {
          filterComplex.push(`[${audioIndex}:a]volume=${volume}[outa]`);
        }
        hasAudio = true;
      }
    }

    ffmpegArgs.push("-filter_complex", filterComplex.join(";"));
    ffmpegArgs.push("-map", "[outv]");

    if (hasAudio) {
      ffmpegArgs.push("-map", "[outa]");
    } else {
      // Add silent audio so exported video has proper stereo track
      ffmpegArgs.push(
        "-f", "lavfi",
        "-i", "anullsrc=channel_layout=stereo:sample_rate=44100",
        "-shortest"
      );
    }

    ffmpegArgs.push(
      "-c:v", "libx264",
      "-preset", "fast",
      "-crf", "22",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "192k",
      "-t", String(totalVisualDuration),
      "-movflags", "+faststart",
      outputPath
    );

    console.log("FFmpeg invocation args:", ffmpegArgs.join(" "));

    const ffmpegProcess = spawn("ffmpeg", ffmpegArgs);
    let stderrData = "";

    ffmpegProcess.stderr.on("data", (data) => {
      stderrData += data.toString();
    });

    await new Promise<void>((resolve, reject) => {
      ffmpegProcess.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          console.error("FFmpeg failure log:\n", stderrData.slice(-1000));
          reject(new Error(`FFmpeg exited with code ${code}`));
        }
      });
      ffmpegProcess.on("error", reject);
    });

    const stat = fs.statSync(outputPath);
    const fileSizeMb = Math.round((stat.size / (1024 * 1024)) * 100) / 100;

    res.json({
      success: true,
      filename: outputFilename,
      downloadUrl: `/exports/${outputFilename}`,
      fileSizeMb,
      duration: totalVisualDuration,
      resolution: { width: targetWidth, height: targetHeight },
      message: "Video successfully rendered!",
    });
  } catch (err: any) {
    console.error("Export error:", err);
    res.status(500).json({ error: err.message || "Export failed" });
  }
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
  if (process.env.NODE_ENV !== "production") {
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

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Video Editor Server running on http://localhost:${PORT}`);
  });
}

startServer();
