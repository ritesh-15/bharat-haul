import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getLighthouseTexture } from '../textures/canvasTextures';
import type { RoadSpline } from '../engine/spline';
import type { GraphicsQuality, TimeOfDay, WeatherType } from '../types/game';
import { getSkirtY } from './BiomeBuildings';

interface KonkanOceanProps {
  spline: RoadSpline;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  quality: GraphicsQuality;
}

const OCEAN_VERT = /* glsl */ `
  attribute float aShore;
  uniform float uTime;
  varying float vShore;
  varying float vWaveH;
  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;

  void main() {
    vShore = aShore;
    vec3 p = position;
    vec4 wpBase = modelMatrix * vec4(p, 1.0);
    float wx = wpBase.x;
    float wz = wpBase.z;

    // Layered rolling Arabian Sea swells
    float w1 = sin(wx * 0.045 + uTime * 1.15) * cos(wz * 0.032 + uTime * 0.85) * 0.58;
    float w2 = sin((wx * 0.09 - wz * 0.075) + uTime * 1.75) * 0.28;
    float w3 = cos(wz * 0.14 + uTime * 2.1) * 0.14;
    float h = w1 + w2 + w3;
    p.y += h;
    vWaveH = h;

    // Analytic wave surface normal
    float dhdx = cos(wx * 0.045 + uTime * 1.15) * 0.045 * cos(wz * 0.032 + uTime * 0.85) * 0.58
               + cos((wx * 0.09 - wz * 0.075) + uTime * 1.75) * 0.09 * 0.28;
    float dhdz = sin(wx * 0.045 + uTime * 1.15) * (-sin(wz * 0.032 + uTime * 0.85)) * 0.032 * 0.58
               - cos((wx * 0.09 - wz * 0.075) + uTime * 1.75) * 0.075 * 0.28
               - sin(wz * 0.14 + uTime * 2.1) * 0.14 * 0.14;
    vWaveNormal = normalize(vec3(-dhdx * 2.4, 1.0, -dhdz * 2.4));

    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAG = /* glsl */ `
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform float uSunSpecScale;
  varying float vShore;
  varying float vWaveH;
  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;

  void main() {
    vec3 N = normalize(vWaveNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uSunDir);

    float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0001), 3.2);
    vec3 col = mix(uDeepColor, uShallowColor, clamp(vShore * 0.85 + 0.12 + vWaveH * 0.18, 0.0, 1.0));

    // Sky reflection sheen
    col = mix(col, uFogColor * 0.92 + uShallowColor * 0.25, fresnel * 0.45);

    // Golden sunset / daylight sun glitter specular (GLSL ES 1.00 safe pow clamp)
    vec3 R = reflect(-L, N);
    float spec = pow(max(dot(R, V), 0.0001), 88.0) * uSunSpecScale;
    col += uSunColor * spec;

    // Animated white shoreline surf foam lapping against Konkan breakwaters
    float foamBand = sin(vShore * 18.0 - uTime * 3.1 + sin(vWorldPos.z * 0.08) * 1.4);
    float foamMask = smoothstep(0.55, 0.88, vShore) * smoothstep(0.15, 0.82, foamBand);
    float crestFoam = smoothstep(0.68, 0.96, vWaveH) * 0.26;
    col = mix(col, vec3(0.92, 0.96, 1.0), clamp(foamMask * 0.72 + crestFoam, 0.0, 0.85));

    // Seamless scene fog
    float dist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, dist);
    col = mix(col, uFogColor, fogFactor);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const OCEAN_PALETTES: Record<
  TimeOfDay,
  { deep: string; shallow: string; sun: string; sunDir: [number, number, number]; fog: string; spec: number }
