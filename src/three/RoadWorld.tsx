import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  getDepotBannerTexture,
  getDhabaSignTexture,
  getFuelCanopyTexture,
  getNHAISignTexture,
  getRoadBumpTexture,
  getRoadRoughnessTexture,
  getRoadTexture,
  getSpeedSignTexture,
  getTerrainBumpTexture,
  getTerrainTexture,
  getTollBannerTexture,
} from '../textures/canvasTextures';
import type { RoadSpline } from '../engine/spline';
import type { GraphicsQuality, TimeOfDay, WeatherType } from '../types/game';

export interface WorldRefs {
  tollGates: Record<string, THREE.Group | null>;
  signalMats: Record<string, { red: THREE.MeshStandardMaterial; yellow: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }>;
}

interface RoadWorldProps {
  spline: RoadSpline;
  quality: GraphicsQuality;
  nightMode: boolean;
  weather?: WeatherType;
  timeOfDay?: TimeOfDay;
  worldRefs: React.MutableRefObject<WorldRefs>;
}

function buildRibbonGeometry(
  spline: RoadSpline,
  latLeft: number,
  latRight: number,
  yLeft: number,
  yRight: number,
  vScaleMeters: number,
  stepSkip = 1
): THREE.BufferGeometry {
  const frames = spline.frames;
  const indicesCount = [];
  for (let i = 0; i < frames.length; i += stepSkip) {
    indicesCount.push(i);
  }
  if (indicesCount[indicesCount.length - 1] !== frames.length - 1) {
    indicesCount.push(frames.length - 1);
  }

  const rows = indicesCount.length;
  const positions = new Float32Array(rows * 2 * 3);
  const uvs = new Float32Array(rows * 2 * 2);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const f = frames[indicesCount[r]];
    const vCoord = f.s / vScaleMeters;

    const lx = f.position.x + f.right.x * latLeft;
    const ly = f.position.y + yLeft;
    const lz = f.position.z + f.right.z * latLeft;

    const rx = f.position.x + f.right.x * latRight;
    const ry = f.position.y + yRight;
    const rz = f.position.z + f.right.z * latRight;

    const vi = r * 6;
    positions[vi + 0] = lx;
    positions[vi + 1] = ly;
    positions[vi + 2] = lz;
    positions[vi + 3] = rx;
    positions[vi + 4] = ry;
    positions[vi + 5] = rz;

    const ui = r * 4;
    uvs[ui + 0] = 0;
    uvs[ui + 1] = vCoord;
    uvs[ui + 2] = 1;
    uvs[ui + 3] = vCoord;

    if (r < rows - 1) {
      const a = r * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // Right-handed CCW facing +Y
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export const RoadWorld: React.FC<RoadWorldProps> = ({
  spline,
  quality,
  nightMode,
  weather = 'clear',
  timeOfDay = 'afternoon',
  worldRefs,
}) => {
  const { route } = spline;
  const isWet = weather === 'rain';
  const roadTex = useMemo(() => getRoadTexture(route), [route]);
  const roadBumpTex = useMemo(() => getRoadBumpTexture(route), [route]);
  const roadRoughTex = useMemo(() => getRoadRoughnessTexture(route), [route]);
  const terrainTex = useMemo(() => getTerrainTexture(route), [route]);
  const terrainBumpTex = useMemo(() => getTerrainBumpTexture(route), [route]);

  const half = spline.totalHalfWidth;

  // Precompute signal materials outside JSX render and dispose cleanly on route change/unmount
  const signalMatsMap = useMemo(() => {
    const map: Record<string, { red: THREE.MeshStandardMaterial; yellow: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }> = {};
    for (const lm of route.landmarks) {
      if (lm.type === 'signal') {
        map[lm.id] = {
          red: new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.1 }),
          yellow: new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#facc15', emissiveIntensity: 0.1 }),
          green: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 2.5 }),
        };
      }
    }
    return map;
  }, [route.landmarks]);

  useEffect(() => {
    worldRefs.current.signalMats = signalMatsMap;
    return () => {
      Object.values(signalMatsMap).forEach((m) => {
        m.red.dispose();
        m.yellow.dispose();
        m.green.dispose();
      });
    };
  }, [signalMatsMap, worldRefs]);

  // Road surface ribbon & surrounding terrain skirts
  const {
    roadGeo,
    leftSkirtGeo,
    rightSkirtGeo,
    medianGeo,
    medianSideLGeo,
    medianSideRGeo,
    leftGuardGeo,
    rightGuardGeo,
  } = useMemo(() => {
    const rGeo = buildRibbonGeometry(spline, -half, half, 0, 0, 18, 1);

    const cliffH = route.cliffMode ? (route.snowCaps ? 34 : 18) : 3.2;
    const lSkirt = buildRibbonGeometry(
      spline,
      -half - 108,
      -half + 0.1,
      route.cliffMode ? -24 : -0.6,
      -0.08,
      26,
      2
    );
    const rSkirt = buildRibbonGeometry(
      spline,
      half - 0.1,
      half + 108,
      -0.08,
      cliffH,
      26,
      2
    );

    const medW = route.medianHalfWidthM * 0.72;
    const medGeo =
      route.medianHalfWidthM > 0.2
        ? buildRibbonGeometry(spline, -medW, medW, 0.34, 0.34, 12, 2)
        : null;
    const medSideL =
      route.medianHalfWidthM > 0.2
        ? buildRibbonGeometry(spline, -medW - 0.04, -medW, 0.0, 0.34, 12, 2)
        : null;
    const medSideR =
      route.medianHalfWidthM > 0.2
        ? buildRibbonGeometry(spline, medW, medW + 0.04, 0.34, 0.0, 12, 2)
        : null;

    // Vertical W-beam guardrail faces for crisp profile from chase & cabin cameras
    const lGuard = buildRibbonGeometry(spline, -half - 0.12, -half - 0.04, 0.56, 0.92, 8, 2);
    const rGuard = buildRibbonGeometry(spline, half + 0.04, half + 0.12, 0.92, 0.56, 8, 2);

    return {
      roadGeo: rGeo,
      leftSkirtGeo: lSkirt,
      rightSkirtGeo: rSkirt,
      medianGeo: medGeo,
      medianSideLGeo: medSideL,
      medianSideRGeo: medSideR,
      leftGuardGeo: lGuard,
      rightGuardGeo: rGuard,
    };
  }, [spline, half, route.cliffMode, route.snowCaps, route.medianHalfWidthM]);

  useEffect(() => {
    return () => {
      roadGeo.dispose();
      leftSkirtGeo.dispose();
      rightSkirtGeo.dispose();
      medianGeo?.dispose();
      medianSideLGeo?.dispose();
      medianSideRGeo?.dispose();
      leftGuardGeo.dispose();
      rightGuardGeo.dispose();
    };
  }, [roadGeo, leftSkirtGeo, rightSkirtGeo, medianGeo, medianSideLGeo, medianSideRGeo, leftGuardGeo, rightGuardGeo]);

  // Precompute InstancedMesh transforms (trees, poles, km stones, boulders)
  const treeTrunksRef = useRef<THREE.InstancedMesh>(null);
  const treeCrownsRef = useRef<THREE.InstancedMesh>(null);
  const polesRef = useRef<THREE.InstancedMesh>(null);
  const kmStonesRef = useRef<THREE.InstancedMesh>(null);
  const guardPostsRef = useRef<THREE.InstancedMesh>(null);
  const peaksRef = useRef<THREE.InstancedMesh>(null);

  const instanceData = useMemo(() => {
    const trees: Array<{ x: number; y: number; z: number; scale: number; rot: number }> = [];
    const poles: Array<{ x: number; y: number; z: number; rot: number }> = [];
    const kmStones: Array<{ x: number; y: number; z: number; rot: number }> = [];
    const guardPosts: Array<{ x: number; y: number; z: number; rot: number }> = [];
    const peaks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rot: number }> = [];

    const treeSpacing = quality === 'low' ? 32 : 20;
    const stepBase = Math.max(4, Math.round(treeSpacing / route.treeDensity));

    // Avoid spawning trees inside fuel bays, dhabas, tolls, tunnels
    const blocked = (s: number) => {
      const ratio = s / spline.totalLength;
      if (ratio < 0.03 || ratio > 0.96) return true;
      for (const lm of route.landmarks) {
        if (Math.abs(ratio - lm.ratio) < 0.028) return true;
      }
      return false;
    };

    let seed = route.id.length * 997 + 17;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let s = 40; s < spline.totalLength - 40; s += stepBase) {
      if (blocked(s)) continue;
      const f = spline.getFrameAtS(s);
      for (const side of [-1, 1]) {
        if (route.cliffMode && side === -1 && rand() > 0.35) continue;
        const dist = half + 6.5 + rand() * 32;
        const p = f.position;
        const yOff = route.cliffMode ? (side === 1 ? Math.min(18, (dist - half) * 0.22) : -Math.min(14, (dist - half) * 0.18)) : 0;
        trees.push({
          x: p.x + f.right.x * side * dist,
          y: p.y + yOff,
          z: p.z + f.right.z * side * dist,
          scale: 0.8 + rand() * 0.95,
          rot: rand() * Math.PI * 2,
        });
      }
    }

    // Highway streetlight / utility poles every 55m
    const poleStep = quality === 'low' ? 95 : 58;
    for (let s = 55; s < spline.totalLength - 55; s += poleStep) {
      if (blocked(s)) continue;
      const f = spline.getFrameAtS(s);
      const lat = route.medianHalfWidthM > 0.2 ? 0 : -(half + 1.4);
      poles.push({
        x: f.position.x + f.right.x * lat,
        y: f.position.y,
        z: f.position.z + f.right.z * lat,
        rot: f.heading,
      });
    }

    // Iconic yellow/white NHAI kilometer stones every 100m on left shoulder
    for (let s = 100; s < spline.totalLength - 60; s += 100) {
      const f = spline.getFrameAtS(s);
      const lat = -(half + 1.1);
      kmStones.push({
        x: f.position.x + f.right.x * lat,
        y: f.position.y + 0.38,
        z: f.position.z + f.right.z * lat,
        rot: f.heading,
      });
    }

    // Guardrail posts every 18m
    const postStep = quality === 'low' ? 28 : 16;
    for (let s = 18; s < spline.totalLength - 18; s += postStep) {
      const f = spline.getFrameAtS(s);
      for (const side of [-1, 1]) {
        guardPosts.push({
          x: f.position.x + f.right.x * side * (half + 0.05),
          y: f.position.y + 0.48,
          z: f.position.z + f.right.z * side * (half + 0.05),
          rot: f.heading,
        });
      }
    }

    // Scenic distant hills / Himalayan snow-capped peaks
    const peakCount = route.cliffMode ? (quality === 'low' ? 28 : 48) : (quality === 'low' ? 14 : 24);
    for (let i = 0; i < peakCount; i++) {
      const s = (i / peakCount) * spline.totalLength;
      const f = spline.getFrameAtS(s);
      const side = i % 2 === 0 ? 1 : -1;
      const dist = half + 65 + rand() * 95;
      const h = route.snowCaps ? 55 + rand() * 90 : route.cliffMode ? 32 + rand() * 52 : 16 + rand() * 28;
      peaks.push({
        x: f.position.x + f.right.x * side * dist,
        y: f.position.y - 6,
        z: f.position.z + f.right.z * side * dist,
        sx: 36 + rand() * 44,
        sy: h,
        sz: 36 + rand() * 44,
        rot: rand() * Math.PI * 2,
      });
    }

    return { trees, poles, kmStones, guardPosts, peaks };
  }, [spline, half, quality, route]);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (treeTrunksRef.current && treeCrownsRef.current) {
      instanceData.trees.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 1.9 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        treeTrunksRef.current!.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + (route.snowCaps ? 5.2 : 4.8) * t.scale, t.z);
        dummy.updateMatrix();
        treeCrownsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      treeTrunksRef.current.instanceMatrix.needsUpdate = true;
      treeCrownsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (polesRef.current) {
      instanceData.poles.forEach((p, i) => {
        dummy.position.set(p.x, p.y + 4.4, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        polesRef.current!.setMatrixAt(i, dummy.matrix);
      });
      polesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (kmStonesRef.current) {
      instanceData.kmStones.forEach((k, i) => {
        dummy.position.set(k.x, k.y, k.z);
        dummy.rotation.set(0, k.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        kmStonesRef.current!.setMatrixAt(i, dummy.matrix);
      });
      kmStonesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (guardPostsRef.current) {
      instanceData.guardPosts.forEach((g, i) => {
        dummy.position.set(g.x, g.y, g.z);
        dummy.rotation.set(0, g.rot, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        guardPostsRef.current!.setMatrixAt(i, dummy.matrix);
      });
      guardPostsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (peaksRef.current) {
      instanceData.peaks.forEach((pk, i) => {
        dummy.position.set(pk.x, pk.y + pk.sy * 0.4, pk.z);
        dummy.rotation.set(0, pk.rot, 0);
        dummy.scale.set(pk.sx, pk.sy, pk.sz);
        dummy.updateMatrix();
        peaksRef.current!.setMatrixAt(i, dummy.matrix);
      });
      peaksRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [instanceData, route.snowCaps]);

  // Point A & Point B frames
  const pointA = spline.getFrameAtS(46);
  const parkingBay = spline.getParkingBayCenter();
  const originBanner = useMemo(() => getDepotBannerTexture(route.origin, false), [route.origin]);
  const destBanner = useMemo(() => getDepotBannerTexture(route.destination, true), [route.destination]);

  // NHAI distance boards placed along highway
  const nhaiBoards = useMemo(() => {
    const ratios = [0.14, 0.36, 0.65, 0.86];
    return ratios.map((r) => {
      const s = r * spline.totalLength;
      const f = spline.getFrameAtS(s);
      const kmLeft = ((spline.totalLength - s) / 1000).toFixed(1);
      return {
        key: `nhai_${r}`,
        frame: f,
        tex: getNHAISignTexture(route.highwayCode, route.destination.split(' ')[0], `${kmLeft} KM`),
      };
    });
  }, [spline, route.highwayCode, route.destination]);

  // Speed limit signs at zone starts
  const speedSigns = useMemo(() => {
    return route.speedZones.map((z, idx) => {
      const f = spline.getFrameAtS(z.startRatio * spline.totalLength + (idx === 0 ? 18 : 6));
      return {
        key: `spd_${idx}`,
        frame: f,
        tex: getSpeedSignTexture(z.limitKmh),
      };
    });
  }, [spline, route.speedZones]);

  return (
    <group>
      {/* Distant base plane beneath terrain corridor so horizon is always solid */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -32, -spline.totalLength * 0.5]} receiveShadow>
        <planeGeometry args={[2800, spline.totalLength + 2400]} />
        <meshStandardMaterial color={route.terrainColor} roughness={1} />
      </mesh>

      {/* Main spline highway asphalt with PBR bump + roughness & monsoon wet sheen */}
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial
          map={roadTex}
          bumpMap={roadBumpTex}
          bumpScale={isWet ? 0.04 : 0.08}
          roughnessMap={roadRoughTex}
          roughness={isWet ? (timeOfDay === 'night' ? 0.34 : 0.44) : 0.92}
          metalness={isWet ? (timeOfDay === 'night' ? 0.32 : 0.24) : 0.04}
          color={isWet ? '#cbd5e1' : '#ffffff'}
        />
      </mesh>

      {/* Terrain skirt ribbons with soil/rock bump */}
      <mesh geometry={leftSkirtGeo} receiveShadow>
        <meshStandardMaterial
          map={terrainTex}
          bumpMap={terrainBumpTex}
          bumpScale={0.18}
          roughness={isWet ? 0.86 : 0.98}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh geometry={rightSkirtGeo} receiveShadow>
        <meshStandardMaterial
          map={terrainTex}
          bumpMap={terrainBumpTex}
          bumpScale={0.18}
          roughness={isWet ? 0.86 : 0.98}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Raised central concrete median with vertical kerb side walls */}
      {medianGeo && (
        <>
          <mesh geometry={medianGeo} receiveShadow castShadow>
            <meshStandardMaterial color="#64748b" roughness={isWet ? 0.62 : 0.85} />
          </mesh>
          {medianSideLGeo && (
            <mesh geometry={medianSideLGeo} receiveShadow>
              <meshStandardMaterial color="#475569" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          )}
          {medianSideRGeo && (
            <mesh geometry={medianSideRGeo} receiveShadow>
              <meshStandardMaterial color="#475569" roughness={0.9} side={THREE.DoubleSide} />
            </mesh>
          )}
        </>
      )}

      {/* Metallic W-beam guardrails along road edges */}
      <mesh geometry={leftGuardGeo}>
        <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.62} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={rightGuardGeo}>
        <meshStandardMaterial color="#cbd5e1" roughness={0.45} metalness={0.62} side={THREE.DoubleSide} />
      </mesh>

      {/* InstancedMesh roadside trees */}
      {instanceData.trees.length > 0 && (
        <>
          <instancedMesh ref={treeTrunksRef} args={[undefined, undefined, instanceData.trees.length]} castShadow={quality === 'high'}>
            <cylinderGeometry args={[0.26, 0.36, 3.8, 6]} />
            <meshStandardMaterial color="#5c4033" roughness={0.95} />
          </instancedMesh>
          <instancedMesh ref={treeCrownsRef} args={[undefined, undefined, instanceData.trees.length]} castShadow={quality === 'high'}>
            {route.snowCaps ? <coneGeometry args={[2.5, 6.2, 7]} /> : <dodecahedronGeometry args={[2.45, 0]} />}
            <meshStandardMaterial
              color={route.snowCaps ? '#2d4c3b' : route.id === 'mumbai_pune' ? '#2d5a27' : '#3f6212'}
              roughness={0.9}
            />
          </instancedMesh>
        </>
      )}

      {/* InstancedMesh streetlights / poles */}
      {instanceData.poles.length > 0 && (
        <instancedMesh ref={polesRef} args={[undefined, undefined, instanceData.poles.length]}>
          <cylinderGeometry args={[0.1, 0.14, 8.8, 6]} />
          <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.6} emissive={nightMode ? '#f59e0b' : '#000000'} emissiveIntensity={nightMode ? 0.25 : 0} />
        </instancedMesh>
      )}

      {/* InstancedMesh NHAI kilometer stones */}
      {instanceData.kmStones.length > 0 && (
        <instancedMesh ref={kmStonesRef} args={[undefined, undefined, instanceData.kmStones.length]}>
          <boxGeometry args={[0.52, 0.8, 0.24]} />
          <meshStandardMaterial color="#facc15" roughness={0.7} />
        </instancedMesh>
      )}

      {/* InstancedMesh guardrail posts */}
      {instanceData.guardPosts.length > 0 && (
        <instancedMesh ref={guardPostsRef} args={[undefined, undefined, instanceData.guardPosts.length]}>
          <boxGeometry args={[0.14, 0.96, 0.14]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.6} metalness={0.5} />
        </instancedMesh>
      )}

      {/* InstancedMesh distant mountain / hill peaks */}
      {instanceData.peaks.length > 0 && (
        <instancedMesh ref={peaksRef} args={[undefined, undefined, instanceData.peaks.length]}>
          <coneGeometry args={[1, 1, 6]} />
          <meshStandardMaterial
            color={route.snowCaps ? '#cbd5e1' : route.cliffMode ? '#475548' : route.terrainAltColor}
            roughness={0.96}
          />
        </instancedMesh>
      )}

      {/* Point A Origin Dispatch Archway */}
      <group position={[pointA.position.x, pointA.position.y, pointA.position.z]} rotation={[0, pointA.heading, 0]}>
        <mesh position={[-half - 1.5, 4.5, 0]} castShadow>
          <boxGeometry args={[0.8, 9, 0.8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[half + 1.5, 4.5, 0]} castShadow>
          <boxGeometry args={[0.8, 9, 0.8]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 8.6, 0]}>
          <boxGeometry args={[half * 2 + 3.8, 1.8, 0.5]} />
          <meshStandardMaterial map={originBanner} roughness={0.5} />
        </mesh>
        {/* Origin loading warehouse on left */}
        <mesh position={[-half - 12, 4.5, 16]} castShadow>
          <boxGeometry args={[14, 9, 28]} />
          <meshStandardMaterial color="#475569" roughness={0.8} />
        </mesh>
        {/* Painted yellow directional arrows guiding truck out of depot onto left carriageway */}
        {[12, 4, -4].map((az) => (
          <mesh key={az} position={[-half * 0.55, 0.06, az]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.06]}>
            <coneGeometry args={[1.15, 2.8, 3]} />
            <meshBasicMaterial color="#facc15" transparent opacity={0.85} />
          </mesh>
        ))}
      </group>

      {/* Point B Glowing Green Unloading Bay */}
      <group
        position={[parkingBay.frame.position.x, parkingBay.frame.position.y, parkingBay.frame.position.z]}
        rotation={[0, parkingBay.frame.heading, 0]}
      >
        {/* Glowing parking pad */}
        <mesh position={[parkingBay.lateral, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.8, 15.5]} />
          <meshBasicMaterial color="#10b981" transparent opacity={0.34} />
        </mesh>
        {/* Crisp green outline corner bollards */}
        {[-2.4, 2.4].map((cx) =>
          [-7.5, 7.5].map((cz) => (
            <mesh key={`${cx}_${cz}`} position={[parkingBay.lateral + cx, 1.15, cz]}>
              <cylinderGeometry args={[0.16, 0.22, 2.3, 8]} />
              <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.9} />
            </mesh>
          ))
        )}
        {/* Overhead Destination Banner */}
        <mesh position={[-half - 1.5, 4.5, -14]}>
          <boxGeometry args={[0.8, 9, 0.8]} />
          <meshStandardMaterial color="#065f46" />
        </mesh>
        <mesh position={[half + 1.5, 4.5, -14]}>
          <boxGeometry args={[0.8, 9, 0.8]} />
          <meshStandardMaterial color="#065f46" />
        </mesh>
        <mesh position={[0, 8.6, -14]}>
          <boxGeometry args={[half * 2 + 3.8, 2.1, 0.5]} />
          <meshStandardMaterial map={destBanner} roughness={0.4} />
        </mesh>
        {/* Destination Logistics Warehouse */}
        <mesh position={[-half - 14, 5, -2]} castShadow>
          <boxGeometry args={[16, 10, 32]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
      </group>

      {/* NHAI Green Highway Overhead Distance Boards */}
      {nhaiBoards.map((b) => (
        <group key={b.key} position={[b.frame.position.x, b.frame.position.y, b.frame.position.z]} rotation={[0, b.frame.heading, 0]}>
          <mesh position={[-half - 0.8, 4.4, 0]}>
            <cylinderGeometry args={[0.25, 0.28, 8.8, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.5} />
          </mesh>
          <mesh position={[half + 0.8, 4.4, 0]}>
            <cylinderGeometry args={[0.25, 0.28, 8.8, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.5} />
          </mesh>
          <mesh position={[-half * 0.25, 7.6, 0]}>
            <boxGeometry args={[9.2, 3.0, 0.35]} />
            <meshStandardMaterial map={b.tex} roughness={0.4} emissive={nightMode ? '#064e3b' : '#000000'} emissiveIntensity={nightMode ? 0.45 : 0} />
          </mesh>
        </group>
      ))}

      {/* Speed Limit Circular Roadside Signs */}
      {speedSigns.map((ss) => (
        <group key={ss.key} position={[ss.frame.position.x, ss.frame.position.y, ss.frame.position.z]} rotation={[0, ss.frame.heading, 0]}>
          <mesh position={[-half - 1.6, 2.0, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 4.0, 6]} />
            <meshStandardMaterial color="#cbd5e1" />
          </mesh>
          <mesh position={[-half - 1.6, 3.7, 0.08]}>
            <circleGeometry args={[0.85, 20]} />
            <meshStandardMaterial map={ss.tex} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Route Landmarks (Toll, Fuel, Dhaba, Speed Cam, Signal, Tunnel, Flyover) */}
      {route.landmarks.map((lm) => {
        const s = lm.ratio * spline.totalLength;
        const f = spline.getFrameAtS(s);

        if (lm.type === 'toll') {
          const tollTex = getTollBannerTexture(lm.label);
          return (
            <group key={lm.id} position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
              {/* Canopy roof spanning highway */}
              <mesh position={[0, 6.2, 0]} castShadow>
                <boxGeometry args={[half * 2 + 4.5, 1.5, 9.5]} />
                <meshStandardMaterial color="#0f2942" roughness={0.5} />
              </mesh>
              {/* Front & rear FASTag banner */}
              <mesh position={[0, 6.2, 4.82]}>
                <planeGeometry args={[half * 2 + 3.6, 1.45]} />
                <meshStandardMaterial map={tollTex} roughness={0.4} emissive="#0f2942" emissiveIntensity={nightMode ? 0.55 : 0.1} />
              </mesh>
              {/* Side structural pillars (omit center pillar on undivided 2-lane roads like Manali-Leh!) */}
              {(route.medianHalfWidthM > 0.2 ? [-half - 1.5, 0, half + 1.5] : [-half - 1.5, half + 1.5]).map((px, i) => (
                <mesh key={i} position={[px, 3.0, 0]} castShadow>
                  <boxGeometry args={[1.35, 6.0, 3.2]} />
                  <meshStandardMaterial color="#f59e0b" roughness={0.5} />
                </mesh>
              ))}
              {/* Toll lane booths (placed on outer left shoulder for undivided 2-lane roads) */}
              {route.lanesPerSide > 1 ? (
                spline.forwardLaneOffsets.map((laneLat, idx) => (
                  <mesh key={`b_${idx}`} position={[laneLat + route.laneWidthM * 0.48, 1.6, 0.5]}>
                    <boxGeometry args={[0.9, 3.2, 2.8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
                  </mesh>
                ))
              ) : (
                <mesh position={[-half - 0.35, 1.6, 0.5]}>
                  <boxGeometry args={[0.9, 3.2, 2.8]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
                </mesh>
              )}
              {/* Animated FASTag Boom Barrier spanning left carriageway! */}
              <group
                position={[-half - 0.5, 1.15, 1.8]}
                ref={(el) => {
                  worldRefs.current.tollGates[lm.id] = el;
                }}
              >
                <mesh position={[half * 0.46, 0, 0]}>
                  <boxGeometry args={[half * 0.92, 0.18, 0.18]} />
                  <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.45} />
                </mesh>
              </group>
            </group>
          );
        }

        if (lm.type === 'fuel') {
          const fuelTex = getFuelCanopyTexture(lm.label);
          return (
            <group key={lm.id} position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
              {/* Extended paved pull-in apron on left */}
              <mesh position={[-half - 5.5, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[14, lm.lengthM ?? 60]} />
                <meshStandardMaterial color="#334155" roughness={0.9} />
              </mesh>
              {/* Glowing green refuel bay indicator strip */}
              <mesh position={[-half - 3.0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[4.6, 16]} />
                <meshBasicMaterial color="#38bdf8" transparent opacity={0.32} />
              </mesh>
              {/* Fuel canopy */}
              <mesh position={[-half - 5.2, 5.2, 0]} castShadow>
                <boxGeometry args={[10.5, 1.25, 18]} />
                <meshStandardMaterial color="#1e3a8a" roughness={0.4} />
              </mesh>
              <mesh position={[-half + 0.1, 5.2, 0]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[17.5, 1.2]} />
                <meshStandardMaterial map={fuelTex} emissive="#f97316" emissiveIntensity={nightMode ? 0.5 : 0.15} />
              </mesh>
              {/* Fuel dispenser pumps */}
              {[-4, 4].map((pz) => (
                <group key={pz} position={[-half - 6.8, 0, pz]}>
                  <mesh position={[0, 1.1, 0]}>
                    <boxGeometry args={[0.9, 2.2, 0.8]} />
                    <meshStandardMaterial color="#f97316" roughness={0.4} />
                  </mesh>
                  <mesh position={[0, 2.6, 0]}>
                    <boxGeometry args={[0.3, 5.2, 0.3]} />
                    <meshStandardMaterial color="#e2e8f0" />
                  </mesh>
                </group>
              ))}
              {/* Tall glowing highway petrol sign */}
              <mesh position={[-half - 1.5, 5.5, 16]}>
                <cylinderGeometry args={[0.22, 0.25, 11, 8]} />
                <meshStandardMaterial color="#e2e8f0" />
              </mesh>
              <mesh position={[-half - 1.5, 9.6, 16]}>
                <boxGeometry args={[3.4, 2.4, 0.45]} />
                <meshStandardMaterial color="#f97316" emissive="#f59e0b" emissiveIntensity={0.65} />
              </mesh>
            </group>
          );
        }

        if (lm.type === 'dhaba') {
          const dhabaTex = getDhabaSignTexture(lm.label);
          return (
            <group key={lm.id} position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
              <mesh position={[-half - 9.5, 2.3, 0]} castShadow>
                <boxGeometry args={[10, 4.6, 16]} />
                <meshStandardMaterial color="#fef3c7" roughness={0.85} />
              </mesh>
              {/* Terracotta shed roof */}
              <mesh position={[-half - 9.5, 4.9, 0]} castShadow>
                <boxGeometry args={[12.5, 0.65, 18]} />
                <meshStandardMaterial color="#b45309" roughness={0.8} />
              </mesh>
              {/* Roadside signboard with sturdy steel support posts */}
              <mesh position={[-half - 2.6, 3.8, 0]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[9.0, 2.8]} />
                <meshStandardMaterial map={dhabaTex} emissive="#7c2d12" emissiveIntensity={nightMode ? 0.45 : 0.1} />
              </mesh>
              {[-3.4, 3.4].map((pz) => (
                <mesh key={`dp_${pz}`} position={[-half - 2.75, 1.9, pz]} castShadow>
                  <cylinderGeometry args={[0.14, 0.16, 3.8, 6]} />
                  <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
                </mesh>
              ))}
              {/* Warm glowing fairy bulbs */}
              {[-6, -3, 0, 3, 6].map((bz) => (
                <mesh key={bz} position={[-half - 3.6, 4.5, bz]}>
                  <sphereGeometry args={[0.18, 6, 6]} />
                  <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={nightMode ? 3 : 0.8} />
                </mesh>
              ))}
            </group>
          );
        }

        if (lm.type === 'speed_cam') {
          return (
            <group key={lm.id} position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
              <mesh position={[-half - 0.8, 4.0, 0]}>
                <cylinderGeometry args={[0.16, 0.2, 8.0, 6]} />
                <meshStandardMaterial color="#64748b" />
              </mesh>
              <mesh position={[-half * 0.45, 7.6, 0]}>
                <boxGeometry args={[half * 1.15, 0.35, 0.35]} />
                <meshStandardMaterial color="#94a3b8" />
              </mesh>
              {/* Camera pod */}
              <mesh position={[-half * 0.45, 7.2, 0.35]}>
                <boxGeometry args={[1.1, 0.55, 0.65]} />
                <meshStandardMaterial color="#1e293b" />
              </mesh>
              <mesh position={[-half * 0.45, 7.2, 0.7]}>
                <sphereGeometry args={[0.16, 8, 8]} />
                <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.0} />
              </mesh>
            </group>
          );
        }

        if (lm.type === 'signal') {
          const mats = signalMatsMap[lm.id];
          if (!mats) return null;
          return (
            <group key={lm.id} position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
              {/* White painted zebra stop line */}
              <mesh position={[-half * 0.5, 0.04, 2.0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[half * 0.92, 0.75]} />
                <meshBasicMaterial color="#f8fafc" />
              </mesh>
              {/* Gantry mast */}
              <mesh position={[-half - 0.8, 3.8, 0]}>
                <cylinderGeometry args={[0.2, 0.24, 7.6, 8]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <mesh position={[-half * 0.5, 7.1, 0]}>
                <boxGeometry args={[half * 1.1, 0.28, 0.28]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              {/* Signal housing */}
              <group position={[-half * 0.45, 6.4, 0.28]}>
                <mesh>
                  <boxGeometry args={[0.72, 1.85, 0.46]} />
                  <meshStandardMaterial color="#0f172a" />
                </mesh>
                <mesh position={[0, 0.52, 0.25]} material={mats.red}>
                  <circleGeometry args={[0.2, 14]} />
                </mesh>
                <mesh position={[0, 0, 0.25]} material={mats.yellow}>
                  <circleGeometry args={[0.2, 14]} />
                </mesh>
                <mesh position={[0, -0.52, 0.25]} material={mats.green}>
                  <circleGeometry args={[0.2, 14]} />
                </mesh>
              </group>
            </group>
          );
        }

        if (lm.type === 'tunnel') {
          const len = lm.lengthM ?? 150;
          const archCount = Math.ceil(len / 14);
          return (
            <group key={lm.id}>
              {Array.from({ length: archCount }).map((_, idx) => {
                const subS = s - len * 0.5 + idx * 14;
                const sf = spline.getFrameAtS(subS);
                const pitch = Math.asin(Math.max(-0.45, Math.min(0.45, sf.slope)));
                return (
                  <group
                    key={idx}
                    position={[sf.position.x, sf.position.y, sf.position.z]}
                    rotation={[pitch, sf.heading, 0, 'YXZ']}
                  >
                    {/* Left & right tunnel walls */}
                    <mesh position={[-half - 0.8, 4.2, 0]}>
                      <boxGeometry args={[1.6, 8.6, 14.8]} />
                      <meshStandardMaterial color="#334155" roughness={0.95} />
                    </mesh>
                    <mesh position={[half + 0.8, 4.2, 0]}>
                      <boxGeometry args={[1.6, 8.6, 14.8]} />
                      <meshStandardMaterial color="#334155" roughness={0.95} />
                    </mesh>
                    {/* Ceiling slab */}
                    <mesh position={[0, 8.3, 0]}>
                      <boxGeometry args={[half * 2 + 3.2, 1.4, 14.8]} />
                      <meshStandardMaterial color="#1e293b" roughness={0.92} />
                    </mesh>
                    {/* Warm sodium tunnel light strip */}
                    <mesh position={[0, 7.52, 0]}>
                      <boxGeometry args={[2.2, 0.14, 2.8]} />
                      <meshStandardMaterial color="#fb923c" emissive="#f97316" emissiveIntensity={2.6} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          );
        }

        if (lm.type === 'flyover') {
          const len = lm.lengthM ?? 120;
          const pillars = Math.ceil(len / 24);
          return (
            <group key={lm.id}>
              {Array.from({ length: pillars }).map((_, idx) => {
                const subS = s - len * 0.5 + idx * 24;
                const sf = spline.getFrameAtS(subS);
                const pitch = Math.asin(Math.max(-0.45, Math.min(0.45, sf.slope)));
                return (
                  <group
                    key={idx}
                    position={[sf.position.x, sf.position.y, sf.position.z]}
                    rotation={[pitch, sf.heading, 0, 'YXZ']}
                  >
                    <mesh position={[-half - 0.4, 1.1, 0]}>
                      <boxGeometry args={[0.6, 2.2, 23.4]} />
                      <meshStandardMaterial color="#94a3b8" roughness={0.75} />
                    </mesh>
                    <mesh position={[half + 0.4, 1.1, 0]}>
                      <boxGeometry args={[0.6, 2.2, 23.4]} />
                      <meshStandardMaterial color="#94a3b8" roughness={0.75} />
                    </mesh>
                  </group>
                );
              })}
            </group>
          );
        }

        return null;
      })}
    </group>
  );
};
