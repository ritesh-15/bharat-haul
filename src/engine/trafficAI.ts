import type { TrafficVehicleType } from '../types/game';
import type { RoadHazard } from './roadHazards';
import type { RoadSpline } from './spline';
import type { VehicleState } from './vehiclePhysics';

export type { TrafficVehicleType };

export interface TrafficEntity {
  id: number;
  type: TrafficVehicleType;
  color: string;
  direction: 1 | -1; // +1 = forward (LEFT carriageway), -1 = oncoming (RIGHT carriageway)
  s: number;
  laneIdx: number;
  homeLaneIdx: number;
  lateral: number;
  targetLateral: number;
  speedMs: number;
  cruiseSpeedMs: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  braking: boolean;
  yieldingLeft: boolean;
  yieldTimer: number;
  hitCooldown: number;
  rageTimer: number;
  rageFlashTimer: number;
  rageCooldown: number;
  honkedAtTimer: number;
  walkPhase: number;
  scatterSide: number;
  avoidingRoadwork: boolean;
}

export interface SignalState {
  id: string;
  s: number;
  phase: 'green' | 'yellow' | 'red';
  timer: number;
}

export interface TrafficAIEvent {
  kind: 'road_rage' | 'cow_scatter';
  vehicleId: number;
  type: TrafficVehicleType;
}

const CAR_COLORS = ['#e2e8f0', '#b91c1c', '#1d4ed8', '#374151', '#f59e0b', '#0f766e', '#64748b'];
const BUS_COLORS = ['#dc2626', '#2563eb', '#f59e0b', '#15803d', '#7c2d12'];
const TRUCK_COLORS = ['#ea580c', '#0284c7', '#16a34a', '#a16207'];
const BIKE_COLORS = ['#0ea5e9', '#ef4444', '#10b981', '#f59e0b', '#6366f1', '#1e293b'];
const COW_COLORS = ['#f5f0e6', '#d6c3a5', '#a37b56', '#e7e5e4'];

function deterministicRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createInitialTraffic(spline: RoadSpline, seed: number): TrafficEntity[] {
  const rand = deterministicRand(seed * 9173 + 41);
  const count = spline.route.trafficCount;
  const list: TrafficEntity[] = [];

  for (let i = 0; i < count; i++) {
    const direction: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const roll = rand();
    let type: TrafficVehicleType = 'car';
    let lengthM = 4.2;
    let widthM = 1.75;
    let heightM = 1.5;
    let cruiseMs = 15 + rand() * 5;
    let color = CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)];

    if (roll < 0.17) {
      type = 'bike';
      lengthM = 2.05;
      widthM = 0.78;
      heightM = 1.55;
      cruiseMs = 12.5 + rand() * 4.5;
      color = BIKE_COLORS[Math.floor(rand() * BIKE_COLORS.length)];
    } else if (roll < 0.34 && spline.route.lanesPerSide >= 2) {
      type = 'auto';
      lengthM = 2.75;
      widthM = 1.35;
      heightM = 1.7;
      cruiseMs = 7.5 + rand() * 2.5;
      color = '#15803d'; // iconic green/yellow Indian auto-rickshaw
    } else if (roll < 0.68) {
      type = 'car';
      lengthM = 4.15;
      widthM = 1.78;
      heightM = 1.48;
      cruiseMs = 16 + rand() * 5.5;
    } else if (roll < 0.85) {
      type = 'bus';
      lengthM = 10.6;
      widthM = 2.48;
      heightM = 3.2;
      cruiseMs = 13.5 + rand() * 3.0;
      color = BUS_COLORS[Math.floor(rand() * BUS_COLORS.length)];
    } else {
      type = 'truck';
      lengthM = 7.8;
      widthM = 2.4;
      heightM = 3.1;
      cruiseMs = 10.5 + rand() * 2.8;
      color = TRUCK_COLORS[Math.floor(rand() * TRUCK_COLORS.length)];
    }

    // Spread evenly along highway avoiding immediate Point A spawn & Point B bay
    const frac = 0.06 + ((i + 0.35 + rand() * 0.3) / count) * 0.86;
    const s = frac * spline.totalLength;
    const lanes = direction === 1 ? spline.forwardLaneOffsets : spline.oncomingLaneOffsets;
    // Slow autos/trucks/bikes hug outer left lane
    const outerIdx = lanes.length - 1;
    const laneIdx =
      type === 'auto' || type === 'truck' || (type === 'bike' && rand() < 0.65)
        ? outerIdx
        : Math.floor(rand() * lanes.length);
    const lat = lanes[laneIdx];
    const f = spline.getFrameAtS(s);

    list.push({
      id: i + 1,
      type,
      color,
      direction,
      s,
      laneIdx,
      homeLaneIdx: laneIdx,
      lateral: lat,
      targetLateral: lat,
      speedMs: cruiseMs * 0.85,
      cruiseSpeedMs: spline.route.lanesPerSide === 1 ? cruiseMs * 0.72 : cruiseMs,
      lengthM,
      widthM,
      heightM,
      x: f.position.x + f.right.x * lat,
      y: f.position.y,
      z: f.position.z + f.right.z * lat,
      heading: direction === 1 ? f.heading : f.heading + Math.PI,
      pitch: Math.asin(Math.max(-0.4, Math.min(0.4, f.slope * direction))),
      braking: false,
      yieldingLeft: false,
      yieldTimer: 0,
      hitCooldown: 0,
      rageTimer: 0,
      rageFlashTimer: 0,
      rageCooldown: 0,
      honkedAtTimer: 0,
      walkPhase: rand() * Math.PI * 2,
      scatterSide: -1,
      avoidingRoadwork: false,
    });
  }

  // Add iconic stray Desi Zebu cows near dhabas / town junctions (outside fast inner lanes)
  const fwdLanes = spline.forwardLaneOffsets;
  const cowOuterIdx = fwdLanes.length - 1;
  let cowSeq = count + 1;
  for (const lm of spline.route.landmarks) {
    if (lm.type !== 'dhaba' && lm.type !== 'signal') continue;
    const offsetM = lm.type === 'dhaba' ? 18 : -44;
    const s = Math.max(120, Math.min(spline.totalLength - 160, lm.ratio * spline.totalLength + offsetM));
    const lat =
      spline.route.lanesPerSide >= 2
        ? fwdLanes[cowOuterIdx] - (lm.type === 'dhaba' ? 0.85 : 0.4)
        : fwdLanes[cowOuterIdx] - 0.65;
    const f = spline.getFrameAtS(s);
    list.push({
      id: cowSeq++,
      type: 'cow',
      color: COW_COLORS[Math.floor(rand() * COW_COLORS.length)],
      direction: 1,
      s,
      laneIdx: cowOuterIdx,
      homeLaneIdx: cowOuterIdx,
      lateral: lat,
      targetLateral: lat,
      speedMs: 0.65 + rand() * 0.45,
      cruiseSpeedMs: 0.75 + rand() * 0.4,
      lengthM: 2.1,
      widthM: 0.88,
      heightM: 1.48,
      x: f.position.x + f.right.x * lat,
      y: f.position.y,
      z: f.position.z + f.right.z * lat,
      heading: f.heading,
      pitch: Math.asin(Math.max(-0.4, Math.min(0.4, f.slope))),
      braking: false,
      yieldingLeft: false,
      yieldTimer: 0,
      hitCooldown: 0,
      rageTimer: 0,
      rageFlashTimer: 0,
      rageCooldown: 0,
      honkedAtTimer: 0,
      walkPhase: rand() * Math.PI * 2,
      scatterSide: -1,
      avoidingRoadwork: false,
    });
  }

  return list;
}

