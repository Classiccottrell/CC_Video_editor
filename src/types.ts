export type MediaType = 'image' | 'video' | 'audio';

export interface MediaItem {
  id: string;
  filename: string;
  originalName: string;
  type: MediaType;
  duration: number; // in seconds
  width?: number | null;
  height?: number | null;
  url: string;
  thumbnailUrl?: string;
  size?: number;
}

export interface TimelineClip {
  timelineId: string;
  mediaId: string;
  filename: string;
  originalName: string;
  type: 'image' | 'video';
  duration: number; // seconds
  startTime?: number;
  url: string;
  fit?: 'cover' | 'contain';
  trimStart?: number; // seconds from source start
  trimEnd?: number; // seconds from source start
  sourceDuration?: number; // original duration of the video asset
  loop?: boolean; // whether to loop this video clip
  loopCount?: number; // multiplier or repeat count
}

export type TextFontFamily = 'sans-serif' | 'serif' | 'monospace' | 'impact' | 'cursive';
export type TextPosition = 'top' | 'center' | 'bottom' | 'custom';

export interface TextOverlay {
  id: string;
  text: string;
  startTime: number; // in seconds
  duration: number; // in seconds
  fontFamily: TextFontFamily;
  fontSize: number; // in px
  color: string; // hex string e.g. #ffffff
  backgroundColor?: string; // hex or rgba e.g. rgba(0,0,0,0.6)
  position: TextPosition;
  xPercent?: number; // 0-100
  yPercent?: number; // 0-100
}

export interface AudioTrackConfig {
  mediaId: string;
  filename: string;
  volume: number; // 0 to 1
  loop: boolean;
  muted: boolean;
  trimStart?: number; // seconds from source start
  trimEnd?: number; // seconds from source start
  sourceDuration?: number; // original total duration of audio file
}

export interface ExportSettings {
  aspectRatio: '16:9' | '9:16' | '1:1';
  resolution: { width: number; height: number };
  fps: number;
}

export interface RenderResult {
  filename: string;
  downloadUrl: string;
  fileSizeMb: number;
  duration: number;
}

export type ExportStage =
  | 'initializing'
  | 'analyzing'
  | 'encoding'
  | 'finalizing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface ExportLogEntry {
  timestamp: string;
  level: 'info' | 'progress' | 'warn' | 'error';
  stage: 'init' | 'filter' | 'encode' | 'finalize' | 'done' | 'error';
  message: string;
}
