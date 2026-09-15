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
}

export interface AudioTrackConfig {
  mediaId: string;
  filename: string;
  volume: number; // 0 to 1
  loop: boolean;
  muted: boolean;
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