> = {
  morning: {
    deep: '#0a4a75',
    shallow: '#148ea8',
    sun: '#ffe7c2',
    sunDir: [90, 56, -70],
    fog: '#d1e1ef',
    spec: 1.05,
  },
  afternoon: {
    deep: '#074578',
    shallow: '#0f9ab5',
    sun: '#fff6e5',
    sunDir: [60, 118, -45],
    fog: '#b8d1e8',
    spec: 1.25,
  },
  sunset: {
    deep: '#0e2d52',
    shallow: '#1d6b80',
    sun: '#ff964f',
    sunDir: [-95, 24, -105],
    fog: '#db8f68',
    spec: 1.65,
  },
  night: {
    deep: '#030d1f',
    shallow: '#082036',
    sun: '#b5ccf2',
    sunDir: [-50, 82, -85],
    fog: '#0c1528',
    spec: 0.55,
  },
};

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Konkan Coastal Sea Highway (NH-66) hero scenery:
 * - Animated GLSL Arabian Sea ocean plane with shoreline surf foam & sunset sun-glitter
 * - Concrete tetrapod breakwater seawalls (skipping sea_bridge span)
 * - Leaning curved coconut palms
 * - Ratnagiri red/white striped lighthouse with rotating light beam
 * - Bobbing colorful Konkani fishing trawlers
 * - Cable-stayed Jaigad Sea Link bridge with twin A-frame pylons, stay cables & piers
 */
