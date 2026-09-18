import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Code2,
  Terminal,
  FileCode,
  Download,
  BookOpen,
} from 'lucide-react';

interface CodeViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CodeViewerModal: React.FC<CodeViewerModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'app.py' | 'requirements.txt' | 'index.html' | 'style.css' | 'script.js' | 'README.md'>('app.py');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const appPyContent = `"""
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

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI(title="Video Editor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
EXPORT_DIR = BASE_DIR / "exports"
VANILLA_DIR = BASE_DIR / "vanilla"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
EXPORT_DIR.mkdir(parents=True, exist_ok=True)

class TimelineClipModel(BaseModel):
    id: str
    filename: str
    type: str  # 'image' or 'video'
    duration: float = 5.0

class AudioTrackModel(BaseModel):
    filename: str
    volume: float = 1.0
    loop: bool = True

class ExportRequestModel(BaseModel):
    clips: List[TimelineClipModel]
    audioTrack: Optional[AudioTrackModel] = None
    resolution: Optional[dict] = {"width": 1920, "height": 1080}
    fps: Optional[int] = 30

@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    file_id = str(uuid.uuid4())[:8]
    safe_name = f"{file_id}_{Path(file.filename).name}"
    save_path = UPLOAD_DIR / safe_name

    with open(save_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    ext = Path(file.filename).suffix.lower()
    media_type = "image" if ext in {".jpg", ".jpeg", ".png", ".webp"} else "video" if ext in {".mp4", ".mov"} else "audio"

    return {
        "success": True,
        "id": file_id,
        "filename": safe_name,
        "originalName": file.filename,
        "type": media_type,
        "duration": 5.0 if media_type == "image" else 0.0,
        "url": f"/uploads/{safe_name}"
    }

@app.post("/api/export")
async def export_video(req: ExportRequestModel):
    # Uses MoviePy (with fallback to direct FFmpeg)
    from moviepy.editor import ImageClip, VideoFileClip, AudioFileClip, concatenate_videoclips, afx

    w = req.resolution.get("width", 1920)
    h = req.resolution.get("height", 1080)
    fps = req.fps or 30

    processed_clips = []
    for item in req.clips:
        clip_path = UPLOAD_DIR / item.filename
        if item.type == "image":
            clip = ImageClip(str(clip_path)).set_duration(item.duration)
        else:
            clip = VideoFileClip(str(clip_path))
        clip = clip.resize(height=h) if clip.w / clip.h > w / h else clip.resize(width=w)
        clip = clip.on_color(size=(w, h), color=(0, 0, 0), pos="center").set_fps(fps)
        processed_clips.append(clip)

    final_video = concatenate_videoclips(processed_clips, method="compose")

    if req.audioTrack and req.audioTrack.filename:
        audio_path = UPLOAD_DIR / req.audioTrack.filename
        if audio_path.exists():
            audio_clip = AudioFileClip(str(audio_path)).volumex(req.audioTrack.volume)
            if req.audioTrack.loop:
                audio_clip = afx.audio_loop(audio_clip, duration=final_video.duration)
            final_video = final_video.set_audio(audio_clip)

    out_name = f"video_{uuid.uuid4().hex[:8]}.mp4"
    out_path = EXPORT_DIR / out_name
    final_video.write_videofile(str(out_path), fps=fps, codec="libx264", audio_codec="aac")

    return {"success": True, "filename": out_name, "downloadUrl": f"/exports/{out_name}"}

@app.get("/exports/{filename}")
async def get_video(filename: str):
    return FileResponse(str(EXPORT_DIR / filename), media_type="video/mp4", filename=filename)

if VANILLA_DIR.exists():
    app.mount("/", StaticFiles(directory=str(VANILLA_DIR), html=True), name="static")`;

  const requirementsContent = `fastapi>=0.110.0
uvicorn[standard]>=0.28.0
python-multipart>=0.0.9
moviepy>=1.0.3,<2.0.0
pydantic>=2.0.0`;

  const readmeContent = `# Video Editor Setup Guide

## 1. Prerequisites
Install FFmpeg on your system:
- macOS: brew install ffmpeg
- Windows: winget install Gyan.FFmpeg
- Ubuntu/Debian: sudo apt update && sudo apt install -y ffmpeg

## 2. Python Environment
python3 -m venv venv
source venv/bin/activate  # On Windows: .\\venv\\Scripts\\Activate.ps1
pip install -r requirements.txt

## 3. Run FastAPI Backend
uvicorn app:app --reload --port 8000

Visit: http://localhost:8000 in your browser!`;

  const getFileContent = () => {
    switch (activeTab) {
      case 'app.py':
        return appPyContent;
      case 'requirements.txt':
        return requirementsContent;
      case 'README.md':
        return readmeContent;
      case 'index.html':
        return '<!-- Available in /vanilla/index.html -->\n<!DOCTYPE html>\n<html>\n  ...\n</html>';
      case 'style.css':
        return '/* Available in /vanilla/style.css */\n:root {\n  --bg-primary: #090a0f;\n  ...\n}';
      case 'script.js':
        return '// Available in /vanilla/script.js\nconst API_BASE = "http://localhost:8000";\n...';
      default:
        return '';
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getFileContent());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-3xl h-[80vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-neutral-100 text-sm">
                Python Backend & Local Project Files
              </h3>
              <p className="text-xs text-neutral-400">
                app.py (FastAPI + MoviePy), requirements.txt, and local instructions
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/40">
          <div className="flex gap-1 overflow-x-auto">
            {(['app.py', 'requirements.txt', 'README.md', 'index.html', 'style.css', 'script.js'] as const).map(
              (tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors flex items-center gap-1.5 ${
                    activeTab === tab
                      ? 'bg-neutral-800 text-white font-medium shadow-sm border border-neutral-700'
                      : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>{tab}</span>
                </button>
              )
            )}
          </div>

          <button
            onClick={handleCopy}
            className="text-xs text-neutral-300 hover:text-white bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied!' : 'Copy File'}</span>
          </button>
        </div>

        {/* Code Content */}
        <div className="flex-1 p-4 bg-neutral-950 overflow-auto font-mono text-xs text-neutral-300 leading-relaxed selection:bg-emerald-500/30">
          <pre className="whitespace-pre-wrap">{getFileContent()}</pre>
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 border-t border-neutral-800 bg-neutral-900/90 flex items-center justify-between text-xs text-neutral-400">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <span>
              Files are saved in your project repository ready to run locally with Python.
            </span>
          </div>
          <div className="font-mono text-neutral-400">
            uvicorn app:app --port 8000
          </div>
        </div>
      </div>
    </div>
  );
};
