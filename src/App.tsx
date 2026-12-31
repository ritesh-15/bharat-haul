import React, { useEffect, useState } from 'react';
import { FreightMarket } from './components/FreightMarket';
import { GarageView } from './components/GarageView';
import { HUD } from './components/HUD';
import { MainMenu } from './components/MainMenu';
import { MobileControls } from './components/MobileControls';
import { PauseMenu } from './components/PauseMenu';
import { SettingsModal } from './components/SettingsModal';
import { TripReceipt } from './components/TripReceipt';
import { useGameStore } from './store/useGameStore';
import { GameCanvas } from './three/GameCanvas';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class CanvasErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message ?? 'WebGL rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center gap-4">
          <h2 className="font-display font-bold text-3xl text-amber-400">3D Graphics Notice</h2>
          <p className="text-sm text-slate-300 max-w-md">
            Bharat Haul requires WebGL hardware acceleration to render the 3D Indian highways.
          </p>
          <p className="text-xs font-mono text-slate-500">{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const screen = useGameStore((s) => s.screen);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape' || e.code === 'Escape' || e.code === 'KeyP') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        const st = useGameStore.getState();
        if (st.screen === 'driving') st.pauseGame();
        else if (st.screen === 'paused') st.resumeGame();
      }
    };
    window.addEventListener('keydown', onGlobalKey, true);
    return () => window.removeEventListener('keydown', onGlobalKey, true);
  }, [settingsOpen]);

  const showDrivingCanvas = screen === 'driving' || screen === 'paused' || screen === 'receipt';

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Live 3D Driving Scene */}
      {showDrivingCanvas && (
        <div className="fixed inset-0 z-0">
          <CanvasErrorBoundary>
            <GameCanvas />
          </CanvasErrorBoundary>
        </div>
      )}

      {/* Subtle atmospheric gradient backdrop behind Main Menu */}
      {screen === 'menu' && (
        <div className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#090e1a_55%,#030712_100%)]" />
      )}

      {/* Active UI Screens */}
      {screen === 'menu' && <MainMenu onOpenSettings={() => setSettingsOpen(true)} />}
      {screen === 'freight' && <FreightMarket />}
      {screen === 'garage' && (
        <CanvasErrorBoundary>
          <GarageView />
        </CanvasErrorBoundary>
      )}

      {screen === 'driving' && (
        <>
          <HUD />
          <MobileControls />
        </>
      )}

      {screen === 'paused' && <PauseMenu onOpenSettings={() => setSettingsOpen(true)} />}
      {screen === 'receipt' && <TripReceipt />}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}

export default App;
