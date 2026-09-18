// Video Editor - Frontend Logic
const API_BASE = window.location.port === "8000" ? "" : "";

// State
let mediaPool = [];
let timelineClips = [];
let selectedAudioId = "";
let isPlaying = false;
let currentTime = 0;
let totalDuration = 0;
let playbackTimer = null;

// DOM Elements
const dropZone = document.getElementById("drop-zone");
const fileInput = document.getElementById("file-input");
const mediaList = document.getElementById("media-list");
const visualTrack = document.getElementById("visual-track");
const audioSelect = document.getElementById("audio-select");
const audioVolume = document.getElementById("audio-volume");
const previewCanvas = document.getElementById("preview-canvas");
const ctx = previewCanvas.getContext("2d");
const btnPlayPause = document.getElementById("btn-play-pause");
const btnExport = document.getElementById("btn-export");
const scrubber = document.getElementById("scrubber");
const timeDisplay = document.getElementById("time-display");
const exportModal = document.getElementById("export-modal");
const exportStatus = document.getElementById("export-status");
const progressBarFill = document.getElementById("progress-bar-fill");
const exportResult = document.getElementById("export-result");
const downloadLink = document.getElementById("download-link");

// Audio Player element for preview
const previewAudio = new Audio();
previewAudio.loop = true;

// Setup Drag & Drop Upload
dropZone.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (e) => handleFiles(e.target.files));

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});

dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  if (e.dataTransfer.files.length) {
    handleFiles(e.dataTransfer.files);
  }
});