export function createInitialSignals(spline: RoadSpline): SignalState[] {
  return spline.route.landmarks
    .filter((lm) => lm.type === 'signal')
    .map((lm, idx) => ({
      id: lm.id,
      s: lm.ratio * spline.totalLength,
      phase: idx % 2 === 0 ? 'green' : 'red',
      timer: idx % 2 === 0 ? 11 : 8,
    }));
}

export function stepSignals(signals: SignalState[], dt: number): void {
  for (const sig of signals) {
    sig.timer -= dt;
    if (sig.timer <= 0) {
      if (sig.phase === 'green') {
        sig.phase = 'yellow';
        sig.timer = 3.0;
      } else if (sig.phase === 'yellow') {
        sig.phase = 'red';
        sig.timer = 9.0;
      } else {
        sig.phase = 'green';
        sig.timer = 13.0;
      }
    }
  }
}

export interface TrafficCollisionEvent {
  vehicleId: number;
  impactSpeedMs: number;
  type: TrafficVehicleType;
}

export function stepTrafficAI(
  traffic: TrafficEntity[],
  player: VehicleState,
  playerWidth: number,
  playerLength: number,
  hornActive: boolean,
  signals: SignalState[],
  spline: RoadSpline,
  dt: number,
  hazards: RoadHazard[] = [],
  onEvent?: (ev: TrafficAIEvent) => void
): TrafficCollisionEvent | null {
  const tollPositions = spline.route.landmarks
    .filter((lm) => lm.type === 'toll')
    .map((lm) => lm.ratio * spline.totalLength);

  const activeRoadworks =
    spline.route.lanesPerSide >= 2
      ? hazards.filter((h) => h.type === 'roadwork' && h.blockedLaneIdx !== undefined)
      : [];

  let collisionEvent: TrafficCollisionEvent | null = null;

  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    v.hitCooldown = Math.max(0, v.hitCooldown - dt);
    v.yieldTimer = Math.max(0, v.yieldTimer - dt);
    v.rageTimer = Math.max(0, v.rageTimer - dt);
    v.rageFlashTimer = Math.max(0, v.rageFlashTimer - dt);
    v.rageCooldown = Math.max(0, v.rageCooldown - dt);
    v.honkedAtTimer = Math.max(0, v.honkedAtTimer - dt);
    v.walkPhase += dt * (v.type === 'cow' ? 2.6 + v.speedMs * 2.2 : 1.75);

    const lanes = v.direction === 1 ? spline.forwardLaneOffsets : spline.oncomingLaneOffsets;
    const outerLeftIdx = lanes.length - 1;
    const shoulderLimit = -(spline.totalHalfWidth - v.widthM * 0.55);

    // Special stray Desi cow behavior: amble near outer edge & scatter left on Indian horn!
    if (v.type === 'cow') {
      if (hornActive) {
        const distAhead = v.s - player.s;
        if (distAhead > 2 && distAhead < 54 && Math.abs(v.lateral - player.lateralOffset) < 5.5) {
          if (v.honkedAtTimer <= 0) {
            v.honkedAtTimer = 4.5;
            onEvent?.({ kind: 'cow_scatter', vehicleId: v.id, type: 'cow' });
          }
          v.yieldingLeft = true;
          v.yieldTimer = 6.0;
          v.targetLateral = Math.max(shoulderLimit, lanes[outerLeftIdx] - 2.3);
        }
      } else if (v.yieldTimer <= 0 && v.yieldingLeft) {
        v.yieldingLeft = false;
        v.targetLateral = Math.max(shoulderLimit, lanes[outerLeftIdx] - 0.65);
      }

      const targetCowSpeed = v.yieldingLeft ? 2.4 : v.cruiseSpeedMs;
      v.speedMs += (targetCowSpeed - v.speedMs) * Math.min(1, 2.5 * dt);
      v.s += v.speedMs * dt;
      if (v.s > spline.totalLength - 110) {
        v.s = 120;
      }
      v.lateral += (v.targetLateral - v.lateral) * Math.min(1, 1.8 * dt);
      // Clamp cleanly inside highway corridor bounds
      v.lateral = Math.max(shoulderLimit, Math.min(spline.totalHalfWidth - v.widthM * 0.55, v.lateral));

      const frame = spline.getFrameAtS(v.s);
      v.x = frame.position.x + frame.right.x * v.lateral;
      v.y = frame.position.y;
      v.z = frame.position.z + frame.right.z * v.lateral;
      v.heading = frame.heading;
      v.pitch = Math.asin(Math.max(-0.4, Math.min(0.4, frame.slope)));
    } else {
      // Roadwork barricade avoidance (multi-lane forward AI merges smoothly around blocked lane)
      let blockedAhead = false;
      if (v.direction === 1 && activeRoadworks.length > 0) {
        for (const rw of activeRoadworks) {
          const d = rw.s - v.s;
          if (d > -20 && d < 92) {
            if (v.laneIdx === rw.blockedLaneIdx) {
              const safeIdx = rw.blockedLaneIdx === 0 ? 1 : rw.blockedLaneIdx! - 1;
              v.laneIdx = Math.max(0, Math.min(lanes.length - 1, safeIdx));
              v.targetLateral = lanes[v.laneIdx];
              v.avoidingRoadwork = true;
            }
            blockedAhead = true;
            break;
          }
        }
      }
      if (!blockedAhead && v.avoidingRoadwork && v.yieldTimer <= 0 && v.rageTimer <= 0) {
        v.avoidingRoadwork = false;
        v.laneIdx = v.homeLaneIdx;
        v.targetLateral = lanes[v.laneIdx];
      }

      // Horn-yield reaction: if player is behind same-direction vehicle blowing Indian air horn, yield left!
      if (hornActive && v.direction === 1 && spline.route.lanesPerSide >= 2 && !blockedAhead) {
        const distAhead = v.s - player.s;
        if (distAhead > 6 && distAhead < 58 && Math.abs(v.lateral - player.lateralOffset) < 4.5) {
          if (v.laneIdx !== outerLeftIdx) {
            v.laneIdx = outerLeftIdx;
            v.targetLateral = lanes[outerLeftIdx];
          } else {
            // Already leftmost lane: nudge slightly onto shoulder (clamped inside guardrail!)
            v.targetLateral = Math.max(shoulderLimit, lanes[outerLeftIdx] - 1.25);
          }
          v.yieldingLeft = true;
          v.yieldTimer = 5.5;
        }
      } else if (v.yieldTimer <= 0 && v.yieldingLeft && !blockedAhead) {
        v.yieldingLeft = false;
        v.targetLateral = lanes[v.laneIdx];
      }

      // Road-rage AI overtaking when player drives slowly in inner lane or cuts someone off
      if (
        v.direction === 1 &&
        spline.route.lanesPerSide >= 2 &&
        (v.type === 'car' || v.type === 'bus' || v.type === 'truck') &&
        v.rageTimer <= 0 &&
        v.rageCooldown <= 0 &&
        !blockedAhead
      ) {
        const gapBehindPlayer = player.s - v.s;
        const sameLane = Math.abs(player.lateralOffset - v.lateral) < (playerWidth + v.widthM) * 0.5 + 0.6;
        const playerSlow = player.speedMs < 13.3 && player.speedMs > 1.0; // <48 km/h
        const playerInInner = v.laneIdx === 0 && Math.abs(player.lateralOffset - lanes[0]) < spline.route.laneWidthM * 0.65;
        const fasterBehind = v.cruiseSpeedMs > player.speedMs + 2.5;
        if (gapBehindPlayer > 4 && gapBehindPlayer < 32 && sameLane && fasterBehind && (playerInInner || playerSlow)) {
          const overtakeIdx = v.laneIdx === 0 ? 1 : 0;
          v.laneIdx = overtakeIdx;
          v.targetLateral = lanes[overtakeIdx];
          v.rageTimer = 4.2;
          v.rageFlashTimer = 2.6;
          v.rageCooldown = 14.0;
          onEvent?.({ kind: 'road_rage', vehicleId: v.id, type: v.type });
        }
      }

      // Desired speed considering signals, tolls, rage boost, and vehicles ahead
      let targetSpeed = v.rageTimer > 0 ? v.cruiseSpeedMs * 1.22 : v.cruiseSpeedMs;

      // 1. Respect red/yellow traffic signals
      for (const sig of signals) {
        if (sig.phase === 'green') continue;
        const distToLine = v.direction === 1 ? sig.s - v.s : v.s - sig.s;
        if (distToLine > 4 && distToLine < 34) {
          targetSpeed = Math.min(targetSpeed, distToLine < 10 ? 0 : (distToLine - 8) * 0.45);
        }
      }

      // 2. Slow down smoothly through FASTag toll plazas
      for (const tollS of tollPositions) {
        const d = Math.abs(v.s - tollS);
        if (d < 28) {
          targetSpeed = Math.min(targetSpeed, 4.6); // ~16.5 km/h
        }
      }

      // 3. Safe following distance behind other AI vehicles
      for (let j = 0; j < traffic.length; j++) {
        if (i === j) continue;
        const o = traffic[j];
        if (o.direction !== v.direction) continue;
        if (Math.abs(o.lateral - v.lateral) > 2.15) continue;
        const gap = v.direction === 1 ? o.s - v.s : v.s - o.s;
        const safeGap = (v.lengthM + o.lengthM) * 0.5 + 7.5;
        if (gap > 0 && gap < safeGap + 18) {
          if (gap < safeGap) {
            targetSpeed = Math.min(targetSpeed, Math.max(0, o.speedMs * 0.4));
          } else {
            targetSpeed = Math.min(targetSpeed, Math.max(0, o.speedMs));
          }
        }
      }

      // 4. Slow behind player if player is directly in front in same lane
      if (v.direction === 1 && Math.abs(player.lateralOffset - v.lateral) < (playerWidth + v.widthM) * 0.5 + 0.4) {
        const gapToPlayer = player.s - v.s;
        const minGap = (playerLength + v.lengthM) * 0.5 + 6.5;
        if (gapToPlayer > 0 && gapToPlayer < minGap + 14) {
          targetSpeed = Math.min(targetSpeed, Math.max(0, player.speedMs * 0.85));
        }
      }

      // Smooth acceleration / braking
      const speedDiff = targetSpeed - v.speedMs;
      const rate = speedDiff >= 0 ? (v.rageTimer > 0 ? 3.8 : 2.4) : 5.8;
      v.braking = speedDiff < -1.5;
      v.speedMs += Math.max(-rate * dt, Math.min(rate * dt, speedDiff));
      v.speedMs = Math.max(0, v.speedMs);

      // Move along road spline
      v.s += v.direction * v.speedMs * dt;
      // Respawn smoothly at opposite end avoiding immediate overlap with same-lane vehicles
      if (v.direction === 1 && v.s > spline.totalLength - 90) {
        let spawnS = 65;
        for (let k = 0; k < traffic.length; k++) {
          if (k !== i && traffic[k].direction === 1 && Math.abs(traffic[k].s - spawnS) < 18) {
            spawnS += 24;
          }
        }
        v.s = Math.min(spline.totalLength - 180, spawnS);
        v.yieldingLeft = false;
        v.avoidingRoadwork = false;
        v.rageTimer = 0;
        v.rageFlashTimer = 0;
        v.honkedAtTimer = 0;
        v.speedMs = v.cruiseSpeedMs * 0.85;
        v.laneIdx = v.homeLaneIdx;
        v.targetLateral = lanes[v.laneIdx];
      } else if (v.direction === -1 && v.s < 55) {
        let spawnS = spline.totalLength - 95;
        for (let k = 0; k < traffic.length; k++) {
          if (k !== i && traffic[k].direction === -1 && Math.abs(traffic[k].s - spawnS) < 18) {
            spawnS -= 24;
          }
        }
        v.s = Math.max(120, spawnS);
        v.yieldingLeft = false;
        v.avoidingRoadwork = false;
        v.rageTimer = 0;
        v.rageFlashTimer = 0;
        v.honkedAtTimer = 0;
        v.speedMs = v.cruiseSpeedMs * 0.85;
        v.laneIdx = v.homeLaneIdx;
        v.targetLateral = lanes[v.laneIdx];
      }

      // Smooth lane transition + gentle weaving for motorcycles within lane
      v.lateral += (v.targetLateral - v.lateral) * Math.min(1, 2.5 * dt);
      const weave = v.type === 'bike' && v.speedMs > 4 ? Math.sin(v.walkPhase) * 0.42 : 0;
      const clampedLat = Math.max(
        -(spline.totalHalfWidth - v.widthM * 0.55),
        Math.min(spline.totalHalfWidth - v.widthM * 0.55, v.lateral + weave * dt * 2.2)
      );
      if (v.type === 'bike') {
        v.lateral = clampedLat;
      } else {
        v.lateral = Math.max(
          -(spline.totalHalfWidth - v.widthM * 0.55),
          Math.min(spline.totalHalfWidth - v.widthM * 0.55, v.lateral)
        );
      }

      const frame = spline.getFrameAtS(v.s);
      v.x = frame.position.x + frame.right.x * v.lateral;
      v.y = frame.position.y;
      v.z = frame.position.z + frame.right.z * v.lateral;
      v.heading = v.direction === 1 ? frame.heading : frame.heading + Math.PI;
      v.pitch = Math.asin(Math.max(-0.4, Math.min(0.4, frame.slope * v.direction)));
    }

    // Collision check against player truck (oriented distance along road & lateral)
    if (v.hitCooldown <= 0) {
      const ds = Math.abs(v.s - player.s);
      const dLat = Math.abs(v.lateral - player.lateralOffset);
      const reqS = (playerLength + v.lengthM) * 0.44;
      const reqLat = (playerWidth + v.widthM) * 0.46;
      if (ds < reqS && dLat < reqLat) {
        const relSpeed =
          v.direction === 1
            ? Math.abs(player.speedMs - v.speedMs)
            : Math.abs(player.speedMs + v.speedMs);
        const impact = Math.max(2.0, relSpeed);
        v.hitCooldown = 1.6;
        // Separate player & AI vehicle gently without teleporting
        player.speedMs *= 0.52;
        if (v.type === 'cow') {
          v.yieldingLeft = true;
          v.yieldTimer = 6.0;
          v.targetLateral = Math.max(shoulderLimit, v.lateral - 2.2);
          v.honkedAtTimer = 4.0;
        } else {
          const pushSign = v.lateral >= player.lateralOffset ? 1 : -1;
          v.targetLateral = Math.max(
            -(spline.totalHalfWidth - v.widthM * 0.55),
            Math.min(spline.totalHalfWidth - v.widthM * 0.55, v.lateral + pushSign * 0.9)
          );
          if (v.direction === 1 && player.s < v.s) {
            v.speedMs = Math.min(20, v.speedMs + 2.8);
          } else if (v.direction === 1) {
            v.speedMs = Math.max(0, v.speedMs * 0.6);
          }
        }
        if (!collisionEvent || impact > collisionEvent.impactSpeedMs) {
          collisionEvent = {
            vehicleId: v.id,
            impactSpeedMs: impact,
            type: v.type,
          };
        }
      }
    }
  }

  return collisionEvent;
}