export const KonkanOcean: React.FC<KonkanOceanProps> = ({ spline, timeOfDay, weather, quality }) => {
  const half = spline.totalHalfWidth;
  const lighthouseTex = useMemo(() => getLighthouseTexture(), []);
  const beaconBeamRef = useRef<THREE.Group>(null);
  const beaconBulbMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const boatRefs = useRef<Array<THREE.Group | null>>([]);
  const clockRef = useRef(0);

  const bridgeLm = useMemo(
    () => spline.route.landmarks.find((l) => l.type === 'sea_bridge') ?? null,
    [spline.route.landmarks]
  );
  const bridgeS = bridgeLm ? bridgeLm.ratio * spline.totalLength : -9999;
  const bridgeHalfLen = bridgeLm ? (bridgeLm.lengthM ?? 480) * 0.5 : 0;

  // 1. Custom Arabian Sea GLSL Plane Geometry with vertex `aShore` attribute
  const oceanGeo = useMemo(() => {
    const segX = quality === 'low' ? 42 : 68;
    const segZ = quality === 'low' ? 68 : 104;
    const width = 1480;
    const length = spline.totalLength + 1600;
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    // Shift seaward (-X) while still reaching underneath the sea bridge up to the eastern cliff line
    geo.translate(-480, -10.0, -spline.totalLength * 0.5);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const shore = new Float32Array(pos.count);
    const frameStep = Math.max(4, Math.floor(spline.frames.length / 90));

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      let bestDist = Infinity;
      let bestSide = -1;
      for (let k = 0; k < spline.frames.length; k += frameStep) {
        const f = spline.frames[k];
        const dx = vx - f.position.x;
        const dz = vz - f.position.z;
        const d = Math.hypot(dx, dz);
        if (d < bestDist) {
          bestDist = d;
          bestSide = dx * f.right.x + dz * f.right.z;
        }
      }
      // Shore foam ramps cleanly near left seawall edge (~half + 14..42m)
      const distFromSeawall = Math.abs(bestSide + (half + 18));
      const foam = bestSide < half + 32 ? Math.max(0, 1 - distFromSeawall / 42) : 0;
      shore[i] = foam;
    }

    geo.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
    return geo;
  }, [spline, half, quality]);

  const oceanMat = useMemo(() => {
    const pal = OCEAN_PALETTES[timeOfDay];
    return new THREE.ShaderMaterial({
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(pal.deep) },
        uShallowColor: { value: new THREE.Color(pal.shallow) },
        uSunColor: { value: new THREE.Color(pal.sun) },
        uSunDir: { value: new THREE.Vector3(...pal.sunDir).normalize() },
        uFogColor: { value: new THREE.Color(pal.fog) },
        uFogNear: { value: 95 },
        uFogFar: { value: 510 },
        uSunSpecScale: { value: pal.spec },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const pal = OCEAN_PALETTES[timeOfDay];
    const fogColor =
      weather === 'fog'
        ? timeOfDay === 'night' ? '#1c2432' : '#cbd5e1'
        : weather === 'rain'
        ? timeOfDay === 'night' ? '#0b1220' : '#64748b'
        : pal.fog;
    oceanMat.uniforms.uDeepColor.value.set(pal.deep);
    oceanMat.uniforms.uShallowColor.value.set(pal.shallow);
    oceanMat.uniforms.uSunColor.value.set(pal.sun);
    oceanMat.uniforms.uSunDir.value.set(...pal.sunDir).normalize();
    oceanMat.uniforms.uFogColor.value.set(fogColor);
    oceanMat.uniforms.uFogNear.value = weather === 'fog' ? 28 : weather === 'rain' ? 55 : 95;
    oceanMat.uniforms.uFogFar.value = weather === 'fog' ? 148 : weather === 'rain' ? 245 : quality === 'low' ? 320 : 510;
    oceanMat.uniforms.uSunSpecScale.value = weather === 'clear' ? pal.spec : pal.spec * 0.25;
  }, [oceanMat, timeOfDay, weather, quality]);

  // 2. Tetrapods & Coconut Palms InstancedMesh data
  const tetrapods = useMemo(() => {
    const rand = seededRand(6601);
    const list: Array<{ x: number; y: number; z: number; rx: number; ry: number; rz: number; s: number }> = [];
    for (let s = 40; s < spline.totalLength - 40; s += quality === 'low' ? 18 : 11) {
      if (bridgeLm && Math.abs(s - bridgeS) < bridgeHalfLen + 22) continue;
      const f = spline.getFrameAtS(s);
      const lat = -(half + 14 + rand() * 8);
      list.push({
        x: f.position.x + f.right.x * lat,
        y: -9.2 + rand() * 1.1,
        z: f.position.z + f.right.z * lat,
        rx: rand() * Math.PI,
        ry: rand() * Math.PI * 2,
        rz: rand() * Math.PI,
        s: 1.55 + rand() * 0.85,
      });
    }
    return list;
  }, [spline, half, bridgeLm, bridgeS, bridgeHalfLen, quality]);

  const palms = useMemo(() => {
    const rand = seededRand(6609);
    const list: Array<{ x: number; y: number; z: number; leanX: number; leanZ: number; rot: number; h: number }> = [];
    const blocked = (s: number) => {
      const r = s / spline.totalLength;
      if (r < 0.04 || r > 0.95) return true;
      return spline.route.landmarks.some((lm) => {
        const lmS = lm.ratio * spline.totalLength;
        const pad = lm.type === 'sea_bridge' ? (lm.lengthM ?? 480) * 0.5 + 32 : 85;
        return Math.abs(s - lmS) < pad;
      });
    };
    for (let s = 90; s < spline.totalLength - 90; s += quality === 'low' ? 44 : 28) {
      if (blocked(s)) continue;
      const f = spline.getFrameAtS(s);
      for (const side of [-1, 1] as const) {
        if (side === -1 && rand() > 0.68) continue;
        const dist = side === -1 ? 6.5 + rand() * 5.5 : 6.0 + rand() * 18;
        const baseY = getSkirtY(spline.route, side, dist);
        const lat = side * (half + dist);
        list.push({
          x: f.position.x + f.right.x * lat,
          y: f.position.y + baseY - 0.15,
          z: f.position.z + f.right.z * lat,
          leanX: (rand() - 0.5) * 0.14,
          leanZ: side === -1 ? 0.24 + rand() * 0.14 : (rand() - 0.5) * 0.16,
          rot: f.heading + (rand() - 0.5) * 0.8,
          h: 6.5 + rand() * 3.8,
        });
      }
    }
    return list;
  }, [spline, half, quality]);

  // 3. Ratnagiri Coastal Lighthouse placement (just past northern bridge end on left headland!)
  const lighthouse = useMemo(() => {
    const f = spline.getFrameAtS(0.61 * spline.totalLength);
    const lat = -(half + 44);
    return {
      x: f.position.x + f.right.x * lat,
      z: f.position.z + f.right.z * lat,
    };
  }, [spline, half]);

  // 4. Bobbing Konkani Fishing Trawlers
  const boats = useMemo(() => {
    const rand = seededRand(6641);
    const hullCols = ['#0284c7', '#dc2626', '#16a34a', '#ea580c', '#1d4ed8', '#0f766e', '#ca8a04'];
    return [0.14, 0.26, 0.39, 0.48, 0.55, 0.72, 0.83].map((r, i) => {
      const f = spline.getFrameAtS(r * spline.totalLength);
      const lat = -(half + 75 + rand() * 125);
      return {
        x: f.position.x + f.right.x * lat,
        z: f.position.z + f.right.z * lat,
        rot: rand() * Math.PI * 2,
        hull: hullCols[i % hullCols.length],
        phase: rand() * Math.PI * 2,
      };
    });
  }, [spline, half]);

  // 5. Cable-stayed Sea Bridge (kk_bridge) piers, twin A-frame pylons, parapets & steel stay cables
  const bridgeData = useMemo(() => {
    if (!bridgeLm) return null;
    const len = bridgeLm.lengthM ?? 480;
    const center = bridgeLm.ratio * spline.totalLength;
    const fMid = spline.getFrameAtS(center);

    const piers: Array<{ x: number; y: number; z: number; h: number; rot: number }> = [];
    for (let off = -len * 0.44; off <= len * 0.44; off += 70) {
      const pf = spline.getFrameAtS(center + off);
      const pierTop = pf.position.y - 0.3;
      piers.push({ x: pf.position.x, y: (-13 + pierTop) * 0.5, z: pf.position.z, h: pierTop + 13, rot: pf.heading });
    }

    const pylonOffsets = [-115, 115];
    const pylons = pylonOffsets.map((off) => {
      const pf = spline.getFrameAtS(center + off);
      return { s: center + off, frame: pf };
    });

    const abutments = [-len * 0.5 - 4, len * 0.5 + 4].map((off) => {
      const af = spline.getFrameAtS(center + off);
      return { x: af.position.x, z: af.position.z, topY: af.position.y - 0.1, rot: af.heading };
    });

    const parapetSegs: Array<{ x: number; y: number; z: number; rot: number; pitch: number }> = [];
    for (let off = -len * 0.5; off <= len * 0.5; off += 18) {
      const pf = spline.getFrameAtS(center + off);
      parapetSegs.push({
        x: pf.position.x,
        y: pf.position.y,
        z: pf.position.z,
        rot: pf.heading,
        pitch: Math.asin(Math.max(-0.4, Math.min(0.4, pf.slope))),
      });
    }

    // Fanning steel stay cables as single crisp LineSegments geometry
    const cablePositions: number[] = [];
    pylons.forEach(({ s: ps, frame: pf }) => {
      const topY = pf.position.y + 42;
      for (const side of [-1, 1]) {
        const ax = pf.position.x + pf.right.x * side * 0.8;
        const az = pf.position.z + pf.right.z * side * 0.8;
        for (let k = 1; k <= 6; k++) {
          for (const dir of [-1, 1]) {
            const anchorS = ps + dir * k * 18;
            const af = spline.getFrameAtS(anchorS);
            const dx = af.position.x + af.right.x * side * (half + 0.5);
            const dz = af.position.z + af.right.z * side * (half + 0.5);
            cablePositions.push(ax, topY - (k - 1) * 2.2, az, dx, af.position.y + 1.0, dz);
          }
        }
      }
    });
    const cableGeo = new THREE.BufferGeometry();
    cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePositions, 3));
    const cableMat = new THREE.LineBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.78 });

    return { center, fMid, piers, pylons, abutments, parapetSegs, cableGeo, cableMat };
  }, [bridgeLm, spline, half]);

  // Disposable geometries/materials cleanup
  const tetraGeo = useMemo(() => new THREE.OctahedronGeometry(1, 0), []);
  const tetraMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.94 }), []);
  const trunkGeo = useMemo(() => new THREE.CylinderGeometry(0.18, 0.34, 1, 6), []);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6d4c3d', roughness: 0.95 }), []);
  const frondGeo = useMemo(() => new THREE.ConeGeometry(2.6, 1.5, 6), []);
  const frondMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2f6b2f', roughness: 0.88 }), []);

  useEffect(() => {
    return () => {
      oceanGeo.dispose();
      oceanMat.dispose();
      tetraGeo.dispose();
      tetraMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      frondGeo.dispose();
      frondMat.dispose();
      bridgeData?.cableGeo.dispose();
      bridgeData?.cableMat.dispose();
    };
  }, [oceanGeo, oceanMat, tetraGeo, tetraMat, trunkGeo, trunkMat, frondGeo, frondMat, bridgeData]);

  // Populate InstancedMeshes once
  const tetraRef = useRef<THREE.InstancedMesh>(null);
  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const frondRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (tetraRef.current && tetrapods.length > 0) {
      tetrapods.forEach((t, i) => {
        dummy.position.set(t.x, t.y, t.z);
        dummy.rotation.set(t.rx, t.ry, t.rz);
        dummy.scale.set(t.s, t.s * 0.72, t.s);
        dummy.updateMatrix();
        tetraRef.current!.setMatrixAt(i, dummy.matrix);
      });
      tetraRef.current.instanceMatrix.needsUpdate = true;
    }

    if (trunkRef.current && frondRef.current && palms.length > 0) {
      palms.forEach((p, i) => {
        dummy.position.set(p.x, p.y + p.h * 0.48, p.z);
        dummy.rotation.set(p.leanX, p.rot, p.leanZ);
        dummy.scale.set(1, p.h, 1);
        dummy.updateMatrix();
        trunkRef.current!.setMatrixAt(i, dummy.matrix);

        // Crown offset matching palm lean tip
        const tipX = p.x - Math.sin(p.leanZ) * p.h * 0.45 * Math.cos(p.rot);
        const tipZ = p.z + Math.sin(p.leanZ) * p.h * 0.45 * Math.sin(p.rot);
        dummy.position.set(tipX, p.y + p.h * 0.96, tipZ);
        dummy.rotation.set(p.leanX * 0.5, p.rot, p.leanZ * 0.4);
        dummy.scale.set(1.15, 0.9, 1.15);
        dummy.updateMatrix();
        frondRef.current!.setMatrixAt(i, dummy.matrix);
      });
      trunkRef.current.instanceMatrix.needsUpdate = true;
      frondRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [tetrapods, palms]);

  // Animate ocean swells, rotating lighthouse beam & bobbing boats (zero setState/alloc!)
  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    clockRef.current += dt;
    const t = clockRef.current;
    oceanMat.uniforms.uTime.value = t;

    if (beaconBeamRef.current) {
      beaconBeamRef.current.rotation.y += dt * 0.85;
    }
    if (beaconBulbMatRef.current) {
      beaconBulbMatRef.current.emissiveIntensity = 1.6 + Math.sin(t * 4.5) * 0.4;
    }
    for (let i = 0; i < boats.length; i++) {
      const bGroup = boatRefs.current[i];
      if (!bGroup) continue;
      const b = boats[i];
      bGroup.position.y = -9.5 + Math.sin(t * 1.4 + b.phase) * 0.45;
      bGroup.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.08;
      bGroup.rotation.x = Math.cos(t * 0.9 + b.phase) * 0.05;
    }
  });

  const beamOpacity = timeOfDay === 'night' ? 0.24 : timeOfDay === 'sunset' ? 0.16 : 0.07;

  return (
    <group>
      {/* Animated GLSL Arabian Sea */}
      <mesh geometry={oceanGeo} material={oceanMat} />

      {/* Concrete tetrapod seawall breakwaters */}
      {tetrapods.length > 0 && (
        <instancedMesh ref={tetraRef} args={[tetraGeo, tetraMat, tetrapods.length]} />
      )}

      {/* Leaning coastal coconut palms */}
      {palms.length > 0 && (
        <>
          <instancedMesh ref={trunkRef} args={[trunkGeo, trunkMat, palms.length]} castShadow />
          <instancedMesh ref={frondRef} args={[frondGeo, frondMat, palms.length]} castShadow />
        </>
      )}

      {/* Ratnagiri Coastal Lighthouse with rotating additive beam */}
      <group position={[lighthouse.x, 0, lighthouse.z]}>
        {/* Rocky basalt headland base anchored deep below sea level */}
        <mesh position={[0, -7.8, 0]}>
          <cylinderGeometry args={[8.5, 13.5, 9.2, 10]} />
          <meshStandardMaterial color="#44403c" roughness={0.96} />
        </mesh>
        {/* Red/white striped tapered tower */}
        <mesh position={[0, 8.8, 0]} castShadow>
          <cylinderGeometry args={[2.3, 3.8, 25.0, 14]} />
          <meshStandardMaterial map={lighthouseTex} roughness={0.62} />
        </mesh>
        {/* Balcony ring */}
        <mesh position={[0, 21.3, 0]}>
          <cylinderGeometry args={[3.3, 2.9, 1.1, 14]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        {/* Glowing lantern glass dome */}
        <mesh position={[0, 23.2, 0]}>
          <cylinderGeometry args={[1.9, 1.9, 2.8, 12]} />
          <meshStandardMaterial
            ref={beaconBulbMatRef}
            color="#fef9c3"
            emissive="#facc15"
            emissiveIntensity={2.0}
          />
        </mesh>
        <mesh position={[0, 25.2, 0]}>
          <coneGeometry args={[2.25, 2.1, 12]} />
          <meshStandardMaterial color="#dc2626" roughness={0.45} />
        </mesh>
        {/* Rotating dual additive lighthouse light beam cones */}
        <group ref={beaconBeamRef} position={[0, 23.4, 0]}>
          <mesh position={[0, 0, -24]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[5.5, 48, 12, 1, true]} />
            <meshBasicMaterial
              color="#fef08a"
              transparent
              opacity={beamOpacity}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0, 24]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[5.5, 48, 12, 1, true]} />
            <meshBasicMaterial
              color="#fef08a"
              transparent
              opacity={beamOpacity}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      </group>

      {/* Bobbing Konkani fishing trawlers */}
      {boats.map((b, i) => (
        <group
          key={`boat_${i}`}
          ref={(el) => {
            boatRefs.current[i] = el;
          }}
          position={[b.x, -9.5, b.z]}
          rotation={[0, b.rot, 0]}
        >
          <mesh position={[0, 0.7, 0]}>
            <boxGeometry args={[3.4, 1.8, 9.2]} />
            <meshStandardMaterial color={b.hull} roughness={0.65} />
          </mesh>
          <mesh position={[0, 2.2, 1.1]}>
            <boxGeometry args={[2.4, 1.8, 3.0]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.7} />
          </mesh>
          <mesh position={[0, 4.1, -1.8]}>
            <cylinderGeometry args={[0.12, 0.16, 6.2, 6]} />
            <meshStandardMaterial color="#78350f" />
          </mesh>
        </group>
      ))}

      {/* Cable-Stayed Jaigad Sea Link Bridge */}
      {bridgeData && (
        <group>
          {/* Concrete side piers plunging beneath waves */}
          {bridgeData.piers.map((p, i) => (
            <group key={`pr_${i}`} position={[p.x, p.y, p.z]} rotation={[0, p.rot, 0]}>
              <mesh position={[-(half - 1.2), 0, 0]}>
                <boxGeometry args={[2.6, p.h, 3.4]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.85} />
              </mesh>
              <mesh position={[half - 1.2, 0, 0]}>
                <boxGeometry args={[2.6, p.h, 3.4]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.85} />
              </mesh>
            </group>
          ))}

          {/* Concrete sea bridge side parapets */}
          {bridgeData.parapetSegs.map((seg, i) => (
            <group key={`bp_${i}`} position={[seg.x, seg.y, seg.z]} rotation={[seg.pitch, seg.rot, 0, 'YXZ']}>
              <mesh position={[-half - 0.55, 0.75, 0]}>
                <boxGeometry args={[0.9, 1.5, 18.4]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.72} />
              </mesh>
              <mesh position={[half + 0.55, 0.75, 0]}>
                <boxGeometry args={[0.9, 1.5, 18.4]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.72} />
              </mesh>
            </group>
          ))}

          {/* Concrete bridge end abutment blocks tying deck cleanly into coastal cliffs */}
          {bridgeData.abutments.map((ab, i) => {
            const h = ab.topY + 13;
            return (
              <group key={`ab_${i}`} position={[ab.x, (-13 + ab.topY) * 0.5, ab.z]} rotation={[0, ab.rot, 0]}>
                <mesh>
                  <boxGeometry args={[half * 2 + 5.6, h, 9.0]} />
                  <meshStandardMaterial color="#64748b" roughness={0.92} />
                </mesh>
              </group>
            );
          })}

          {/* Twin white A-frame cable-stayed pylons straddling highway cleanly (inner edge > half!) */}
          {bridgeData.pylons.map((py, i) => {
            const pylonBaseTop = py.frame.position.y - 0.05;
            const pierH = pylonBaseTop + 13;
            return (
              <group
                key={`pyl_${i}`}
                position={[py.frame.position.x, py.frame.position.y, py.frame.position.z]}
                rotation={[0, py.frame.heading, 0]}
              >
                {/* Dedicated twin concrete sea piers directly under each pylon leg (y = -13m..deck!) */}
                <mesh position={[-(half + 2.2), (-13 - 0.05) * 0.5, 0]}>
                  <boxGeometry args={[3.4, pierH, 4.8]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.86} />
                </mesh>
                <mesh position={[half + 2.2, (-13 - 0.05) * 0.5, 0]}>
                  <boxGeometry args={[3.4, pierH, 4.8]} />
                  <meshStandardMaterial color="#94a3b8" roughness={0.86} />
                </mesh>
                {/* Left & right sloped A-frame legs (innerX >= 11.31m > half 11.0m at y=3.85m & deck!) */}
                <mesh position={[-(half + 3.2) * 0.58, 22, 0]} rotation={[0, 0, -0.23]} castShadow>
                  <boxGeometry args={[2.2, 48, 3.2]} />
                  <meshStandardMaterial color="#f1f5f9" roughness={0.48} />
                </mesh>
                <mesh position={[(half + 3.2) * 0.58, 22, 0]} rotation={[0, 0, 0.23]} castShadow>
                  <boxGeometry args={[2.2, 48, 3.2]} />
                  <meshStandardMaterial color="#f1f5f9" roughness={0.48} />
                </mesh>
                {/* Upper cross-beam */}
                <mesh position={[0, 29, 0]}>
                  <boxGeometry args={[10.8, 2.2, 2.8]} />
                  <meshStandardMaterial color="#f1f5f9" roughness={0.5} />
                </mesh>
                {/* Spire finial + red aviation warning beacon */}
                <mesh position={[0, 44.5, 0]}>
                  <boxGeometry args={[3.4, 6.2, 3.0]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.4} />
                </mesh>
                <mesh position={[0, 48.2, 0]}>
                  <sphereGeometry args={[0.72, 8, 8]} />
                  <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={3.2} />
                </mesh>
              </group>
            );
          })}

          {/* Fanning diagonal steel stay cables */}
          <lineSegments geometry={bridgeData.cableGeo} material={bridgeData.cableMat} />
        </group>
      )}
    </group>
  );
};