async function handleFiles(files) {
  for (const file of files) {
    const formData = new FormData();
    formData.append("file", file);

    // Optimistic local URL for immediate preview
    const localUrl = URL.createObjectURL(file);
    const ext = file.name.split(".").pop().toLowerCase();
    let type = "video";
    if (["jpg", "jpeg", "png", "webp"].includes(ext)) type = "image";
    else if (["mp3", "wav", "m4a", "ogg"].includes(ext)) type = "audio";

    const tempId = "media_" + Math.random().toString(36).substring(2, 9);
    const mediaObj = {
      id: tempId,
      filename: file.name,
      originalName: file.name,
      type,
      duration: type === "image" ? 5 : 0,
      url: localUrl,
      file,
    };

    mediaPool.push(mediaObj);
    renderMediaPool();

    // Upload to backend
    try {
      const res = await fetch(`${API_BASE}/api/upload`, {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        mediaObj.filename = data.filename;
        mediaObj.duration = data.duration || mediaObj.duration;
        mediaObj.url = data.url;
        renderMediaPool();
      }
    } catch (err) {
      console.warn("Server upload failed, using local blob:", err);
    }
  }
}

function renderMediaPool() {
  mediaList.innerHTML = "";
  if (mediaPool.length === 0) {
    mediaList.innerHTML = '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:20px;">No media uploaded yet.</p>';
    return;
  }

  mediaPool.forEach((item) => {
    const el = document.createElement("div");
    el.className = "media-item";
    el.draggable = true;

    el.ondragstart = (e) => {
      e.dataTransfer.setData("text/plain", JSON.stringify(item));
    };

    const badgeClass = item.type === "image" ? "badge-image" : item.type === "video" ? "badge-video" : "badge-audio";

    el.innerHTML = `
      <div class="media-thumb">
        ${item.type === "image" ? `<img src="${item.url}" style="width:100%;height:100%;object-fit:cover;">` : item.type === "video" ? "🎬" : "🎵"}
      </div>
      <div class="media-info">
        <div class="media-name" title="${item.originalName}">${item.originalName}</div>
        <div class="media-meta">
          <span class="badge ${badgeClass}">${item.type}</span>
          ${item.duration ? `<span>${item.duration.toFixed(1)}s</span>` : ""}
        </div>
      </div>
      <button class="btn-add-timeline" onclick="addToTimeline('${item.id}')">+ Add</button>
    `;

    mediaList.appendChild(el);
  });

  updateAudioSelect();
}

window.addToTimeline = function(mediaId) {
  const item = mediaPool.find((m) => m.id === mediaId);
  if (!item) return;

  if (item.type === "audio") {
    selectedAudioId = item.id;
    updateAudioSelect();
    return;
  }

  timelineClips.push({
    timelineId: "tl_" + Math.random().toString(36).substring(2, 9),
    mediaId: item.id,
    filename: item.filename,
    originalName: item.originalName,
    type: item.type,
    duration: item.duration || 5,
    sourceDuration: item.duration || 5,
    loop: false,
    url: item.url,
  });

  updateTimeline();
};

function updateAudioSelect() {
  const audioTracks = mediaPool.filter((m) => m.type === "audio");
  audioSelect.innerHTML = '<option value="">(No Background Audio)</option>';
  audioTracks.forEach((track) => {
    const opt = document.createElement("option");
    opt.value = track.id;
    opt.textContent = track.originalName;
    if (track.id === selectedAudioId) opt.selected = true;
    audioSelect.appendChild(opt);
  });

  const selectedTrack = mediaPool.find((m) => m.id === selectedAudioId);
  const infoEl = document.getElementById("audio-duration-info");
  const waveEl = document.getElementById("audio-waveform-bar");

  if (selectedTrack) {
    const durStr = selectedTrack.duration ? `${selectedTrack.duration.toFixed(1)}s` : "Loaded";
    if (infoEl) infoEl.textContent = `Duration: ${durStr} • ${selectedTrack.originalName}`;
    if (waveEl) {
      waveEl.innerHTML = "";
      for (let i = 0; i < 48; i++) {
        const bar = document.createElement("div");
        const heightPct = Math.floor(20 + Math.sin(i * 0.4) * 40 + Math.random() * 35);
        bar.style.width = "4px";
        bar.style.height = `${heightPct}%`;
        bar.style.backgroundColor = i % 2 === 0 ? "#10b981" : "#34d399";
        bar.style.borderRadius = "1px";
        bar.style.flexShrink = "0";
        waveEl.appendChild(bar);
      }
    }
  } else {
    if (infoEl) infoEl.textContent = "No audio selected";
    if (waveEl) waveEl.innerHTML = '<span style="font-size:0.65rem;color:var(--text-muted);padding-left:4px;">Select an audio track above to preview waveform</span>';
  }

  audioSelect.onchange = (e) => {
    selectedAudioId = e.target.value;
    updateAudioSelect();
    updateTimeline();
  };
}

// Timeline Drag to Reorder & Drop Zone
visualTrack.addEventListener("dragover", (e) => {
  e.preventDefault();
  visualTrack.style.background = "rgba(99, 102, 241, 0.05)";
});

visualTrack.addEventListener("dragleave", () => {
  visualTrack.style.background = "";
});

visualTrack.addEventListener("drop", (e) => {
  e.preventDefault();
  visualTrack.style.background = "";
  try {
    const raw = e.dataTransfer.getData("text/plain");
    if (!raw) return;
    const item = JSON.parse(raw);
    if (item.type === "audio") {
      selectedAudioId = item.id;
      updateAudioSelect();
      updateTimeline();
    } else {
      timelineClips.push({
        timelineId: "tl_" + Math.random().toString(36).substring(2, 9),
        mediaId: item.id,
        filename: item.filename,
        originalName: item.originalName,
        type: item.type,
        duration: item.duration || 5,
        sourceDuration: item.duration || 5,
        loop: false,
        url: item.url,
      });
      updateTimeline();
    }
  } catch (err) {
    console.error("Drop error:", err);
  }
});

let activeLoopClipIndex = null;

window.openLoopModal = function(index) {
  activeLoopClipIndex = index;
  const clip = timelineClips[index];
  if (!clip) return;

  const srcDur = clip.sourceDuration || clip.duration || 10;
  const modal = document.getElementById("loop-modal");
  const title = document.getElementById("loop-modal-title");
  const orig = document.getElementById("loop-modal-orig");
  const secInput = document.getElementById("loop-modal-seconds");
  const loopInput = document.getElementById("loop-modal-loops");
  const presets = document.getElementById("loop-modal-presets");

  title.textContent = `Clip #${index + 1} Duration & Looping`;
  orig.textContent = `${srcDur.toFixed(1)}s • ${clip.originalName}`;
  secInput.value = clip.duration.toFixed(1);
  loopInput.value = (clip.duration / srcDur).toFixed(2);

  secInput.oninput = () => {
    const s = parseFloat(secInput.value) || srcDur;
    loopInput.value = (s / srcDur).toFixed(2);
  };

  loopInput.oninput = () => {
    const l = parseFloat(loopInput.value) || 1;
    secInput.value = (l * srcDur).toFixed(1);
  };

  presets.innerHTML = "";

  const selectedAudio = mediaPool.find((m) => m.id === selectedAudioId);
  if (selectedAudio && selectedAudio.duration) {
    const aDur = parseFloat(selectedAudio.duration);
    const audioBtn = document.createElement("button");
    audioBtn.className = "loop-preset-btn highlight";
    audioBtn.innerHTML = `🎵 Match Audio (${aDur.toFixed(1)}s • ${(aDur / srcDur).toFixed(1)}x)`;
    audioBtn.onclick = () => {
      secInput.value = aDur.toFixed(1);
      loopInput.value = (aDur / srcDur).toFixed(2);
    };
    presets.appendChild(audioBtn);
  }

  const presetList = [
    { label: "Original (1x)", factor: 1 },
    { label: "2x Loop", factor: 2 },
    { label: "5x Loop", factor: 5 },
    { label: "10x Loop", factor: 10 },
    { label: "30s", dur: 30 },
    { label: "1 Min (60s)", dur: 60 },
    { label: "5 Min (300s)", dur: 300 },
  ];

  presetList.forEach((p) => {
    const btn = document.createElement("button");
    btn.className = "loop-preset-btn";
    btn.textContent = p.label;
    btn.onclick = () => {
      const targetSec = p.dur !== undefined ? p.dur : p.factor * srcDur;
      secInput.value = targetSec.toFixed(1);
      loopInput.value = (targetSec / srcDur).toFixed(2);
    };
    presets.appendChild(btn);
  });

  modal.style.display = "flex";
  secInput.focus();
  secInput.select();
};

window.closeLoopModal = function() {
  const modal = document.getElementById("loop-modal");
  if (modal) modal.style.display = "none";
  activeLoopClipIndex = null;
};

window.applyLoopModal = function() {
  if (activeLoopClipIndex === null || !timelineClips[activeLoopClipIndex]) {
    closeLoopModal();
    return;
  }
  const clip = timelineClips[activeLoopClipIndex];
  const srcDur = clip.sourceDuration || clip.duration || 10;
  const secInput = document.getElementById("loop-modal-seconds");
  const newDur = Math.max(0.5, parseFloat(secInput.value) || srcDur);

  clip.duration = newDur;
  clip.loop = newDur > srcDur + 0.05;

  closeLoopModal();
  updateTimeline();
};

window.manualSetClipDuration = function(index, val) {
  const clip = timelineClips[index];
  if (!clip) return;
  const srcDur = clip.sourceDuration || clip.duration || 10;
  const newDur = Math.max(0.5, parseFloat(val) || srcDur);
  clip.duration = newDur;
  clip.loop = newDur > srcDur + 0.05;
  updateTimeline();
};

window.loopClipToMatchAudio = function(index) {
  const clip = timelineClips[index];
  if (!clip) return;
  const selectedAudio = mediaPool.find((m) => m.id === selectedAudioId);
  if (!selectedAudio || !selectedAudio.duration) return;

  const audioDur = parseFloat(selectedAudio.duration);
  const otherClipsDur = timelineClips.reduce((sum, c, i) => i === index ? sum : sum + c.duration, 0);
  const neededDur = Math.max(1, audioDur - otherClipsDur);

  clip.duration = neededDur;
  const srcDur = clip.sourceDuration || 10;
  clip.loop = neededDur > srcDur + 0.05;
  updateTimeline();
};

function updateTimeline() {
  visualTrack.innerHTML = "";

  const visualDuration = timelineClips.reduce((acc, c) => acc + (parseFloat(c.duration) || 5), 0);
  const selectedAudio = mediaPool.find((m) => m.id === selectedAudioId);
  const audioDuration = selectedAudio ? (parseFloat(selectedAudio.duration) || 0) : 0;

  // The entire timeline bar is the totality of the longest clip in the timeline (audio or video)
  totalDuration = Math.max(visualDuration, audioDuration, 0.1);

  if (timelineClips.length === 0) {
    visualTrack.innerHTML = '<div class="track-empty">Drag images or videos from the pool here</div>';
    renderFrameAtTime(0);
    scrubber.max = Math.max(1, totalDuration);
    updateTimeDisplay();
    return;
  }

  timelineClips.forEach((clip, index) => {
    const el = document.createElement("div");
    el.className = `timeline-clip ${clip.loop ? 'is-looped' : ''}`;
    el.draggable = true;

    // Proportional width based on total duration
    const pct = totalDuration > 0 ? (clip.duration / totalDuration) : 1;
    const clipWidth = Math.max(150, Math.min(650, Math.round(pct * 600)));
    el.style.width = `${clipWidth}px`;

    const srcDur = clip.sourceDuration || 10;
    const isLooped = clip.duration > srcDur + 0.05 || clip.loop;
    const loopCount = isLooped && srcDur > 0 ? (clip.duration / srcDur).toFixed(1) : null;

    el.innerHTML = `
      <div class="timeline-clip-header">
        <span title="${clip.originalName}">${index + 1}. ${clip.originalName}</span>
        <button class="timeline-clip-btn-delete" onclick="removeClip(${index})" title="Remove clip">&times;</button>
      </div>
      <div class="timeline-clip-body">
        <div style="display:flex;align-items:center;gap:4px;">
          <span class="badge ${clip.type === 'image' ? 'badge-image' : 'badge-video'}">${clip.type}</span>
          ${isLooped ? `<span class="loop-repeat-tag" title="Video repeats ${loopCount}x">🔁 ${loopCount}x</span>` : ''}
        </div>
        <div class="clip-inline-edit" onclick="event.stopPropagation()">
          <input type="number" step="0.1" min="0.5" class="clip-duration-inline-input" value="${clip.duration.toFixed(1)}" title="Click to manually enter seconds to loop" onchange="manualSetClipDuration(${index}, this.value)">
          <span style="font-size:0.68rem;color:var(--text-muted);">s</span>
          <button class="btn-loop-settings" onclick="openLoopModal(${index})" title="Loop & Duration Settings">⚙️</button>
        </div>
      </div>
      <div class="timeline-clip-resize-handle" title="Drag right edge to lengthen & loop video" data-index="${index}"></div>
    `;

    // Handle drag-resize for lengthening & looping clip
    const handle = el.querySelector(".timeline-clip-resize-handle");
    if (handle) {
      handle.onmousedown = (e) => {
        e.stopPropagation();
        e.preventDefault();
        el.draggable = false;

        const startX = e.clientX;
        const startDuration = clip.duration;
        const pxPerSec = Math.max(0.5, Math.min(16, 600 / Math.max(30, totalDuration)));

        function onMouseMove(moveEvent) {
          const deltaX = moveEvent.clientX - startX;
          const newDuration = Math.max(0.5, Math.round((startDuration + deltaX / pxPerSec) * 10) / 10);
          clip.duration = newDuration;
          clip.loop = newDuration > srcDur + 0.05;

          // Dynamically recalculate total duration during drag so scrubber and timeline update live
          const currentVis = timelineClips.reduce((acc, c) => acc + (parseFloat(c.duration) || 5), 0);
          const currentAud = selectedAudio ? (parseFloat(selectedAudio.duration) || 0) : 0;
          totalDuration = Math.max(currentVis, currentAud, 0.1);
          scrubber.max = totalDuration;
          updateTimeDisplay();

          const durInput = el.querySelector(".clip-duration-inline-input");
          if (durInput) durInput.value = newDuration.toFixed(1);
        }

        function onMouseUp() {
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
          el.draggable = true;
          updateTimeline();
        }

        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
      };
    }

    // Drag reorder
    el.ondragstart = (e) => {
      e.dataTransfer.setData("timeline-index", index);
      el.classList.add("dragging");
    };
    el.ondragend = () => el.classList.remove("dragging");
    el.ondragover = (e) => e.preventDefault();
    el.ondrop = (e) => {
      e.preventDefault();
      const draggedIdx = parseInt(e.dataTransfer.getData("timeline-index"));
      if (!isNaN(draggedIdx) && draggedIdx !== index) {
        const [moved] = timelineClips.splice(draggedIdx, 1);
        timelineClips.splice(index, 0, moved);
        updateTimeline();
      }
    };

    visualTrack.appendChild(el);
  });

  // If audio is longer than visual, show the gap filler with a one-click "Loop Clip to Fill" button
  if (audioDuration > visualDuration) {
    const gapSec = audioDuration - visualDuration;
    const gapEl = document.createElement("div");
    gapEl.className = "track-audio-gap";
    gapEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:2px;">
        <span style="font-weight:600;">🎵 Audio continues for +${gapSec.toFixed(1)}s (${formatTime(gapSec)})</span>
        <span style="font-size:0.68rem;opacity:0.8;">Audio total: ${audioDuration.toFixed(1)}s • Video total: ${visualDuration.toFixed(1)}s</span>
      </div>
      <button class="btn-loop-match" onclick="loopClipToMatchAudio(${timelineClips.length - 1})" title="Expand last clip so video covers the full audio runtime">
        ⟷ Loop Clip to Fill (${audioDuration.toFixed(1)}s)
      </button>
    `;
    visualTrack.appendChild(gapEl);
  }

  scrubber.max = Math.max(1, totalDuration);
  updateTimeDisplay();
  renderFrameAtTime(currentTime);
}

window.removeClip = function(index) {
  timelineClips.splice(index, 1);
  updateTimeline();
};

window.updateClipDuration = function(index, val) {
  timelineClips[index].duration = Math.max(1, parseFloat(val) || 5);
  updateTimeline();
};

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function updateTimeDisplay() {
  timeDisplay.textContent = `${formatTime(currentTime)} / ${formatTime(totalDuration)}`;
  scrubber.value = currentTime;
}

// Player Preview Rendering
function renderFrameAtTime(time) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);

  if (timelineClips.length === 0) {
    ctx.fillStyle = "#64748b";
    ctx.font = "24px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Timeline is empty. Add clips to preview.", previewCanvas.width / 2, previewCanvas.height / 2);
    return;
  }

  // Find which clip is active at `time`
  let elapsed = 0;
  let activeClip = null;
  let clipLocalTime = 0;

  for (const clip of timelineClips) {
    if (time >= elapsed && time < elapsed + clip.duration) {
      activeClip = clip;
      clipLocalTime = time - elapsed;
      break;
    }
    elapsed += clip.duration;
  }

  // Handle case where time is at the very end of visual track
  if (!activeClip && time >= elapsed && timelineClips.length > 0 && time <= elapsed + 0.1) {
    activeClip = timelineClips[timelineClips.length - 1];
    clipLocalTime = activeClip.duration;
  }

  // If time exceeds visual clips because audio track is longer
  if (!activeClip) {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
    ctx.fillStyle = "#10b981";
    ctx.font = "bold 20px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("🎵 Audio Track Playing", previewCanvas.width / 2, previewCanvas.height / 2 - 20);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "15px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(`Video track completed (${formatTime(elapsed)}). Audio continuing to ${formatTime(totalDuration)}`, previewCanvas.width / 2, previewCanvas.height / 2 + 15);
    return;
  }

  if (activeClip.type === "image") {
    const img = new Image();
    img.src = activeClip.url;
    img.onload = () => {
      ctx.drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);
    };
    if (img.complete) {
      ctx.drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);
    }
  } else {
    // Video clip render with loop cycle details
    const srcDur = activeClip.sourceDuration || 10;
    const isLooped = activeClip.duration > srcDur + 0.05 || activeClip.loop;
    const loopCycle = Math.floor(clipLocalTime / srcDur) + 1;
    const totalLoops = (activeClip.duration / srcDur).toFixed(1);
    const videoInLoopPos = clipLocalTime % srcDur;

    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px 'Plus Jakarta Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`Video: ${activeClip.originalName}`, previewCanvas.width / 2, previewCanvas.height / 2 - 28);

    if (isLooped) {
      ctx.fillStyle = "#a5b4fc";
      ctx.font = "15px 'JetBrains Mono', monospace";
      ctx.fillText(`Loop #${loopCycle} of ${totalLoops}x • Video Time: ${videoInLoopPos.toFixed(1)}s / ${srcDur.toFixed(1)}s`, previewCanvas.width / 2, previewCanvas.height / 2 + 6);

      ctx.fillStyle = "#64748b";
      ctx.font = "13px 'JetBrains Mono', monospace";
      ctx.fillText(`Timeline Runtime: ${clipLocalTime.toFixed(1)}s / ${activeClip.duration.toFixed(1)}s`, previewCanvas.width / 2, previewCanvas.height / 2 + 34);
    } else {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "16px 'JetBrains Mono', monospace";
      ctx.fillText(`Position: ${clipLocalTime.toFixed(1)}s / ${activeClip.duration.toFixed(1)}s`, previewCanvas.width / 2, previewCanvas.height / 2 + 16);
    }
  }
}

