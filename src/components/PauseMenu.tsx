import React from 'react';
import { Home, Play, RotateCw, Settings, Volume2, VolumeX } from 'lucide-react';
import { formatINR } from '../data/cargo';
import { useGameStore } from '../store/useGameStore';

interface PauseMenuProps {
  onOpenSettings: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({ onOpenSettings }) => {
  const hud = useGameStore((s) => s.hud);
  const settings = useGameStore((s) => s.settings);
  const resumeGame = useGameStore((s) => s.resumeGame);
  const restartTrip = useGameStore((s) => s.restartTrip);
  const exitToMenu = useGameStore((s) => s.exitToMenu);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const toggleMute = useGameStore((s) => s.toggleMute);

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-2xl space-y-4">
        <div className="text-center">
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-400">
            Trip Paused
          </div>
          <h2 className="font-display font-bold text-3xl text-white">Bharat Haul</h2>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center bg-slate-950/70 rounded-xl p-3 border border-slate-800 text-xs font-mono">
          <div>
            <div className="text-slate-400 text-[10px]">Remaining</div>
            <div className="text-emerald-400 font-bold">{(hud.distanceRemainingM / 1000).toFixed(2)} km</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Cargo</div>
            <div className="text-slate-100 font-bold">{hud.cargoHealth}%</div>
          </div>
          <div>
            <div className="text-slate-400 text-[10px]">Fines</div>
            <div className="text-red-400 font-bold">{formatINR(hud.finesTotal)}</div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={resumeGame}
            className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xl flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            Resume Drive
          </button>

          <button
            type="button"
            onClick={restartTrip}
            className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCw className="w-4 h-4 text-amber-400" />
            Restart Current Delivery
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              {settings.muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ transmission: settings.transmission === 'auto' ? 'manual' : 'auto' })}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold uppercase"
            >
              Gear: {settings.transmission}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-semibold flex items-center justify-center gap-2"
          >
            <Settings className="w-4 h-4" />
            Settings
          </button>

          <button
            type="button"
            onClick={exitToMenu}
            className="w-full py-2 rounded-xl text-slate-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Home className="w-4 h-4" />
            Exit to Career Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
