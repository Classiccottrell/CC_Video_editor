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
    { label: 'Purple', value: '#c084fc' },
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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center">
              <Type className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-neutral-100 text-sm">
                {overlay ? 'Edit Text Overlay' : 'Add Text Overlay'}
              </h3>
              <p className="text-xs text-neutral-400">
                Customize text, typography, color, and timing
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

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Live Preview Box */}
          <div className="h-28 bg-neutral-950 border border-neutral-800 rounded-xl relative flex items-center justify-center overflow-hidden p-3 shadow-inner">
            <div className="absolute top-2 left-2 text-[10px] text-neutral-500 font-mono">
              PREVIEW
            </div>
            <div
              style={{
                fontFamily:
                  fontFamily === 'serif'
                    ? 'Georgia, serif'
                    : fontFamily === 'monospace'
                    ? 'monospace'
                    : fontFamily === 'impact'
                    ? 'Impact, sans-serif'
                    : fontFamily === 'cursive'
                    ? '"Brush Script MT", cursive'
                    : 'sans-serif',
                fontSize: `${Math.min(32, fontSize * 0.55)}px`,
                color: color,
                backgroundColor:
                  backgroundColor !== 'transparent' ? backgroundColor : undefined,
                padding: backgroundColor !== 'transparent' ? '4px 12px' : '0px',
                borderRadius: '6px',
                textShadow: '0 2px 4px rgba(0,0,0,0.8)',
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
            <label className="text-xs font-medium text-neutral-300 block mb-1.5">
              Text Content
            </label>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter your title or caption..."
              className="w-full bg-neutral-950 border border-neutral-700 text-sm text-neutral-100 rounded-lg px-3.5 py-2.5 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Font & Size */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-neutral-300 block mb-1.5">
                Font Family
              </label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value as TextFontFamily)}
                className="w-full bg-neutral-950 border border-neutral-700 text-xs text-neutral-200 rounded-lg px-3 py-2 focus:border-indigo-500 focus:outline-none"
              >
                <option value="sans-serif">Modern Sans-Serif</option>
                <option value="serif">Classic Serif</option>
                <option value="monospace">Monospace (Code)</option>
                <option value="impact">Impact (Punchy Title)</option>
                <option value="cursive">Casual Script</option>
              </select>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-medium text-neutral-300">
                  Font Size
                </label>
                <span className="text-xs font-mono text-neutral-400">{fontSize}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={96}
                step={2}
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500 mt-2"
              />
            </div>
          </div>

          {/* Color & Background Pill */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-neutral-300 block">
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
                      ? 'scale-110 border-white ring-2 ring-indigo-500'
                      : 'border-neutral-800 opacity-80 hover:opacity-100'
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
                  className="w-20 bg-neutral-950 border border-neutral-700 text-xs font-mono text-neutral-300 rounded px-2 py-1 text-center"
                />
              </div>
            </div>

            {/* Background pill toggle */}
            <div className="pt-2 flex items-center justify-between text-xs text-neutral-300">
              <span>Background Contrast Box:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setBackgroundColor('transparent')}
                  className={`px-2.5 py-1 rounded border text-[11px] ${
                    backgroundColor === 'transparent'
                      ? 'border-indigo-500 bg-indigo-950/40 text-white'
                      : 'border-neutral-800 text-neutral-400'
                  }`}
                >
                  None
                </button>
                <button
                  type="button"
                  onClick={() => setBackgroundColor('rgba(0,0,0,0.65)')}
                  className={`px-2.5 py-1 rounded border text-[11px] ${
                    backgroundColor !== 'transparent'
                      ? 'border-indigo-500 bg-indigo-950/40 text-white'
                      : 'border-neutral-800 text-neutral-400'
                  }`}
                >
                  Dark Pill
                </button>
              </div>
            </div>
          </div>

          {/* Position Selector */}
          <div>
            <label className="text-xs font-medium text-neutral-300 block mb-1.5">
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
                      ? 'border-indigo-500 bg-indigo-950/40 text-white shadow-sm'
                      : 'border-neutral-800 bg-neutral-950/50 text-neutral-400 hover:border-neutral-700'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            {/* If Custom position, show X and Y sliders */}
            {position === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-3 p-3 bg-neutral-950/60 border border-neutral-800 rounded-lg">
                <div>
                  <div className="flex justify-between text-[11px] text-neutral-400 mb-1">
                    <span>X Position</span>
                    <span className="font-mono">{xPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={xPercent}
                    onChange={(e) => setXPercent(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-neutral-400 mb-1">
                    <span>Y Position</span>
                    <span className="font-mono">{yPercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={yPercent}
                    onChange={(e) => setYPercent(parseInt(e.target.value, 10))}
                    className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Timing (Start Time & Duration) */}
          <div className="space-y-3 pt-2 border-t border-neutral-800">
            <div className="flex items-center justify-between text-xs text-neutral-300">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-indigo-400" />
                <span>Timeline Timing</span>
              </span>
              <span className="text-[11px] text-neutral-500 font-mono">
                Total Video: {totalDuration.toFixed(1)}s
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-2.5">
                <div className="flex justify-between text-[11px] text-neutral-400 mb-1">
                  <span>Start Time</span>
                  <span className="font-mono text-indigo-400 font-semibold">{startTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, totalDuration - 0.5)}
                  step={0.5}
                  value={startTime}
                  onChange={(e) => setStartTime(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>

              <div className="bg-neutral-950/60 border border-neutral-800 rounded-lg p-2.5">
                <div className="flex justify-between text-[11px] text-neutral-400 mb-1">
                  <span>Duration</span>
                  <span className="font-mono text-indigo-400 font-semibold">{duration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={Math.max(1, totalDuration - startTime)}
                  step={0.5}
                  value={duration}
                  onChange={(e) => setDuration(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-neutral-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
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
                className="text-[10px] bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white px-2 py-1 rounded transition-colors"
              >
                Entire Video
              </button>
              <button
                type="button"
                onClick={() => {
                  setStartTime(0);
                  setDuration(Math.min(3, totalDuration));
                }}
                className="text-[10px] bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white px-2 py-1 rounded transition-colors"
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
                className="text-[10px] bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white px-2 py-1 rounded transition-colors"
              >
                Last 3s
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-neutral-800 flex items-center justify-between bg-neutral-900/90">
          {overlay && onDelete ? (
            <button
              type="button"
              onClick={() => {
                onDelete(overlay.id);
                onClose();
              }}
              className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1.5 transition-colors"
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
              className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!text.trim()}
              className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg shadow-lg shadow-indigo-600/20 flex items-center gap-1.5 transition-all"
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