// Playback loop
btnPlayPause.addEventListener("click", togglePlay);

function togglePlay() {
  if (isPlaying) {
    pause();
  } else {
    play();
  }
}

function play() {
  if (totalDuration <= 0) return;
  isPlaying = true;
  btnPlayPause.innerHTML = "⏸";

  const audioTrack = mediaPool.find((m) => m.id === selectedAudioId);
  if (audioTrack && audioTrack.url) {
    previewAudio.src = audioTrack.url;
    previewAudio.volume = parseFloat(audioVolume.value);
    previewAudio.currentTime = currentTime % (audioTrack.duration || 60);
    previewAudio.play().catch(() => {});
  }

  const stepMs = 50;
  playbackTimer = setInterval(() => {
    currentTime += stepMs / 1000;
    if (currentTime >= totalDuration) {
      currentTime = 0;
      pause();
      return;
    }
    updateTimeDisplay();
    renderFrameAtTime(currentTime);
  }, stepMs);
}

function pause() {
  isPlaying = false;
  btnPlayPause.innerHTML = "▶";
  clearInterval(playbackTimer);
  previewAudio.pause();
}

scrubber.addEventListener("input", (e) => {
  currentTime = parseFloat(e.target.value);
  updateTimeDisplay();
  renderFrameAtTime(currentTime);
});

