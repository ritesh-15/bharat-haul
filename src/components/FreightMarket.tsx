import React from 'react';
import { ArrowLeft, AlertTriangle, Clock, Flame, Lock, Package, Play, ShieldCheck, Weight } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { formatINR, generateContractsForRoute } from '../data/cargo';
import { ROUTE_ORDER, ROUTE_SPECS } from '../data/routes';
import { TRUCK_SPECS } from '../data/trucks';
import { useGameStore } from '../store/useGameStore';
import type { CargoCategory } from '../types/game';

const CATEGORY_BADGE: Record<CargoCategory, { label: string; cls: string; icon: React.ReactNode }> = {
  perishable: { label: 'Perishable', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40', icon: <Clock className="w-3.5 h-3.5" /> },
  heavy: { label: 'Heavy Load', cls: 'bg-slate-600/30 text-slate-200 border-slate-500/40', icon: <Weight className="w-3.5 h-3.5" /> },
  fragile: { label: 'Fragile', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40', icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  hazardous: { label: 'Hazardous', cls: 'bg-red-500/20 text-red-300 border-red-500/40', icon: <Flame className="w-3.5 h-3.5" /> },
};

export const FreightMarket: React.FC = () => {
  const progress = useGameStore((s) => s.progress);
  const selectedRouteId = useGameStore((s) => s.selectedRouteId);
  const selectedWeather = useGameStore((s) => s.selectedWeather);
  const selectedTimeOfDay = useGameStore((s) => s.selectedTimeOfDay);
  const setRouteSelection = useGameStore((s) => s.setRouteSelection);
  const startTrip = useGameStore((s) => s.startTrip);
  const setScreen = useGameStore((s) => s.setScreen);

  const truck = TRUCK_SPECS[progress.selectedTruckId];
  const route = ROUTE_SPECS[selectedRouteId];
  const contracts = generateContractsForRoute(selectedRouteId, progress.selectedTruckId, progress.level);

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/95 backdrop-blur-md flex flex-col p-4 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-6xl mx-auto flex flex-col gap-5">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className="hud-panel hover:border-amber-400/70 rounded-xl p-2.5 text-slate-200 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
                Freight Market & Job Board
              </h2>
              <p className="text-xs text-slate-400 font-mono">
                Matched to {truck.name} ({truck.cargoCapacityTons}T cap • ×{truck.payoutMultiplier} multiplier)
              </p>
            </div>
          </div>

          <div className="hud-panel rounded-xl px-4 py-2 font-mono text-sm">
            <span className="text-slate-400 mr-2">Wallet:</span>
            <span className="font-bold text-emerald-400">{formatINR(progress.cash)}</span>
          </div>
        </header>

        {/* Route Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {ROUTE_ORDER.map((rid) => {
            const r = ROUTE_SPECS[rid];
            const locked = progress.level < r.unlockLevel;
            const active = selectedRouteId === rid;
            return (
              <button
                key={rid}
                type="button"
                disabled={locked}
                onClick={() => setRouteSelection(rid)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border flex items-center gap-2 transition-colors ${
                  locked
                    ? 'opacity-45 cursor-not-allowed bg-slate-900 border-slate-800 text-slate-500'
                    : active
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {locked && <Lock className="w-3.5 h-3.5" />}
                <span className="font-mono">{r.highwayCode}</span>
                <span>{r.name}</span>
                {locked && <span className="text-[10px] text-amber-400">(Lvl {r.unlockLevel})</span>}
              </button>
            );
          })}
        </div>

        {/* Contract Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {contracts.map((c) => {
            const badge = CATEGORY_BADGE[c.category];
            const locked = progress.level < c.minLevel;
            const mins = Math.floor(c.timeLimitSec / 60);
            const secs = String(c.timeLimitSec % 60).padStart(2, '0');
            return (
              <div
                key={c.id}
                className={`hud-panel rounded-2xl p-4 flex flex-col justify-between gap-4 border ${
                  locked ? 'opacity-60 border-slate-800' : 'border-slate-700/80 hover:border-amber-400/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border flex items-center gap-1 ${badge.cls}`}>
                      {badge.icon}
                      {badge.label}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{c.weightTons} Tons</span>
                  </div>

                  <h3 className="font-display font-bold text-xl text-white flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    {c.title}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1.5">{c.description}</p>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-mono bg-slate-950/60 rounded-xl p-2.5 border border-slate-800">
                    <div>
                      <span className="text-slate-500 block">Route</span>
                      <span className="text-slate-200">{route.highwayCode}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Time Limit</span>
                      <span className="text-slate-200">{mins}:{secs}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">On-Time Bonus</span>
                      <span className="text-emerald-400">+{formatINR(c.onTimeBonus)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">XP Reward</span>
                      <span className="text-amber-300">+{c.xpReward} XP</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-slate-400">Base Payout</div>
                    <div className="font-display font-bold text-2xl text-emerald-400">
                      {formatINR(c.basePayout)}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      audioEngine.unlock();
                      startTrip(c, selectedWeather, selectedTimeOfDay);
                    }}
                    className={`px-4 py-2.5 rounded-xl font-display font-bold text-lg flex items-center gap-1.5 transition-colors ${
                      locked
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {locked ? (
                      <>
                        <Lock className="w-4 h-4" />
                        Lvl {c.minLevel}
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-slate-950" />
                        Accept Job
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="text-xs text-slate-400 flex items-center gap-2 font-mono">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Zero E-Challan runs award an extra +22% Safe Driving Bonus on top of Base Payout!
        </div>
      </div>
    </div>
  );
};
