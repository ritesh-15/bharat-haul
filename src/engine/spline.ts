import * as THREE from 'three';
import type { RouteSpec } from '../types/game';

export interface RoadFrame {
  s: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3; // forward toward Point B (unit)
  right: THREE.Vector3;   // horizontal right vector (unit, perpendicular to tangent & worldUp)
  up: THREE.Vector3;      // cross(right, tangent)
  heading: number;        // yaw matching truck convention: forward = (-sin(h), 0, -cos(h))
  slope: number;          // tangent.y
}

export interface NearestRoadResult {
  s: number;
  lateralOffset: number; // negative = LEFT side of centerline (Indian forward lane!), positive = RIGHT (oncoming)
  frame: RoadFrame;
  distSq: number;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

export class RoadSpline {
  public readonly route: RouteSpec;
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly totalLength: number;
  public readonly sampleCount: number;
  public readonly frames: RoadFrame[];
  public readonly stepS: number;
  public readonly carriageHalfWidth: number; // from center to edge of paved lanes (incl. median)
  public readonly totalHalfWidth: number;    // carriage + shoulder
  public readonly forwardLaneOffsets: number[];  // negative values (left side)
  public readonly oncomingLaneOffsets: number[]; // positive values (right side)
  public readonly miniMapPoints: Array<{ x: number; z: number }>;

  constructor(route: RouteSpec) {
    this.route = route;
    const pts = route.waypoints.map((w) => new THREE.Vector3(w.x, w.y, w.z));
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    this.totalLength = this.curve.getLength();

    // High-resolution arc-length table (every ~3.5m) for smooth physics & rendering
    this.sampleCount = Math.max(400, Math.ceil(this.totalLength / 3.5));
    this.stepS = this.totalLength / this.sampleCount;
    this.frames = new Array(this.sampleCount + 1);

    for (let i = 0; i <= this.sampleCount; i++) {
      const s = i * this.stepS;
      const u = Math.min(1, Math.max(0, s / this.totalLength));
      const pos = this.curve.getPointAt(u);
      const tan = this.curve.getTangentAt(u).normalize();
      // Right vector on XZ plane: tangent × (0,1,0)
      const right = new THREE.Vector3().crossVectors(tan, WORLD_UP);
      if (right.lengthSq() < 1e-6) {
        right.set(1, 0, 0);
      } else {
        right.normalize();
      }
      const up = new THREE.Vector3().crossVectors(right, tan).normalize();
      // Heading such that forward = (-sin(h), 0, -cos(h))
      const heading = Math.atan2(-tan.x, -tan.z);

      this.frames[i] = {
        s,
        position: pos,
        tangent: tan,
        right,
        up,
        heading,
        slope: tan.y,
      };
    }

    this.carriageHalfWidth = route.medianHalfWidthM + route.lanesPerSide * route.laneWidthM;
    this.totalHalfWidth = this.carriageHalfWidth + route.shoulderWidthM;

    this.forwardLaneOffsets = [];
    this.oncomingLaneOffsets = [];
    for (let lane = 0; lane < route.lanesPerSide; lane++) {
      const distFromCenter = route.medianHalfWidthM + (lane + 0.5) * route.laneWidthM;
      this.forwardLaneOffsets.push(-distFromCenter); // LEFT side (India LHT)
      this.oncomingLaneOffsets.push(+distFromCenter); // RIGHT side
    }

    // Subsampled polyline for fast GPS mini-map canvas rendering
    const mapSteps = 120;
    this.miniMapPoints = [];
    for (let i = 0; i <= mapSteps; i++) {
      const f = this.getFrameAtS((i / mapSteps) * this.totalLength);
      this.miniMapPoints.push({ x: f.position.x, z: f.position.z });
    }
  }

