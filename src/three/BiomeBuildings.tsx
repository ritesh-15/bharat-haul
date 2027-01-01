import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getApartmentFacadeTexture,
  getBillboardTexture,
  getBrickHouseTexture,
  getBroBoardTexture,
  getHaveliFacadeTexture,
  getLadakhiHouseTexture,
  getLateriteHouseTexture,
  getPrayerFlagTexture,
  getRockfallSignTexture,
  getShopShutterTexture,
  getTempleShikharaTexture,
  getWaterfallTexture,
  getWhitewashHouseTexture,
} from '../textures/canvasTextures';
import type { RoadSpline } from '../engine/spline';
import { normalizeAngle } from '../engine/vehiclePhysics';
import type { RouteSpec } from '../types/game';

/**
 * Shared terrain skirt elevation helper so trees, houses, water tanks, and retaining walls
 * sit flush on the corridor slope without floating or sinking.
 */
export function getSkirtY(route: RouteSpec, side: -1 | 1, distFromEdge: number): number {
  if (route.coastalMode && side === -1) {
    const tSea = Math.min(1, Math.max(0, distFromEdge / 34));
    return -0.08 + tSea * (-11.8 - -0.08);
  }
  const t = Math.min(1, Math.max(0, distFromEdge / 108));
  if (side === -1) {
    const farY = route.cliffMode ? -24 : -0.6;
    return -0.08 + t * (farY - -0.08);
  }
  const cliffH = route.cliffMode ? (route.snowCaps ? 34 : 18) : 3.2;
  return -0.08 + t * (cliffH - -0.08);
}

