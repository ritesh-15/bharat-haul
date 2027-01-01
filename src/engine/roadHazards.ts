import type { RoadSpline } from './spline';

export type RoadHazardType = 'pothole' | 'speed_breaker' | 'rumble_strip' | 'roadwork';

export interface RoadHazardCone {
  x: number;
  y: number;
  z: number;
  lateral: number;
}

export interface RoadHazard {
  id: string;
  type: RoadHazardType;
  s: number;
  lateral: number; // negative = left forward carriageway
  widthM: number;
  lengthM: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Defined only when a roadwork barricade narrows one lane on multi-lane routes. */
  blockedLaneIdx?: number;
  /** Leading taper cones (for roadwork) or shoulder cones (for undivided 2-lane routes). */
  cones?: RoadHazardCone[];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Deterministically generates authentic Indian highway road hazards for a route:
 * - Potholes (12–22/route; denser on manali_leh & nagpur_hyderabad)
 * - Speed breakers before tolls, signals, and low-speed zone entrances
 * - Yellow-white rumble strips before tolls, signals, dhabas, and fuel stops
 * - NHAI orange-white roadwork barricades & cones narrowing one lane on multi-lane highways
 *   (shoulder edge cones only on undivided 2-lane manali_leh!)
 */
export function createRoadHazards(spline: RoadSpline, seed: number): RoadHazard[] {
  const { route } = spline;
  const rand = seededRand((seed + 1) * 48271 + route.id.length * 131 + route.trafficCount * 17);
  const hazards: RoadHazard[] = [];

  const fwdCenterLat = -(route.medianHalfWidthM + (route.lanesPerSide * route.laneWidthM) * 0.5);
  const fwdWidthM = route.lanesPerSide * route.laneWidthM;

  const isInsideExclusion = (s: number, marginM = 36): boolean => {
    if (s < 95 || s > spline.totalLength - 115) return true;
    for (const lm of route.landmarks) {
      const lmS = lm.ratio * spline.totalLength;
      if (lm.type === 'tunnel' || lm.type === 'sea_bridge') {
        if (Math.abs(s - lmS) < (lm.lengthM ?? 150) * 0.5 + 24) return true;
      } else if (lm.type === 'fuel') {
        if (Math.abs(s - lmS) < (lm.lengthM ?? 60) * 0.5 + 18) return true;
      } else if (lm.type === 'toll' || lm.type === 'signal') {
        if (Math.abs(s - lmS) < marginM) return true;
      }
    }
    return false;
  };

  const hasCloseType = (type: RoadHazardType, s: number, minGapM: number): boolean => {
    for (const h of hazards) {
      if (h.type === type && Math.abs(h.s - s) < minGapM) return true;
    }
    return false;
  };

  // 1. Speed breakers & yellow-white rumble strips around landmarks
  for (const lm of route.landmarks) {
    const lmS = lm.ratio * spline.totalLength;

    if (lm.type === 'toll') {
      const sbS = lmS - 44;
      if (sbS > 90 && !hasCloseType('speed_breaker', sbS, 30)) {
        const f = spline.getFrameAtS(sbS);
        hazards.push({
          id: `sb_toll_${lm.id}`,
          type: 'speed_breaker',
          s: sbS,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.3,
          lengthM: 2.3,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
      const rsS = lmS - 84;
      if (rsS > 85 && !hasCloseType('rumble_strip', rsS, 28)) {
        const f = spline.getFrameAtS(rsS);
        hazards.push({
          id: `rs_toll_${lm.id}`,
          type: 'rumble_strip',
          s: rsS,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.2,
          lengthM: 6.0,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
    } else if (lm.type === 'signal') {
      const sbS = lmS - 28;
      if (sbS > 90 && !hasCloseType('speed_breaker', sbS, 30)) {
        const f = spline.getFrameAtS(sbS);
        hazards.push({
          id: `sb_sig_${lm.id}`,
          type: 'speed_breaker',
          s: sbS,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.3,
          lengthM: 2.2,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
      const rsS = lmS - 58;
      if (rsS > 85 && !hasCloseType('rumble_strip', rsS, 28)) {
        const f = spline.getFrameAtS(rsS);
        hazards.push({
          id: `rs_sig_${lm.id}`,
          type: 'rumble_strip',
          s: rsS,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.2,
          lengthM: 5.5,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
    } else if (lm.type === 'dhaba' || lm.type === 'fuel') {
      const rsS = lmS - 44;
      if (rsS > 85 && !hasCloseType('rumble_strip', rsS, 28)) {
        const f = spline.getFrameAtS(rsS);
        hazards.push({
          id: `rs_${lm.type}_${lm.id}`,
          type: 'rumble_strip',
          s: rsS,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.2,
          lengthM: 5.0,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
    }
  }

  // Speed breakers entering low-speed zones (<= 50 km/h)
  for (let i = 1; i < route.speedZones.length; i++) {
    const z = route.speedZones[i];
    if (z.limitKmh <= 50 && z.endRatio < 0.99) {
      const s = z.startRatio * spline.totalLength + 10;
      if (!isInsideExclusion(s, 30) && !hasCloseType('speed_breaker', s, 45)) {
        const f = spline.getFrameAtS(s);
        hazards.push({
          id: `sb_zone_${i}`,
          type: 'speed_breaker',
          s,
          lateral: fwdCenterLat,
          widthM: fwdWidthM - 0.3,
          lengthM: 2.2,
          x: f.position.x + f.right.x * fwdCenterLat,
          y: f.position.y,
          z: f.position.z + f.right.z * fwdCenterLat,
          heading: f.heading,
        });
      }
    }
  }

  // 2. NHAI orange-white roadwork barricades & cones
  const roadworkTargets = route.lanesPerSide >= 2 ? [0.33, 0.67] : [0.36, 0.69];
  for (let idx = 0; idx < roadworkTargets.length; idx++) {
    let rwS = roadworkTargets[idx] * spline.totalLength + (rand() - 0.5) * 90;
    rwS = Math.max(150, Math.min(spline.totalLength - 180, rwS));

    // Shift slightly if too close to any landmark
    let tries = 0;
    while (tries < 6) {
      const blocked = route.landmarks.some((lm) => {
        const lmS = lm.ratio * spline.totalLength;
        const pad = lm.type === 'tunnel' || lm.type === 'sea_bridge' ? (lm.lengthM ?? 150) * 0.5 + 85 : 95;
        return Math.abs(rwS - lmS) < pad;
      });
      if (!blocked && !hasCloseType('roadwork', rwS, 220)) break;
      rwS += 78;
      if (rwS > spline.totalLength - 180) rwS = 160 + idx * 110;
      tries++;
    }

    const f = spline.getFrameAtS(rwS);
    if (route.lanesPerSide >= 2) {
      // Narrow exact ONE forward lane (prefer outer lane on first site, alternating if 3 lanes)
      const lanes = spline.forwardLaneOffsets;
      const blockedLaneIdx = idx % 2 === 0 ? lanes.length - 1 : 0;
      const laneLat = lanes[blockedLaneIdx];
      const barW = Math.min(3.2, route.laneWidthM * 0.82);

      // Leading diagonal taper of 5 reflective cones guiding drivers out of blocked lane
      const taperDir = blockedLaneIdx === lanes.length - 1 ? 1 : -1; // toward open adjacent lane
      const cones: RoadHazardCone[] = [];
      for (let c = 0; c < 5; c++) {
        const cs = rwS - 32 + c * 7.2;
        const t = c / 4;
        const clat = laneLat + taperDir * (1 - t) * (route.laneWidthM * 0.42);
        const cf = spline.getFrameAtS(cs);
        cones.push({
          x: cf.position.x + cf.right.x * clat,
          y: cf.position.y,
          z: cf.position.z + cf.right.z * clat,
          lateral: clat,
        });
      }

      hazards.push({
        id: `rw_${route.id}_${idx}`,
        type: 'roadwork',
        s: rwS,
        lateral: laneLat,
        widthM: barW,
        lengthM: 0.9,
        x: f.position.x + f.right.x * laneLat,
        y: f.position.y,
        z: f.position.z + f.right.z * laneLat,
        heading: f.heading,
        blockedLaneIdx,
        cones,
      });
    } else {
      // Undivided 2-lane route (Manali-Leh): shoulder edge cones only — NEVER block the single lane!
      const shoulderLat = -(spline.carriageHalfWidth + 0.72);
      const cones: RoadHazardCone[] = [];
      for (let c = 0; c < 5; c++) {
        const cs = rwS - 20 + c * 9;
        const cf = spline.getFrameAtS(cs);
        cones.push({
          x: cf.position.x + cf.right.x * shoulderLat,
          y: cf.position.y,
          z: cf.position.z + cf.right.z * shoulderLat,
          lateral: shoulderLat,
        });
      }
      hazards.push({
        id: `rw_edge_${route.id}_${idx}`,
        type: 'roadwork',
        s: rwS,
        lateral: shoulderLat,
        widthM: 1.4,
        lengthM: 0.8,
        x: f.position.x + f.right.x * shoulderLat,
        y: f.position.y,
        z: f.position.z + f.right.z * shoulderLat,
        heading: f.heading,
        blockedLaneIdx: undefined,
        cones,
      });
    }
  }

  // 3. Potholes (12–22 per route; denser on manali_leh & nagpur_hyderabad)
  const targetPotholes =
    route.id === 'manali_leh'
      ? 22
      : route.id === 'nagpur_hyderabad'
      ? 19
      : route.id === 'delhi_jaipur'
      ? 15
      : route.id === 'konkan_coastal'
      ? 13
      : 12;

  let attempts = 0;
  let placed = 0;
  while (placed < targetPotholes && attempts < targetPotholes * 8) {
    attempts++;
    const s = 120 + rand() * Math.max(100, spline.totalLength - 260);
    if (isInsideExclusion(s, 32)) continue;
    if (hasCloseType('pothole', s, 44)) continue;
    if (hasCloseType('speed_breaker', s, 18)) continue;
    if (hasCloseType('rumble_strip', s, 10)) continue;

    // Avoid spawning directly behind/on top of a roadwork barricade
    const onBarricade = hazards.some((h) => h.type === 'roadwork' && Math.abs(h.s - s) < 28);
    if (onBarricade) continue;

    const lanes = spline.forwardLaneOffsets;
    const laneIdx = Math.floor(rand() * lanes.length);
    const jitterLat = (rand() - 0.5) * Math.min(1.4, route.laneWidthM * 0.42);
    const lat = lanes[laneIdx] + jitterLat;
    const sizeW = 1.35 + rand() * 1.1;
    const sizeL = 1.2 + rand() * 1.05;
    const f = spline.getFrameAtS(s);

    hazards.push({
      id: `ph_${route.id}_${placed}`,
      type: 'pothole',
      s,
      lateral: lat,
      widthM: sizeW,
      lengthM: sizeL,
      x: f.position.x + f.right.x * lat,
      y: f.position.y,
      z: f.position.z + f.right.z * lat,
      heading: f.heading + (rand() - 0.5) * 0.5,
    });
    placed++;
  }

  return hazards;
}
