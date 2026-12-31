import type { TransmissionMode, TruckSpec, WeatherType } from '../types/game';
import type { RoadSpline } from './spline';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number;    // 0..1
  steer: number;    // -1 (right) .. +1 (left)
  handbrake: boolean;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  heading: number;        // yaw rad, forward = (-sin(h), 0, -cos(h))
  pitch: number;          // road slope pitch rad
  speedMs: number;        // signed longitudinal velocity (+ forward, - reverse)
  steerAngle: number;     // current front wheel angle rad (+ left, - right)
  steerVisual: number;    // normalized -1..1 for cabin steering wheel
  wheelSpinRad: number;
  gear: number;           // -1=R, 0=N, 1..6
  rpm: number;            // 650..3200
  shiftCooldown: number;
  cabRoll: number;        // suspension lateral roll rad
  cabRollVel: number;
  cabPitch: number;       // suspension accel/brake pitch rad
  cabPitchVel: number;
  trailerHeading: number; // for articulated Bharat Prima tractor-trailer
  garlandSway: number;    // interior marigold garland / mascot pendulum
  garlandSwayVel: number;
  fuelLiters: number;
  s: number;
  lateralOffset: number;
  slope: number;
  distSqFromCenter: number;
  lastThrottle: number;
  brakingHard: boolean;
  hitGuardrailThisStep: number; // impact speed if hit, else 0
}

const GEAR_RATIOS: Record<number, number> = {
  [-1]: -4.8,
  [0]: 0,
  [1]: 5.2,
  [2]: 3.35,
  [3]: 2.25,
  [4]: 1.56,
  [5]: 1.15,
  [6]: 0.88,
};

const GEAR_MAX_SPEED_FRACTION: Record<number, number> = {
  1: 0.24,
  2: 0.4,
  3: 0.56,
  4: 0.74,
  5: 0.89,
  6: 1.0,
};

export function createInitialVehicleState(spline: RoadSpline, truck: TruckSpec): VehicleState {
  const spawn = spline.getSpawnPose();
  return {
    x: spawn.x,
    y: spawn.y,
    z: spawn.z,
    heading: spawn.heading,
    pitch: 0,
    speedMs: 0,
    steerAngle: 0,
    steerVisual: 0,
    wheelSpinRad: 0,
    gear: 1,
    rpm: 750,
    shiftCooldown: 0,
    cabRoll: 0,
    cabRollVel: 0,
    cabPitch: 0,
    cabPitchVel: 0,
    trailerHeading: spawn.heading,
    garlandSway: 0,
    garlandSwayVel: 0,
    fuelLiters: truck.fuelTankLiters,
    s: spawn.s,
    lateralOffset: spawn.lateral,
    slope: 0,
    distSqFromCenter: spawn.lateral * spawn.lateral,
    lastThrottle: 0,
    brakingHard: false,
    hitGuardrailThisStep: 0,
  };
}