interface Placement {
  x: number;
  y: number;
  z: number;
  rot: number;
  sx: number;
  sy: number;
  sz: number;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface BiomeBuildingsProps {
  spline: RoadSpline;
  nightMode: boolean;
}

const BRO_QUOTES = [
  'PEEPING INTO VALLEY? BE GENTLE',
  'DRIVE LIKE HELL & YOU WILL BE THERE',
  'SPEED THRILLS BUT KILLS',
  'AFTER WHISKY DRIVING RISKY',
  'BETTER MISTER LATE THAN LATE MISTER',
];

/**
 * Renders biome-matched Indian roadside architecture & iconic landmarks using InstancedMesh
 * batches plus animated Sahyadri waterfalls, NCR billboards/footbridges, and Ladakhi prayer flags.
 */
export const BiomeBuildings: React.FC<BiomeBuildingsProps> = ({ spline, nightMode }) => {
  const { route } = spline;
  const half = spline.totalHalfWidth;
  const id = route.id;

  const brickTex = useMemo(() => getBrickHouseTexture(), []);
  const whiteTex = useMemo(() => getWhitewashHouseTexture(), []);
  const lateriteTex = useMemo(() => getLateriteHouseTexture(), []);
  const haveliTex = useMemo(() => getHaveliFacadeTexture(), []);
  const aptTex = useMemo(() => getApartmentFacadeTexture(), []);
  const ladakhiTex = useMemo(() => getLadakhiHouseTexture(), []);
  const templeTex = useMemo(() => getTempleShikharaTexture(), []);
  const shopTex = useMemo(() => getShopShutterTexture(), []);
  const waterfallTex = useMemo(() => getWaterfallTexture(), []);
  const prayerTex = useMemo(() => getPrayerFlagTexture(), []);
  const rockfallTex = useMemo(() => getRockfallSignTexture(), []);

  // Scroll monsoon waterfalls continuously via shared cached texture offset (zero setState!)
  const flagMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const clockRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    clockRef.current += dt;
    if (id === 'mumbai_pune') {
      waterfallTex.offset.y = (waterfallTex.offset.y + dt * 0.85) % 1;
    }
    if (id === 'manali_leh') {
      const t = clockRef.current;
      for (let i = 0; i < flagMeshesRef.current.length; i++) {
        const m = flagMeshesRef.current[i];
        if (m) m.rotation.x = Math.sin(t * 2.8 + i) * 0.14;
      }
    }
  });

  // Compute deterministic placements clear of road & landmarks
  const data = useMemo(() => {
    const rand = seededRand(id.length * 6133 + 911);
    const blocked = (s: number) => {
      const ratio = s / spline.totalLength;
      if (ratio < 0.05 || ratio > 0.94) return true;
      return route.landmarks.some((lm) => Math.abs(ratio - lm.ratio) < 0.045);
    };

    const primaryHouses: Placement[] = [];
    const primaryRoofs: Placement[] = [];
    const secondaryHouses: Placement[] = [];
    const shops: Placement[] = [];
    const waterTanks: Placement[] = [];
    const temples: Placement[] = [];
    const haystacks: Placement[] = [];
    const extraProps: Placement[] = []; // chortens / snowdrifts / retaining walls / shelter blocks

    const addBuilding = (
      arr: Placement[],
      roofArr: Placement[] | null,
      s: number,
      side: -1 | 1,
      distFromEdge: number,
      w: number,
      h: number,
      d: number
    ) => {
      const f = spline.getFrameAtS(s);
      const baseY = getSkirtY(route, side, distFromEdge);
      const x = f.position.x + f.right.x * side * (half + distFromEdge);
      const z = f.position.z + f.right.z * side * (half + distFromEdge);
      arr.push({
        x,
        y: f.position.y + baseY + h * 0.5 - 1.2, // plinth sinks 1.2m below terrain slope so zero floating!
        z,
        rot: f.heading + (side === 1 ? -Math.PI / 2 : Math.PI / 2),
        sx: w,
        sy: h + 2.4,
        sz: d,
      });
      if (roofArr) {
        roofArr.push({
          x,
          y: f.position.y + baseY + h + 1.0,
          z,
          rot: f.heading + Math.PI / 4,
          sx: Math.max(w, d) * 0.78,
          sy: 2.2,
          sz: Math.max(w, d) * 0.78,
        });
      }
    };

    if (id === 'nagpur_hyderabad') {
      for (let s = 175; s < spline.totalLength - 180; s += 115) {
        if (blocked(s)) continue;
        const side: -1 | 1 = rand() > 0.45 ? 1 : -1;
        const dist = 14 + rand() * 24;
        if (rand() < 0.58) {
          addBuilding(primaryHouses, primaryRoofs, s, side, dist, 7 + rand() * 3, 4.2 + rand() * 1.4, 6.5 + rand() * 3);
        } else {
          addBuilding(secondaryHouses, primaryRoofs, s, side, dist, 6.5 + rand() * 3.5, 5.2 + rand() * 2, 6 + rand() * 2.5);
        }
        if (rand() < 0.45) {
          addBuilding(shops, null, s + 16, side, 9.5 + rand() * 4, 5.2, 3.3, 4.2);
        }
        if (rand() < 0.4) {
          const hs = s - 18;
          const distH = 12 + rand() * 14;
          const hf = spline.getFrameAtS(hs);
          const hy = getSkirtY(route, -side as -1 | 1, distH);
          haystacks.push({
            x: hf.position.x + hf.right.x * -side * (half + distH),
            y: hf.position.y + hy + 1.1,
            z: hf.position.z + hf.right.z * -side * (half + distH),
            rot: rand() * Math.PI,
            sx: 2.8,
            sy: 2.4,
            sz: 2.8,
          });
        }
      }
      // 3 elevated concrete village water tanks
      [0.2, 0.52, 0.77].forEach((r, idx) => {
        const s = r * spline.totalLength;
        const side: -1 | 1 = idx % 2 === 0 ? 1 : -1;
        const f = spline.getFrameAtS(s);
        const y = getSkirtY(route, side, 22);
        waterTanks.push({
          x: f.position.x + f.right.x * side * (half + 22),
          y: f.position.y + y,
          z: f.position.z + f.right.z * side * (half + 22),
          rot: f.heading,
          sx: 1,
          sy: 1,
          sz: 1,
        });
      });
      // 2 painted temple shikharas
      [0.34, 0.66].forEach((r, idx) => {
        const s = r * spline.totalLength;
        const side: -1 | 1 = idx === 0 ? 1 : -1;
        const f = spline.getFrameAtS(s);
        const y = getSkirtY(route, side, 26);
        temples.push({
          x: f.position.x + f.right.x * side * (half + 26),
          y: f.position.y + y,
          z: f.position.z + f.right.z * side * (half + 26),
          rot: f.heading,
          sx: 1,
          sy: 1,
          sz: 1,
        });
      });
    } else if (id === 'mumbai_pune') {
      // Konkani laterite cottages perched on slopes + basalt retaining walls
      for (let s = 180; s < spline.totalLength - 180; s += 130) {
        if (blocked(s)) continue;
        const side: -1 | 1 = rand() < 0.72 ? 1 : -1;
        const dist = 16 + rand() * 20;
        addBuilding(primaryHouses, primaryRoofs, s, side, dist, 6.8 + rand() * 2.5, 4.4 + rand() * 1.6, 6.2 + rand() * 2.2);
        if (side === 1) {
          addBuilding(extraProps, null, s, 1, 7.5, 2.2, 3.8, 22); // basalt retaining wall strip
        }
      }
    } else if (id === 'delhi_jaipur') {
      // Jaipur pink sandstone havelis + setback NCR glass apartment blocks + bus shelters
      for (let s = 165; s < spline.totalLength - 180; s += 105) {
        if (blocked(s)) continue;
        const side: -1 | 1 = rand() > 0.5 ? 1 : -1;
        if (s < spline.totalLength * 0.48) {
          // NCR zone: tall setback apartment towers & roadside bus shelters
          addBuilding(secondaryHouses, null, s, side, 26 + rand() * 24, 14 + rand() * 6, 18 + rand() * 16, 11 + rand() * 4);
          if (rand() < 0.45) {
            addBuilding(extraProps, null, s + 22, -1, 6.5, 3.2, 3.0, 7.5);
          }
        } else {
          // Rajasthan approach: pink sandstone havelis with chhatri domes
          addBuilding(primaryHouses, null, s, side, 16 + rand() * 20, 10 + rand() * 4, 7.2 + rand() * 3, 8.5 + rand() * 3);
        }
      }
    } else if (id === 'manali_leh') {
      // Flat-roofed Ladakhi stone/mud-brick houses + chortens + snowdrifts
      for (let s = 210; s < spline.totalLength - 220; s += 145) {
        if (blocked(s)) continue;
        const side: -1 | 1 = rand() < 0.78 ? 1 : -1;
        const dist = 14 + rand() * 22;
        addBuilding(primaryHouses, null, s, side, dist, 6.8 + rand() * 3, 4.8 + rand() * 1.5, 6.2 + rand() * 2);
        if (rand() < 0.65) {
          const cf = spline.getFrameAtS(s + 18);
          const cy = getSkirtY(route, 1, 9.5);
          extraProps.push({
            x: cf.position.x + cf.right.x * (half + 9.5),
            y: cf.position.y + cy + 1.4,
            z: cf.position.z + cf.right.z * (half + 9.5),
            rot: cf.heading,
            sx: 2.2,
            sy: 3.4,
            sz: 2.2,
          });
        }
      }
      // Low shoulder snowdrifts along Himalayan road edges
      for (let s = 140; s < spline.totalLength - 140; s += 95) {
        if (blocked(s)) continue;
        const f = spline.getFrameAtS(s);
        const side: -1 | 1 = rand() > 0.3 ? 1 : -1;
        const d = 4.2 + rand() * 4;
        const sy = getSkirtY(route, side, d);
        haystacks.push({
          x: f.position.x + f.right.x * side * (half + d),
          y: f.position.y + sy + 0.35,
          z: f.position.z + f.right.z * side * (half + d),
          rot: rand() * Math.PI,
          sx: 4.5 + rand() * 3,
          sy: 0.9 + rand() * 0.6,
          sz: 2.8 + rand() * 1.8,
        });
      }
      // Konkani coastal sloped-roof cottages perched on eastern inland terrace (clear of sea & bridge!)
    } else if (id === 'konkan_coastal') {
      for (let s = 170; s < spline.totalLength - 180; s += 135) {
        if (blocked(s)) continue;
        const nearBridge = route.landmarks.some((lm) => {
          if (lm.type !== 'sea_bridge') return false;
          return Math.abs(s - lm.ratio * spline.totalLength) < (lm.lengthM ?? 480) * 0.5 + 38;
        });
        if (nearBridge) continue;
        const dist = 16 + rand() * 24;
        if (rand() < 0.58) {
          addBuilding(primaryHouses, primaryRoofs, s, 1, dist, 6.8 + rand() * 2.6, 4.2 + rand() * 1.4, 6.2 + rand() * 2.2);
        } else {
          addBuilding(secondaryHouses, primaryRoofs, s, 1, dist, 6.4 + rand() * 2.4, 4.5 + rand() * 1.4, 5.8 + rand() * 2.0);
        }
      }
    }

    return { primaryHouses, primaryRoofs, secondaryHouses, shops, waterTanks, temples, haystacks, extraProps };
  }, [id, route, spline, half]);

  // Precomputed InstancedMesh refs
  const primaryRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const secondaryRef = useRef<THREE.InstancedMesh>(null);
  const shopRef = useRef<THREE.InstancedMesh>(null);
  const haystackRef = useRef<THREE.InstancedMesh>(null);
  const extraRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const fill = (mesh: THREE.InstancedMesh | null, list: Placement[]) => {
      if (!mesh) return;
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.sx, p.sy, p.sz);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(primaryRef.current, data.primaryHouses);
    fill(roofRef.current, data.primaryRoofs);
    fill(secondaryRef.current, data.secondaryHouses);
    fill(shopRef.current, data.shops);
    fill(haystackRef.current, data.haystacks);
    fill(extraRef.current, data.extraProps);
  }, [data]);

  // Route-specific hero landmarks (waterfalls, billboards, footbridges, prayer flags, BRO boards)
  const waterfalls = useMemo(() => {
    if (id !== 'mumbai_pune') return [];
    return [0.3, 0.56, 0.74].map((r, i) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      const dist = 36 + i * 4;
      const yTop = getSkirtY(route, 1, dist) + 12;
      return {
        key: `wf_${i}`,
        x: f.position.x + f.right.x * (half + dist),
        y: f.position.y + yTop * 0.5,
        z: f.position.z + f.right.z * (half + dist),
        h: Math.max(18, yTop + 8),
        rot: f.heading - Math.PI / 2,
      };
    });
  }, [id, route, spline, half]);

  const billboards = useMemo(() => {
    if (id !== 'delhi_jaipur') return [];
    return [0.12, 0.27, 0.42, 0.57, 0.72, 0.87].map((r, i) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const dist = 9.5;
      return {
        key: `bb_${i}`,
        x: f.position.x + f.right.x * side * (half + dist),
        y: f.position.y + getSkirtY(route, side, dist),
        z: f.position.z + f.right.z * side * (half + dist),
        rot: f.heading,
        tex: getBillboardTexture(i),
      };
    });
  }, [id, route, spline, half]);

  const footbridges = useMemo(() => {
    if (id !== 'delhi_jaipur') return [];
    return [0.22, 0.64].map((r, i) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      return { key: `fb_${i}`, frame: f };
    });
  }, [id, spline]);

  const prayerFlags = useMemo(() => {
    if (id !== 'manali_leh') return [];
    // Placed cleanly away from ml_tunnel (0.48), ml_cam1 (0.18), and nhaiBoards (0.14, 0.36, 0.65, 0.86)
    return [0.23, 0.41, 0.56, 0.71, 0.89].map((r, i) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      return { key: `pf_${i}`, frame: f };
    });
  }, [id, spline]);

  const broBoards = useMemo(() => {
    if (id !== 'manali_leh') return [];
    // Spaced clear of ml_tunnel (0.48), ml_cam1 (0.18), and nhaiBoards
    return [0.11, 0.29, 0.53, 0.69, 0.83].map((r, i) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      return {
        key: `bro_${i}`,
        x: f.position.x + f.right.x * -(half + 3.2),
        y: f.position.y + getSkirtY(route, -1, 3.2),
        z: f.position.z + f.right.z * -(half + 3.2),
        rot: f.heading,
        tex: getBroBoardTexture(BRO_QUOTES[i % BRO_QUOTES.length]),
      };
    });
  }, [id, route, spline, half]);

  // Enhanced ghat hairpin safety mirrors & FALLING ROCKS signs on cliffMode bends
  const ghatSafety = useMemo(() => {
    if (!route.cliffMode) return { mirrors: [], rockSigns: [] };
    const mirrors: Array<{ key: string; x: number; y: number; z: number; rot: number }> = [];
    const rockSigns: Array<{ key: string; x: number; y: number; z: number; rot: number }> = [];
    const frames = spline.frames;
    let lastMirrorIdx = -24;
    let lastSignIdx = -36;
    for (let i = 10; i < frames.length - 10; i += 4) {
      const f = frames[i];
      const ratio = f.s / spline.totalLength;
      if (ratio < 0.06 || ratio > 0.94) continue;
      const blockedLm = route.landmarks.some((lm) => {
        const lmS = lm.ratio * spline.totalLength;
        const pad = lm.type === 'tunnel' || lm.type === 'sea_bridge' ? (lm.lengthM ?? 150) * 0.5 + 28 : 42;
        return Math.abs(f.s - lmS) < pad;
      });
      if (blockedLm) continue;

      const dh = normalizeAngle(frames[Math.min(frames.length - 1, i + 10)].heading - frames[Math.max(0, i - 10)].heading);
      if (Math.abs(dh) > 0.11) {
        // Outer shoulder convex blind-turn mirror grounded via getSkirtY()
        if (i - lastMirrorIdx >= 26) {
          lastMirrorIdx = i;
          const outSide: -1 | 1 = dh > 0 ? 1 : -1;
          const mirrorDist = 1.45;
          mirrors.push({
            key: `gm_${i}`,
            x: f.position.x + f.right.x * outSide * (half + mirrorDist),
            y: f.position.y + getSkirtY(route, outSide, mirrorDist),
            z: f.position.z + f.right.z * outSide * (half + mirrorDist),
            rot: f.heading,
          });
        }
        // Yellow diamond FALLING ROCKS sign on steep cliff cut grounded via getSkirtY()
        if (i - lastSignIdx >= 42) {
          lastSignIdx = i;
          const signDist = 1.85;
          rockSigns.push({
            key: `gr_${i}`,
            x: f.position.x + f.right.x * -(half + signDist),
            y: f.position.y + getSkirtY(route, -1, signDist),
            z: f.position.z + f.right.z * -(half + signDist),
            rot: f.heading,
          });
        }
      }
    }
    return { mirrors, rockSigns };
  }, [route, spline, half]);

  const primaryTex =
    id === 'mumbai_pune' || id === 'konkan_coastal'
      ? lateriteTex
      : id === 'delhi_jaipur'
      ? haveliTex
      : id === 'manali_leh'
      ? ladakhiTex
      : brickTex;

  const secondaryTex = id === 'delhi_jaipur' ? aptTex : whiteTex;

  return (
    <group>
      {/* Primary biome buildings */}
      {data.primaryHouses.length > 0 && (
        <instancedMesh ref={primaryRef} args={[undefined, undefined, data.primaryHouses.length]} castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial map={primaryTex} roughness={0.86} />
        </instancedMesh>
      )}

      {/* Hipped terracotta roofs */}
      {data.primaryRoofs.length > 0 && (
        <instancedMesh ref={roofRef} args={[undefined, undefined, data.primaryRoofs.length]} castShadow>
          <coneGeometry args={[1, 1, 4]} />
          <meshStandardMaterial color="#9a3412" roughness={0.88} />
        </instancedMesh>
      )}

      {/* Secondary buildings (whitewash village homes / NCR high-rise apartments) */}
      {data.secondaryHouses.length > 0 && (
        <instancedMesh ref={secondaryRef} args={[undefined, undefined, data.secondaryHouses.length]} castShadow receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            map={secondaryTex}
            roughness={id === 'delhi_jaipur' ? 0.5 : 0.85}
            metalness={id === 'delhi_jaipur' ? 0.3 : 0.05}
            emissive={nightMode && id === 'delhi_jaipur' ? '#fef08a' : '#000000'}
            emissiveMap={nightMode && id === 'delhi_jaipur' ? secondaryTex : undefined}
            emissiveIntensity={nightMode && id === 'delhi_jaipur' ? 0.25 : 0}
          />
        </instancedMesh>
      )}

      {/* Kirana / chai roadside shops */}
      {data.shops.length > 0 && (
        <instancedMesh ref={shopRef} args={[undefined, undefined, data.shops.length]} castShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial map={shopTex} roughness={0.78} />
        </instancedMesh>
      )}

      {/* Haystacks (NH-44) or Snowdrifts (Manali-Leh) */}
      {data.haystacks.length > 0 && (
        <instancedMesh ref={haystackRef} args={[undefined, undefined, data.haystacks.length]}>
          {id === 'manali_leh' ? <sphereGeometry args={[0.5, 8, 6]} /> : <coneGeometry args={[0.55, 1, 7]} />}
          <meshStandardMaterial color={id === 'manali_leh' ? '#f1f5f9' : '#ca8a04'} roughness={0.96} />
        </instancedMesh>
      )}

      {/* Biome accent props: retaining walls / NCR bus shelters / Ladakhi white chortens */}
      {data.extraProps.length > 0 && (
        <instancedMesh ref={extraRef} args={[undefined, undefined, data.extraProps.length]} castShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={id === 'manali_leh' ? '#e7e5e4' : id === 'mumbai_pune' ? '#4b5563' : '#64748b'}
            roughness={0.9}
          />
        </instancedMesh>
      )}

      {/* NH-44 Village Concrete Overhead Water Tanks */}
      {data.waterTanks.map((wt, i) => (
        <group key={`wt_${i}`} position={[wt.x, wt.y, wt.z]} rotation={[0, wt.rot, 0]}>
          {[-1.5, 1.5].map((lx) =>
            [-1.5, 1.5].map((lz) => (
              <mesh key={`${lx}_${lz}`} position={[lx, 4.5, lz]}>
                <cylinderGeometry args={[0.25, 0.28, 10.5, 6]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.9} />
              </mesh>
            ))
          )}
          <mesh position={[0, 10.6, 0]} castShadow>
            <cylinderGeometry args={[3.2, 2.8, 3.8, 10]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.82} />
          </mesh>
          <mesh position={[0, 12.8, 0]}>
            <coneGeometry args={[3.35, 1.4, 10]} />
            <meshStandardMaterial color="#0284c7" roughness={0.7} />
          </mesh>
        </group>
      ))}

      {/* NH-44 Painted Temple Shikharas */}
      {data.temples.map((tm, i) => (
        <group key={`tmp_${i}`} position={[tm.x, tm.y, tm.z]} rotation={[0, tm.rot, 0]}>
          <mesh position={[0, 2.0, 0]} castShadow>
            <boxGeometry args={[7.5, 4.8, 7.5]} />
            <meshStandardMaterial color="#fef3c7" roughness={0.85} />
          </mesh>
          <mesh position={[0, 7.6, 0]} castShadow>
            <coneGeometry args={[3.6, 7.2, 4]} />
            <meshStandardMaterial map={templeTex} roughness={0.75} />
          </mesh>
          <mesh position={[0, 11.7, 0]}>
            <sphereGeometry args={[0.45, 8, 8]} />
            <meshStandardMaterial color="#facc15" metalness={0.85} roughness={0.2} />
          </mesh>
        </group>
      ))}

      {/* Mumbai-Pune Cascading Cliff Waterfalls (scrolling texture!) */}
      {waterfalls.map((wf) => (
        <group key={wf.key} position={[wf.x, wf.y, wf.z]} rotation={[0, wf.rot, 0]}>
          <mesh>
            <planeGeometry args={[8.5, wf.h]} />
            <meshBasicMaterial
              map={waterfallTex}
              transparent
              opacity={0.85}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Mist plume at base */}
          <mesh position={[0, -wf.h * 0.46, 1.2]}>
            <sphereGeometry args={[4.8, 8, 6]} />
            <meshBasicMaterial color="#e0f2fe" transparent opacity={0.34} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Delhi-Jaipur 6 Parody Indian Highway Billboards */}
      {billboards.map((bb) => (
        <group key={bb.key} position={[bb.x, bb.y, bb.z]} rotation={[0, bb.rot, 0]}>
          <mesh position={[0, 3.8, 0]} castShadow>
            <cylinderGeometry args={[0.32, 0.38, 8.6, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.45} />
          </mesh>
          <mesh position={[0, 8.2, 0]}>
            <boxGeometry args={[10.8, 4.1, 0.4]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
          <mesh position={[0, 8.2, 0.22]}>
            <planeGeometry args={[10.4, 3.8]} />
            <meshStandardMaterial
              map={bb.tex}
              emissive="#ffffff"
              emissiveMap={bb.tex}
              emissiveIntensity={nightMode ? 0.42 : 0.08}
            />
          </mesh>
        </group>
      ))}

      {/* Delhi-Jaipur Pedestrian Footbridge Overpasses (y >= 7.6m clears all trucks!) */}
      {footbridges.map((fb) => (
        <group
          key={fb.key}
          position={[fb.frame.position.x, fb.frame.position.y, fb.frame.position.z]}
          rotation={[0, fb.frame.heading, 0]}
        >
          {[-half - 1.2, half + 1.2].map((px, i) => (
            <mesh key={`fp_${i}`} position={[px, 4.2, 0]} castShadow>
              <boxGeometry args={[1.4, 8.4, 2.2]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.78} />
            </mesh>
          ))}
          <mesh position={[0, 8.1, 0]} castShadow>
            <boxGeometry args={[half * 2 + 4.4, 1.35, 3.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.65} />
          </mesh>
          <mesh position={[0, 9.25, 0]}>
            <boxGeometry args={[half * 2 + 4.2, 0.9, 3.3]} />
            <meshStandardMaterial color="#0284c7" transparent opacity={0.45} />
          </mesh>
        </group>
      ))}

      {/* Manali-Leh Fluttering 5-Color Tibetan Prayer Flags (y=7.90m center, bottom >= 7.40m!) */}
      {prayerFlags.map((pf, i) => (
        <group
          key={pf.key}
          position={[pf.frame.position.x, pf.frame.position.y, pf.frame.position.z]}
          rotation={[0, pf.frame.heading, 0]}
        >
          {[-half - 0.8, half + 0.8].map((px, pi) => (
            <mesh key={`pm_${pi}`} position={[px, 4.3, 0]}>
              <cylinderGeometry args={[0.1, 0.12, 8.6, 6]} />
              <meshStandardMaterial color="#78350f" roughness={0.9} />
            </mesh>
          ))}
          <mesh
            ref={(el) => {
              flagMeshesRef.current[i] = el;
            }}
            position={[0, 7.9, 0]}
          >
            <planeGeometry args={[half * 2 + 1.8, 1.0]} />
            <meshBasicMaterial map={prayerTex} transparent alphaTest={0.15} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      {/* Manali-Leh Iconic Yellow BRO Slogan Boards */}
      {broBoards.map((br) => (
        <group key={br.key} position={[br.x, br.y, br.z]} rotation={[0, br.rot, 0]}>
          {[-1.5, 1.5].map((px) => (
            <mesh key={`bp_${px}`} position={[px, 1.6, 0]}>
              <cylinderGeometry args={[0.09, 0.1, 3.2, 6]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
          ))}
          <mesh position={[0, 2.85, 0]}>
            <boxGeometry args={[4.4, 1.45, 0.18]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0, 2.85, 0.11]}>
            <planeGeometry args={[4.2, 1.3]} />
            <meshStandardMaterial map={br.tex} roughness={0.45} />
          </mesh>
        </group>
      ))}

      {/* Ghat Hairpin Orange-Rimmed Convex Blind-Turn Safety Mirrors */}
      {ghatSafety.mirrors.map((gm) => (
        <group key={gm.key} position={[gm.x, gm.y, gm.z]} rotation={[0, gm.rot, 0]}>
          <mesh position={[0, 1.45, 0]}>
            <cylinderGeometry args={[0.07, 0.08, 2.9, 6]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.85, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.68, 0.68, 0.14, 16]} />
            <meshStandardMaterial color="#ea580c" roughness={0.45} />
          </mesh>
          <mesh position={[0, 2.85, 0.12]}>
            <circleGeometry args={[0.56, 16]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.08} />
          </mesh>
        </group>
      ))}

      {/* Ghat Cliff FALLING ROCKS Yellow Diamond Warning Signs */}
      {ghatSafety.rockSigns.map((gr) => (
        <group key={gr.key} position={[gr.x, gr.y, gr.z]} rotation={[0, gr.rot, 0]}>
          <mesh position={[0, 1.65, 0]}>
            <cylinderGeometry args={[0.07, 0.08, 3.3, 6]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.5} />
          </mesh>
          <mesh position={[0, 3.25, 0.06]}>
            <planeGeometry args={[1.45, 1.45]} />
            <meshStandardMaterial map={rockfallTex} transparent roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
