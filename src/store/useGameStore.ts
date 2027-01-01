import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';

const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Ignore storage errors in sandboxed iframes / restricted contexts
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore
    }
  },
};
import {
  DEFAULT_CUSTOMIZATIONS,
  LED_OPTIONS,
  PAINT_OPTIONS,
  SLOGAN_OPTIONS,
  TRUCK_SPECS,
} from '../data/trucks';
import { generateContractsForRoute, xpRequiredForLevel } from '../data/cargo';
import { ROUTE_SPECS } from '../data/routes';
import type {
  ActiveTripState,
  CameraMode,
  DriverProgress,
  EChallanEvent,
  FreightContract,
  GameScreen,
  GameSettings,
  HudTelemetry,
  LedColorId,
  RearSloganId,
  RouteId,
  TimeOfDay,
  TripReceiptData,
  TruckId,
  WeatherType,
} from '../types/game';

export const INITIAL_TELEMETRY: HudTelemetry = {
  speedKmh: 0,
  rpm: 700,
  gear: 1,
  fuelLiters: 48,
  fuelMaxLiters: 48,
  cargoHealth: 100,
  truckIntegrity: 100,
  distanceRemainingM: 2860,
  totalDistanceM: 2860,
  progressRatio: 0,
  elapsedSec: 0,
  timeLimitSec: 270,
  speedLimitKmh: 35,
  wrongSideWarning: false,
  nearFuelPump: false,
  nearDhaba: false,
  nearToll: false,
  tollFeePending: false,
  nearParkingBay: false,
  parkingAligned: false,
  parkingProgress: 0,
  indicator: 0,
  headlights: 0,
  wipersOn: false,
  handbrake: false,
  hornActive: false,
  steeringAngle: 0,
  elevationM: 0,
  slopePercent: 0,
  finesTotal: 0,
  tollsTotal: 0,
  challanCount: 0,
  safeXpEarned: 0,
  nextSignalState: null,
  nextSignalDistM: 0,
  nextLandmarkLabel: '',
  nextLandmarkDistM: 0,
  cameraMode: 'chase',
  mirrors: [],
  miniMap: {
    truckX: 0,
    truckZ: 0,
    truckHeading: 0,
    progressS: 0,
    totalLength: 2860,
    traffic: [],
  },
};

export interface MobileControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  handbrake: boolean;
  horn: boolean;
}

/**
 * Shared mutable input ref outside React state so 60Hz useFrame reads it with zero re-renders.
 */
export const liveInputState: {
  mobile: MobileControlInput;
  requestGearDelta: number;
  requestCameraCycle: boolean;
  requestToggleLights: boolean;
  requestToggleWipers: boolean;
  requestIndicator: -1 | 0 | 1 | 'toggleLeft' | 'toggleRight' | null;
  requestRefuel: boolean;
  requestChai: boolean;
  requestHornPulse: boolean;
  triggerRestart: boolean;
  onCameraCycle?: () => void;
  onToggleLights?: () => void;
  onToggleWipers?: () => void;
} = {
  mobile: {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    horn: false,
  },
  requestGearDelta: 0,
  requestCameraCycle: false,
  requestToggleLights: false,
  requestToggleWipers: false,
  requestIndicator: null,
  requestRefuel: false,
  requestChai: false,
  requestHornPulse: false,
  triggerRestart: false,
};

interface GameStoreState {
  screen: GameScreen;
  selectedRouteId: RouteId;
  selectedWeather: WeatherType;
  selectedTimeOfDay: TimeOfDay;
  activeTrip: ActiveTripState | null;
  tripSeed: number;
  hud: HudTelemetry;
  alerts: EChallanEvent[];
  lastReceipt: TripReceiptData | null;

  progress: DriverProgress;
  settings: GameSettings;

  // Navigation & setup actions
  setScreen: (screen: GameScreen) => void;
  setRouteSelection: (routeId: RouteId) => void;
  setWeatherSelection: (weather: WeatherType) => void;
  setTimeSelection: (time: TimeOfDay) => void;
  startTrip: (contract: FreightContract, weather?: WeatherType, timeOfDay?: TimeOfDay) => void;
  quickPlay: () => void;
  restartTrip: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  exitToMenu: () => void;

  // Garage / economy actions
  selectTruck: (truckId: TruckId) => void;
  buyTruck: (truckId: TruckId) => boolean;
  applyPaint: (truckId: TruckId, hex: string, accent: string) => boolean;
  applySlogan: (truckId: TruckId, slogan: RearSloganId) => boolean;
  applyLed: (truckId: TruckId, led: LedColorId) => boolean;
  deductCashInstant: (amount: number) => void;

  // Settings actions
  updateSettings: (partial: Partial<GameSettings>) => void;
  toggleMute: () => void;

  // Runtime HUD / event updates (throttled outside store)
  setHudTelemetry: (hud: HudTelemetry) => void;
  pushAlert: (alert: EChallanEvent) => void;
  clearAlerts: () => void;
  completeTrip: (receipt: TripReceiptData) => void;
  resetCareer: () => void;
}

