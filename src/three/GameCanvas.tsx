import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audioEngine } from '../audio/audioEngine';
import { ROUTE_SPECS } from '../data/routes';
import { TRUCK_SPECS } from '../data/trucks';
import { createRoadHazards } from '../engine/roadHazards';
import { createInitialRulesState, stepRulesEngine } from '../engine/rulesEngine';
import { getRoadSpline } from '../engine/spline';
import {
  createInitialSignals,
  createInitialTraffic,
  stepSignals,
  stepTrafficAI,
  type TrafficEntity,
} from '../engine/trafficAI';
import { createInitialVehicleState, normalizeAngle, stepVehiclePhysics } from '../engine/vehiclePhysics';
import { liveInputState, useGameStore } from '../store/useGameStore';
import type {
  CameraMode,
  HeadlightMode,
  IndicatorState,
  MirrorBlip,
  TripReceiptData,
} from '../types/game';
import { RoadHazardsMesh } from './RoadHazardsMesh';
import { RoadsidePeople } from './RoadsidePeople';
import { RoadWorld, type WorldRefs } from './RoadWorld';
import { TrafficMesh, type TrafficVisualHandle } from './TrafficMesh';
import { TruckModel, type TruckVisualRefs } from './TruckModel';
import { WeatherFX } from './WeatherFX';

const FIXED_DT = 1 / 60;

interface SimSceneProps {
  tripSeed: number;
}

