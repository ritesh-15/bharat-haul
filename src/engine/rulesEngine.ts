import type { EChallanEvent, IndicatorState } from '../types/game';
import type { RoadHazardType } from './roadHazards';
import type { RoadSpline } from './spline';
import type { SignalState, TrafficCollisionEvent } from './trafficAI';
import { normalizeAngle, type VehicleState } from './vehiclePhysics';

export interface RulesState {
  overspeedTimer: number;
  overspeedCooldown: number;
  wrongSideTimer: number;
  wrongSideWarning: boolean;
  wrongSideCooldown: number;
  clearedSignals: Set<string>;
  clearedTolls: Set<string>;
  clearedCameras: Set<string>;
  tollGateOpenRatio: Record<string, number>; // 0=closed, 1=open
  lastLateralLaneIdx: number;
  indicatorBonusCooldown: number;
  parkingHoldSec: number;
  finesTotal: number;
  tollsTotal: number;
  safeXpEarned: number;
  cargoHealth: number;
  truckIntegrity: number;
  challans: EChallanEvent[];
  elapsedSec: number;
  guardrailHitCooldown: number;
  nearFuelPump: boolean;
  nearDhaba: boolean;
  activeDhabaId: string | null;
  chaiUsedIds: Set<string>;
  nearToll: boolean;
  tollFeePending: boolean;
  nearParkingBay: boolean;
  parkingAligned: boolean;
  parkingProgress: number;
}

export function createInitialRulesState(spline: RoadSpline): RulesState {
  const tollGateOpenRatio: Record<string, number> = {};
  for (const lm of spline.route.landmarks) {
    if (lm.type === 'toll') {
      tollGateOpenRatio[lm.id] = 0;
    }
  }
  return {
    overspeedTimer: 0,
    overspeedCooldown: 0,
    wrongSideTimer: 0,
    wrongSideWarning: false,
    wrongSideCooldown: 0,
    clearedSignals: new Set(),
    clearedTolls: new Set(),
    clearedCameras: new Set(),
    tollGateOpenRatio,
    lastLateralLaneIdx: spline.forwardLaneOffsets.length - 1,
    indicatorBonusCooldown: 0,
    parkingHoldSec: 0,
    finesTotal: 0,
    tollsTotal: 0,
    safeXpEarned: 0,
    cargoHealth: 100,
    truckIntegrity: 100,
    challans: [],
    elapsedSec: 0,
    guardrailHitCooldown: 0,
    nearFuelPump: false,
    nearDhaba: false,
    activeDhabaId: null,
    chaiUsedIds: new Set(),
    nearToll: false,
    tollFeePending: false,
    nearParkingBay: false,
    parkingAligned: false,
    parkingProgress: 0,
  };
}

export interface RulesStepCallbacks {
  onChallan: (ev: EChallanEvent) => void;
  onTollPaid: (amount: number, label: string) => void;
  onBonus: (ev: EChallanEvent) => void;
  onCollision: (intensity: number) => void;
  onRoadThud?: (intensity: number, type: RoadHazardType) => void;
  onHazardWarning?: (ev: EChallanEvent) => void;
  onTripComplete: (parkingGrade: 'Perfect' | 'Good' | 'Standard') => void;
}

let alertSeq = 1;
function makeEvent(
  reason: string,
  code: string,
  amount: number,
  severity: EChallanEvent['severity']
): EChallanEvent {
  return {
    id: `ev_${Date.now()}_${alertSeq++}`,
    reason,
    code,
    amount,
    timestamp: Date.now(),
    severity,
  };
}

