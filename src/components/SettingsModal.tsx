import React from 'react';
import { RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

interface SettingsModalProps {
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const resetCareer = useGameStore((s) => s.resetCareer);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-2xl text-white">Game Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div>
          <label className="text-xs font-mono uppercase tracking-wider text-slate-400 block mb-2">
            Graphics Quality
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['low', 'high'] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => updateSettings({ graphicsQuality: q })}
                className={`py-2 rounded-xl text-sm font-semibold capitalize border transition-colors ${
                  settings.graphicsQuality === q
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {q === 'low' ? 'Low (Max FPS)' : 'High (Shadows + FX)'}
              </button>
            ))}
          </div>
        </div>

        {/* Transmission */}
        <div>
          <label className="text-xs font-mono uppercase tracking-wider text-slate-400 block mb-2">
            Transmission Mode
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(['auto', 'manual'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => updateSettings({ transmission: mode })}
                className={`py-2 rounded-xl text-sm font-semibold border transition-colors ${
                  settings.transmission === mode
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {mode === 'auto' ? 'Automatic' : 'Manual (Shift/Ctrl)'}
              </button>
            ))}
          </div>
        </div>

        {/* Indian Air Horn Style */}
        <div>
          <label className="text-xs font-mono uppercase tracking-wider text-slate-400 block mb-2">
            Indian Air Horn Style
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['dual_trumpet', 'Dual Trumpet'],
                ['musical_indian', 'Musical Indian'],
              ] as const
            ).map(([style, label]) => {
              const active = (settings.hornStyle ?? 'dual_trumpet') === style;
              return (
                <button
                  key={style}
                  type="button"
                  onClick={() => updateSettings({ hornStyle: style })}
                  className={`py-2 rounded-xl text-sm font-semibold border transition-colors ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-slate-950 border-slate-700 text-slate-400'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Audio Volume */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Engine & Horn Audio ({Math.round(settings.volume * 100)}%)
            </label>
            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              className="text-xs flex items-center gap-1 text-amber-300"
            >
              {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              {settings.muted ? 'Muted' : 'Active'}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={settings.volume}
            onChange={(e) => updateSettings({ volume: parseFloat(e.target.value) })}
            className="w-full accent-amber-500"
          />
        </div>

        {/* Mobile Touch Controls */}
        <div>
          <label className="text-xs font-mono uppercase tracking-wider text-slate-400 block mb-2">
            On-Screen Touch Controls
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(['auto', 'on', 'off'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => updateSettings({ showMobileControls: m })}
                className={`py-1.5 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                  settings.showMobileControls === m
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-slate-950 border-slate-700 text-slate-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Controls Reference */}
        <div className="bg-slate-950/70 rounded-xl p-3 border border-slate-800 text-[11px] font-mono text-slate-300 grid grid-cols-2 gap-1.5">
          <span><b className="text-amber-400">W/S or ↑/↓</b> Gas/Brake</span>
          <span><b className="text-amber-400">A/D or ←/→</b> Steer</span>
          <span><b className="text-amber-400">Space</b> Air Handbrake</span>
          <span><b className="text-amber-400">H</b> Indian Air Horn</span>
          <span><b className="text-amber-400">Q / E</b> L/R Blinkers</span>
          <span><b className="text-amber-400">L</b> Headlights (3-way)</span>
          <span><b className="text-amber-400">V</b> Wipers</span>
          <span><b className="text-amber-400">C</b> Cycle Camera</span>
          <span><b className="text-amber-400">Shift/Ctrl</b> Gear +/-</span>
          <span><b className="text-amber-400">R</b> Refuel at Pump</span>
          <span><b className="text-amber-400">T</b> Chai at Dhaba</span>
        </div>

        <button
          type="button"
          onClick={() => {
            if (window.confirm('Reset all career cash, unlocked trucks, and XP progress?')) {
              resetCareer();
              onClose();
            }
          }}
          className="w-full py-2 rounded-xl text-xs font-semibold text-red-300 bg-red-950/40 hover:bg-red-950/70 border border-red-500/30 flex items-center justify-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Career Save
        </button>
      </div>
    </div>
  );
};
