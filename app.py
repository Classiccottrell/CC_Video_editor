"""
Video Editor - Python Backend (FastAPI + MoviePy / FFmpeg)
Run with: uvicorn app:app --reload --port 8000
"""

import os
import sys
import uuid
import shutil
import logging
import subprocess
from typing import List, Optional
from pathlib import Path

from fastapi import FastAPI, File, UploadFile, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("VideoEditorBackend")

app = FastAPI(title="Video Editor API", version="1.0.0")

# Enable CORS for local dev or different frontend origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Directories
BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
EXPORT_DIR = BASE_DIR / "exports"
VANILLA_DIR = BASE_DIR / "vanilla"
DIST_DIR = BASE_DIR / "dist"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
EXPORT_DIR.mkdir(parents=True, exist_ok=True)

# Pydantic models
class ResolutionModel(BaseModel):
    width: int = 1920
    height: int = 1080

class TimelineClipModel(BaseModel):
    id: str
    filename: str
    type: str  # 'image' or 'video'
    duration: float = 5.0
    fit: Optional[str] = "cover"  # 'cover' or 'contain'
    trimStart: Optional[float] = 0.0
    trimEnd: Optional[float] = None
    sourceDuration: Optional[float] = None
    loop: Optional[bool] = False

class TextOverlayModel(BaseModel):
    id: Optional[str] = None
    text: str
    startTime: float = 0.0
    duration: float = 3.0
    fontFamily: Optional[str] = "sans-serif"
    fontSize: Optional[int] = 48
    color: Optional[str] = "#ffffff"
    backgroundColor: Optional[str] = None
    position: Optional[str] = "center"  # 'top', 'center', 'bottom', 'custom'
    xPercent: Optional[float] = 50.0
    yPercent: Optional[float] = 50.0

class AudioTrackModel(BaseModel):
    filename: str
    volume: float = 1.0
    loop: bool = True
    trimStart: Optional[float] = 0.0
    trimEnd: Optional[float] = None
    sourceDuration: Optional[float] = None

class ExportRequestModel(BaseModel):
    clips: List[TimelineClipModel]
    audioTrack: Optional[AudioTrackModel] = None
    resolution: Optional[ResolutionModel] = ResolutionModel(width=1920, height=1080)
    fps: Optional[int] = 30
    textOverlays: Optional[List[TextOverlayModel]] = None


@app.get("/api/health")
@app.get("/health")
def health_check():
    return {"status": "ok", "engine": "moviepy/ffmpeg", "uploads": str(UPLOAD_DIR)}