export function stepVehiclePhysics(
  state: VehicleState,
  input: VehicleInput,
  truck: TruckSpec,
  cargoTons: number,
  spline: RoadSpline,
  transmission: TransmissionMode,
  weather: WeatherType,
  dt: number
): void {
  state.hitGuardrailThisStep = 0;
  state.lastThrottle = input.throttle;
  state.shiftCooldown = Math.max(0, state.shiftCooldown - dt);

  const grip = weather === 'rain' ? 0.74 : weather === 'fog' ? 0.88 : 1.0;
  const maxSpeedMs = truck.maxSpeedKmh / 3.6;
  const totalMassKg = truck.baseMassKg + cargoTons * 1000;
  const massFactor = truck.baseMassKg / Math.max(1000, totalMassKg); // 0.35..0.85

  // Automatic transmission shifting (or intuitive auto-reverse when braking to halt)
  const absSpeed = Math.abs(state.speedMs);
  if (transmission === 'auto') {
    if (input.brake > 0.25 && state.speedMs < 0.6 && input.throttle < 0.05) {
      state.gear = -1;
    } else if (input.throttle > 0.15 && state.gear === -1 && state.speedMs > -0.8) {
      state.gear = 1;
    } else if (state.gear === 0 && input.throttle > 0.1) {
      state.gear = 1;
    } else if (state.gear >= 1 && state.shiftCooldown <= 0) {
      const speedFrac = state.speedMs / maxSpeedMs;
      const upThreshold = GEAR_MAX_SPEED_FRACTION[state.gear] ?? 1.0;
      if (state.gear < 6 && speedFrac > upThreshold * 0.9 && input.throttle > 0.05) {
        state.gear += 1;
        state.shiftCooldown = 0.45;
      } else if (state.gear > 1) {
        const downThreshold = GEAR_MAX_SPEED_FRACTION[state.gear - 1] ?? 0;
        if (speedFrac < downThreshold * 0.72) {
          state.gear -= 1;
          state.shiftCooldown = 0.45;
        }
      }
    }
  }

  // Fuel check — limp mode below 0.05L so player can still crawl to a pump or restart
  const hasFuel = state.fuelLiters > 0.05;
  const fuelLimiting = !hasFuel ? 0.24 : 1.0;

  // Longitudinal forces (acceleration units m/s²)
  let accel = 0;
  const gearRatio = Math.abs(GEAR_RATIOS[state.gear] ?? 0);

  if (state.gear > 0) {
    const gearMaxMs = maxSpeedMs * (GEAR_MAX_SPEED_FRACTION[state.gear] ?? 1.0) * fuelLimiting;
    const speedRatio = Math.max(0, state.speedMs / Math.max(1, gearMaxMs));
    // Diesel torque curve: strong low-end pull, gentle taper toward gear redline
    const torqueCurve = Math.max(0.18, 1.05 - Math.pow(Math.min(1.15, speedRatio), 2.1));
    const driveAccel =
      truck.engineTorqueNm * (0.45 + gearRatio * 0.16) * (0.48 + massFactor * 0.58) * torqueCurve * grip;
    accel += input.throttle * driveAccel;

    if (state.speedMs > gearMaxMs) {
      // Soft governor drag past gear top speed
      accel -= (state.speedMs - gearMaxMs) * 2.4;
    }

    // Service braking
    if (input.brake > 0) {
      const brakeDecel = truck.brakeForceN * (0.58 + massFactor * 0.42) * grip;
      if (state.speedMs > 0.1) {
        accel -= input.brake * brakeDecel;
      } else {
        state.speedMs = 0;
      }
    }
  } else if (state.gear === -1) {
    // Reverse gear (in Auto mode, brake pedal acts as reverse throttle!)
    const revInput = transmission === 'auto' ? Math.max(input.brake, input.throttle * 0.35) : input.throttle;
    const stopInput = transmission === 'auto' ? input.throttle : input.brake;
    const maxRevMs = 15 / 3.6;
    if (revInput > 0 && state.speedMs > -maxRevMs) {
      accel -= revInput * 3.4 * (0.5 + massFactor * 0.5) * grip;
    }
    if (stopInput > 0 && state.speedMs < 0) {
      accel += stopInput * truck.brakeForceN * grip;
    }
  } else {
    // Neutral: brakes still work
    if (input.brake > 0 && Math.abs(state.speedMs) > 0.05) {
      accel -= Math.sign(state.speedMs) * input.brake * truck.brakeForceN * grip;
    }
  }

  // Air handbrake
  if (input.handbrake) {
    if (Math.abs(state.speedMs) > 0.15) {
      accel -= Math.sign(state.speedMs) * truck.brakeForceN * 1.15 * grip;
    } else {
      state.speedMs = 0;
      accel = 0;
    }
  }

  // Gravity on hills (authentic uphill lag & downhill acceleration!)
  const fVecX = -Math.sin(state.heading);
  const fVecZ = -Math.cos(state.heading);
  const nearestPre = spline.findNearest(state.x, state.z, state.s);
  const dotForward = fVecX * nearestPre.frame.tangent.x + fVecZ * nearestPre.frame.tangent.z;
  const effectiveSlope = nearestPre.frame.slope * dotForward;
  const gravityAccel = -9.81 * effectiveSlope * 1.25;
  accel += gravityAccel;

  // Rolling resistance + aerodynamic drag
  const rollingDrag = 0.28 + 0.012 * (1 - massFactor);
  const aeroDrag = 0.0022 * absSpeed * absSpeed;
  if (absSpeed > 0.02) {
    accel -= Math.sign(state.speedMs) * (rollingDrag + aeroDrag);
  }

  // Engine braking when coasting off throttle
  if (input.throttle < 0.05 && state.gear > 0 && state.speedMs > 1) {
    accel -= 0.45 + gearRatio * 0.12;
  }

  // Integrate speed smoothly
  state.speedMs += accel * dt;
  // Clamp reverse and overspeed
  state.speedMs = Math.max(-6.5, Math.min(maxSpeedMs * 1.15, state.speedMs));
  // Tiny deadband when parked on mild slope with brake/handbrake
  if (Math.abs(state.speedMs) < 0.08 && input.throttle < 0.05 && (input.handbrake || input.brake > 0.2 || Math.abs(effectiveSlope) < 0.025)) {
    state.speedMs = 0;
  }

  state.brakingHard = input.brake > 0.55 && state.speedMs > 6.5 || (input.handbrake && state.speedMs > 6.5);

  // Speed-sensitive Ackermann steering damping & self-centering
  const speedNorm = Math.min(1, absSpeed / 26);
  const maxAllowedSteer = truck.maxSteerRad * (1 - speedNorm * 0.62); // sharper low-speed, steady highway
  const targetSteer = input.steer * maxAllowedSteer;
  const steerResp = Math.abs(input.steer) > 0.01 ? 3.2 : 4.8; // brisk self-centering
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, steerResp * dt);
  state.steerVisual = truck.maxSteerRad > 0 ? state.steerAngle / truck.maxSteerRad : 0;

  // Ackermann bicycle yaw rate: omega = (v / L) * tan(delta)
  // Slight grip attenuation in rain/high speed for realistic heavy feel
  const gripTurn = weather === 'rain' ? 0.9 : 1.0;
  const yawRate = (state.speedMs / truck.wheelbaseM) * Math.tan(state.steerAngle) * gripTurn;
  state.heading += yawRate * dt;

  // Advance position
  const dx = -Math.sin(state.heading) * state.speedMs * dt;
  const dz = -Math.cos(state.heading) * state.speedMs * dt;
  state.x += dx;
  state.z += dz;

  // Query updated spline frame
  const nearest = spline.findNearest(state.x, state.z, state.s);
  state.s = nearest.s;
  state.lateralOffset = nearest.lateralOffset;
  state.slope = nearest.frame.slope;
  state.distSqFromCenter = nearest.distSq;

  // Guardrail / cliff containment boundary (keep player safely on highway corridor)
  // Allow slightly wider pullback near Fuel Stop bay on the left shoulder!
  let extraLeftAllowance = 0;
  for (const lm of spline.route.landmarks) {
    if (lm.type === 'fuel' || lm.type === 'dhaba') {
      const lmS = lm.ratio * spline.totalLength;
      if (Math.abs(state.s - lmS) < (lm.lengthM ?? 60) * 0.72) {
        extraLeftAllowance = 7.5;
      }
    }
  }

  const truckHalfW = truck.widthM * 0.5;
  const minLat = -(spline.totalHalfWidth + extraLeftAllowance - truckHalfW + 0.4);
  const maxLat = spline.totalHalfWidth - truckHalfW + 0.4;

  if (state.lateralOffset < minLat || state.lateralOffset > maxLat) {
    const clampedLat = Math.max(minLat, Math.min(maxLat, state.lateralOffset));
    const pushDiff = clampedLat - state.lateralOffset;
    state.x += nearest.frame.right.x * pushDiff;
    state.z += nearest.frame.right.z * pushDiff;

    const impactSpeed = Math.abs(state.speedMs);
    if (impactSpeed > 2.2) {
      state.hitGuardrailThisStep = impactSpeed;
    }
    // Gently steer heading back toward road tangent & damp speed slightly
    const headingDiff = normalizeAngle(nearest.frame.heading - state.heading);
    state.heading += headingDiff * 0.14;
    state.speedMs *= 0.84;
    state.lateralOffset = clampedLat;
  }

  // Clamp start/end longitudinal bounds so truck doesn't drive off world edge
  if (state.s < 8) {
    const f = spline.getFrameAtS(8);
    state.x = f.position.x + f.right.x * state.lateralOffset;
    state.z = f.position.z + f.right.z * state.lateralOffset;
    state.s = 8;
    if (state.speedMs < 0) state.speedMs = 0;
  } else if (state.s > spline.totalLength - 10) {
    const f = spline.getFrameAtS(spline.totalLength - 10);
    state.x = f.position.x + f.right.x * state.lateralOffset;
    state.z = f.position.z + f.right.z * state.lateralOffset;
    state.s = spline.totalLength - 10;
    if (state.speedMs > 0) state.speedMs = 0;
  }

  // Road height & smooth slope pitch
  const targetY = nearest.frame.position.y;
  state.y += (targetY - state.y) * Math.min(1, 16 * dt);
  const newForwardDot = -Math.sin(state.heading) * nearest.frame.tangent.x + -Math.cos(state.heading) * nearest.frame.tangent.z;
  const targetPitch = Math.asin(Math.max(-0.45, Math.min(0.45, nearest.frame.slope * newForwardDot)));
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 8 * dt);

  // Wheel rotation
  const wheelRadius = truck.id === 'chota_haathi' ? 0.36 : 0.52;
  state.wheelSpinRad += (state.speedMs / wheelRadius) * dt;

  // Articulated trailer yaw kinematics (Bharat Prima 5530)
  if (truck.hasTrailer) {
    const diff = normalizeAngle(state.heading - state.trailerHeading);
    const hitchLen = truck.trailerLengthM ?? 7.8;
    // Trailer tracks tractor rear hitch smoothly without jackknife explosions
    const trailerRate = (state.speedMs / hitchLen) * Math.sin(diff);
    state.trailerHeading += trailerRate * dt;
    const clampedDiff = Math.max(-0.92, Math.min(0.92, normalizeAngle(state.heading - state.trailerHeading)));
    state.trailerHeading = state.heading - clampedDiff;
  } else {
    state.trailerHeading = state.heading;
  }

  // Engine RPM synthesis (realistic tachometer movement)
  let targetRpm = 720;
  if (state.gear === 0) {
    targetRpm = 720 + input.throttle * 1800;
  } else {
    const gMax = state.gear === -1 ? 6.5 : maxSpeedMs * (GEAR_MAX_SPEED_FRACTION[state.gear] ?? 1.0);
    const frac = Math.min(1.12, Math.abs(state.speedMs) / Math.max(1.5, gMax));
    targetRpm = 740 + frac * 2150 + input.throttle * 180;
  }
  state.rpm += (targetRpm - state.rpm) * Math.min(1, 7.5 * dt);

  // Cab body roll & pitch damped springs (authentic heavy commercial feel!)
  const lateralAccel = state.speedMs * yawRate;
  const rollTarget = Math.max(-0.085, Math.min(0.085, lateralAccel * 0.016));
  const rollSpring = 18 * (rollTarget - state.cabRoll) - 4.4 * state.cabRollVel;
  state.cabRollVel += rollSpring * dt;
  state.cabRoll += state.cabRollVel * dt;

  const pitchTarget = Math.max(-0.048, Math.min(0.048, accel * 0.0085));
  const pitchSpring = 16 * (pitchTarget - state.cabPitch) - 4.6 * state.cabPitchVel;
  state.cabPitchVel += pitchSpring * dt;
  state.cabPitch += state.cabPitchVel * dt;

  // Interior marigold garland / mascot pendulum sway
  const swayTarget = -lateralAccel * 0.055;
  const swaySpring = 22 * (swayTarget - state.garlandSway) - 3.2 * state.garlandSwayVel;
  state.garlandSwayVel += swaySpring * dt;
  state.garlandSway += state.garlandSwayVel * dt;

  // Fuel consumption
  if (state.fuelLiters > 0 && (absSpeed > 0.2 || input.throttle > 0.05)) {
    const kmMoved = (absSpeed * dt) / 1000;
    const idleBurn = (0.0018 * dt) * (1 + input.throttle * 1.6);
    const loadMult = 1 + (1 - massFactor) * 0.65;
    const hillMult = effectiveSlope > 0.01 ? 1 + effectiveSlope * 5.0 : 0.85;
    state.fuelLiters = Math.max(0, state.fuelLiters - (kmMoved * truck.fuelBurnPerKm * loadMult * hillMult + idleBurn));
  }
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
