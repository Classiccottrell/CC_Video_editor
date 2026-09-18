import React, { useState, useEffect } from 'react';
import {
  Type,
  X,
  Check,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Palette,
  Sparkles,
  Clock,
  Trash2,
} from 'lucide-react';
import { TextOverlay, TextFontFamily, TextPosition } from '../types';

interface TextOverlayModalProps {
  isOpen: boolean;
  onClose: () => void;
  overlay: TextOverlay | null;
  totalDuration: number;
  onSave: (overlay: TextOverlay) => void;
  onDelete?: (id: string) => void;
}

export const TextOverlayModal: React.FC<TextOverlayModalProps> = ({
  isOpen,
  onClose,
  overlay,
  totalDuration,
  onSave,
  onDelete,
}) => {
  const [text, setText] = useState('New Title');
  const [fontFamily, setFontFamily] = useState<TextFontFamily>('sans-serif');
  const [fontSize, setFontSize] = useState<number>(48);
  const [color, setColor] = useState<string>('#ffffff');
  const [backgroundColor, setBackgroundColor] = useState<string>('transparent');
  const [position, setPosition] = useState<TextPosition>('center');
  const [xPercent, setXPercent] = useState<number>(50);
  const [yPercent, setYPercent] = useState<number>(50);
  const [startTime, setStartTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(3);

  useEffect(() => {
    if (overlay) {
      setText(overlay.text);
      setFontFamily(overlay.fontFamily || 'sans-serif');
      setFontSize(overlay.fontSize || 48);
      setColor(overlay.color || '#ffffff');
      setBackgroundColor(overlay.backgroundColor || 'transparent');
      setPosition(overlay.position || 'center');
      setXPercent(overlay.xPercent !== undefined ? overlay.xPercent : 50);
      setYPercent(overlay.yPercent !== undefined ? overlay.yPercent : 50);
      setStartTime(overlay.startTime || 0);
      setDuration(overlay.duration || 3);
    } else {
      setText('Summer Vacation 2026');
      setFontFamily('sans-serif');
      setFontSize(48);
      setColor('#ffffff');
      setBackgroundColor('transparent');
      setPosition('center');
      setXPercent(50);
      setYPercent(50);
      setStartTime(0);
      setDuration(Math.min(4, totalDuration || 4));
    }
  }, [overlay, totalDuration, isOpen]);

  if (!isOpen) return null;

  const colorPresets = [
    { label: 'White', value: '#ffffff' },
    { label: 'Yellow', value: '#fbbf24' },
    { label: 'Cyan', value: '#22d3ee' },
    { label: 'Pink', value: '#f43f5e' },
    { label: 'Green', value: '#4ade80' },
    { label: 'Orange', value: '#fb923c' },
    { label: 'Teal', value: '#14b8a6' },
  ];

  const handleSave = () => {
    if (!text.trim()) return;

    const saved: TextOverlay = {
      id: overlay ? overlay.id : `txt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      text: text.trim(),
      fontFamily,
      fontSize,
      color,
      backgroundColor,
      position,
      xPercent: position === 'custom' ? xPercent : 50,
      yPercent: position === 'custom' ? yPercent : 50,
      startTime: Math.max(0, startTime),
      duration: Math.max(0.5, duration),
    };

    onSave(saved);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-accent text-accent-foreground flex items-center justify-center">
              <Type className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="font-serif font-semibold text-foreground text-base">
                {overlay ? 'Edit Text Overlay' : 'Add Text Overlay'}
              </h3>
              <p className="text-xs text-muted-foreground">
                Customize text, typography, color, and timing
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Live Preview Box */}
          <div className="h-28 bg-secondary/30 border border-border rounded-xl relative flex items-center justify-center overflow-hidden p-3 shadow-inner">
            <div className="absolute top-2 left-2 text-[10px] text-muted-foreground font-mono">
              PREVIEW
            </div>
            <div
              style={{
                fontFamily:
                  fontFamily === 'serif'
                    ? 'Rosarivo, Georgia, serif'
                    : fontFamily === 'monospace'
                    ? 'monospace'
                    : fontFamily === 'impact'
                    ? 'Impact, sans-serif'
                    : fontFamily === 'cursive'
                    ? '"Brush Script MT", cursive'
                    : '"Red Hat Display", sans-serif',
                fontSize: `${Math.min(32, fontSize * 0.55)}px`,
                color: color,
                backgroundColor:
                  backgroundColor !== 'transparent' ? backgroundColor : undefined,
                padding: backgroundColor !== 'transparent' ? '4px 12px' : '0px',
                borderRadius: '6px',
                textShadow: '0 2px 4px rgba(0,0,0,0.6)',
                fontWeight: 'bold',
                textAlign: 'center',
                maxWidth: '90%',
                wordBreak: 'break-word',
              }}
            >
              {text || 'Sample Text'}
            </div>
          </div>

          {/* Text input */}
          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Text Content
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter your title or caption..."
              className="w-full bg-card border border-border text-sm text-foreground rounded-lg px-3.5 py-2.5 focus:border-primary focus:outline-none placeholder:text-muted-foreground"
            />
          </div>

          {/* Font & Size */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-foreground block mb-1.5">
                Font Family
              </label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value as TextFontFamily)}
                className="w-full bg-card border border-border text-xs text-foreground rounded-lg px-3 py-2 focus:border-primary focus:outline-none"
              >
                <option value="sans-serif">Modern Sans-Serif (Red Hat)</option>
                <option value="serif">Classic Serif (Rosarivo)</option>
                <option value="monospace">Monospace (Code)</option>
                <option value="impact">Impact (Punchy Title)</option>
                <option value="cursive">Casual Script</option>
              </select>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-foreground">
                  Font Size
                </label>
                <span className="text-xs font-mono text-muted-foreground">{fontSize}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={96}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary mt-2"
              />
            </div>
          </div>

          {/* Color & Background Pill */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground block">
              Text Color
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {colorPresets.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setColor(c.value)}
                  style={{ backgroundColor: c.value }}
                  className={`w-7 h-7 rounded-full border-2 transition-transform ${
                    color.toLowerCase() === c.value.toLowerCase()
                      ? 'scale-110 border-primary ring-2 ring-primary/40'
                      : 'border-border opacity-80 hover:opacity-100'
                  }`}
                  title={c.label}
                />
              ))}
              <div className="flex items-center gap-1 ml-auto">
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0 p-0"
                />
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-20 bg-card border border-border text-xs font-mono text-foreground rounded px-2 py-1 text-center"
                />
              </div>
            </div>

            {/* Background pill toggle */}
            <div className="pt-2 flex items-center justify-between text-xs text-foreground">
              <span>Background Contrast Box:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setBackgroundColor('transparent')}
                  className={`px-2.5 py-1 rounded border text-[11px] ${
                    backgroundColor === 'transparent'
                      ? 'border-primary bg-accent text-accent-foreground font-medium'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={() => setBackgroundColor('rgba(0,0,0,0.65)')}
                  className={`px-2.5 py-1 rounded border text-[11px] ${
                    backgroundColor !== 'transparent'
                      ? 'border-primary bg-accent text-accent-foreground font-medium'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Dark Pill
                </button>
              </div>
            </div>
          </div>

          {/* Position Selector */}
          <div>
            <label className="text-xs font-medium text-foreground block mb-1.5">
              Position on Screen
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'top', label: 'Top' },
                { id: 'center', label: 'Center' },
                { id: 'bottom', label: 'Bottom' },
                { id: 'custom', label: 'Custom' },
              ].map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => setPosition(pos.id as TextPosition)}
                  className={`py-2 text-xs rounded-lg border font-medium transition-all ${
                    position === pos.id
                      ? 'border-primary bg-accent text-accent-foreground font-semibold shadow-xs'
                      : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            {/* If Custom position, show X and Y sliders */}
            {position === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3 p-3 bg-secondary/30 border border-border rounded-lg">
                <div>
                  <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                    <span>X Position</span>
                    <span className="font-mono">{xPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={xPercent}
                    onChange={(e) => setXPercent(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                    <span>Y Position</span>
                    <span className="font-mono">{yPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={yPercent}
                    onChange={(e) => setYPercent(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Timing (Start Time & Duration) */}
          <div className="space-y-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between text-xs text-foreground">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Timeline Timing</span>
              </span>
              <span className="text-[11px] text-muted-foreground font-mono">
                Total Video: {totalDuration.toFixed(1)}s
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-secondary/30 border border-border rounded-lg p-2.5">
                <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                  <span>Start Time</span>
                  <span className="font-mono text-primary font-semibold">{startTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, totalDuration - 0.5)}
                  step={0.5}
                  value={startTime}
                  onChange={(e) => setStartTime(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>

              <div className="bg-secondary/30 border border-border rounded-lg p-2.5">
                <div className="flex justify-between text-[11px] text-muted-foreground mb-1">
                  <span>Duration</span>
                  <span className="font-mono text-primary font-semibold">{duration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={Math.max(1, totalDuration - startTime)}
                  step={0.5}
                  value={duration}
                  onChange={(e) => setDuration(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>
            </div>

            {/* Quick Timing Presets */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setStartTime(0);
                  setDuration(totalDuration);
                }}
                className="text-[10px] bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-secondary px-2 py-1 rounded transition-colors"
              >
                Entire Video
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartTime(0);
                  setDuration(Math.min(3, totalDuration));
                }}
                className="text-[10px] bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-secondary px-2 py-1 rounded transition-colors"
              >
                First 3s
              </button>
              <button
                type="button"
                onClick={() => {
                  const s = Math.max(0, totalDuration - 3);
                  setStartTime(s);
                  setDuration(Math.min(3, totalDuration - s));
                }}
                className="text-[10px] bg-card border border-border text-muted-foreground hover:text-foreground hover:bg-secondary px-2 py-1 rounded transition-colors"
              >
                Last 3s
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between bg-card">
          {overlay && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(overlay.id);
                onClose();
              }}
              className="text-xs text-destructive hover:opacity-80 flex items-center gap-1.5 transition-opacity"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Overlay</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!text.trim()}
              className="px-5 py-2 text-xs font-semibold text-primary-foreground bg-primary hover:bg-primary/90 disabled:opacity-50 rounded-lg shadow-xs flex items-center gap-1.5 transition-all"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Overlay</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