export function stepRulesEngine(
  rules: RulesState,
  vehicle: VehicleState,
  indicator: IndicatorState,
  signals: SignalState[],
  collision: TrafficCollisionEvent | null,
  fragilityFactor: number,
  spline: RoadSpline,
  dt: number,
  cb: RulesStepCallbacks
): void {
  rules.elapsedSec += dt;
  rules.overspeedCooldown = Math.max(0, rules.overspeedCooldown - dt);
  rules.wrongSideCooldown = Math.max(0, rules.wrongSideCooldown - dt);
  rules.indicatorBonusCooldown = Math.max(0, rules.indicatorBonusCooldown - dt);
  rules.guardrailHitCooldown = Math.max(0, rules.guardrailHitCooldown - dt);

  const speedKmh = Math.abs(vehicle.speedMs) * 3.6;
  const zone = spline.getSpeedLimitAtS(vehicle.s);

  // 1. Overspeeding (> limit + 10 km/h for > 4s OR flashing past speed camera)
  if (speedKmh > zone.limitKmh + 10) {
    rules.overspeedTimer += dt;
    if (rules.overspeedTimer > 4.0 && rules.overspeedCooldown <= 0) {
      const ev = makeEvent(
        `Overspeeding (${Math.round(speedKmh)} in ${zone.limitKmh} km/h zone)`,
        'E-CHALLAN • SEC 183 MV ACT',
        1000,
        'fine'
      );
      rules.finesTotal += 1000;
      rules.challans.push(ev);
      rules.overspeedCooldown = 9.5;
      rules.overspeedTimer = 0;
      cb.onChallan(ev);
    }
  } else {
    rules.overspeedTimer = Math.max(0, rules.overspeedTimer - dt * 1.6);
  }

  // Speed camera checkpoints
  for (const lm of spline.route.landmarks) {
    if (lm.type !== 'speed_cam' || rules.clearedCameras.has(lm.id)) continue;
    const lmS = lm.ratio * spline.totalLength;
    if (vehicle.s >= lmS && vehicle.s <= lmS + 14) {
      rules.clearedCameras.add(lm.id);
      if (speedKmh > zone.limitKmh + 10 && rules.overspeedCooldown <= 0) {
        const ev = makeEvent(
          `Speed Camera Flash (${lm.label}: ${Math.round(speedKmh)} km/h)`,
          'E-CHALLAN • RADAR CAM',
          1000,
          'fine'
        );
        rules.finesTotal += 1000;
        rules.challans.push(ev);
        rules.overspeedCooldown = 8.0;
        cb.onChallan(ev);
      } else if (speedKmh <= zone.limitKmh + 3) {
        const ev = makeEvent('Safe Speed Compliance (+40 XP)', 'SAFE DRIVER', 40, 'bonus');
        rules.safeXpEarned += 40;
        cb.onBonus(ev);
      }
    }
  }

  // 2. Wrong-Side Driving (crossing into right-hand oncoming lane)
  const wrongThreshold = spline.route.medianHalfWidthM > 0 ? 0.55 : 1.05;
  if (vehicle.lateralOffset > wrongThreshold && speedKmh > 6) {
    rules.wrongSideWarning = true;
    rules.wrongSideTimer += dt;
    if (rules.wrongSideTimer > 2.6 && rules.wrongSideCooldown <= 0) {
      const ev = makeEvent(
        'Wrong-Side Driving (Keep Left on Indian Highways!)',
        'E-CHALLAN • SEC 184 MV ACT',
        2000,
        'fine'
      );
      rules.finesTotal += 2000;
      rules.challans.push(ev);
      rules.wrongSideCooldown = 10.0;
      rules.wrongSideTimer = 0;
      cb.onChallan(ev);
    }
  } else {
    rules.wrongSideWarning = false;
    rules.wrongSideTimer = Math.max(0, rules.wrongSideTimer - dt * 2.0);
  }

  // 3. Traffic Signal Red-Light Jumping
  for (const sig of signals) {
    if (rules.clearedSignals.has(sig.id)) continue;
    if (vehicle.s >= sig.s + 2 && vehicle.s <= sig.s + 18) {
      rules.clearedSignals.add(sig.id);
      if (sig.phase === 'red' && speedKmh > 8) {
        const ev = makeEvent(
          'Red Light Signal Jump Violation',
          'E-CHALLAN • SEC 119 MV ACT',
          1500,
          'fine'
        );
        rules.finesTotal += 1500;
        rules.challans.push(ev);
        cb.onChallan(ev);
      } else if (sig.phase === 'green') {
        const ev = makeEvent('Obeyed Traffic Signal (+30 XP)', 'SAFE DRIVER', 30, 'bonus');
        rules.safeXpEarned += 30;
        cb.onBonus(ev);
      }
    }
  }

  // 4. FASTag Toll Plaza (must slow < 20 km/h for boom barrier to auto-open & pay ₹150)
  rules.nearToll = false;
  rules.tollFeePending = false;
  for (const lm of spline.route.landmarks) {
    if (lm.type !== 'toll') continue;
    const lmS = lm.ratio * spline.totalLength;
    const dist = lmS - vehicle.s;
    const cleared = rules.clearedTolls.has(lm.id);

    if (!cleared && dist < 55 && dist > -8) {
      rules.nearToll = true;
      rules.tollFeePending = true;
    }

    // Open gate smoothly if player slows down <= 22 km/h within 28m (or already cleared)
    const shouldOpen = cleared || (dist < 28 && dist > -22 && speedKmh <= 22);
    const targetOpen = shouldOpen ? 1 : 0;
    const cur = rules.tollGateOpenRatio[lm.id] ?? 0;
    rules.tollGateOpenRatio[lm.id] = cur + (targetOpen - cur) * Math.min(1, 5.5 * dt);

    if (!cleared && vehicle.s >= lmS - 2) {
      rules.clearedTolls.add(lm.id);
      if (speedKmh <= 24 || cur > 0.45) {
        rules.tollsTotal += 150;
        rules.tollGateOpenRatio[lm.id] = 1;
        cb.onTollPaid(150, lm.label);
      } else {
        // Smashed through closed boom barrier!
        const ev = makeEvent(
          `FASTag Barrier Damage (${lm.label})`,
          'E-CHALLAN • NHAI TOLL FINE',
          2500,
          'fine'
        );
        rules.finesTotal += 2500;
        rules.challans.push(ev);
        rules.truckIntegrity = Math.max(0, rules.truckIntegrity - 7);
        rules.cargoHealth = Math.max(0, rules.cargoHealth - 6 * fragilityFactor);
        rules.tollGateOpenRatio[lm.id] = 1;
        vehicle.speedMs *= 0.62;
        cb.onCollision(0.8);
        cb.onChallan(ev);
      }
    }
  }

  // 5. Turn Indicator Safe Lane Change Bonus
  if (spline.route.lanesPerSide >= 2 && vehicle.lateralOffset < -0.5) {
    let closestLaneIdx = 0;
    let bestD = Infinity;
    spline.forwardLaneOffsets.forEach((off, idx) => {
      const d = Math.abs(vehicle.lateralOffset - off);
      if (d < bestD) {
        bestD = d;
        closestLaneIdx = idx;
      }
    });
    if (closestLaneIdx !== rules.lastLateralLaneIdx && speedKmh > 18) {
      // Lower index is RIGHT (closer to median), higher index is LEFT (outer shoulder)
      const movedLeft = closestLaneIdx > rules.lastLateralLaneIdx;
      const properIndicator = movedLeft ? indicator === -1 : indicator === 1;
      if (properIndicator && rules.indicatorBonusCooldown <= 0) {
        rules.safeXpEarned += 35;
        rules.indicatorBonusCooldown = 6.0;
        cb.onBonus(makeEvent('Proper Turn Indicator Used (+35 XP)', 'SAFE DRIVER', 35, 'bonus'));
      }
      rules.lastLateralLaneIdx = closestLaneIdx;
    }
  }

  // 6. Collisions (Guardrails & AI Traffic)
  if (vehicle.hitGuardrailThisStep > 2.2 && rules.guardrailHitCooldown <= 0) {
    rules.guardrailHitCooldown = 0.9;
    const severity = Math.min(1, vehicle.hitGuardrailThisStep / 18);
    rules.truckIntegrity = Math.max(0, rules.truckIntegrity - (2.5 + severity * 6));
    rules.cargoHealth = Math.max(0, rules.cargoHealth - (2.0 + severity * 5) * fragilityFactor);
    cb.onCollision(severity * 0.7);
  }

  if (collision) {
    const severity = Math.min(1, collision.impactSpeedMs / 16);
    const fineAmt = 750;
    rules.truckIntegrity = Math.max(0, rules.truckIntegrity - (6 + severity * 14));
    rules.cargoHealth = Math.max(0, rules.cargoHealth - (5 + severity * 12) * fragilityFactor);
    rules.finesTotal += fineAmt;
    const ev =
      collision.type === 'cow'
        ? makeEvent('Stray Cow Impact — Honk [H] & Watch Shoulder!', 'INCIDENT • CATTLE IMPACT', fineAmt, 'fine')
        : makeEvent(`Collision with ${collision.type.toUpperCase()} — Damage & Penalty`, 'INCIDENT • CARGO IMPACT', fineAmt, 'fine');
    rules.challans.push(ev);
    cb.onCollision(Math.max(0.45, severity));
    cb.onChallan(ev);
  }

  // 6b. Road Hazards (potholes, speed breakers, rumble strips, NHAI barricades)
  if (vehicle.hitHazardThisStep) {
    const hz = vehicle.hitHazardThisStep;
    const hzSpeedKmh = hz.speedMs * 3.6;
    const intensity = Math.min(1, Math.max(0.2, hzSpeedKmh / 65));

    if (hz.type === 'pothole') {
      cb.onRoadThud?.(intensity, 'pothole');
      if (hzSpeedKmh > 25) {
        const sev = Math.min(1, (hzSpeedKmh - 25) / 45);
        rules.truckIntegrity = Math.max(0, rules.truckIntegrity - (1.4 + sev * 2.8));
        rules.cargoHealth = Math.max(0, rules.cargoHealth - (1.6 + sev * 3.4) * fragilityFactor);
        cb.onHazardWarning?.(
          makeEvent(`Pothole Impact at ${Math.round(hzSpeedKmh)} km/h — Slow Down!`, 'ROAD HAZARD • CARGO JOLT', 0, 'warning')
        );
      }
    } else if (hz.type === 'speed_breaker') {
      cb.onRoadThud?.(Math.min(1, intensity + 0.15), 'speed_breaker');
      if (hzSpeedKmh > 32) {
        const sev = Math.min(1, (hzSpeedKmh - 32) / 45);
        rules.truckIntegrity = Math.max(0, rules.truckIntegrity - (1.8 + sev * 3.2));
        rules.cargoHealth = Math.max(0, rules.cargoHealth - (2.2 + sev * 4.2) * fragilityFactor);
        cb.onHazardWarning?.(
          makeEvent(`Speed Breaker Hit at ${Math.round(hzSpeedKmh)} km/h!`, 'ROAD HAZARD • SUSPENSION', 0, 'warning')
        );
      }
    } else if (hz.type === 'rumble_strip') {
      cb.onRoadThud?.(0.22 * intensity, 'rumble_strip');
    } else if (hz.type === 'roadwork') {
      const fineAmt = 500;
      const sev = Math.min(1, hzSpeedKmh / 50);
      rules.truckIntegrity = Math.max(0, rules.truckIntegrity - (4.5 + sev * 6.5));
      rules.cargoHealth = Math.max(0, rules.cargoHealth - (4.0 + sev * 5.8) * fragilityFactor);
      rules.finesTotal += fineAmt;
      const ev = makeEvent(
        'Hit NHAI Roadwork Barricade — Merge Lanes Safely!',
        'E-CHALLAN • WORKZONE FINE',
        fineAmt,
        'fine'
      );
      rules.challans.push(ev);
      cb.onCollision(0.75);
      cb.onChallan(ev);
    }
  }

  // 7. Fuel Pump & Dhaba Cutting Chai Rest Bay proximity
  rules.nearFuelPump = false;
  rules.nearDhaba = false;
  rules.activeDhabaId = null;
  for (const lm of spline.route.landmarks) {
    const lmS = lm.ratio * spline.totalLength;
    if (lm.type === 'fuel') {
      const halfLen = (lm.lengthM ?? 60) * 0.55;
      if (Math.abs(vehicle.s - lmS) < halfLen && vehicle.lateralOffset < -1.5) {
        rules.nearFuelPump = true;
      }
    } else if (lm.type === 'dhaba') {
      if (Math.abs(vehicle.s - lmS) < 32 && vehicle.lateralOffset < -1.5 && !rules.chaiUsedIds.has(lm.id)) {
        rules.nearDhaba = true;
        rules.activeDhabaId = lm.id;
      }
    }
  }

  // 8. Point B Unloading Bay Alignment & Precision Parking
  const bay = spline.getParkingBayCenter();
  const distLong = Math.abs(vehicle.s - bay.s);
  const distLat = Math.abs(vehicle.lateralOffset - bay.lateral);
  const headingErr = Math.abs(normalizeAngle(vehicle.heading - bay.frame.heading));

  rules.nearParkingBay = distLong < 70;
  rules.parkingAligned = distLong < 12.5 && distLat < 2.8 && headingErr < 0.35;

  if (rules.parkingAligned && speedKmh < 3.5) {
    rules.parkingHoldSec += dt;
    rules.parkingProgress = Math.min(1, rules.parkingHoldSec / 1.4);
    if (rules.parkingHoldSec >= 1.4) {
      const grade: 'Perfect' | 'Good' | 'Standard' =
        distLong < 5.5 && distLat < 1.1 && headingErr < 0.14
          ? 'Perfect'
          : distLong < 8.5 && distLat < 1.9
          ? 'Good'
          : 'Standard';
      cb.onTripComplete(grade);
    }
  } else {
    rules.parkingHoldSec = Math.max(0, rules.parkingHoldSec - dt * 1.5);
    rules.parkingProgress = Math.min(1, rules.parkingHoldSec / 1.4);
  }
}
