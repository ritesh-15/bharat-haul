import React, { useState } from 'react';
import { ArrowLeft, Check, Lock, Palette, Sparkles, Type } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { formatINR } from '../data/cargo';
import { LED_OPTIONS, PAINT_OPTIONS, SLOGAN_OPTIONS, TRUCK_ORDER, TRUCK_SPECS } from '../data/trucks';
import { useGameStore } from '../store/useGameStore';
import { GarageScene } from '../three/GarageScene';
import type { TruckId } from '../types/game';

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 text-slate-400 font-mono text-[11px]">{label}</span>
      <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-300"
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="w-7 text-right font-mono text-slate-200 text-[11px]">{value}</span>
    </div>
  );
}

export const GarageView: React.FC = () => {
  const progress = useGameStore((s) => s.progress);
  const setScreen = useGameStore((s) => s.setScreen);
  const selectTruck = useGameStore((s) => s.selectTruck);
  const buyTruck = useGameStore((s) => s.buyTruck);
  const applyPaint = useGameStore((s) => s.applyPaint);
  const applySlogan = useGameStore((s) => s.applySlogan);
  const applyLed = useGameStore((s) => s.applyLed);

  const [viewedTruckId, setViewedTruckId] = useState<TruckId>(progress.selectedTruckId);
  const [tab, setTab] = useState<'paint' | 'slogan' | 'led'>('paint');

  const spec = TRUCK_SPECS[viewedTruckId];
  const owned = progress.unlockedTrucks.includes(viewedTruckId);
  const active = progress.selectedTruckId === viewedTruckId;
  const custom = progress.customizations[viewedTruckId];
  const canAfford = progress.cash >= spec.price;

  return (
    <div className="fixed inset-0 z-30 bg-slate-950 flex flex-col lg:flex-row overflow-hidden">
      {/* 3D Interactive Turntable Viewport */}
      <div className="relative flex-1 min-h-[42vh] lg:min-h-full">
        <GarageScene truckId={viewedTruckId} customization={custom} />

        {/* Top-left overlay header */}
        <div className="absolute top-3 left-3 flex items-center gap-2.5 z-10">
          <button
            type="button"
            onClick={() => setScreen('menu')}
            className="hud-panel hover:border-amber-400/70 rounded-xl p-2.5 text-slate-100 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="hud-panel rounded-xl px-3.5 py-2">
            <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
              Bharat Haul Showroom
            </div>
            <div className="font-display font-bold text-xl text-white leading-tight">{spec.name}</div>
          </div>
        </div>

        {/* Cash pill */}
        <div className="absolute top-3 right-3 hud-panel rounded-xl px-3.5 py-2 font-mono text-sm z-10">
          <span className="text-slate-400 mr-2">Cash:</span>
          <span className="font-bold text-emerald-400">{formatINR(progress.cash)}</span>
        </div>

        {/* Fleet selector pills at bottom of viewport */}
        <div className="absolute inset-x-3 bottom-3 flex gap-2 overflow-x-auto pb-1 z-10">
          {TRUCK_ORDER.map((tid) => {
            const t = TRUCK_SPECS[tid];
            const isOwned = progress.unlockedTrucks.includes(tid);
            const isViewed = viewedTruckId === tid;
            return (
              <button
                key={tid}
                type="button"
                onClick={() => setViewedTruckId(tid)}
                className={`hud-panel flex-shrink-0 rounded-xl px-3.5 py-2 text-left border transition-all ${
                  isViewed ? 'border-amber-400 ring-2 ring-amber-400/25' : 'border-slate-700/70 hover:border-slate-500'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display font-bold text-sm text-white">
                  {!isOwned && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                  {t.name}
                </div>
                <div className="text-[10px] font-mono text-slate-400">
                  {isOwned ? (progress.selectedTruckId === tid ? 'Selected' : 'Owned') : formatINR(t.price)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Specs & Customization Panel */}
      <aside className="w-full lg:w-[390px] bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 sm:p-5 flex flex-col gap-4 overflow-y-auto max-h-[54vh] lg:max-h-full">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
              {spec.brand} • {spec.category}
            </span>
            <span className="font-mono text-xs text-slate-300 bg-slate-800 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
              {spec.plateNumber}
            </span>
          </div>
          <h2 className="font-display font-bold text-2xl text-white mt-0.5">{spec.name}</h2>
          <p className="text-xs text-slate-400 mt-0.5">{spec.tagline}</p>
        </div>

        {/* Stat Bars */}
        <div className="space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
          <StatBar label="Power" value={spec.stats.power} />
          <StatBar label="Braking" value={spec.stats.braking} />
          <StatBar label="Handling" value={spec.stats.handling} />
          <StatBar label="Cargo Cap." value={spec.stats.cargoRating} />
          <StatBar label="Fuel Econ." value={spec.stats.fuelRating} />
          <div className="pt-1.5 border-t border-slate-800 flex justify-between text-[11px] font-mono text-slate-300">
            <span>Max {spec.maxSpeedKmh} km/h</span>
            <span>{spec.cargoCapacityTons} Tons</span>
            <span>Payout ×{spec.payoutMultiplier}</span>
          </div>
        </div>

        {/* Buy / Select Button */}
        <div>
          {owned ? (
            <button
              type="button"
              disabled={active}
              onClick={() => {
                selectTruck(viewedTruckId);
                audioEngine.playCoinChime();
              }}
              className={`w-full py-2.5 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors ${
                active
                  ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 cursor-default'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {active ? (
                <>
                  <Check className="w-5 h-5" /> Selected for Driving
                </>
              ) : (
                'Select Truck'
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => {
                if (buyTruck(viewedTruckId)) {
                  audioEngine.playCoinChime();
                }
              }}
              className={`w-full py-2.5 rounded-xl font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors ${
                canAfford
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed'
              }`}
            >
              {canAfford ? `Purchase — ${formatINR(spec.price)}` : `Need ${formatINR(spec.price - progress.cash)} more`}
            </button>
          )}
        </div>

        {/* Customization Tabs */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('paint')}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'paint' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" /> Paint
            </button>
            <button
              type="button"
              onClick={() => setTab('slogan')}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'slogan' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Type className="w-3.5 h-3.5" /> Art
            </button>
            <button
              type="button"
              onClick={() => setTab('led')}
              className={`py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'led' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> LEDs
            </button>
          </div>

          {tab === 'paint' && (
            <div className="grid grid-cols-3 gap-2">
              {PAINT_OPTIONS.map((p) => {
                const isOwned = progress.purchasedColors.includes(p.hex) || p.price === 0;
                const isEquipped = custom.paintColor === p.hex;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (applyPaint(viewedTruckId, p.hex, p.accent)) audioEngine.playCoinChime();
                    }}
                    className={`p-2 rounded-xl border text-left transition-all ${
                      isEquipped
                        ? 'border-amber-400 bg-amber-500/10'
                        : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                    }`}
                  >
                    <div
                      className="w-full h-6 rounded-md border border-white/20 mb-1.5"
                      style={{ background: `linear-gradient(120deg, ${p.hex} 65%, ${p.accent} 65%)` }}
                    />
                    <div className="text-[10px] font-semibold text-slate-200 truncate">{p.name}</div>
                    <div className="text-[9px] font-mono text-slate-400">
                      {isEquipped ? 'Equipped' : isOwned ? 'Owned' : formatINR(p.price)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'slogan' && (
            <div className="space-y-2">
              {SLOGAN_OPTIONS.map((s) => {
                const isOwned = progress.purchasedSlogans.includes(s.id) || s.price === 0;
                const isEquipped = custom.slogan === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (applySlogan(viewedTruckId, s.id)) audioEngine.playCoinChime();
                    }}
                    className={`w-full p-2.5 rounded-xl border flex items-center justify-between text-left transition-colors ${
                      isEquipped ? 'border-amber-400 bg-amber-500/10' : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{s.label}</div>
                      <div className="text-[10px] font-mono text-amber-300/80">{s.text}</div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-300">
                      {isEquipped ? 'Active' : isOwned ? 'Owned' : formatINR(s.price)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'led' && (
            <div className="grid grid-cols-2 gap-2">
              {LED_OPTIONS.map((l) => {
                const isOwned = progress.purchasedLeds.includes(l.id) || l.price === 0;
                const isEquipped = custom.ledColor === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      if (applyLed(viewedTruckId, l.id)) audioEngine.playCoinChime();
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      isEquipped ? 'border-amber-400 bg-amber-500/10' : 'border-slate-700 bg-slate-950/60 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className="w-3.5 h-3.5 rounded-full"
                        style={{
                          backgroundColor: l.hex,
                          boxShadow: l.id !== 'none' ? `0 0 8px ${l.hex}` : 'none',
                        }}
                      />
                      <span className="text-xs font-semibold text-white">{l.label}</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {isEquipped ? 'Active' : isOwned ? 'Owned' : formatINR(l.price)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
