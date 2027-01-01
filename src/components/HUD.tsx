import React, { useEffect, useMemo, useRef } from 'react';
import {
  Camera,
  CloudRain,
  Coffee,
  Fuel,
  Lightbulb,
  Megaphone,
  Menu,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { formatINR } from '../data/cargo';
import { getRoadSpline } from '../engine/spline';
import { liveInputState, useGameStore } from '../store/useGameStore';
import type { MirrorBlip } from '../types/game';

const MiniMapCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const routeId = useGameStore((s) => s.activeTrip?.routeId ?? 'nagpur_hyderabad');
  const miniMap = useGameStore((s) => s.hud.miniMap);
  const spline = useMemo(() => getRoadSpline(routeId), [routeId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle dark slate radar background
    ctx.fillStyle = 'rgba(10, 16, 30, 0.92)';
    ctx.fillRect(0, 0, w, h);

    // Local radar centered on player truck, rotated so truck forward points UP!
    const scale = 0.24; // ~330m forward/back view
    const cx = w * 0.5;
    const cy = h * 0.62;
    const cosH = Math.cos(-miniMap.truckHeading);
    const sinH = Math.sin(-miniMap.truckHeading);

    const toScreen = (wx: number, wz: number) => {
      const dx = wx - miniMap.truckX;
      const dz = wz - miniMap.truckZ;
      // Rotate world delta by -heading so forward (-Z) faces straight UP on radar
      const rx = dx * cosH - dz * sinH;
      const rz = dx * sinH + dz * cosH;
      return [cx + rx * scale, cy + rz * scale] as const;
    };

    // Grid ring
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.stroke();

    // Coastal Arabian Sea translucent deep-teal band along left side of spline
    if (spline.route.coastalMode) {
      ctx.strokeStyle = 'rgba(14, 116, 144, 0.42)';
      ctx.lineWidth = 42;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < spline.frames.length; i += 12) {
        const f = spline.frames[i];
        const wx = f.position.x + f.right.x * -110;
        const wz = f.position.z + f.right.z * -110;
        const [sx, sy] = toScreen(wx, wz);
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    // Road spline path
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    spline.miniMapPoints.forEach((p, idx) => {
      const [sx, sy] = toScreen(p.x, p.z);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // Amber inner guide line
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Highlight sea_bridge deck span in crisp cyan
    for (const lm of spline.route.landmarks) {
      if (lm.type !== 'sea_bridge') continue;
      const bCenter = lm.ratio * spline.totalLength;
      const bHalf = (lm.lengthM ?? 480) * 0.5;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      const segs = 12;
      for (let k = 0; k <= segs; k++) {
        const sf = spline.getFrameAtS(bCenter - bHalf + (k / segs) * (bHalf * 2));
        const [bx, by] = toScreen(sf.position.x, sf.position.z);
        if (k === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }

    // Hazard dots (potholes = orange, active roadwork barricades = bright red)
    if (miniMap.hazards) {
      for (const hz of miniMap.hazards) {
        const [hx, hy] = toScreen(hz.x, hz.z);
        if (hx < 0 || hx > w || hy < 0 || hy > h) continue;
        ctx.fillStyle = hz.type === 'roadwork' ? '#ef4444' : '#fb923c';
        ctx.beginPath();
        ctx.arc(hx, hy, hz.type === 'roadwork' ? 2.5 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Landmarks (Toll, Fuel, Signal, Dhaba)
    for (const lm of spline.route.landmarks) {
      const f = spline.getFrameAtS(lm.ratio * spline.totalLength);
      const [lx, ly] = toScreen(f.position.x, f.position.z);
      if (lx < -10 || lx > w + 10 || ly < -10 || ly > h + 10) continue;
      if (lm.type === 'toll') {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(lx - 4, ly - 4, 8, 8);
      } else if (lm.type === 'fuel') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(lx, ly, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.type === 'dhaba') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (lm.type === 'signal') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Point B marker
    const bay = spline.getParkingBayCenter();
    const [bx, by] = toScreen(bay.frame.position.x, bay.frame.position.z);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Traffic blips (bike cyan, cow pale cream, oncoming coral red, same-dir slate white)
    for (const t of miniMap.traffic) {
      const [tx, ty] = toScreen(t.x, t.z);
      if (tx < 0 || tx > w || ty < 0 || ty > h) continue;
      if (t.type === 'bike') {
        ctx.fillStyle = '#38bdf8';
      } else if (t.type === 'cow') {
        ctx.fillStyle = '#fde68a';
      } else {
        ctx.fillStyle = t.oncoming ? '#f87171' : '#e2e8f0';
      }
      const radius =
        t.type === 'bus' || t.type === 'truck'
          ? 2.8
          : t.type === 'cow'
          ? 2.6
          : t.type === 'bike'
          ? 1.7
          : 2.0;
      ctx.beginPath();
      ctx.arc(tx, ty, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron arrow pointing UP
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5.5, cy + 5.5);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx - 5.5, cy + 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }, [miniMap, spline]);

  return (
    <canvas
      ref={canvasRef}
      width={156}
      height={138}
      className="rounded-lg border border-slate-700/80 block"
    />
  );
};

const RearMirrorBox: React.FC<{ side: 'left' | 'right'; blips: MirrorBlip[] }> = ({ side, blips }) => {
  const filtered = blips.filter((b) => b.side === side);
  return (
    <div
      className={`hud-panel w-28 h-16 rounded-lg overflow-hidden relative border-2 border-slate-500/70 ${
        side === 'left' ? 'origin-left' : 'origin-right'
      }`}
    >
      <div className="absolute inset-0 bg-gradient-to-b from-slate-800/80 via-slate-900/90 to-slate-950/95" />
      {/* Mini road perspective lines */}
      <div className="absolute inset-x-0 bottom-0 h-10 opacity-35 bg-gradient-to-t from-slate-600/40 to-transparent" />
      <div className="absolute top-1 left-1.5 text-[9px] font-mono uppercase tracking-wider text-slate-400">
        {side === 'left' ? 'L-MIRROR' : 'R-MIRROR'}
      </div>
      {filtered.map((b, i) => {
        const yPct = Math.max(18, Math.min(82, 85 - (b.relDistM / 75) * 62));
        const xPct = side === 'left'
          ? Math.max(14, Math.min(82, 75 + b.latDiffM * 6))
          : Math.max(14, Math.min(86, 25 + b.latDiffM * 6));
        const size = Math.max(6, 15 - (b.relDistM / 75) * 9);
        return (
          <div
            key={i}
            style={{
              left: `${xPct}%`,
              top: `${yPct}%`,
              width: `${size}px`,
              height: `${size * 0.68}px`,
              backgroundColor: b.color,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-amber-200/80 shadow-[0_0_6px_rgba(254,240,138,0.65)]"
          />
        );
      })}
      {filtered.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center text-[9px] text-slate-500 font-mono">
          CLEAR
        </div>
      )}
    </div>
  );
};

export const HUD: React.FC = () => {
  const hud = useGameStore((s) => s.hud);
  const alerts = useGameStore((s) => s.alerts);
  const activeTrip = useGameStore((s) => s.activeTrip);
  const settings = useGameStore((s) => s.settings);
  const cash = useGameStore((s) => s.progress.cash);
  const pauseGame = useGameStore((s) => s.pauseGame);
  const toggleMute = useGameStore((s) => s.toggleMute);

  const weather = activeTrip?.weather ?? 'clear';
  const overspeeding = hud.speedKmh > hud.speedLimitKmh + 10;
  const fuelPct = hud.fuelMaxLiters > 0 ? Math.round((hud.fuelLiters / hud.fuelMaxLiters) * 100) : 0;
  const rpmPct = Math.max(0, Math.min(100, ((hud.rpm - 650) / 2550) * 100));
  const distKm = (hud.distanceRemainingM / 1000).toFixed(2);
  const timeLeftSec = Math.max(0, Math.round(hud.timeLimitSec - hud.elapsedSec));
  const timeMin = Math.floor(timeLeftSec / 60);
  const timeSec = String(timeLeftSec % 60).padStart(2, '0');
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const speedNeedleDeg = -130 + Math.min(1, hud.speedKmh / 110) * 260;

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Cabin Rain Drops Overlay when wipers are off (3D wipers sweep inside CabinInterior!) */}
      {hud.cameraMode === 'cabin' && weather === 'rain' && !hud.wipersOn && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-10">
          <div className="w-full h-full opacity-40 bg-[radial-gradient(circle_at_20%_30%,rgba(226,232,240,0.45)_1px,transparent_2px),radial-gradient(circle_at_70%_20%,rgba(226,232,240,0.4)_1.5px,transparent_2.5px),radial-gradient(circle_at_45%_65%,rgba(226,232,240,0.35)_1.5px,transparent_3px)] bg-[length:90px_90px]" />
        </div>
      )}

      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-2 relative z-20">
        {/* TOP-LEFT: Live GPS Mini-Map */}
        <div className="hud-panel rounded-xl p-2 flex flex-col gap-1.5">
          <div className="hidden sm:block">
            <MiniMapCanvas />
          </div>
          <div className="flex items-center justify-between gap-3 text-[11px] font-mono px-0.5">
            <span className="text-emerald-400 font-bold">{distKm} km left</span>
            <span className="text-slate-300">{timeMin}:{timeSec}</span>
          </div>
          <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-150"
              style={{ width: `${Math.round(hud.progressRatio * 100)}%` }}
            />
          </div>
          {hud.nextLandmarkLabel && (
            <div className="text-[10px] text-amber-300/95 flex items-center justify-between gap-2 max-w-[164px]">
              <span className="truncate">Next: {hud.nextLandmarkLabel}</span>
              <span className="font-mono shrink-0 text-amber-200">{hud.nextLandmarkDistM}m</span>
            </div>
          )}
        </div>

        {/* TOP-CENTER: Speed Limit Sign, Cargo Integrity, Signal & Contextual Banners */}
        <div className="flex flex-col items-center gap-1.5 flex-1 max-w-md mx-auto">
          <div className="flex items-center gap-2">
            {/* Indian Circular Speed Limit Sign */}
            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white border-[5px] flex items-center justify-center shadow-lg transition-transform ${
                overspeeding ? 'border-red-600 scale-110 ring-4 ring-red-500/40' : 'border-red-600'
              }`}
            >
              <span className="font-display font-bold text-slate-950 text-xl sm:text-2xl leading-none">
                {hud.speedLimitKmh}
              </span>
            </div>

            {/* Cargo Health & Fines Pill */}
            <div className="hud-panel rounded-xl px-3 py-1.5 flex items-center gap-3 text-xs">
              <div>
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Cargo</div>
                <div className={`font-mono font-bold ${hud.cargoHealth < 55 ? 'text-red-400' : hud.cargoHealth < 80 ? 'text-amber-300' : 'text-emerald-400'}`}>
                  {hud.cargoHealth}%
                </div>
              </div>
              <div className="h-6 w-px bg-slate-700" />
              <div>
                <div className="text-[9px] uppercase tracking-wider text-slate-400">Balance</div>
                <div className="font-mono font-bold text-amber-300">{formatINR(cash)}</div>
              </div>
              {hud.challanCount > 0 && (
                <>
                  <div className="h-6 w-px bg-slate-700" />
                  <div>
                    <div className="text-[9px] uppercase tracking-wider text-red-300">Challans</div>
                    <div className="font-mono font-bold text-red-400">-{formatINR(hud.finesTotal)}</div>
                  </div>
                </>
              )}
            </div>

            {/* Upcoming Signal Pill */}
            {hud.nextSignalState && (
              <div className="hud-panel rounded-xl px-2.5 py-1.5 flex items-center gap-1.5">
                <span
                  className={`w-3 h-3 rounded-full ${
                    hud.nextSignalState === 'red'
                      ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
                      : hud.nextSignalState === 'yellow'
                      ? 'bg-amber-400 shadow-[0_0_8px_#facc15]'
                      : 'bg-emerald-400 shadow-[0_0_8px_#22c55e]'
                  }`}
                />
                <span className="font-mono text-[11px] text-slate-200">{hud.nextSignalDistM}m</span>
              </div>
            )}
          </div>

          {/* Wrong-Side Driving Critical Warning */}
          {hud.wrongSideWarning && (
            <div className="bg-red-600/95 border border-red-300/70 text-white px-4 py-1 rounded-full text-xs font-bold tracking-wide uppercase flex items-center gap-1.5 animate-pulse shadow-lg">
              <ShieldAlert className="w-4 h-4" />
              Wrong Side! Keep Left (Indian Highway LHT)
            </div>
          )}

          {/* FASTag Toll Approach Warning */}
          {hud.nearToll && hud.tollFeePending && (
            <div className="bg-amber-500/95 text-slate-950 px-4 py-1 rounded-full text-xs font-bold tracking-wide uppercase shadow-lg">
              FASTag Toll Ahead — Slow Below 20 km/h (₹150 Auto-Debit)
            </div>
          )}

          {/* Fuel Pump Bay Refuel Prompt */}
          {hud.nearFuelPump && (
            <button
              type="button"
              onClick={() => {
                liveInputState.requestRefuel = true;
              }}
              className="pointer-events-auto bg-sky-500 hover:bg-sky-400 text-slate-950 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg transition-colors"
            >
              <Fuel className="w-4 h-4" />
              Press [R] or Tap to Refuel Diesel ({fuelPct}%)
            </button>
          )}

          {/* Dhaba Cutting Chai & Paratha Rest Stop Prompt */}
          {hud.nearDhaba && (
            <button
              type="button"
              onClick={() => {
                liveInputState.requestChai = true;
              }}
              className="pointer-events-auto bg-amber-500 hover:bg-amber-400 text-slate-950 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 shadow-lg transition-colors"
            >
              <Coffee className="w-4 h-4" />
              Press [T] Cutting Chai &amp; Paratha — ₹120 (+35 XP &amp; +6% Rope Fix)
            </button>
          )}

          {/* Out of fuel banner */}
          {fuelPct <= 3 && !hud.nearFuelPump && (
            <div className="bg-amber-600/95 text-white px-3.5 py-1 rounded-full text-xs font-bold animate-pulse">
              LOW DIESEL — LIMP MODE ({fuelPct}%)
            </div>
          )}

          {/* Point B Unloading Bay Alignment Indicator */}
          {hud.nearParkingBay && (
            <div className="hud-panel rounded-xl px-4 py-2 w-full max-w-xs border border-emerald-400/60">
              <div className="text-[11px] font-bold text-emerald-300 text-center uppercase tracking-wide mb-1">
                {hud.parkingAligned ? 'Stop & Hold [Space] Handbrake' : 'Align Inside Green Parking Bay'}
              </div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${Math.round(hud.parkingProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Live E-Challan / Safe Driver Toast Alert */}
          {alerts.length > 0 && (
            <div className="relative w-full h-14 mt-1">
              {alerts.slice(0, 1).map((a) => (
                <div
                  key={a.id}
                  className={`animate-challan absolute left-1/2 top-0 w-max max-w-[90vw] sm:max-w-md rounded-xl px-4 py-2 border shadow-2xl ${
                    a.severity === 'fine'
                      ? 'bg-red-950/95 border-red-400 text-red-100'
                      : a.severity === 'bonus'
                      ? 'bg-emerald-950/95 border-emerald-400 text-emerald-100'
                      : 'bg-amber-950/95 border-amber-400 text-amber-100'
                  }`}
                >
                  <div className="text-[9px] font-mono uppercase tracking-widest opacity-85">{a.code}</div>
                  <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                    <span>{a.reason}</span>
                    {a.severity === 'fine' && (
                      <span className="font-mono text-red-300 font-extrabold">−{formatINR(a.amount)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Quick Controls */}
        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            title="Cycle Camera (C)"
            onClick={() => {
              if (liveInputState.onCameraCycle) liveInputState.onCameraCycle();
              else liveInputState.requestCameraCycle = true;
            }}
            className="hud-panel hover:border-amber-400/70 rounded-xl px-2.5 py-2 flex items-center gap-1.5 text-xs font-semibold transition-colors"
          >
            <Camera className="w-4 h-4 text-amber-400" />
            <span className="hidden sm:inline capitalize">{hud.cameraMode}</span>
          </button>
          <button
            type="button"
            title="Toggle Lights (L)"
            onClick={() => {
              if (liveInputState.onToggleLights) liveInputState.onToggleLights();
              else liveInputState.requestToggleLights = true;
            }}
            className={`hud-panel rounded-xl p-2 transition-colors ${hud.headlights > 0 ? 'border-amber-400 text-amber-300' : 'text-slate-300'}`}
          >
            <Lightbulb className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Toggle Wipers (V)"
            onClick={() => {
              if (liveInputState.onToggleWipers) liveInputState.onToggleWipers();
              else liveInputState.requestToggleWipers = true;
            }}
            className={`hud-panel rounded-xl p-2 transition-colors ${hud.wipersOn ? 'border-sky-400 text-sky-300' : 'text-slate-300'}`}
          >
            {weather === 'rain' ? <CloudRain className="w-4 h-4" /> : <Wind className="w-4 h-4" />}
          </button>
          <button
            type="button"
            title="Indian Air Horn (H)"
            onPointerDown={() => { liveInputState.mobile.horn = true; }}
            onPointerUp={() => { liveInputState.mobile.horn = false; }}
            onPointerLeave={() => { liveInputState.mobile.horn = false; }}
            onPointerCancel={() => { liveInputState.mobile.horn = false; }}
            className="hud-panel hover:border-amber-400/70 rounded-xl p-2 text-amber-300 transition-colors"
          >
            <Megaphone className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Toggle Audio"
            onClick={toggleMute}
            className="hud-panel rounded-xl p-2 text-slate-200 hover:border-amber-400/70 transition-colors"
          >
            {settings.muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
          <button
            type="button"
            title="Pause (Esc)"
            onClick={pauseGame}
            className="hud-panel rounded-xl p-2 text-slate-100 hover:border-amber-400/70 transition-colors"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* CABIN CAM REAR-VIEW MIRRORS */}
      {hud.cameraMode === 'cabin' && (
        <div className="flex items-center justify-between w-full px-1 sm:px-3 my-auto pointer-events-none">
          <RearMirrorBox side="left" blips={hud.mirrors} />
          <RearMirrorBox side="right" blips={hud.mirrors} />
        </div>
      )}

      {/* BOTTOM ROW: Subtle Controls Legend (left) + Digital/Analog Instrument Cluster (right) */}
      <div className="flex items-end justify-between gap-2">
        <div className="hidden lg:flex hud-panel rounded-xl px-3 py-2 items-center gap-3 text-[11px] text-slate-300 font-mono">
          <span><b className="text-amber-400">WASD</b> Drive</span>
          <span><b className="text-amber-400">Space</b> Air Brake</span>
          <span><b className="text-amber-400">H</b> Horn</span>
          <span><b className="text-amber-400">Q/E</b> Blinker</span>
          <span><b className="text-amber-400">L</b> Lights</span>
          <span><b className="text-amber-400">C</b> Cam</span>
          {settings.transmission === 'manual' && (
            <span><b className="text-amber-400">Shift/Ctrl</b> Gear</span>
          )}
        </div>

        {/* Bottom-Right Instrument Cluster */}
        <div className="hud-panel rounded-2xl p-2.5 sm:p-3.5 ml-auto flex items-center gap-3 sm:gap-4 border border-slate-700/70">
          {/* Analog-Style Speedometer Dial */}
          <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex-shrink-0">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <circle cx="50" cy="50" r="46" fill="#090e1a" stroke="#334155" strokeWidth="4" />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={overspeeding ? '#ef4444' : '#f59e0b'}
                strokeWidth="3.5"
                strokeDasharray={`${Math.min(1, hud.speedKmh / 110) * 181.5} 260`}
                strokeLinecap="round"
                transform="rotate(138 50 50)"
              />
              {/* Needle */}
              <g transform={`rotate(${speedNeedleDeg} 50 50)`}>
                <line x1="50" y1="52" x2="50" y2="16" stroke="#ff7b00" strokeWidth="3" strokeLinecap="round" />
              </g>
              <circle cx="50" cy="50" r="4.5" fill="#e2e8f0" />
            </svg>
            <div className="absolute inset-x-0 bottom-2.5 flex flex-col items-center leading-none">
              <span className={`font-display font-bold text-lg sm:text-xl ${overspeeding ? 'text-red-400' : 'text-white'}`}>
                {hud.speedKmh}
              </span>
              <span className="text-[8px] font-mono text-slate-400 uppercase">KM/H</span>
            </div>
          </div>

          {/* Gear, RPM, Fuel & Status Icons */}
          <div className="flex flex-col gap-1.5 min-w-[116px] sm:min-w-[138px]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/60 flex items-center justify-center font-display font-bold text-lg text-amber-300">
                  {gearLabel}
                </div>
                <div className="leading-tight">
                  <div className="text-[9px] font-mono text-slate-400 uppercase">{settings.transmission}</div>
                  <div className="text-[11px] font-mono text-slate-200">{hud.rpm} RPM</div>
                </div>
              </div>
              <div className="text-right text-[10px] font-mono text-slate-400">
                <div>{hud.elevationM}m</div>
                <div className={Math.abs(hud.slopePercent) > 3 ? 'text-amber-300' : ''}>
                  {hud.slopePercent > 0 ? `+${hud.slopePercent}%` : `${hud.slopePercent}%`}
                </div>
              </div>
            </div>

            {/* RPM bar */}
            <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${rpmPct > 84 ? 'bg-red-500' : 'bg-amber-400'}`}
                style={{ width: `${rpmPct}%` }}
              />
            </div>

            {/* Fuel bar */}
            <div className="flex items-center gap-1.5">
              <Fuel className={`w-3.5 h-3.5 ${fuelPct < 20 ? 'text-red-400 animate-pulse' : 'text-sky-400'}`} />
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full ${fuelPct < 20 ? 'bg-red-500' : 'bg-sky-400'}`}
                  style={{ width: `${fuelPct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono text-slate-300 w-7 text-right">{fuelPct}%</span>
            </div>

            {/* Turn Indicators & Status Badges */}
            <div className="flex items-center justify-between pt-0.5 text-[10px] font-mono">
              <span className={`font-bold ${hud.indicator === -1 ? 'text-emerald-400 animate-blinker' : 'text-slate-600'}`}>
                ◀ L
              </span>
              <span className={`px-1 rounded ${hud.handbrake ? 'bg-red-500/30 text-red-300' : 'text-slate-600'}`}>
                P
              </span>
              <span className={hud.headlights === 2 ? 'text-sky-300' : hud.headlights === 1 ? 'text-amber-300' : 'text-slate-600'}>
                {hud.headlights === 2 ? 'HI' : hud.headlights === 1 ? 'LO' : 'OFF'}
              </span>
              <span className={`font-bold ${hud.indicator === 1 ? 'text-emerald-400 animate-blinker' : 'text-slate-600'}`}>
                R ▶
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