  public getFrameAtS(sInput: number): RoadFrame {
    const s = Math.max(0, Math.min(this.totalLength, sInput));
    const idxFloat = s / this.stepS;
    const i0 = Math.min(this.sampleCount - 1, Math.floor(idxFloat));
    const i1 = i0 + 1;
    const t = idxFloat - i0;
    const f0 = this.frames[i0];
    const f1 = this.frames[i1];

    const position = new THREE.Vector3().lerpVectors(f0.position, f1.position, t);
    const tangent = new THREE.Vector3().lerpVectors(f0.tangent, f1.tangent, t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    const heading = Math.atan2(-tangent.x, -tangent.z);

    return { s, position, tangent, right, up, heading, slope: tangent.y };
  }

  /** Fast local search around hintS with automatic global fallback if far off. */
  public findNearest(x: number, z: number, hintS?: number): NearestRoadResult {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintS !== undefined && hintS >= 0 && hintS <= this.totalLength) {
      const centerIdx = Math.round(hintS / this.stepS);
      const windowRadius = 48; // ~168m window
      const start = Math.max(0, centerIdx - windowRadius);
      const end = Math.min(this.sampleCount, centerIdx + windowRadius);
      for (let i = start; i <= end; i++) {
        const p = this.frames[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    // Fallback global scan if no hint or surprisingly far
    if (bestDistSq > 1600) {
      for (let i = 0; i <= this.sampleCount; i += 2) {
        const p = this.frames[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
      // Refine neighbor
      const lo = Math.max(0, bestIdx - 2);
      const hi = Math.min(this.sampleCount, bestIdx + 2);
      for (let i = lo; i <= hi; i++) {
        const p = this.frames[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
    }

    const base = this.frames[bestIdx];
    const relX = x - base.position.x;
    const relZ = z - base.position.z;
    // Project onto forward tangent to interpolate exact s
    const projForward = relX * base.tangent.x + relZ * base.tangent.z;
    const refinedS = Math.max(0, Math.min(this.totalLength, base.s + projForward));
    const frame = this.getFrameAtS(refinedS);

    const dx = x - frame.position.x;
    const dz = z - frame.position.z;
    const lateralOffset = dx * frame.right.x + dz * frame.right.z;

    return {
      s: refinedS,
      lateralOffset,
      frame,
      distSq: dx * dx + dz * dz,
    };
  }

  public getSpeedLimitAtS(s: number): { limitKmh: number; label: string } {
    const ratio = Math.max(0, Math.min(1, s / this.totalLength));
    for (const zone of this.route.speedZones) {
      if (ratio >= zone.startRatio && ratio <= zone.endRatio) {
        return { limitKmh: zone.limitKmh, label: zone.label };
      }
    }
    return { limitKmh: 60, label: this.route.highwayCode };
  }

  public worldPointAt(s: number, lateralOffset: number, yOffset = 0): THREE.Vector3 {
    const f = this.getFrameAtS(s);
    return new THREE.Vector3(
      f.position.x + f.right.x * lateralOffset,
      f.position.y + yOffset,
      f.position.z + f.right.z * lateralOffset
    );
  }

  /** Point B parking bay center (left carriageway near end). */
  public getParkingBayCenter(): { s: number; lateral: number; frame: RoadFrame } {
    const s = this.totalLength - 46;
    const lateral = this.route.lanesPerSide === 1 ? -2.4 : this.forwardLaneOffsets[this.forwardLaneOffsets.length - 1];
    return { s, lateral, frame: this.getFrameAtS(s) };
  }

  /** Spawn frame at Point A loading yard. */
  public getSpawnPose(): { x: number; y: number; z: number; heading: number; s: number; lateral: number } {
    const s = 26;
    const lateral = this.forwardLaneOffsets[this.forwardLaneOffsets.length - 1];
    const f = this.getFrameAtS(s);
    return {
      x: f.position.x + f.right.x * lateral,
      y: f.position.y,
      z: f.position.z + f.right.z * lateral,
      heading: f.heading,
      s,
      lateral,
    };
  }
}

const splineCache = new Map<string, RoadSpline>();
import { ROUTE_SPECS } from '../data/routes';

export function getRoadSpline(routeId: keyof typeof ROUTE_SPECS): RoadSpline {
  const existing = splineCache.get(routeId);
  if (existing) return existing;
  const spline = new RoadSpline(ROUTE_SPECS[routeId]);
  splineCache.set(routeId, spline);
  return spline;
}