audioVolume.addEventListener("input", (e) => {
  previewAudio.volume = parseFloat(e.target.value);
});

// Export processing with Job Polling for 30m+ Long Video Support
btnExport.addEventListener("click", async () => {
  if (timelineClips.length === 0) {
    alert("Please add at least one image or video clip to the timeline.");
    return;
  }

  pause();
  exportModal.style.display = "flex";
  exportResult.style.display = "none";
  progressBarFill.style.width = "5%";
  progressBarFill.style.backgroundColor = "var(--primary)";
  exportStatus.textContent = totalDuration >= 1800 
    ? `Starting 30min+ export (${formatTime(totalDuration)})...`
    : "Starting render job...";

  const audioTrackObj = mediaPool.find((m) => m.id === selectedAudioId);

  const payload = {
    clips: timelineClips.map((c) => ({
      id: c.timelineId,
      filename: c.filename,
      type: c.type,
      duration: c.duration,
      sourceDuration: c.sourceDuration,
      loop: Boolean(c.loop || c.duration > (c.sourceDuration || 10) + 0.05),
    })),
    audioTrack: audioTrackObj
      ? {
          filename: audioTrackObj.filename,
          volume: parseFloat(audioVolume.value),
          loop: true,
          sourceDuration: audioTrackObj.duration,
        }
      : null,
    resolution: totalDuration >= 1800 ? { width: 1280, height: 720 } : { width: 1920, height: 1080 },
    fps: 30,
    preset: totalDuration >= 600 ? "veryfast" : "fast",
  };

  try {
    const res = await fetch(`${API_BASE}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errData = await res.json();
      throw new Error(errData.error || "Export failed");
    }

    const startData = await res.json();
    const jobId = startData.jobId;

    if (!jobId) {
      progressBarFill.style.width = "100%";
      exportStatus.textContent = "Render complete!";
      exportResult.style.display = "block";
      downloadLink.href = `${API_BASE}${startData.downloadUrl}`;
      downloadLink.download = startData.filename;
      return;
    }

    // Poll job status until complete (safe against HTTP timeout on 30m+ renders)
    let pollInterval = setInterval(async () => {
      try {
        const sRes = await fetch(`${API_BASE}/api/export/status/${jobId}`);
        if (!sRes.ok) return;
        const job = await sRes.json();

        const pct = Math.max(5, Math.min(100, Math.round(job.progress || 0)));
        progressBarFill.style.width = `${pct}%`;

        const curTime = formatTime(job.currentTime || 0);
        const totTime = formatTime(job.totalDuration || totalDuration);
        const speedText = job.speed ? ` • ${job.speed}` : "";
        exportStatus.textContent = `Rendering: ${curTime} / ${totTime} (${pct}%${speedText})`;

        if (job.status === "completed") {
          clearInterval(pollInterval);
          progressBarFill.style.width = "100%";
          exportStatus.textContent = `Render complete! (${job.fileSizeMb || 0} MB)`;
          exportResult.style.display = "block";
          downloadLink.href = `${API_BASE}${job.downloadUrl}`;
          downloadLink.download = job.filename;
        } else if (job.status === "failed") {
          clearInterval(pollInterval);
          progressBarFill.style.backgroundColor = "var(--danger)";
          exportStatus.textContent = `Render error: ${job.error || "Failed"}`;
        }
      } catch (err) {
        console.warn("Poll status error:", err);
      }
    }, 1000);
  } catch (err) {
    exportStatus.textContent = `Error: ${err.message}`;
    progressBarFill.style.backgroundColor = "var(--danger)";
  }
});

// Initialize canvas resolution
previewCanvas.width = 1280;
previewCanvas.height = 720;
renderFrameAtTime(0);
