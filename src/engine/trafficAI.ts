import type { RoadSpline } from './spline';
import type { VehicleState } from './vehiclePhysics';

export type TrafficVehicleType = 'auto' | 'car' | 'bus' | 'truck';

export interface TrafficEntity {
  id: number;
  type: TrafficVehicleType;
  color: string;
  direction: 1 | -1; // +1 = forward (LEFT carriageway), -1 = oncoming (RIGHT carriageway)
  s: number;
  laneIdx: number;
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
  braking: boolean;
  yieldingLeft: boolean;
  yieldTimer: number;
  hitCooldown: number;
}

export interface SignalState {
  id: string;
  s: number;
  phase: 'green' | 'yellow' | 'red';
  timer: number;
}

const CAR_COLORS = ['#e2e8f0', '#b91c1c', '#1d4ed8', '#374151', '#f59e0b', '#0f766e', '#64748b'];
const BUS_COLORS = ['#dc2626', '#2563eb', '#f59e0b', '#15803d', '#7c2d12'];
const TRUCK_COLORS = ['#ea580c', '#0284c7', '#16a34a', '#a16207'];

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

    if (roll < 0.24 && spline.route.lanesPerSide >= 2) {
      type = 'auto';
      lengthM = 2.75;
      widthM = 1.35;
      heightM = 1.7;
      cruiseMs = 7.5 + rand() * 2.5;
      color = '#15803d'; // iconic green/yellow Indian auto-rickshaw
    } else if (roll < 0.62) {
      type = 'car';
      lengthM = 4.15;
      widthM = 1.78;
      heightM = 1.48;
      cruiseMs = 16 + rand() * 5.5;
    } else if (roll < 0.82) {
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
    // Slow autos/trucks hug outer left lane
    const outerIdx = lanes.length - 1;
    const laneIdx =
      type === 'auto' || type === 'truck'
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
      braking: false,
      yieldingLeft: false,
      yieldTimer: 0,
      hitCooldown: 0,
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
  dt: number
): TrafficCollisionEvent | null {
  const tollPositions = spline.route.landmarks
    .filter((lm) => lm.type === 'toll')
    .map((lm) => lm.ratio * spline.totalLength);

  let collisionEvent: TrafficCollisionEvent | null = null;

  for (let i = 0; i < traffic.length; i++) {
    const v = traffic[i];
    v.hitCooldown = Math.max(0, v.hitCooldown - dt);
    v.yieldTimer = Math.max(0, v.yieldTimer - dt);

    const lanes = v.direction === 1 ? spline.forwardLaneOffsets : spline.oncomingLaneOffsets;
    const outerLeftIdx = lanes.length - 1;

    // Horn-yield reaction: if player is behind same-direction vehicle blowing Indian air horn, yield left!
    if (hornActive && v.direction === 1 && spline.route.lanesPerSide >= 2) {
      const distAhead = v.s - player.s;
      if (distAhead > 6 && distAhead < 58 && Math.abs(v.lateral - player.lateralOffset) < 4.5) {
        if (v.laneIdx !== outerLeftIdx) {
          v.laneIdx = outerLeftIdx;
          v.targetLateral = lanes[outerLeftIdx];
        } else {
          // Already leftmost lane: nudge slightly onto shoulder to give way!
          v.targetLateral = lanes[outerLeftIdx] - 1.35;
        }
        v.yieldingLeft = true;
        v.yieldTimer = 5.5;
      }
    } else if (v.yieldTimer <= 0 && v.yieldingLeft) {
      v.yieldingLeft = false;
      v.targetLateral = lanes[v.laneIdx];
    }

    // Desired speed considering signals, tolls, and vehicles ahead
    let targetSpeed = v.cruiseSpeedMs;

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
    const rate = speedDiff >= 0 ? 2.4 : 5.8;
    v.braking = speedDiff < -1.5;
    v.speedMs += Math.max(-rate * dt, Math.min(rate * dt, speedDiff));
    v.speedMs = Math.max(0, v.speedMs);

    // Move along road spline
    v.s += v.direction * v.speedMs * dt;
    // Respawn smoothly at opposite end of highway corridor
    if (v.direction === 1 && v.s > spline.totalLength - 90) {
      v.s = 65;
      v.yieldingLeft = false;
      v.targetLateral = lanes[v.laneIdx];
    } else if (v.direction === -1 && v.s < 55) {
      v.s = spline.totalLength - 95;
      v.yieldingLeft = false;
      v.targetLateral = lanes[v.laneIdx];
    }

    // Smooth lane transition
    v.lateral += (v.targetLateral - v.lateral) * Math.min(1, 2.2 * dt);

    const frame = spline.getFrameAtS(v.s);
    v.x = frame.position.x + frame.right.x * v.lateral;
    v.y = frame.position.y;
    v.z = frame.position.z + frame.right.z * v.lateral;
    v.heading = v.direction === 1 ? frame.heading : frame.heading + Math.PI;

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
        // Separate player velocity smoothly without glitchy teleporting
        player.speedMs *= 0.52;
        if (v.direction === 1 && player.s < v.s) {
          v.speedMs = Math.min(20, v.speedMs + 2.5);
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
