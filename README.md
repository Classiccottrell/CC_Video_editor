# Video Editor - Local Setup & Running Guide

This application is a simple, fully functional video editing web application that allows you to combine images, video clips, and audio tracks into a single rendered `.mp4` video.

It includes:
1. **Frontend**: Clean, modern dark-mode interface with a **Media Pool**, a **Multi-track Timeline**, a **Real-Time Preview Player**, and an **Export Modal**.
2. **Backend**: Python backend (`app.py`) built with **FastAPI** using **MoviePy** and **FFmpeg** to concatenate clips, convert images to video sequences, overlay background audio, and export high-definition MP4 videos.
3. **Alternative Node/Vite Stack**: A full-stack React + Express engine ready for instant cloud dev or container deployment.

---

## 🚀 Quickstart: Running Locally with Python

### Step 1: Install FFmpeg (Required for video encoding)

MoviePy and the backend engine require `ffmpeg` to process video clips, images, and audio tracks.

- **macOS** (Homebrew):
  ```bash
  brew install ffmpeg
  ```
- **Windows** (PowerShell / Winget):
  ```powershell
  winget install Gyan.FFmpeg
  # or using Chocolatey:
  choco install ffmpeg
  ```
- **Ubuntu / Debian Linux**:
  ```bash
  sudo apt update && sudo apt install -y ffmpeg
  ```

Verify installation by running:
```bash
ffmpeg -version
```

---

### Step 2: Create a Python Virtual Environment

In your project root directory:

```bash
# On macOS / Linux:
python3 -m venv venv
source venv/bin/activate

# On Windows (PowerShell):
python -m venv venv
.\venv\Scripts\Activate.ps1
```

---

### Step 3: Install Python Dependencies

Run:
```bash
pip install -r requirements.txt
```

This installs:
- `fastapi` & `uvicorn` (high performance async web server)
- `python-multipart` (multipart/form-data for file uploads)
- `moviepy` (multimedia editing library)
- `pydantic` (data validation models)

---

### Step 4: Start the Python Backend

Run:
```bash
uvicorn app:app --reload --port 8000
```

The server will start at:
👉 **`http://localhost:8000`**

- It automatically mounts and serves the frontend in `vanilla/index.html`.
- API endpoints:
  - `POST /api/upload`: Handles file uploads
  - `POST /api/export`: Concatenates images and videos and overlays audio
  - `GET /exports/{filename}`: Downloads the rendered MP4
  - Interactive API docs available at `http://localhost:8000/docs`.

---

## 🎨 How to Use the Video Editor

1. **Upload Media to the Media Pool**:
   - Drag and drop or click to upload `.jpg`, `.png`, `.mp4`, `.mp3`, or `.wav` files into the **Media Pool** panel on the left.
2. **Arrange Clips on the Timeline**:
   - Click **"+ Add"** or drag clips from the Media Pool into the **Visual Track**.
   - For images, adjust the clip duration (default is 5.0 seconds).
   - Drag clips left or right on the timeline to reorder them in the sequence you desire.
3. **Select Audio Track**:
   - In the **Audio Track** lane, select an uploaded audio track from the dropdown.
   - Adjust the volume slider (0% to 100%).
4. **Preview**:
   - Use the player controls (`Play / Pause` and the seek scrubber) to preview your video composition before exporting.
5. **Export**:
   - Click **"⚡ Export Video"** in the top navigation bar.
   - The backend engine will assemble all clips, conform them to 1920x1080 (or your chosen resolution), mix the audio, and provide an instant download button for the rendered `.mp4`.