const DEFAULT_PROGRESS: DriverProgress = {
  cash: 12000, // Small starter fuel/toll buffer so early tolls/fuel don't softlock
  xp: 0,
  level: 1,
  completedTrips: 0,
  totalKm: 0,
  totalChallans: 0,
  safetyRating: 5.0,
  unlockedTrucks: ['chota_haathi'],
  selectedTruckId: 'chota_haathi',
  customizations: DEFAULT_CUSTOMIZATIONS,
  purchasedColors: ['#f8fafc', '#ea580c', '#0f766e', '#991b1b'],
  purchasedSlogans: ['horn_ok'],
  purchasedLeds: ['none'],
};

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  volume: 0.72,
  muted: false,
  transmission: 'auto',
  showMobileControls: 'auto',
  hornStyle: 'dual_trumpet',
};

export const useGameStore = create<GameStoreState>()(
  persist(
    (set, get) => ({
      screen: 'menu',
      selectedRouteId: 'nagpur_hyderabad',
      selectedWeather: 'clear',
      selectedTimeOfDay: 'afternoon',
      activeTrip: null,
      tripSeed: 1,
      hud: INITIAL_TELEMETRY,
      alerts: [],
      lastReceipt: null,

      progress: DEFAULT_PROGRESS,
      settings: DEFAULT_SETTINGS,

      setScreen: (screen) => set({ screen }),

      setRouteSelection: (routeId) => {
        const spec = ROUTE_SPECS[routeId];
        set({
          selectedRouteId: routeId,
          selectedWeather: spec.defaultWeather,
          selectedTimeOfDay: spec.defaultTime,
        });
      },

      setWeatherSelection: (selectedWeather) => set({ selectedWeather }),
      setTimeSelection: (selectedTimeOfDay) => set({ selectedTimeOfDay }),

      startTrip: (contract, weather, timeOfDay) => {
        const state = get();
        const route = ROUTE_SPECS[contract.routeId];
        const truck = TRUCK_SPECS[state.progress.selectedTruckId];
        set({
          activeTrip: {
            routeId: contract.routeId,
            contract,
            weather: weather ?? state.selectedWeather ?? route.defaultWeather,
            timeOfDay: timeOfDay ?? state.selectedTimeOfDay ?? route.defaultTime,
          },
          tripSeed: state.tripSeed + 1,
          alerts: [],
          lastReceipt: null,
          hud: {
            ...INITIAL_TELEMETRY,
            fuelLiters: truck.fuelTankLiters,
            fuelMaxLiters: truck.fuelTankLiters,
            timeLimitSec: contract.timeLimitSec,
          },
          screen: 'driving',
        });
      },

      quickPlay: () => {
        const state = get();
        const routeId = state.selectedRouteId;
        const route = ROUTE_SPECS[routeId];
        const safeRouteId = state.progress.level >= route.unlockLevel ? routeId : 'nagpur_hyderabad';
        const contracts = generateContractsForRoute(
          safeRouteId,
          state.progress.selectedTruckId,
          state.progress.level
        ).filter((c) => c.minLevel <= state.progress.level);
        const pick = contracts[0];
        state.startTrip(pick, state.selectedWeather, state.selectedTimeOfDay);
      },

      restartTrip: () => {
        const state = get();
        if (!state.activeTrip) return;
        const truck = TRUCK_SPECS[state.progress.selectedTruckId];
        set({
          tripSeed: state.tripSeed + 1,
          alerts: [],
          lastReceipt: null,
          hud: {
            ...INITIAL_TELEMETRY,
            fuelLiters: truck.fuelTankLiters,
            fuelMaxLiters: truck.fuelTankLiters,
            timeLimitSec: state.activeTrip.contract.timeLimitSec,
          },
          screen: 'driving',
        });
      },

      pauseGame: () => {
        if (get().screen === 'driving') set({ screen: 'paused' });
      },

      resumeGame: () => {
        if (get().screen === 'paused') set({ screen: 'driving' });
      },

      exitToMenu: () => set({ screen: 'menu', activeTrip: null, alerts: [] }),

      selectTruck: (truckId) => {
        const state = get();
        if (!state.progress.unlockedTrucks.includes(truckId)) return;
        set({ progress: { ...state.progress, selectedTruckId: truckId } });
      },

      buyTruck: (truckId) => {
        const state = get();
        const spec = TRUCK_SPECS[truckId];
        if (state.progress.unlockedTrucks.includes(truckId)) {
          set({ progress: { ...state.progress, selectedTruckId: truckId } });
          return true;
        }
        if (state.progress.cash < spec.price) return false;
        set({
          progress: {
            ...state.progress,
            cash: state.progress.cash - spec.price,
            unlockedTrucks: [...state.progress.unlockedTrucks, truckId],
            selectedTruckId: truckId,
          },
        });
        return true;
      },

      applyPaint: (truckId, hex, accent) => {
        const state = get();
        const option = PAINT_OPTIONS.find((p) => p.hex === hex);
        const alreadyOwned = state.progress.purchasedColors.includes(hex) || !option || option.price === 0;
        const cost = alreadyOwned ? 0 : option.price;
        if (state.progress.cash < cost) return false;
        set({
          progress: {
            ...state.progress,
            cash: state.progress.cash - cost,
            purchasedColors: alreadyOwned
              ? state.progress.purchasedColors
              : [...state.progress.purchasedColors, hex],
            customizations: {
              ...state.progress.customizations,
              [truckId]: {
                ...state.progress.customizations[truckId],
                paintColor: hex,
                accentColor: accent,
              },
            },
          },
        });
        return true;
      },

      applySlogan: (truckId, slogan) => {
        const state = get();
        const option = SLOGAN_OPTIONS.find((s) => s.id === slogan);
        const alreadyOwned = state.progress.purchasedSlogans.includes(slogan) || !option || option.price === 0;
        const cost = alreadyOwned ? 0 : option.price;
        if (state.progress.cash < cost) return false;
        set({
          progress: {
            ...state.progress,
            cash: state.progress.cash - cost,
            purchasedSlogans: alreadyOwned
              ? state.progress.purchasedSlogans
              : [...state.progress.purchasedSlogans, slogan],
            customizations: {
              ...state.progress.customizations,
              [truckId]: {
                ...state.progress.customizations[truckId],
                slogan,
              },
            },
          },
        });
        return true;
      },

      applyLed: (truckId, led) => {
        const state = get();
        const option = LED_OPTIONS.find((l) => l.id === led);
        const alreadyOwned = state.progress.purchasedLeds.includes(led) || !option || option.price === 0;
        const cost = alreadyOwned ? 0 : option.price;
        if (state.progress.cash < cost) return false;
        set({
          progress: {
            ...state.progress,
            cash: state.progress.cash - cost,
            purchasedLeds: alreadyOwned
              ? state.progress.purchasedLeds
              : [...state.progress.purchasedLeds, led],
            customizations: {
              ...state.progress.customizations,
              [truckId]: {
                ...state.progress.customizations[truckId],
                ledColor: led,
              },
            },
          },
        });
        return true;
      },

      deductCashInstant: (amount) => {
        set((s) => ({
          progress: {
            ...s.progress,
            cash: Math.max(0, s.progress.cash - amount),
          },
        }));
      },

      updateSettings: (partial) => set((s) => ({ settings: { ...s.settings, ...partial } })),

      toggleMute: () => set((s) => ({ settings: { ...s.settings, muted: !s.settings.muted } })),

      setHudTelemetry: (hud) => set({ hud }),

      pushAlert: (alert) =>
        set((s) => ({
          alerts: [alert, ...s.alerts].slice(0, 4),
        })),

      clearAlerts: () => set({ alerts: [] }),

      completeTrip: (receipt) => {
        const state = get();
        const p = state.progress;
        const newCash = Math.max(0, p.cash + receipt.netCashEarned);
        let newXp = p.xp + receipt.xpEarned + receipt.safeXpBonus;
        let newLevel = p.level;
        while (newXp >= xpRequiredForLevel(newLevel)) {
          newXp -= xpRequiredForLevel(newLevel);
          newLevel += 1;
        }
        const totalChallans = p.totalChallans + receipt.challans.filter((c) => c.severity === 'fine').length;
        const completedTrips = p.completedTrips + 1;
        const avgChallans = totalChallans / completedTrips;
        const safetyRating = Math.max(1.0, Math.min(5.0, Math.round((5.0 - avgChallans * 0.45) * 10) / 10));
        const tripKm = state.hud.totalDistanceM / 1000;

        set({
          lastReceipt: {
            ...receipt,
            leveledUp: newLevel > p.level,
            newLevel,
          },
          progress: {
            ...p,
            cash: newCash,
            xp: newXp,
            level: newLevel,
            completedTrips,
            totalKm: Math.round((p.totalKm + tripKm) * 10) / 10,
            totalChallans,
            safetyRating,
          },
          screen: 'receipt',
        });
      },

      resetCareer: () =>
        set({
          progress: DEFAULT_PROGRESS,
          activeTrip: null,
          alerts: [],
          lastReceipt: null,
          screen: 'menu',
        }),
    }),
    {
      name: 'bharat-haul-save-v1',
      storage: createJSONStorage(() => safeStorage),
      partialize: (state) => ({
        progress: state.progress,
        settings: state.settings,
        selectedRouteId: state.selectedRouteId,
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<GameStoreState> | undefined;
        if (!p) return current;
        return {
          ...current,
          selectedRouteId: p.selectedRouteId ?? current.selectedRouteId,
          settings: { ...DEFAULT_SETTINGS, ...(p.settings ?? {}) },
          progress: {
            ...DEFAULT_PROGRESS,
            ...(p.progress ?? {}),
            customizations: {
              ...DEFAULT_CUSTOMIZATIONS,
              ...((p.progress && p.progress.customizations) || {}),
            },
          },
        };
      },
    }
  )
);