const SimulationScene: React.FC<SimSceneProps> = ({ tripSeed }) => {
  const { camera } = useThree();
  const activeTrip = useGameStore((s) => s.activeTrip);
  const progress = useGameStore((s) => s.progress);
  const settings = useGameStore((s) => s.settings);
  const screen = useGameStore((s) => s.screen);

  const routeId = activeTrip?.routeId ?? 'nagpur_hyderabad';
  const weather = activeTrip?.weather ?? 'clear';
  const timeOfDay = activeTrip?.timeOfDay ?? 'afternoon';
  const contract = activeTrip?.contract;
  const truckId = progress.selectedTruckId;
  const truckSpec = TRUCK_SPECS[truckId];
  const customization = progress.customizations[truckId];

  const spline = useMemo(() => getRoadSpline(routeId), [routeId]);
  const hazards = useMemo(() => createRoadHazards(spline, tripSeed), [spline, tripSeed]);
  const hazardsRef = useRef(hazards);
  useEffect(() => {
    hazardsRef.current = hazards;
  }, [hazards]);

  const nightMode = timeOfDay === 'night' || timeOfDay === 'sunset';
  const lowVisibility = nightMode || weather === 'fog' || weather === 'rain';

  // Camera/light/wiper state managed strictly outside useFrame (callbacks + CustomEvent!)
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [headlightMode, setHeadlightMode] = useState<HeadlightMode>(nightMode ? 2 : 0);
  const [wipersOn, setWipersOn] = useState<boolean>(weather === 'rain');

  const cameraModeRef = useRef<CameraMode>('chase');
  const manualCamOverrideRef = useRef<boolean>(false);
  const autoTopDownQueuedRef = useRef<boolean>(false);
  const headlightRef = useRef<HeadlightMode>(headlightMode);
  const wipersRef = useRef<boolean>(wipersOn);
  const indicatorRef = useRef<IndicatorState>(0);

  // Sync camera/lights refs
  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);
  useEffect(() => {
    headlightRef.current = headlightMode;
  }, [headlightMode]);
  useEffect(() => {
    wipersRef.current = wipersOn;
  }, [wipersOn]);

  // Reset lighting defaults when trip changes
  useEffect(() => {
    const hl: HeadlightMode = timeOfDay === 'night' ? 2 : weather === 'fog' || weather === 'rain' ? 1 : 0;
    setHeadlightMode(hl);
    headlightRef.current = hl;
    const wp = weather === 'rain';
    setWipersOn(wp);
    wipersRef.current = wp;
    manualCamOverrideRef.current = false;
    autoTopDownQueuedRef.current = false;
    setCameraMode('chase');
    cameraModeRef.current = 'chase';
    indicatorRef.current = 0;
  }, [tripSeed, timeOfDay, weather]);

  // Mutable simulation state (zero React state & zero heavy allocations inside useFrame!)
  const vehicleRef = useRef(createInitialVehicleState(spline, truckSpec));
  const trafficStateRef = useRef<TrafficEntity[]>(createInitialTraffic(spline, tripSeed));
  const signalsRef = useRef(createInitialSignals(spline));
  const rulesRef = useRef(createInitialRulesState(spline));
  const keysRef = useRef<Record<string, boolean>>({});
  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const simClockRef = useRef(0);
  const blinkTimerRef = useRef(0);
  const blinkHighRef = useRef(false);
  const hornActiveRef = useRef(false);
  const completedRef = useRef(false);
  const hazardAlertCooldownRef = useRef(0);
  const lastGearRef = useRef(1);
  const wiperPhaseRef = useRef(0);
  const camPosRef = useRef(new THREE.Vector3());
  const camLookRef = useRef(new THREE.Vector3());
  const tmpVecRef = useRef(new THREE.Vector3());
  const focusRef = useRef(new THREE.Vector3());
  const trafficRefs = useRef<Array<THREE.Group | null>>([]);
  const trafficVisualRefs = useRef<Array<TrafficVisualHandle | null>>([]);
  const truckGroupRef = useRef<THREE.Group>(null);
  const truckVisualRefs = useRef<TruckVisualRefs>({});
  const worldRefs = useRef<WorldRefs>({ tollGates: {}, signalMats: {} });

  // Reset sim entities on new trip/seed/truck/route
  const [trafficSeedList, setTrafficSeedList] = useState<TrafficEntity[]>(() =>
    createInitialTraffic(spline, tripSeed)
  );

  useEffect(() => {
    vehicleRef.current = createInitialVehicleState(spline, truckSpec);
    const freshTraffic = createInitialTraffic(spline, tripSeed);
    trafficStateRef.current = freshTraffic;
    trafficRefs.current = [];
    trafficVisualRefs.current = [];
    setTrafficSeedList(freshTraffic);
    signalsRef.current = createInitialSignals(spline);
    rulesRef.current = createInitialRulesState(spline);
    accumulatorRef.current = 0;
    hudTimerRef.current = 0;
    hazardAlertCooldownRef.current = 0;
    lastGearRef.current = 1;
    wiperPhaseRef.current = -Math.PI * 0.5;
    completedRef.current = false;

    const v = vehicleRef.current;
    const initDist = truckSpec.hasTrailer ? 18 : 11;
    camPosRef.current.set(
      v.x + Math.sin(v.heading) * initDist,
      v.y + 5.2,
      v.z + Math.cos(v.heading) * initDist
    );
    camLookRef.current.set(v.x - Math.sin(v.heading) * 10, v.y + 2, v.z - Math.cos(v.heading) * 10);
    focusRef.current.set(v.x, v.y, v.z);
  }, [spline, truckSpec, tripSeed]);

  // Keyboard bindings, HUD callbacks, auto-topdown listener & window blur safety cleanup
  useEffect(() => {
    let lastCamMs = 0;
    let lastLightMs = 0;
    let lastWiperMs = 0;
    let lastIndMs = 0;

    const cycleCamera = () => {
      const now = performance.now();
      if (now - lastCamMs < 220) return;
      lastCamMs = now;
      manualCamOverrideRef.current = true;
      const prev = cameraModeRef.current;
      const next: CameraMode = prev === 'chase' ? 'cabin' : prev === 'cabin' ? 'topdown' : 'chase';
      cameraModeRef.current = next;
      setCameraMode(next);
    };

    const toggleLights = () => {
      const now = performance.now();
      if (now - lastLightMs < 220) return;
      lastLightMs = now;
      const next = ((headlightRef.current + 1) % 3) as HeadlightMode;
      headlightRef.current = next;
      setHeadlightMode(next);
    };

    const toggleWipers = () => {
      const now = performance.now();
      if (now - lastWiperMs < 220) return;
      lastWiperMs = now;
      const next = !wipersRef.current;
      wipersRef.current = next;
      setWipersOn(next);
    };

    // Bind direct HUD button callbacks so UI actions never call React setState from inside useFrame
    liveInputState.onCameraCycle = cycleCamera;
    liveInputState.onToggleLights = toggleLights;
    liveInputState.onToggleWipers = toggleWipers;

    const onAutoTopDown = () => {
      if (!manualCamOverrideRef.current && cameraModeRef.current === 'chase') {
        cameraModeRef.current = 'topdown';
        setCameraMode('topdown');
      }
    };

    const handleBlur = () => {
      keysRef.current = {};
      liveInputState.mobile.throttle = 0;
      liveInputState.mobile.brake = 0;
      liveInputState.mobile.steer = 0;
      liveInputState.mobile.handbrake = false;
      liveInputState.mobile.horn = false;
      hornActiveRef.current = false;
      audioEngine.setHorn(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      audioEngine.unlock();
      keysRef.current[code] = true;

      const store = useGameStore.getState();
      if (store.screen !== 'driving') {
        return;
      }

      if (e.repeat) return;

      const lk = e.key ? e.key.toLowerCase() : '';
      if (code === 'KeyC' || lk === 'c') {
        cycleCamera();
      } else if (code === 'KeyL' || lk === 'l') {
        toggleLights();
      } else if (code === 'KeyV' || lk === 'v') {
        toggleWipers();
      } else if (code === 'KeyQ' || lk === 'q') {
        const now = performance.now();
        if (now - lastIndMs >= 120) {
          lastIndMs = now;
          indicatorRef.current = indicatorRef.current === -1 ? 0 : -1;
        }
      } else if (code === 'KeyE' || lk === 'e') {
        const now = performance.now();
        if (now - lastIndMs >= 120) {
          lastIndMs = now;
          indicatorRef.current = indicatorRef.current === 1 ? 0 : 1;
        }
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (store.settings.transmission === 'manual') {
          vehicleRef.current.gear = Math.min(6, vehicleRef.current.gear + 1);
        }
      } else if (code === 'ControlLeft' || code === 'ControlRight') {
        if (store.settings.transmission === 'manual') {
          vehicleRef.current.gear = Math.max(-1, vehicleRef.current.gear - 1);
        }
      } else if (code === 'KeyR' || lk === 'r') {
        liveInputState.requestRefuel = true;
      } else if (code === 'KeyT' || lk === 't') {
        liveInputState.requestChai = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('bh-auto-topdown', onAutoTopDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('bh-auto-topdown', onAutoTopDown);
      liveInputState.onCameraCycle = undefined;
      liveInputState.onToggleLights = undefined;
      liveInputState.onToggleWipers = undefined;
    };
  }, []);

  // Main audio sync when settings or pause changes
  useEffect(() => {
    audioEngine.setVolume(settings.volume, settings.muted);
    if (screen !== 'driving') {
      audioEngine.stopAllContinuous();
      hornActiveRef.current = false;
    }
  }, [settings.volume, settings.muted, screen]);

  const finishTrip = (parkingGrade: 'Perfect' | 'Good' | 'Standard') => {
    if (completedRef.current || !contract) return;
    completedRef.current = true;
    const store = useGameStore.getState();
    const rules = rulesRef.current;

    const onTime = rules.elapsedSec <= contract.timeLimitSec;
    const challanFineCount = rules.challans.filter((c) => c.severity === 'fine').length;
    const basePayout = contract.basePayout;
    const onTimeBonus = onTime ? contract.onTimeBonus : 0;
    const zeroChallanBonus = challanFineCount === 0 ? Math.round(basePayout * 0.22) : 0;
    const precisionParkingBonus =
      parkingGrade === 'Perfect' ? 2500 : parkingGrade === 'Good' ? 1200 : 400;

    const cargoDamageFraction = Math.max(0, 1 - rules.cargoHealth / 100);
    const cargoDamageDeduction = Math.round(basePayout * cargoDamageFraction * 0.55);
    const finesDeduction = rules.finesTotal;
    const tollDeduction = rules.tollsTotal;

    const netCashEarned =
      basePayout +
      onTimeBonus +
      zeroChallanBonus +
      precisionParkingBonus -
      finesDeduction -
      cargoDamageDeduction -
      tollDeduction;

    const receipt: TripReceiptData = {
      contractTitle: contract.title,
      routeName: ROUTE_SPECS[routeId].name,
      truckName: truckSpec.name,
      category: contract.category,
      basePayout,
      onTimeBonus,
      zeroChallanBonus,
      precisionParkingBonus,
      parkingGrade,
      finesDeduction,
      cargoDamageDeduction,
      tollDeduction,
      netCashEarned,
      xpEarned: contract.xpReward + (challanFineCount === 0 ? 80 : 0) + (parkingGrade === 'Perfect' ? 60 : 20),
      safeXpBonus: rules.safeXpEarned,
      cargoHealthFinal: Math.round(rules.cargoHealth),
      truckIntegrityFinal: Math.round(rules.truckIntegrity),
      challans: [...rules.challans],
      elapsedSec: rules.elapsedSec,
      timeLimitSec: contract.timeLimitSec,
      leveledUp: false,
      newLevel: store.progress.level,
    };

    audioEngine.stopAllContinuous();
    audioEngine.playCoinChime();
    store.completeTrip(receipt);
  };

  // ================= MAIN 60HZ FIXED-TIMESTEP SIMULATION LOOP =================
  useFrame((_, rawDelta) => {
    const store = useGameStore.getState();
    const isDriving = store.screen === 'driving';
    const dtFrame = Math.min(0.05, rawDelta);
    simClockRef.current += dtFrame;
    hazardAlertCooldownRef.current = Math.max(0, hazardAlertCooldownRef.current - dtFrame);

    // Handle fallback boolean flags via registered callbacks outside useFrame React setters
    if (liveInputState.requestCameraCycle) {
      liveInputState.requestCameraCycle = false;
      liveInputState.onCameraCycle?.();
    }
    if (liveInputState.requestToggleLights) {
      liveInputState.requestToggleLights = false;
      liveInputState.onToggleLights?.();
    }
    if (liveInputState.requestToggleWipers) {
      liveInputState.requestToggleWipers = false;
      liveInputState.onToggleWipers?.();
    }
    if (liveInputState.requestIndicator !== null) {
      const req = liveInputState.requestIndicator;
      liveInputState.requestIndicator = null;
      if (req === 'toggleLeft') {
        indicatorRef.current = indicatorRef.current === -1 ? 0 : -1;
      } else if (req === 'toggleRight') {
        indicatorRef.current = indicatorRef.current === 1 ? 0 : 1;
      } else {
        indicatorRef.current = req;
      }
    }
    if (liveInputState.requestGearDelta !== 0) {
      if (store.settings.transmission === 'manual') {
        vehicleRef.current.gear = Math.max(-1, Math.min(6, vehicleRef.current.gear + liveInputState.requestGearDelta));
      }
      liveInputState.requestGearDelta = 0;
    }

    const v = vehicleRef.current;
    const rules = rulesRef.current;

    // Refuel action when inside fuel bay (exact pay-for-what-you-get diesel; no free 12L exploit!)
    if (liveInputState.requestRefuel) {
      liveInputState.requestRefuel = false;
      if (rules.nearFuelPump && v.fuelLiters < truckSpec.fuelTankLiters - 0.5) {
        const litersNeeded = truckSpec.fuelTankLiters - v.fuelLiters;
        const cost = Math.round(litersNeeded * 95); // ₹95/L Indian diesel
        const affordableCost = Math.min(store.progress.cash, cost);
        if (cost > 0 && affordableCost > 0) {
          const litersAdded = affordableCost >= cost ? litersNeeded : affordableCost / 95;
          v.fuelLiters = Math.min(truckSpec.fuelTankLiters, v.fuelLiters + litersAdded);
          store.deductCashInstant(affordableCost);
          audioEngine.playCoinChime();
          store.pushAlert({
            id: `fuel_${Date.now()}`,
            reason: `Refueled +${litersAdded.toFixed(1)}L Diesel (−₹${affordableCost.toLocaleString('en-IN')})`,
            code: 'FUEL STOP',
            amount: affordableCost,
            timestamp: Date.now(),
            severity: 'bonus',
          });
        } else if (cost > 0 && store.progress.cash <= 0) {
          store.pushAlert({
            id: `nofuelcash_${Date.now()}`,
            reason: 'Insufficient cash balance to refuel diesel',
            code: 'FUEL STOP',
            amount: 0,
            timestamp: Date.now(),
            severity: 'warning',
          });
        }
      }
    }

    // Dhaba Cutting Chai & Paratha rest-stop action (+35 XP & +6% rope-fix cargoHealth for ₹120)
    if (liveInputState.requestChai) {
      liveInputState.requestChai = false;
      if (rules.nearDhaba && rules.activeDhabaId && !rules.chaiUsedIds.has(rules.activeDhabaId)) {
        const chaiCost = 120;
        if (store.progress.cash >= chaiCost) {
          rules.chaiUsedIds.add(rules.activeDhabaId);
          rules.nearDhaba = false;
          rules.safeXpEarned += 35;
          rules.cargoHealth = Math.min(100, rules.cargoHealth + 6);
          store.deductCashInstant(chaiCost);
          audioEngine.playCoinChime();
          store.pushAlert({
            id: `chai_${Date.now()}`,
            reason: 'Cutting Chai & Paratha! +35 XP & +6% Rope Fix',
            code: 'DHABA REST STOP • −₹120',
            amount: chaiCost,
            timestamp: Date.now(),
            severity: 'bonus',
          });
        } else {
          store.pushAlert({
            id: `nochai_${Date.now()}`,
            reason: 'Need ₹120 cash for Cutting Chai & Paratha',
            code: 'DHABA REST STOP',
            amount: 0,
            timestamp: Date.now(),
            severity: 'warning',
          });
        }
      }
    }

    if (isDriving && !completedRef.current) {
      const k = keysRef.current;
      const m = liveInputState.mobile;

      const throttle = Math.max(k.KeyW || k.ArrowUp ? 1 : 0, m.throttle);
      const brake = Math.max(k.KeyS || k.ArrowDown ? 1 : 0, m.brake);
      const keySteer = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
      const steer = Math.abs(m.steer) > 0.05 ? m.steer : keySteer;
      const handbrake = Boolean(k.Space || m.handbrake);
      const horn = Boolean(k.KeyH || m.horn || liveInputState.requestHornPulse);
      liveInputState.requestHornPulse = false;

      if (horn !== hornActiveRef.current) {
        hornActiveRef.current = horn;
        audioEngine.setHorn(horn, store.settings.hornStyle ?? 'dual_trumpet');
      }

      accumulatorRef.current += dtFrame;
      let steps = 0;
      while (accumulatorRef.current >= FIXED_DT && steps < 4) {
        stepVehiclePhysics(
          v,
          { throttle, brake, steer, handbrake },
          truckSpec,
          contract?.weightTons ?? 2,
          spline,
          store.settings.transmission,
          weather,
          FIXED_DT,
          hazardsRef.current
        );
        stepSignals(signalsRef.current, FIXED_DT);
        const collision = stepTrafficAI(
          trafficStateRef.current,
          v,
          truckSpec.widthM,
          truckSpec.lengthM,
          horn,
          signalsRef.current,
          spline,
          FIXED_DT,
          hazardsRef.current,
          (aiEv) => {
            if (aiEv.kind === 'road_rage') {
              audioEngine.playRivalHorn(aiEv.type);
              store.pushAlert({
                id: `rage_${Date.now()}_${aiEv.vehicleId}`,
                reason: `Impatient ${aiEv.type.toUpperCase()} overtaking — Keep Left!`,
                code: 'HIGHWAY TRAFFIC ALERT',
                amount: 0,
                timestamp: Date.now(),
                severity: 'warning',
              });
            } else if (aiEv.kind === 'cow_scatter') {
              audioEngine.playCowMoo();
              store.pushAlert({
                id: `cow_${Date.now()}_${aiEv.vehicleId}`,
                reason: 'Stray cow clearing lane — watch shoulder!',
                code: 'ROAD ALERT • CATTLE',
                amount: 0,
                timestamp: Date.now(),
                severity: 'warning',
              });
            }
          }
        );
        stepRulesEngine(
          rules,
          v,
          indicatorRef.current,
          signalsRef.current,
          collision,
          contract?.fragilityFactor ?? 1,
          spline,
          FIXED_DT,
          {
            onChallan: (ev) => {
              audioEngine.playChallanSiren();
              store.pushAlert(ev);
            },
            onTollPaid: (amt, label) => {
              audioEngine.playCoinChime();
              store.pushAlert({
                id: `toll_${Date.now()}`,
                reason: `FASTag Cleared — ${label} (−₹${amt})`,
                code: 'FASTAG AUTO-DEBIT',
                amount: amt,
                timestamp: Date.now(),
                severity: 'warning',
              });
            },
            onBonus: (ev) => {
              audioEngine.playCoinChime();
              store.pushAlert(ev);
            },
            onCollision: (intensity) => {
              audioEngine.playCollision(intensity);
            },
            onRoadThud: (intensity) => {
              audioEngine.playRoadThud(intensity);
            },
            onHazardWarning: (ev) => {
              if (hazardAlertCooldownRef.current <= 0) {
                hazardAlertCooldownRef.current = 1.8;
                store.pushAlert(ev);
              }
            },
            onTripComplete: (grade) => {
              finishTrip(grade);
            },
          }
        );

        accumulatorRef.current -= FIXED_DT;
        steps++;
      }

      // Auto-assist top-down camera when entering Point B unloading bay (dispatched outside React setState)
      if (
        rules.nearParkingBay &&
        !manualCamOverrideRef.current &&
        !autoTopDownQueuedRef.current &&
        cameraModeRef.current === 'chase'
      ) {
        autoTopDownQueuedRef.current = true;
        window.dispatchEvent(new CustomEvent('bh-auto-topdown'));
      }

      // Audio updates
      if (v.gear !== lastGearRef.current) {
        lastGearRef.current = v.gear;
        audioEngine.playGearClunk();
      }
      if (v.brakingHard) {
        audioEngine.playAirBrake();
      }
      audioEngine.updateEngine(v.rpm, throttle, true, weather === 'rain' ? 1 : 0);

      // Blink indicator relay click timer
      if (indicatorRef.current !== 0) {
        blinkTimerRef.current += dtFrame;
        if (blinkTimerRef.current >= 0.38) {
          blinkTimerRef.current = 0;
          blinkHighRef.current = !blinkHighRef.current;
          audioEngine.playIndicatorClick(blinkHighRef.current);
        }
      } else {
        blinkHighRef.current = false;
        blinkTimerRef.current = 0;
      }
    } else {
      audioEngine.updateEngine(700, 0, false, 0);
    }

    // ============ IMPERATIVE 3D TRANSFORM UPDATES (ZERO setState!) ============
    if (truckGroupRef.current) {
      truckGroupRef.current.position.set(v.x, v.y, v.z);
      truckGroupRef.current.rotation.set(v.pitch, v.heading, 0, 'YXZ');
    }
    focusRef.current.set(v.x, v.y, v.z);

    const vr = truckVisualRefs.current;
    if (vr.cabBody) {
      vr.cabBody.position.y = v.cabBounceY;
      vr.cabBody.rotation.z = v.cabRoll;
      vr.cabBody.rotation.x = v.cabPitch;
    }
    if (vr.trailer) {
      vr.trailer.rotation.y = normalizeAngle(v.trailerHeading - v.heading);
    }
    if (vr.frontPivots) {
      for (const p of vr.frontPivots) {
        if (p) p.rotation.y = v.steerAngle;
      }
    }
    if (vr.wheels) {
      for (const w of vr.wheels) {
        if (w) w.rotation.x = -v.wheelSpinRad;
      }
    }
    if (vr.steeringWheel) {
      vr.steeringWheel.rotation.z = v.steerVisual * 1.45;
    }
    if (vr.garland) {
      vr.garland.rotation.z = v.garlandSway;
    }
    if (vr.nimbuMirchi) {
      vr.nimbuMirchi.rotation.z = v.garlandSway * 1.15;
      vr.nimbuMirchi.rotation.x = v.cabPitch * 2.5 + Math.sin(simClockRef.current * 3.5) * 0.05;
    }
    if (vr.ganeshIdol) {
      const idolBob = Math.max(-0.015, Math.min(0.025, -v.cabBounceY * 0.25));
      vr.ganeshIdol.position.y = 0.02 + idolBob + Math.sin(simClockRef.current * 4.5) * 0.002;
      vr.ganeshIdol.rotation.z = v.garlandSway * 0.16;
    }
    if (vr.speedNeedle) {
      const spdFrac = Math.min(1, (Math.abs(v.speedMs) * 3.6) / 120);
      vr.speedNeedle.rotation.z = ((130 - spdFrac * 260) * Math.PI) / 180;
    }
    if (vr.rpmNeedle) {
      const rpmFrac = Math.max(0, Math.min(1, v.rpm / 3500));
      vr.rpmNeedle.rotation.z = ((130 - rpmFrac * 260) * Math.PI) / 180;
    }
    if (vr.indicatorStalk) {
      vr.indicatorStalk.rotation.z = indicatorRef.current * 0.34;
    }
    if (vr.gearLever) {
      // H-pattern targets (tilt X forward/back, Z left/right)
      const g = v.gear;
      const targetX = g === 0 ? 0 : g === -1 || g === 2 || g === 4 || g === 6 ? 0.28 : -0.28;
      const targetZ = g === 0 ? 0 : g === 1 || g === 2 ? 0.24 : g === 3 || g === 4 ? 0 : g === 5 || g === 6 ? -0.22 : -0.34;
      const gLerp = Math.min(1, 14 * dtFrame);
      vr.gearLever.rotation.x += (targetX - vr.gearLever.rotation.x) * gLerp;
      vr.gearLever.rotation.z += (targetZ - vr.gearLever.rotation.z) * gLerp;
    }
    if (vr.wiperL && vr.wiperR) {
      let targetWiper = -1.25;
      if (wipersRef.current) {
        wiperPhaseRef.current += dtFrame * 4.2;
        // Smooth sweep arc between parked (-1.25 rad) and vertical (+0.38 rad)
        targetWiper = -0.435 + Math.sin(wiperPhaseRef.current) * 0.815;
      } else {
        wiperPhaseRef.current = -Math.PI * 0.5;
      }
      const wLerp = Math.min(1, 12 * dtFrame);
      vr.wiperL.rotation.z += (targetWiper - vr.wiperL.rotation.z) * wLerp;
      vr.wiperR.rotation.z += (targetWiper - vr.wiperR.rotation.z) * wLerp;
    }
    if (vr.leftBlinkMats) {
      const intensity = indicatorRef.current === -1 && blinkHighRef.current ? 3.2 : 0;
      vr.leftBlinkMats.forEach((m) => (m.emissiveIntensity = intensity));
    }
    if (vr.rightBlinkMats) {
      const intensity = indicatorRef.current === 1 && blinkHighRef.current ? 3.2 : 0;
      vr.rightBlinkMats.forEach((m) => (m.emissiveIntensity = intensity));
    }
    if (vr.brakeMats) {
      const brakeOn = keysRef.current.KeyS || keysRef.current.ArrowDown || keysRef.current.Space || liveInputState.mobile.brake > 0.1;
      vr.brakeMats.forEach((m) => (m.emissiveIntensity = brakeOn ? 3.2 : 0.35));
    }
    if (vr.reverseMats) {
      vr.reverseMats.forEach((m) => (m.emissiveIntensity = v.gear === -1 ? 3.0 : 0));
    }

    // Update AI traffic transforms, hill pitch, road-rage headlight flash, bike lean & cow bob
    const tList = trafficStateRef.current;
    for (let i = 0; i < tList.length; i++) {
      const te = tList[i];
      const g = trafficRefs.current[i];
      if (g) {
        g.position.set(te.x, te.y, te.z);
        g.rotation.set(te.pitch, te.heading, 0, 'YXZ');
      }
      const vh = trafficVisualRefs.current[i];
      if (vh) {
        if (vh.headlightMat) {
          if (te.rageFlashTimer > 0) {
            vh.headlightMat.emissiveIntensity = Math.sin(te.rageFlashTimer * 24) > 0 ? 5.2 : 0.15;
          } else {
            vh.headlightMat.emissiveIntensity = lowVisibility ? 2.4 : 0.2;
          }
        }
        if (vh.cowBody) {
          vh.cowBody.position.y = te.speedMs > 0.2 ? Math.abs(Math.sin(te.walkPhase)) * 0.08 : 0;
          vh.cowBody.rotation.z = te.speedMs > 0.2 ? Math.sin(te.walkPhase) * 0.04 : 0;
        }
        if (vh.bikeTilt) {
          vh.bikeTilt.rotation.z = te.speedMs > 4 ? -Math.cos(te.walkPhase) * 0.14 : 0;
        }
      }
    }

    // Update Toll Gate Boom Barriers
    for (const [id, gate] of Object.entries(worldRefs.current.tollGates)) {
      if (gate) {
        const openRatio = rules.tollGateOpenRatio[id] ?? 0;
        gate.rotation.z = openRatio * 1.42;
      }
    }

    // Update Traffic Signals
    for (const sig of signalsRef.current) {
      const mats = worldRefs.current.signalMats[sig.id];
      if (mats) {
        mats.red.emissiveIntensity = sig.phase === 'red' ? 3.5 : 0.08;
        mats.yellow.emissiveIntensity = sig.phase === 'yellow' ? 3.5 : 0.08;
        mats.green.emissiveIntensity = sig.phase === 'green' ? 3.5 : 0.08;
      }
    }

    // ============ CAMERA CONTROLLERS (zero allocations!) ============
    const fx = -Math.sin(v.heading);
    const fz = -Math.cos(v.heading);
    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);
    const shakeAmp = v.cameraShake;
    const shakeT = simClockRef.current;
    const shakeX = shakeAmp > 0.005 ? Math.sin(shakeT * 57) * shakeAmp * 0.16 : 0;
    const shakeY = shakeAmp > 0.005 ? Math.cos(shakeT * 71) * shakeAmp * 0.18 : 0;

    if (cameraModeRef.current === 'chase') {
      const dist = truckSpec.hasTrailer ? 17.5 : truckSpec.id === 'chota_haathi' ? 9.5 : 12.6;
      const height = truckSpec.hasTrailer ? 5.8 : 4.5;
      const desiredPosX = v.x - fx * dist;
      const desiredPosY = v.y + height + Math.max(0, -v.pitch * 4);
      const desiredPosZ = v.z - fz * dist;
      const lerpF = 1 - Math.exp(-5.2 * dtFrame);
      camPosRef.current.x += (desiredPosX - camPosRef.current.x) * lerpF;
      camPosRef.current.y += (desiredPosY - camPosRef.current.y) * lerpF;
      camPosRef.current.z += (desiredPosZ - camPosRef.current.z) * lerpF;

      const lookX = v.x + fx * 12;
      const lookY = v.y + 2.0 + v.pitch * 8;
      const lookZ = v.z + fz * 12;
      tmpVecRef.current.set(lookX, lookY, lookZ);
      camLookRef.current.lerp(tmpVecRef.current, Math.min(1, lerpF * 1.3));

      camera.position.set(
        camPosRef.current.x + shakeX,
        camPosRef.current.y + shakeY,
        camPosRef.current.z
      );
      camera.lookAt(camLookRef.current);
    } else if (cameraModeRef.current === 'cabin') {
      // Right-hand drive (India RHD!) driver seat camera framed to show dials, wheel, panoramic road, and marigold garland
      const eyeFwd = truckSpec.id === 'chota_haathi' ? 0.82 : truckSpec.id === 'desi_samrat' ? 1.65 : truckSpec.id === 'deccan_hauler' ? 3.18 : 2.15;
      const eyeH = truckSpec.id === 'chota_haathi' ? 1.54 : truckSpec.id === 'desi_samrat' ? 2.46 : truckSpec.id === 'deccan_hauler' ? 2.58 : 2.62;
      const seatRight = truckSpec.id === 'chota_haathi' ? 0.26 : truckSpec.id === 'desi_samrat' ? 0.36 : 0.38;
      camera.position.set(
        v.x + fx * eyeFwd + rx * seatRight + shakeX * 0.45,
        v.y + eyeH + v.cabBounceY * 0.55 + shakeY * 0.55,
        v.z + fz * eyeFwd + rz * seatRight
      );
      const lookX = camera.position.x + fx * 28;
      const lookY = camera.position.y + v.pitch * 26 - 2.25 + v.cabPitch * 12;
      const lookZ = camera.position.z + fz * 28;
      camera.lookAt(lookX, lookY, lookZ);
    } else {
      // Top-down / Reverse Parking Cam
      const desiredX = v.x - fx * 7.5;
      const desiredY = v.y + 28;
      const desiredZ = v.z - fz * 7.5;
      const lerpF = 1 - Math.exp(-4.5 * dtFrame);
      tmpVecRef.current.set(desiredX, desiredY, desiredZ);
      camPosRef.current.lerp(tmpVecRef.current, lerpF);
      camera.position.copy(camPosRef.current);
      camera.lookAt(v.x + fx * 4, v.y, v.z + fz * 4);
    }

    // ============ THROTTLED ~10 HZ HUD UPDATE TO ZUSTAND ============
    hudTimerRef.current += dtFrame;
    if (hudTimerRef.current >= 0.1 && isDriving) {
      hudTimerRef.current = 0;

      // Nearest upcoming traffic signal
      let nextSigState: 'green' | 'yellow' | 'red' | null = null;
      let nextSigDist = Infinity;
      for (const sig of signalsRef.current) {
        const d = sig.s - v.s;
        if (d > -4 && d < 240 && d < nextSigDist) {
          nextSigDist = d;
          nextSigState = sig.phase;
        }
      }

      // Next upcoming landmark label
      let nextLmLabel = '';
      let nextLmDist = Infinity;
      for (const lm of spline.route.landmarks) {
        const d = lm.ratio * spline.totalLength - v.s;
        if (d > 0 && d < nextLmDist) {
          nextLmDist = d;
          nextLmLabel = lm.label;
        }
      }

      // Rear-view mirror blips for cabin cam
      const mirrors: MirrorBlip[] = [];
      for (const te of tList) {
        const behind = v.s - te.s;
        if (behind > 1 && behind < 75) {
          const latDiff = te.lateral - v.lateralOffset;
          if (Math.abs(latDiff) < 11) {
            mirrors.push({
              side: latDiff < 0 ? 'left' : 'right',
              relDistM: behind,
              latDiffM: latDiff,
              type: te.type,
              color: te.color,
            });
          }
        }
      }

      const bayS = spline.getParkingBayCenter().s;
      const distRem = Math.max(0, bayS - v.s);
      const speedZone = spline.getSpeedLimitAtS(v.s);

      store.setHudTelemetry({
        speedKmh: Math.round(Math.abs(v.speedMs) * 3.6),
        rpm: Math.round(v.rpm),
        gear: v.gear,
        fuelLiters: v.fuelLiters,
        fuelMaxLiters: truckSpec.fuelTankLiters,
        cargoHealth: Math.round(rules.cargoHealth),
        truckIntegrity: Math.round(rules.truckIntegrity),
        distanceRemainingM: Math.round(distRem),
        totalDistanceM: Math.round(bayS - 26),
        progressRatio: Math.max(0, Math.min(1, (v.s - 26) / Math.max(1, bayS - 26))),
        elapsedSec: rules.elapsedSec,
        timeLimitSec: contract?.timeLimitSec ?? 270,
        speedLimitKmh: speedZone.limitKmh,
        wrongSideWarning: rules.wrongSideWarning,
        nearFuelPump: rules.nearFuelPump,
        nearDhaba: rules.nearDhaba,
        nearToll: rules.nearToll,
        tollFeePending: rules.tollFeePending,
        nearParkingBay: rules.nearParkingBay,
        parkingAligned: rules.parkingAligned,
        parkingProgress: rules.parkingProgress,
        indicator: indicatorRef.current,
        headlights: headlightRef.current,
        wipersOn: wipersRef.current,
        handbrake: Boolean(keysRef.current.Space || liveInputState.mobile.handbrake),
        hornActive: hornActiveRef.current,
        steeringAngle: v.steerVisual,
        elevationM: Math.round(v.y),
        slopePercent: Math.round(v.slope * 1000) / 10,
        finesTotal: rules.finesTotal,
        tollsTotal: rules.tollsTotal,
        challanCount: rules.challans.filter((c) => c.severity === 'fine').length,
        safeXpEarned: rules.safeXpEarned,
        nextSignalState: nextSigState,
        nextSignalDistM: Number.isFinite(nextSigDist) ? Math.round(nextSigDist) : 0,
        nextLandmarkLabel: nextLmLabel,
        nextLandmarkDistM: Number.isFinite(nextLmDist) ? Math.round(nextLmDist) : 0,
        cameraMode: cameraModeRef.current,
        mirrors,
        miniMap: {
          truckX: v.x,
          truckZ: v.z,
          truckHeading: v.heading,
          progressS: v.s,
          totalLength: spline.totalLength,
          traffic: tList.map((te) => ({
            x: te.x,
            z: te.z,
            heading: te.heading,
            oncoming: te.direction === -1,
            type: te.type,
          })),
          hazards: hazardsRef.current
            .filter((h) => h.type === 'pothole' || (h.type === 'roadwork' && h.blockedLaneIdx !== undefined))
            .map((h) => ({ x: h.x, z: h.z, type: h.type })),
        },
      });
    }
  });

  return (
    <>
      <WeatherFX
        timeOfDay={timeOfDay}
        weather={weather}
        snowMode={spline.route.snowCaps}
        quality={settings.graphicsQuality}
        focusRef={focusRef}
      />

      <RoadWorld
        spline={spline}
        quality={settings.graphicsQuality}
        nightMode={nightMode}
        weather={weather}
        timeOfDay={timeOfDay}
        worldRefs={worldRefs}
      />

      {/* Road Hazards: Potholes, Speed Breakers, Rumble Strips, NHAI Barricades & Cones */}
      <RoadHazardsMesh hazards={hazards} />

      {/* Animated Indian Roadside People (Traffic Police, Dispatchers, Dhaba & Fuel Attendants, Villagers) */}
      <RoadsidePeople spline={spline} focusRef={focusRef} />

      {/* Player Truck */}
      <group ref={truckGroupRef}>
        <TruckModel
          truckId={truckId}
          customization={customization}
          cargoVisual={contract?.cargoVisual ?? 'oranges'}
          headlights={headlightMode}
          indicator={indicatorRef.current}
          showInteriorDetails={cameraMode === 'cabin'}
          showGroundEffects={true}
          lowVisibility={lowVisibility}
          visualRefs={truckVisualRefs}
        />
      </group>

      {/* AI Traffic (Autos, Cars, Buses, Trucks, Bikes, Stray Desi Cows) */}
      {trafficSeedList.map((entity, idx) => (
        <TrafficMesh
          key={`${tripSeed}_${entity.id}`}
          entity={entity}
          headlightsOn={lowVisibility}
          meshRef={(el) => {
            trafficRefs.current[idx] = el;
          }}
          visualRef={(handle) => {
            trafficVisualRefs.current[idx] = handle;
          }}
        />
      ))}
    </>
  );
};

export const GameCanvas: React.FC = () => {
  const tripSeed = useGameStore((s) => s.tripSeed);
  const quality = useGameStore((s) => s.settings.graphicsQuality);

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 1.75] : [1, 1]}
      camera={{ fov: 62, near: 0.25, far: 650 }}
      gl={{
        antialias: quality === 'high',
        powerPreference: 'high-performance',
      }}
      className="w-full h-full block"
    >
      <SimulationScene tripSeed={tripSeed} />
    </Canvas>
  );
};