@app.post("/api/upload")
@app.post("/upload")
async def upload_file(file: UploadFile = File(...)):
    """
    Upload media files (.jpg, .png, .mp4, .mp3, .wav)
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="Filename missing")

    ext = Path(file.filename).suffix.lower()
    allowed_exts = {".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".webm", ".mp3", ".wav", ".m4a", ".ogg"}
    if ext not in allowed_exts:
        raise HTTPException(status_code=400, detail=f"Unsupported file extension: {ext}")

    file_id = str(uuid.uuid4())[:8]
    safe_name = f"{file_id}_{Path(file.filename).name}"
    save_path = UPLOAD_DIR / safe_name

    with open(save_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Determine file type
    media_type = "video"
    if ext in {".jpg", ".jpeg", ".png", ".webp"}:
        media_type = "image"
    elif ext in {".mp3", ".wav", ".m4a", ".ogg"}:
        media_type = "audio"

    # Inspect media duration/dimensions if ffprobe available
    duration = 5.0 if media_type == "image" else 0.0
    width = 1920 if media_type == "image" else None
    height = 1080 if media_type == "image" else None

    try:
        cmd = [
            "ffprobe", "-v", "error",
            "-show_entries", "format=duration:stream=width,height",
            "-of", "default=noprint_wrappers=1",
            str(save_path)
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=True)
        for line in res.stdout.strip().split("\n"):
            if line.startswith("duration="):
                dur_str = line.split("=")[1].strip()
                if dur_str and dur_str != "N/A":
                    duration = round(float(dur_str), 2)
            elif line.startswith("width=") and not width:
                width = int(line.split("=")[1].strip())
            elif line.startswith("height=") and not height:
                height = int(line.split("=")[1].strip())
    except Exception as e:
        logger.warning(f"ffprobe inspection warning: {e}")

    return {
        "success": True,
        "id": file_id,
        "filename": safe_name,
        "originalName": file.filename,
        "type": media_type,
        "duration": duration,
        "width": width,
        "height": height,
        "url": f"/uploads/{safe_name}"
    }


def render_with_moviepy(req: ExportRequestModel, output_path: Path):
    """
    Render timeline using MoviePy library.
    """
    from moviepy.editor import (
        ImageClip,
        VideoFileClip,
        AudioFileClip,
        concatenate_videoclips,
        afx,
        vfx,
    )

    w = req.resolution.width if req.resolution else 1920
    h = req.resolution.height if req.resolution else 1080
    fps = req.fps or 30

    processed_clips = []
    total_duration = 0.0

    for item in req.clips:
        clip_path = UPLOAD_DIR / item.filename
        if not clip_path.exists():
            # Check if it is a sample file in public/samples
            sample_candidate = BASE_DIR / "public" / "samples" / item.filename
            if sample_candidate.exists():
                clip_path = sample_candidate
            else:
                raise FileNotFoundError(f"Media file not found: {item.filename}")

        if item.type == "image":
            duration = max(0.5, float(item.duration or 5.0))
            clip = ImageClip(str(clip_path)).set_duration(duration)
            clip = clip.resize(height=h) if clip.w / clip.h > w / h else clip.resize(width=w)
            clip = clip.on_color(size=(w, h), color=(0, 0, 0), pos="center")
            clip = clip.set_fps(fps)
            processed_clips.append(clip)
            total_duration += duration
        else:
            clip = VideoFileClip(str(clip_path))
            # Trimming support
            trim_start = max(0.0, float(item.trimStart or 0.0))
            trim_end = float(item.trimEnd) if item.trimEnd is not None else clip.duration
            trim_end = min(clip.duration, max(trim_start + 0.1, trim_end))
            clip = clip.subclip(trim_start, trim_end)

            # Looping support
            target_dur = max(0.2, float(item.duration or 5.0))
            if (item.loop or target_dur > clip.duration + 0.05) and target_dur > clip.duration:
                clip = vfx.loop(clip, duration=target_dur)

            clip = clip.resize(height=h) if clip.w / clip.h > w / h else clip.resize(width=w)
            clip = clip.on_color(size=(w, h), color=(0, 0, 0), pos="center")
            clip = clip.set_fps(fps)
            processed_clips.append(clip)
            total_duration += clip.duration

    if not processed_clips:
        raise ValueError("No valid visual clips to concatenate.")

    final_video = concatenate_videoclips(processed_clips, method="compose")

    # Handle audio overlay
    if req.audioTrack and req.audioTrack.filename:
        audio_path = UPLOAD_DIR / req.audioTrack.filename
        if not audio_path.exists():
            sample_cand = BASE_DIR / "public" / "samples" / req.audioTrack.filename
            if sample_cand.exists():
                audio_path = sample_cand

        if audio_path.exists():
            audio_clip = AudioFileClip(str(audio_path))
            # Audio trimming support
            a_trim_start = max(0.0, float(req.audioTrack.trimStart or 0.0))
            a_trim_end = float(req.audioTrack.trimEnd) if req.audioTrack.trimEnd is not None else audio_clip.duration
            a_trim_end = min(audio_clip.duration, max(a_trim_start + 0.1, a_trim_end))
            audio_clip = audio_clip.subclip(a_trim_start, a_trim_end)

            vol = float(req.audioTrack.volume) if req.audioTrack.volume is not None else 1.0
            if vol != 1.0:
                audio_clip = audio_clip.volumex(vol)

            if req.audioTrack.loop and audio_clip.duration < final_video.duration:
                audio_clip = afx.audio_loop(audio_clip, duration=final_video.duration)
            else:
                audio_clip = audio_clip.subclip(0, min(audio_clip.duration, final_video.duration))

            final_video = final_video.set_audio(audio_clip)

    final_video.write_videofile(
        str(output_path),
        fps=fps,
        codec="libx264",
        audio_codec="aac",
        threads=4,
        logger=None,
    )

    # Clean up clips
    for c in processed_clips:
        try:
            c.close()
        except Exception:
            pass
    final_video.close()


def render_with_ffmpeg(req: ExportRequestModel, output_path: Path):
    """
    Direct high-speed, memory-safe FFmpeg engine optimized for long videos (30m+).
    """
    w = req.resolution.width if req.resolution else 1920
    h = req.resolution.height if req.resolution else 1080
    fps = req.fps or 30

    input_args = []
    filter_parts = []
    visual_duration = 0.0
    input_idx = 0

    # Prepare inputs and filter graph
    for idx, item in enumerate(req.clips):
        clip_path = UPLOAD_DIR / item.filename
        if not clip_path.exists():
            sample_cand = BASE_DIR / "public" / "samples" / item.filename
            if sample_cand.exists():
                clip_path = sample_cand
            else:
                raise FileNotFoundError(f"Media file not found: {item.filename}")

        if item.type == "image":
            dur = max(0.5, float(item.duration or 5.0))
            input_args.extend(["-loop", "1", "-t", str(dur), "-i", str(clip_path)])
            visual_duration += dur
            filter_parts.append(
                f"[{input_idx}:v]scale={w}:{h}:force_original_aspect_ratio=decrease,"
                f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps={fps}[v{idx}]"
            )
            input_idx += 1
        else:
            # Video trimming and looping support
            trim_start = max(0.0, float(item.trimStart or 0.0))
            has_trim_end = item.trimEnd is not None and float(item.trimEnd) > trim_start
            target_dur = max(0.2, float(item.duration or 5.0))

            if has_trim_end:
                trim_end = float(item.trimEnd)
                seg_dur = max(0.1, trim_end - trim_start)
            else:
                seg_dur = max(0.1, float(item.sourceDuration or target_dur))
                trim_end = trim_start + seg_dur

            is_looped = bool(item.loop or target_dur > seg_dur + 0.05)

            if is_looped:
                # Untrimmed clips use demuxer -stream_loop to prevent FFmpeg OOM on long 30m+ exports
                if trim_start <= 0.01 and not has_trim_end:
                    input_args.extend(["-stream_loop", "-1", "-i", str(clip_path)])
                    v_filter = (
                        f"[{input_idx}:v]trim=duration={target_dur:.3f},"
                        f"setpts=PTS-STARTPTS,"
                        f"scale={w}:{h}:force_original_aspect_ratio=decrease,"
                        f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps={fps}[v{idx}]"
                    )
                else:
                    input_args.extend(["-i", str(clip_path)])
                    loop_frames = max(1, min(600, int(round(seg_dur * fps))))
                    v_filter = (
                        f"[{input_idx}:v]trim=start={trim_start:.3f}:end={trim_end:.3f},"
                        f"setpts=PTS-STARTPTS,"
                        f"fps={fps},"
                        f"loop=loop=-1:size={loop_frames}:start=0,"
                        f"trim=duration={target_dur:.3f},"
                        f"setpts=PTS-STARTPTS,"
                        f"scale={w}:{h}:force_original_aspect_ratio=decrease,"
                        f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1[v{idx}]"
                    )
                visual_duration += target_dur
            else:
                actual_dur = seg_dur if has_trim_end else target_dur
                input_args.extend(["-i", str(clip_path)])
                v_filter = (
                    f"[{input_idx}:v]trim=start={trim_start:.3f}:end={trim_end:.3f},"
                    f"setpts=PTS-STARTPTS,"
                    f"scale={w}:{h}:force_original_aspect_ratio=decrease,"
                    f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps={fps}[v{idx}]"
                )
                visual_duration += actual_dur

            filter_parts.append(v_filter)
            input_idx += 1

    # Concat visual streams
    v_inputs = "".join(f"[v{i}]" for i in range(len(req.clips)))
    current_v_stream = "[concatv]"
    filter_parts.append(f"{v_inputs}concat=n={len(req.clips)}:v=1:a=0{current_v_stream}")

    # Determine total target duration (including audio track length)
    audio_dur = 0.0
    if req.audioTrack and req.audioTrack.filename:
        a_trim_start = max(0.0, float(req.audioTrack.trimStart or 0.0))
        a_trim_end = float(req.audioTrack.trimEnd) if req.audioTrack.trimEnd is not None else float(req.audioTrack.sourceDuration or 0.0)
        if a_trim_end > a_trim_start:
            audio_dur = a_trim_end - a_trim_start

    total_target_duration = max(visual_duration, audio_dur, 0.1)

    # If visual stream is shorter than total target duration, extend/loop it
    if visual_duration < total_target_duration - 0.1 and len(req.clips) > 0:
        extend_v = "[extendedv]"
        filter_parts.append(
            f"{current_v_stream}loop=loop=-1:size={min(900, int(round(visual_duration * fps)))}:start=0,"
            f"trim=duration={total_target_duration:.3f},setpts=PTS-STARTPTS{extend_v}"
        )
        current_v_stream = extend_v

    # Process Text Overlays
    if req.textOverlays:
        for t_idx, overlay in enumerate(req.textOverlays):
            if not overlay.text or not overlay.text.strip():
                continue
            next_v_stream = f"[txtv{t_idx}]"

            font_file = "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"
            if overlay.fontFamily == "serif":
                font_file = "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf"
            elif overlay.fontFamily == "monospace":
                font_file = "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"
            elif overlay.fontFamily == "impact":
                font_file = "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf"

            x_expr = "(w-text_w)/2"
            y_expr = "(h-text_h)/2"
            if overlay.position == "top":
                y_expr = str(int(h * 0.08))
            elif overlay.position == "bottom":
                y_expr = f"h-text_h-{int(h * 0.08)}"
            elif overlay.position == "custom":
                x_pct = overlay.xPercent if overlay.xPercent is not None else 50.0
                y_pct = overlay.yPercent if overlay.yPercent is not None else 50.0
                x_expr = f"(w*{x_pct / 100.0:.3f})-text_w/2"
                y_expr = f"(h*{y_pct / 100.0:.3f})-text_h/2"

            start_t = max(0.0, float(overlay.startTime or 0.0))
            end_t = start_t + max(0.1, float(overlay.duration or 3.0))
            enable_expr = f"between(t\\,{start_t:.2f}\\,{end_t:.2f})"

            clean_text = overlay.text.replace("\\", "\\\\").replace("'", "\\'").replace(":", "\\:").replace("%", "\\%")
            font_color = "white"
            if overlay.color:
                font_color = f"0x{overlay.color[1:]}" if overlay.color.startswith("#") else overlay.color
            font_size = int((overlay.fontSize or 48) * (h / 1080.0))

            drawtext_str = (
                f"drawtext=fontfile='{font_file}':text='{clean_text}':"
                f"fontsize={font_size}:fontcolor={font_color}:"
                f"x={x_expr}:y={y_expr}:borderw=2:bordercolor=black@0.8:enable='{enable_expr}'"
            )
            if overlay.backgroundColor and overlay.backgroundColor != "transparent":
                drawtext_str += ":box=1:boxcolor=black@0.6:boxborderw=12"

            filter_parts.append(f"{current_v_stream}{drawtext_str}{next_v_stream}")
            current_v_stream = next_v_stream

    cmd = ["ffmpeg", "-y"] + input_args

    # Audio track input
    has_audio = False
    audio_idx = input_idx
    if req.audioTrack and req.audioTrack.filename:
        audio_path = UPLOAD_DIR / req.audioTrack.filename
        if not audio_path.exists():
            sample_cand = BASE_DIR / "public" / "samples" / req.audioTrack.filename
            if sample_cand.exists():
                audio_path = sample_cand

        if audio_path.exists():
            vol = float(req.audioTrack.volume if req.audioTrack.volume is not None else 1.0)
            a_trim_start = max(0.0, float(req.audioTrack.trimStart or 0.0))
            a_has_trim_end = req.audioTrack.trimEnd is not None and float(req.audioTrack.trimEnd) > a_trim_start

            if req.audioTrack.loop:
                # Stream loop avoids massive aloop buffer
                cmd.extend(["-stream_loop", "-1", "-i", str(audio_path)])
                filter_parts.append(
                    f"[{audio_idx}:a]atrim=start={a_trim_start:.3f}:duration={total_target_duration:.3f},"
                    f"asetpts=PTS-STARTPTS,volume={vol}[outa]"
                )
            else:
                cmd.extend(["-i", str(audio_path)])
                atrim_filter = f"atrim=start={a_trim_start:.3f}"
                if a_has_trim_end:
                    atrim_filter += f":end={float(req.audioTrack.trimEnd):.3f}"
                atrim_filter += f",asetpts=PTS-STARTPTS,volume={vol}"
                filter_parts.append(f"[{audio_idx}:a]{atrim_filter}[outa]")
            has_audio = True

    if not has_audio:
        filter_parts.append("anullsrc=channel_layout=stereo:sample_rate=44100[outa]")

    cmd.extend(["-filter_complex", ";".join(filter_parts)])
    cmd.extend(["-map", current_v_stream])
    cmd.extend(["-map", "[outa]"])

    preset = "veryfast" if total_target_duration >= 600 else "fast"

    cmd.extend([
        "-c:v", "libx264",
        "-preset", preset,
        "-crf", "23",
        "-pix_fmt", "yuv420p",
        "-threads", "0",
        "-c:a", "aac",
        "-b:a", "192k",
        "-t", f"{total_target_duration:.3f}",
        "-movflags", "+faststart",
        str(output_path)
    ])

    logger.info("Executing FFmpeg command: %s", " ".join(cmd))
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        logger.error("FFmpeg error:\n%s", res.stderr)
        raise RuntimeError(f"FFmpeg render error: {res.stderr[-500:]}")


# In-memory export jobs tracking
py_export_jobs = {}

@app.post("/api/export")
@app.post("/export")
async def export_video(req: ExportRequestModel):
    """
    Concatenate visual clips, overlay audio, and render final .mp4 video.
    Optimized for long video exports (30+ minutes) with high-speed direct FFmpeg.
    """
    if not req.clips:
        raise HTTPException(status_code=400, detail="Timeline is empty. Please add at least one clip.")

    export_id = f"video_{uuid.uuid4().hex[:10]}"
    output_filename = f"{export_id}.mp4"
    output_path = EXPORT_DIR / output_filename

    # For long videos (> 60s), direct FFmpeg is required to avoid Python MoviePy memory exhaustion (OOM)
    try:
        logger.info("Rendering with optimized FFmpeg engine...")
        render_with_ffmpeg(req, output_path)
    except Exception as err:
        logger.exception("FFmpeg rendering failed: %s", err)
        raise HTTPException(status_code=500, detail=f"Rendering failed: {str(err)}")

    if not output_path.exists() or output_path.stat().st_size == 0:
        raise HTTPException(status_code=500, detail="Failed to generate output video file.")

    file_size_mb = round(output_path.stat().st_size / (1024 * 1024), 2)

    return {
        "success": True,
        "jobId": export_id,
        "filename": output_filename,
        "downloadUrl": f"/exports/{output_filename}",
        "fileSizeMb": file_size_mb,
        "message": "Video successfully rendered!"
    }


@app.get("/exports/{filename}")
@app.get("/api/exports/{filename}")
async def get_rendered_video(filename: str):
    file_path = EXPORT_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(
        str(file_path),
        media_type="video/mp4",
        filename=filename,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


@app.get("/uploads/{filename}")
@app.get("/api/uploads/{filename}")
async def get_uploaded_media(filename: str):
    file_path = UPLOAD_DIR / filename
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Media not found")
    return FileResponse(str(file_path))


# Serve static frontend
# If the compiled React frontend (dist/) exists, serve it at /
# Keep /vanilla accessible as well
if VANILLA_DIR.exists():
    app.mount("/vanilla", StaticFiles(directory=str(VANILLA_DIR), html=True), name="vanilla_static")

if DIST_DIR.exists() and (DIST_DIR / "index.html").exists():
    logger.info("Serving modern React frontend from dist/ at /")
    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="static")
elif VANILLA_DIR.exists():
    logger.info("Serving vanilla frontend from vanilla/ at /")
    app.mount("/", StaticFiles(directory=str(VANILLA_DIR), html=True), name="static")

if __name__ == "__main__":
    import uvicorn
    print("🚀 Starting Video Editor Backend on http://localhost:8000")
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
