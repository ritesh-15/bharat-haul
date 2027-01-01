import React from 'react';
import {
  Award,
  Briefcase,
  CloudFog,
  CloudRain,
  Lock,
  Play,
  Settings,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Truck,
  Wrench,
} from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { formatINR, xpRequiredForLevel } from '../data/cargo';
import { ROUTE_ORDER, ROUTE_SPECS } from '../data/routes';
import { TRUCK_SPECS } from '../data/trucks';
import { useGameStore } from '../store/useGameStore';
import type { TimeOfDay, WeatherType } from '../types/game';

interface MainMenuProps {
  onOpenSettings: () => void;
}

const WEATHER_META: Record<WeatherType, { label: string; icon: React.ReactNode }> = {
  clear: { label: 'Clear', icon: <Sun className="w-3.5 h-3.5" /> },
  rain: { label: 'Monsoon', icon: <CloudRain className="w-3.5 h-3.5" /> },
  fog: { label: 'Fog/Snow', icon: <CloudFog className="w-3.5 h-3.5" /> },
};

const TIME_META: Record<TimeOfDay, { label: string; icon: React.ReactNode }> = {
  morning: { label: 'Morning', icon: <Sunrise className="w-3.5 h-3.5" /> },
  afternoon: { label: 'Noon', icon: <Sun className="w-3.5 h-3.5" /> },
  sunset: { label: 'Sunset', icon: <Sunset className="w-3.5 h-3.5" /> },
  night: { label: 'Night', icon: <Moon className="w-3.5 h-3.5" /> },
};

