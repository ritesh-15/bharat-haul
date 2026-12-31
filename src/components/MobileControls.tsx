import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Octagon, Volume2 } from 'lucide-react';
import { audioEngine } from '../audio/audioEngine';
import { liveInputState, useGameStore } from '../store/useGameStore';

/**
 * Translucent, zero-lag touch overlay for mobile/tablet browsers.
 * Directly mutates `liveInputState.mobile` so touch events never trigger React re-renders.
 */
export const MobileControls: React.FC = () => {
  const mode = useGameStore((s) => s.settings.showMobileControls);
  const transmission = useGameStore((s) => s.settings.transmission);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const check = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      setIsTouchDevice(hasTouch && window.innerWidth < 1100);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const visible = mode === 'on' || (mode === 'auto' && isTouchDevice);
  if (!visible) return null;

  const setSteer = (val: number) => {
    audioEngine.unlock();
    liveInputState.mobile.steer = val;
  };
  const setThrottle = (val: number) => {
    audioEngine.unlock();
    liveInputState.mobile.throttle = val;
  };
  const setBrake = (val: number) => {
    audioEngine.unlock();
    liveInputState.mobile.brake = val;
  };
  const setHandbrake = (on: boolean) => {
    audioEngine.unlock();
    liveInputState.mobile.handbrake = on;
  };
  const setHorn = (on: boolean) => {
    audioEngine.unlock();
    liveInputState.mobile.horn = on;
  };

  return (
    <div className="fixed inset-x-0 bottom-24 sm:bottom-28 z-30 flex items-end justify-between px-3 pointer-events-none">
      {/* Left Cluster: Steering & Indicators */}
      <div className="flex flex-col gap-2 pointer-events-auto">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => { audioEngine.unlock(); liveInputState.requestIndicator = 'toggleLeft'; }}
            className="touch-control-btn hud-panel px-3 py-1.5 rounded-lg text-[11px] font-bold text-emerald-300 active:bg-emerald-500/30"
          >
            ◀ Q
          </button>
          <button
            type="button"
            onClick={() => { audioEngine.unlock(); liveInputState.requestIndicator = 'toggleRight'; }}
            className="touch-control-btn hud-panel px-3 py-1.5 rounded-lg text-[11px] font-bold text-emerald-300 active:bg-emerald-500/30"
          >
            E ▶
          </button>
        </div>
        <div className="flex gap-2.5">
          <button
            type="button"
            onPointerDown={() => setSteer(1)}
            onPointerUp={() => setSteer(0)}
            onPointerLeave={() => setSteer(0)}
            onPointerCancel={() => setSteer(0)}
            className="touch-control-btn hud-panel w-16 h-16 rounded-2xl flex items-center justify-center active:bg-amber-500/40 active:border-amber-400"
            aria-label="Steer Left"
          >
            <ChevronLeft className="w-8 h-8 text-amber-300" />
          </button>
          <button
            type="button"
            onPointerDown={() => setSteer(-1)}
            onPointerUp={() => setSteer(0)}
            onPointerLeave={() => setSteer(0)}
            onPointerCancel={() => setSteer(0)}
            className="touch-control-btn hud-panel w-16 h-16 rounded-2xl flex items-center justify-center active:bg-amber-500/40 active:border-amber-400"
            aria-label="Steer Right"
          >
            <ChevronRight className="w-8 h-8 text-amber-300" />
          </button>
        </div>
      </div>

      {/* Right Cluster: Horn, Handbrake, Brake, Gas */}
      <div className="flex flex-col items-end gap-2 pointer-events-auto">
        <div className="flex gap-2">
          {transmission === 'manual' && (
            <>
              <button
                type="button"
                onClick={() => { liveInputState.requestGearDelta = -1; }}
                className="touch-control-btn hud-panel px-3 py-1.5 rounded-lg text-xs font-mono font-bold text-amber-300"
              >
                G−
              </button>
              <button
                type="button"
                onClick={() => { liveInputState.requestGearDelta = 1; }}
                className="touch-control-btn hud-panel px-3 py-1.5 rounded-lg text-xs font-mono font-bold text-amber-300"
              >
                G+
              </button>
            </>
          )}
          <button
            type="button"
            onPointerDown={() => setHorn(true)}
            onPointerUp={() => setHorn(false)}
            onPointerLeave={() => setHorn(false)}
            onPointerCancel={() => setHorn(false)}
            className="touch-control-btn hud-panel px-3 py-2 rounded-xl flex items-center gap-1 text-xs font-bold text-amber-300 active:bg-amber-500/40"
          >
            <Volume2 className="w-4 h-4" />
            HORN
          </button>
          <button
            type="button"
            onPointerDown={() => setHandbrake(true)}
            onPointerUp={() => setHandbrake(false)}
            onPointerLeave={() => setHandbrake(false)}
            onPointerCancel={() => setHandbrake(false)}
            className="touch-control-btn hud-panel px-2.5 py-2 rounded-xl text-red-300 active:bg-red-500/40"
          >
            <Octagon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onPointerDown={() => setBrake(1)}
            onPointerUp={() => setBrake(0)}
            onPointerLeave={() => setBrake(0)}
            onPointerCancel={() => setBrake(0)}
            className="touch-control-btn w-16 h-20 rounded-2xl bg-red-950/70 border border-red-400/50 backdrop-blur-md flex flex-col items-center justify-center text-red-200 font-display font-bold text-sm active:bg-red-600/60"
          >
            BRAKE
          </button>
          <button
            type="button"
            onPointerDown={() => setThrottle(1)}
            onPointerUp={() => setThrottle(0)}
            onPointerLeave={() => setThrottle(0)}
            onPointerCancel={() => setThrottle(0)}
            className="touch-control-btn w-16 h-24 rounded-2xl bg-emerald-950/75 border border-emerald-400/60 backdrop-blur-md flex flex-col items-center justify-center text-emerald-200 font-display font-bold text-sm active:bg-emerald-500/60"
          >
            GAS
          </button>
        </div>
      </div>
    </div>
  );
};
