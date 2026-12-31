import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { audioEngine } from '../audio/audioEngine';
import { ROUTE_SPECS } from '../data/routes';
import { TRUCK_SPECS } from '../data/trucks';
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
import { RoadWorld, type WorldRefs } from './RoadWorld';
import { TrafficMesh } from './TrafficMesh';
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
  const nightMode = timeOfDay === 'night' || timeOfDay === 'sunset';

  // Camera state managed cleanly via local React state ONLY when mode switches (not in useFrame!)
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [headlightMode, setHeadlightMode] = useState<HeadlightMode>(nightMode ? 2 : timeOfDay === 'morning' ? 0 : 0);
  const [wipersOn, setWipersOn] = useState<boolean>(weather === 'rain');

  const cameraModeRef = useRef<CameraMode>('chase');
  const manualCamOverrideRef = useRef<boolean>(false);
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
    setCameraMode('chase');
    cameraModeRef.current = 'chase';
    indicatorRef.current = 0;
  }, [tripSeed, timeOfDay, weather]);

  // Mutable simulation state (zero React state inside useFrame!)
  const vehicleRef = useRef(createInitialVehicleState(spline, truckSpec));
  const trafficStateRef = useRef<TrafficEntity[]>(createInitialTraffic(spline, tripSeed));
  const signalsRef = useRef(createInitialSignals(spline));
  const rulesRef = useRef(createInitialRulesState(spline));
  const keysRef = useRef<Record<string, boolean>>({});
  const accumulatorRef = useRef(0);
  const hudTimerRef = useRef(0);
  const blinkTimerRef = useRef(0);
  const blinkHighRef = useRef(false);
  const hornActiveRef = useRef(false);
  const completedRef = useRef(false);
  const camPosRef = useRef(new THREE.Vector3());
  const camLookRef = useRef(new THREE.Vector3());
  const focusRef = useRef(new THREE.Vector3());
  const trafficRefs = useRef<Array<THREE.Group | null>>([]);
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
    setTrafficSeedList(freshTraffic);
    signalsRef.current = createInitialSignals(spline);
    rulesRef.current = createInitialRulesState(spline);
    accumulatorRef.current = 0;
    hudTimerRef.current = 0;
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

  // Keyboard bindings
  useEffect(() => {
    let lastCamMs = 0;
    let lastLightMs = 0;
    let lastWiperMs = 0;

    const cycleCamera = () => {
      const now = performance.now();
      if (now - lastCamMs < 150) return;
      lastCamMs = now;
      manualCamOverrideRef.current = true;
      const prev = cameraModeRef.current;
      const next: CameraMode = prev === 'chase' ? 'cabin' : prev === 'cabin' ? 'topdown' : 'chase';
      cameraModeRef.current = next;
      setCameraMode(next);
    };

    const toggleLights = () => {
      const now = performance.now();
      if (now - lastLightMs < 150) return;
      lastLightMs = now;
      const next = ((headlightRef.current + 1) % 3) as HeadlightMode;
      headlightRef.current = next;
      setHeadlightMode(next);
    };

    const toggleWipers = () => {
      const now = performance.now();
      if (now - lastWiperMs < 150) return;
      lastWiperMs = now;
      const next = !wipersRef.current;
      wipersRef.current = next;
      setWipersOn(next);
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

      if (code === 'KeyC') {
        cycleCamera();
      } else if (code === 'KeyL') {
        toggleLights();
      } else if (code === 'KeyV') {
        toggleWipers();
      } else if (code === 'KeyQ') {
        indicatorRef.current = indicatorRef.current === -1 ? 0 : -1;
      } else if (code === 'KeyE') {
        indicatorRef.current = indicatorRef.current === 1 ? 0 : 1;
      } else if (code === 'ShiftLeft' || code === 'ShiftRight') {
        if (store.settings.transmission === 'manual') {
          vehicleRef.current.gear = Math.min(6, vehicleRef.current.gear + 1);
        }
      } else if (code === 'ControlLeft' || code === 'ControlRight') {
        if (store.settings.transmission === 'manual') {
          vehicleRef.current.gear = Math.max(-1, vehicleRef.current.gear - 1);
        }
      } else if (code === 'KeyR') {
        liveInputState.requestRefuel = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Main audio sync when settings or pause changes
  useEffect(() => {
    audioEngine.setVolume(settings.volume, settings.muted);
    if (screen !== 'driving') {
      audioEngine.stopAllContinuous();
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

    // Handle HUD-requested one-shot actions
    if (liveInputState.requestCameraCycle) {
      liveInputState.requestCameraCycle = false;
      manualCamOverrideRef.current = true;
      const next: CameraMode =
        cameraModeRef.current === 'chase' ? 'cabin' : cameraModeRef.current === 'cabin' ? 'topdown' : 'chase';
      cameraModeRef.current = next;
      setCameraMode(next);
    }
    if (liveInputState.requestToggleLights) {
      liveInputState.requestToggleLights = false;
      const next = ((headlightRef.current + 1) % 3) as HeadlightMode;
      headlightRef.current = next;
      setHeadlightMode(next);
    }
    if (liveInputState.requestToggleWipers) {
      liveInputState.requestToggleWipers = false;
      const next = !wipersRef.current;
      wipersRef.current = next;
      setWipersOn(next);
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

    // Refuel action when inside fuel bay
    if (liveInputState.requestRefuel) {
      liveInputState.requestRefuel = false;
      if (rules.nearFuelPump && v.fuelLiters < truckSpec.fuelTankLiters - 1) {
        const litersNeeded = truckSpec.fuelTankLiters - v.fuelLiters;
        const cost = Math.round(litersNeeded * 95); // ₹95/L Indian diesel
        const affordableCost = Math.min(store.progress.cash, cost);
        if (cost <= 0 || affordableCost > 0) {
          const litersAdded = affordableCost === cost ? litersNeeded : affordableCost / 95;
          v.fuelLiters = Math.min(truckSpec.fuelTankLiters, v.fuelLiters + Math.max(litersAdded, 12));
          store.deductCashInstant(affordableCost);
          audioEngine.playCoinChime();
          store.pushAlert({
            id: `fuel_${Date.now()}`,
            reason: `Refueled +${Math.round(litersAdded)}L Diesel (−₹${affordableCost.toLocaleString('en-IN')})`,
            code: 'FUEL STOP',
            amount: affordableCost,
            timestamp: Date.now(),
            severity: 'bonus',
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
        audioEngine.setHorn(horn);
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
          FIXED_DT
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
          FIXED_DT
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
            onTripComplete: (grade) => {
              finishTrip(grade);
            },
          }
        );

        accumulatorRef.current -= FIXED_DT;
        steps++;
      }

      // Auto-assist top-down camera when entering Point B unloading bay
      if (rules.nearParkingBay && !manualCamOverrideRef.current && cameraModeRef.current === 'chase') {
        cameraModeRef.current = 'topdown';
        setCameraMode('topdown');
      }

      // Audio updates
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

    // Update AI traffic transforms
    const tList = trafficStateRef.current;
    for (let i = 0; i < tList.length; i++) {
      const g = trafficRefs.current[i];
      if (g) {
        const te = tList[i];
        g.position.set(te.x, te.y, te.z);
        g.rotation.set(0, te.heading, 0);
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

    // ============ CAMERA CONTROLLERS ============
    const fx = -Math.sin(v.heading);
    const fz = -Math.cos(v.heading);
    const rx = Math.cos(v.heading);
    const rz = -Math.sin(v.heading);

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
      camLookRef.current.lerp(new THREE.Vector3(lookX, lookY, lookZ), lerpF * 1.3);

      camera.position.copy(camPosRef.current);
      camera.lookAt(camLookRef.current);
    } else if (cameraModeRef.current === 'cabin') {
      // Right-hand drive (India RHD!) driver seat camera framed to show dials, wheel, panoramic road, and marigold garland
      const eyeFwd = truckSpec.id === 'chota_haathi' ? 0.82 : truckSpec.id === 'desi_samrat' ? 1.65 : truckSpec.id === 'deccan_hauler' ? 3.18 : 2.15;
      const eyeH = truckSpec.id === 'chota_haathi' ? 1.54 : truckSpec.id === 'desi_samrat' ? 2.46 : truckSpec.id === 'deccan_hauler' ? 2.58 : 2.62;
      const seatRight = truckSpec.id === 'chota_haathi' ? 0.26 : truckSpec.id === 'desi_samrat' ? 0.36 : 0.38;
      camera.position.set(
        v.x + fx * eyeFwd + rx * seatRight,
        v.y + eyeH,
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
      camPosRef.current.lerp(new THREE.Vector3(desiredX, desiredY, desiredZ), lerpF);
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
        worldRefs={worldRefs}
      />

      {/* Player Truck */}
      <group ref={truckGroupRef}>
        <TruckModel
          truckId={truckId}
          customization={customization}
          cargoVisual={contract?.cargoVisual ?? 'oranges'}
          headlights={headlightMode}
          indicator={indicatorRef.current}
          showInteriorDetails={cameraMode === 'cabin'}
          visualRefs={truckVisualRefs}
        />
      </group>

      {/* AI Traffic */}
      {trafficSeedList.map((entity, idx) => (
        <TrafficMesh
          key={`${tripSeed}_${entity.id}`}
          entity={entity}
          headlightsOn={nightMode || weather === 'fog' || weather === 'rain'}
          meshRef={(el) => {
            trafficRefs.current[idx] = el;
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