export const MainMenu: React.FC<MainMenuProps> = ({ onOpenSettings }) => {
  const progress = useGameStore((s) => s.progress);
  const selectedRouteId = useGameStore((s) => s.selectedRouteId);
  const selectedWeather = useGameStore((s) => s.selectedWeather);
  const selectedTimeOfDay = useGameStore((s) => s.selectedTimeOfDay);
  const setRouteSelection = useGameStore((s) => s.setRouteSelection);
  const setWeatherSelection = useGameStore((s) => s.setWeatherSelection);
  const setTimeSelection = useGameStore((s) => s.setTimeSelection);
  const setScreen = useGameStore((s) => s.setScreen);
  const quickPlay = useGameStore((s) => s.quickPlay);

  const selectedTruck = TRUCK_SPECS[progress.selectedTruckId];
  const activeRoute = ROUTE_SPECS[selectedRouteId];
  const xpReq = xpRequiredForLevel(progress.level);
  const xpPct = Math.min(100, Math.round((progress.xp / xpReq) * 100));

  return (
    <div className="fixed inset-0 z-30 bg-gradient-to-br from-slate-950/92 via-slate-900/75 to-slate-950/90 backdrop-blur-[2px] flex flex-col justify-between p-4 sm:p-6 overflow-y-auto">
      {/* Top Career Header Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 w-full max-w-6xl mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Truck className="w-6 h-6 text-slate-950" />
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-wide text-white leading-none">
              BHARAT <span className="text-amber-400">HAUL</span>
            </h1>
            <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-400">
              Indian Highway Truck Simulator
            </p>
          </div>
        </div>

        {/* Career Stats Bar */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="hud-panel rounded-xl px-3.5 py-2 flex items-center gap-2.5">
            <Award className="w-4 h-4 text-amber-400" />
            <div>
              <div className="text-[10px] font-mono uppercase text-slate-400 leading-none">
                Lvl {progress.level} • {progress.xp}/{xpReq} XP
              </div>
              <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1">
                <div className="h-full bg-amber-400" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="hud-panel rounded-xl px-3.5 py-2">
            <div className="text-[10px] font-mono uppercase text-slate-400 leading-none">Cash Balance</div>
            <div className="font-mono font-bold text-emerald-400 text-sm sm:text-base">
              {formatINR(progress.cash)}
            </div>
          </div>

          <div className="hud-panel rounded-xl px-3 py-2 flex items-center gap-1.5">
            <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            <span className="font-mono font-bold text-slate-100 text-sm">
              {progress.safetyRating.toFixed(1)}
            </span>
          </div>

          <button
            type="button"
            id="btn-open-settings"
            onClick={onOpenSettings}
            className="hud-panel hover:border-amber-400/70 rounded-xl p-2.5 text-slate-200 transition-colors"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="w-full max-w-6xl mx-auto my-auto py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
        {/* Left Hero Column */}
        <section className="lg:col-span-5 flex flex-col gap-4">
          <div className="hud-panel rounded-2xl p-5 border border-slate-700/70">
            <div className="text-[11px] font-mono uppercase tracking-widest text-amber-400 mb-1">
              Active Rig • {selectedTruck.plateNumber}
            </div>
            <div className="font-display font-bold text-3xl text-white leading-tight">
              {selectedTruck.name}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 mb-4">
              {selectedTruck.category} • Cap: {selectedTruck.cargoCapacityTons}T • Max {selectedTruck.maxSpeedKmh} km/h • Payout ×{selectedTruck.payoutMultiplier}
            </p>

            {/* Primary CTA Buttons */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                id="btn-quick-play"
                onClick={() => {
                  audioEngine.unlock();
                  quickPlay();
                }}
                className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-display font-bold text-xl tracking-wide flex items-center justify-center gap-2.5 shadow-lg shadow-orange-500/25 transition-all active:scale-[0.99]"
              >
                <Play className="w-5 h-5 fill-slate-950" />
                QUICK PLAY — {activeRoute.highwayCode}
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  id="btn-freight-market"
                  onClick={() => {
                    audioEngine.unlock();
                    setScreen('freight');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 text-white font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors"
                >
                  <Briefcase className="w-4 h-4 text-amber-400" />
                  Freight Market
                </button>
                <button
                  type="button"
                  id="btn-garage"
                  onClick={() => {
                    audioEngine.unlock();
                    setScreen('garage');
                  }}
                  className="py-2.5 px-4 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 text-white font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors"
                >
                  <Wrench className="w-4 h-4 text-emerald-400" />
                  Garage ({progress.unlockedTrucks.length}/4)
                </button>
              </div>
            </div>
          </div>

          {/* Environment Pills */}
          <div className="hud-panel rounded-2xl p-4 flex flex-col gap-3">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Time of Day
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {activeRoute.availableTimes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTimeSelection(t)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 border transition-colors ${
                      selectedTimeOfDay === t
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {TIME_META[t].icon}
                    {TIME_META[t].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
                Weather Conditions
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {activeRoute.availableWeathers.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setWeatherSelection(w)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                      selectedWeather === w
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-900/60 border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {WEATHER_META[w].icon}
                    {WEATHER_META[w].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: 5 Indian Highway Route Cards */}
        <section className="lg:col-span-7 flex flex-col gap-2.5">
          <div className="text-[11px] font-mono uppercase tracking-widest text-slate-300 px-1">
            Select Indian Highway Corridor (5 Routes)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ROUTE_ORDER.map((rid) => {
              const r = ROUTE_SPECS[rid];
              const locked = progress.level < r.unlockLevel;
              const selected = selectedRouteId === rid;
              const isCoastal = rid === 'konkan_coastal';
              return (
                <button
                  key={rid}
                  type="button"
                  disabled={locked}
                  onClick={() => setRouteSelection(rid)}
                  className={`hud-panel rounded-2xl p-4 text-left transition-all relative border ${
                    isCoastal ? 'sm:col-span-2' : ''
                  } ${
                    locked
                      ? 'opacity-55 cursor-not-allowed border-slate-800'
                      : selected
                      ? 'border-amber-400 ring-2 ring-amber-400/25 bg-slate-900/90'
                      : isCoastal
                      ? 'border-cyan-500/50 hover:border-cyan-400'
                      : 'border-slate-700/70 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-highway-nhai text-white font-mono text-[10px] font-bold">
                        {r.highwayCode}
                      </span>
                      {isCoastal && (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 font-mono text-[10px] font-bold tracking-wide">
                          NEW • SEA HIGHWAY
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                        r.difficulty === 'Easy'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : r.difficulty === 'Medium'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {r.difficulty} • {r.payoutMultiplier}×
                    </span>
                  </div>
                  <div className="font-display font-bold text-xl text-white flex items-center gap-1.5">
                    {locked && <Lock className="w-4 h-4 text-slate-400" />}
                    {r.name}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{r.description}</p>
                  <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono text-slate-300">
                    <span>{r.lanesPerSide * 2}-lane • {r.estimatedMinutes}</span>
                    {locked ? (
                      <span className="text-amber-400">Unlocks Lvl {r.unlockLevel}</span>
                    ) : (
                      <span className="text-emerald-400">Ready</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Bottom Rule Reminder Strip */}
      <footer className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 font-mono">
        <span>Keep Left (LHT) • Slow &lt;20 km/h at FASTag Tolls • Blow Horn [H] to Make AI Yield</span>
        <span>Trips: {progress.completedTrips} • {progress.totalKm.toFixed(1)} km logged</span>
      </footer>
    </div>
  );
};
