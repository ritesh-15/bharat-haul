import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality, TimeOfDay, WeatherType } from '../types/game';

interface WeatherFXProps {
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  snowMode: boolean;
  quality: GraphicsQuality;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}

interface SkyPreset {
  bg: string;
  fog: string;
  zenith: string;
  horizon: string;
  ground: string;
  sunColor: string;
  sunIntensity: number;
  ambient: number;
  hemiSky: string;
  hemiGround: string;
  cloudColor: string;
  sunPos: [number, number, number];
}

const SKY_PRESETS: Record<TimeOfDay, SkyPreset> = {
  morning: {
    bg: '#b9d8f0',
    fog: '#d1e1ef',
    zenith: '#3b82c4',
    horizon: '#fce6c6',
    ground: '#8f7d65',
    sunColor: '#ffe7c2',
    sunIntensity: 1.95,
    ambient: 0.54,
    hemiSky: '#c7e3ff',
    hemiGround: '#7a654a',
    cloudColor: '#fff5e6',
    sunPos: [90, 56, -70],
  },
  afternoon: {
    bg: '#68a6df',
    fog: '#b8d1e8',
    zenith: '#2563ab',
    horizon: '#cfe5f7',
    ground: '#87765a',
    sunColor: '#fff6e5',
    sunIntensity: 2.35,
    ambient: 0.56,
    hemiSky: '#b3d8ff',
    hemiGround: '#7c6244',
    cloudColor: '#f8fafc',
    sunPos: [60, 118, -45],
  },
  sunset: {
    bg: '#cf6f4a',
    fog: '#db8f68',
    zenith: '#2e2b5f',
    horizon: '#f97342',
    ground: '#4a3525',
    sunColor: '#ff964f',
    sunIntensity: 2.05,
    ambient: 0.44,
    hemiSky: '#f5a57a',
    hemiGround: '#4a3525',
    cloudColor: '#fdba74',
    sunPos: [-95, 24, -105],
  },
  night: {
    bg: '#070e1d',
    fog: '#0c1528',
    zenith: '#03060f',
    horizon: '#10203a',
    ground: '#070b14',
    sunColor: '#b5ccf2',
    sunIntensity: 0.55,
    ambient: 0.25,
    hemiSky: '#1e2d4a',
    hemiGround: '#0d111a',
    cloudColor: '#1f304d',
    sunPos: [-50, 82, -85],
  },
};

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uCloudColor;
  uniform float uCloudDensity;
  uniform float uTime;
  uniform float uIsNight;
  uniform float uOvercast;
  varying vec3 vWorldDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Smooth 3-stop sky dome gradient
    vec3 col;
    if (y >= 0.0) {
      float t = pow(clamp(y, 0.0, 1.0), 0.58);
      col = mix(uHorizonColor, uZenithColor, t);
    } else {
      float t = pow(clamp(-y, 0.0, 1.0), 0.45);
      col = mix(uHorizonColor, uGroundColor, t);
    }

    // Sun disc + Mie scattering halo (or pale moon at night)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float visAtten = 1.0 - uOvercast * 0.78;
    float halo = pow(sunDot, uIsNight > 0.5 ? 28.0 : 12.0) * (uIsNight > 0.5 ? 0.28 : 0.42) * visAtten;
    float discEdge = uIsNight > 0.5 ? 0.9991 : 0.9982;
    float disc = smoothstep(discEdge - 0.0012, discEdge + 0.0005, sunDot) * visAtten;
    col += uSunColor * (halo + disc * (uIsNight > 0.5 ? 1.15 : 1.55));

    // Drifting FBM clouds on upper dome with smooth horizon fade
    if (y > 0.02) {
      vec2 uv = dir.xz / (y + 0.16) * 1.45 + vec2(uTime * 0.014, uTime * 0.006);
      float n = fbm(uv);
      float cov = mix(0.56, 0.28, uCloudDensity);
      float cloud = smoothstep(cov, cov + 0.28, n);
      float horizonFade = smoothstep(0.02, 0.24, y);
      col = mix(col, uCloudColor, cloud * horizonFade * (0.42 + uOvercast * 0.48));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const WeatherFX: React.FC<WeatherFXProps> = ({ timeOfDay, weather, snowMode, quality, focusRef }) => {
  const preset = SKY_PRESETS[timeOfDay];
  const isRain = weather === 'rain';
  const isFog = weather === 'fog';
  const isSnow = isFog && snowMode;

  const fogColor = isFog
    ? timeOfDay === 'night' ? '#1c2432' : '#cbd5e1'
    : isRain
    ? timeOfDay === 'night' ? '#0b1220' : '#64748b'
    : preset.fog;
  const bgColor = isFog ? fogColor : isRain && timeOfDay !== 'night' ? '#516072' : preset.bg;
  const fogNear = isFog ? 28 : isRain ? 55 : 95;
  const fogFar = isFog ? 148 : isRain ? 245 : quality === 'low' ? 320 : 510;

  // Dynamic tracking shadow directional light & target moving with player truck
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const lightTarget = useMemo(() => new THREE.Object3D(), []);
  const skyMeshRef = useRef<THREE.Mesh>(null);
  const starsRef = useRef<THREE.Points>(null);
  const rainLinesRef = useRef<THREE.LineSegments>(null);
  const snowPointsRef = useRef<THREE.Points>(null);

  useEffect(() => {
    if (dirLightRef.current) {
      dirLightRef.current.target = lightTarget;
    }
  }, [lightTarget]);

  // Procedural Sky Dome shader material
  const skyGeo = useMemo(() => new THREE.SphereGeometry(520, 32, 18), []);
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color(preset.zenith) },
          uHorizonColor: { value: new THREE.Color(preset.horizon) },
          uGroundColor: { value: new THREE.Color(preset.ground) },
          uSunDir: { value: new THREE.Vector3(...preset.sunPos).normalize() },
          uSunColor: { value: new THREE.Color(preset.sunColor) },
          uCloudColor: { value: new THREE.Color(preset.cloudColor) },
          uCloudDensity: { value: 0.45 },
          uTime: { value: 0 },
          uIsNight: { value: 0 },
          uOvercast: { value: 0 },
        },
      }),
    // Recreated once; uniforms updated cleanly in useEffect
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    const overcast = isRain ? 0.92 : isFog ? 0.72 : 0;
    const zCol = new THREE.Color(preset.zenith);
    const hCol = new THREE.Color(preset.horizon);
    const cCol = new THREE.Color(preset.cloudColor);
    const fogTint = new THREE.Color(fogColor);
    if (overcast > 0) {
      zCol.lerp(fogTint, overcast * 0.72);
      hCol.lerp(fogTint, overcast * 0.85);
      cCol.lerp(fogTint, overcast * 0.55);
    }
    skyMat.uniforms.uZenithColor.value.copy(zCol);
    skyMat.uniforms.uHorizonColor.value.copy(hCol);
    skyMat.uniforms.uGroundColor.value.set(preset.ground);
    skyMat.uniforms.uSunDir.value.set(...preset.sunPos).normalize();
    skyMat.uniforms.uSunColor.value.set(preset.sunColor);
    skyMat.uniforms.uCloudColor.value.copy(cCol);
    skyMat.uniforms.uCloudDensity.value = isRain ? 0.95 : isFog ? 0.75 : timeOfDay === 'morning' ? 0.5 : 0.42;
    skyMat.uniforms.uIsNight.value = timeOfDay === 'night' ? 1 : 0;
    skyMat.uniforms.uOvercast.value = overcast;
  }, [skyMat, preset, fogColor, isRain, isFog, timeOfDay]);

  // Clear-night starfield
  const starGeo = useMemo(() => {
    const count = quality === 'low' ? 280 : 560;
    const rand = seededRand(88019);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.08 + rand() * 0.92);
      const r = 470 + rand() * 20;
      pos[i * 3 + 0] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [quality]);

  const starMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#e2e8f0',
        size: 2.0,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  // Slanted monsoon rain streaks (LineSegments)
  const rainCount = isRain ? (quality === 'low' ? 420 : 880) : 0;
  const rainGeo = useMemo(() => {
    if (rainCount === 0) return null;
    const rand = seededRand(12041);
    const arr = new Float32Array(rainCount * 2 * 3);
    for (let i = 0; i < rainCount; i++) {
      const x = (rand() - 0.5) * 68;
      const y = rand() * 28;
      const z = (rand() - 0.5) * 68;
      const idx = i * 6;
      arr[idx + 0] = x;
      arr[idx + 1] = y;
      arr[idx + 2] = z;
      arr[idx + 3] = x + 0.24;
      arr[idx + 4] = y + 1.35;
      arr[idx + 5] = z + 0.42;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, [rainCount]);

  const rainMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: timeOfDay === 'night' ? '#94a3b8' : '#cbd5e1',
        transparent: true,
        opacity: timeOfDay === 'night' ? 0.36 : 0.48,
        depthWrite: false,
      }),
    [timeOfDay]
  );

  // Himalayan snowfall (Points)
  const snowCount = isSnow ? (quality === 'low' ? 320 : 700) : 0;
  const snowGeo = useMemo(() => {
    if (snowCount === 0) return null;
    const rand = seededRand(44923);
    const arr = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      arr[i * 3 + 0] = (rand() - 0.5) * 65;
      arr[i * 3 + 1] = rand() * 28;
      arr[i * 3 + 2] = (rand() - 0.5) * 65;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, [snowCount]);

  const snowMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#f8fafc',
        size: 0.34,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      skyGeo.dispose();
      skyMat.dispose();
    };
  }, [skyGeo, skyMat]);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      starMat.dispose();
    };
  }, [starGeo, starMat]);

  useEffect(() => {
    return () => {
      rainGeo?.dispose();
    };
  }, [rainGeo]);

  useEffect(() => {
    return () => {
      rainMat.dispose();
    };
  }, [rainMat]);

  useEffect(() => {
    return () => {
      snowGeo?.dispose();
    };
  }, [snowGeo]);

  useEffect(() => {
    return () => {
      snowMat.dispose();
    };
  }, [snowMat]);

  useFrame((_, delta) => {
    const dt = Math.min(0.05, delta);
    const fx = focusRef.current.x;
    const fy = focusRef.current.y;
    const fz = focusRef.current.z;

    skyMat.uniforms.uTime.value += dt;

    // Move sky dome & clear-night stars with player camera focus
    if (skyMeshRef.current) {
      skyMeshRef.current.position.set(fx, fy, fz);
    }
    if (starsRef.current) {
      starsRef.current.position.set(fx, fy, fz);
    }

    // Track directional shadow frustum & target with the player truck so shadows never vanish past 60m!
    if (dirLightRef.current) {
      lightTarget.position.set(fx, fy, fz);
      lightTarget.updateMatrixWorld();
      dirLightRef.current.position.set(fx + preset.sunPos[0], fy + preset.sunPos[1], fz + preset.sunPos[2]);
    }

    // Update slanted rain streaks
    if (rainLinesRef.current && rainCount > 0) {
      rainLinesRef.current.position.set(fx, fy, fz);
      const pos = rainLinesRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const fall = 36 * dt;
      const windX = 5.4 * dt;
      const windZ = 9.0 * dt;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        let x = arr[idx + 0] - windX;
        let y = arr[idx + 1] - fall;
        let z = arr[idx + 2] - windZ;
        if (y < -1) {
          y = 26.5 + (i % 7) * 0.35;
        }
        if (x < -34) x += 68;
        if (z < -34) z += 68;
        arr[idx + 0] = x;
        arr[idx + 1] = y;
        arr[idx + 2] = z;
        arr[idx + 3] = x + 0.24;
        arr[idx + 4] = y + 1.35;
        arr[idx + 5] = z + 0.42;
      }
      pos.needsUpdate = true;
    }

    // Update Himalayan snowfall
    if (snowPointsRef.current && snowCount > 0) {
      snowPointsRef.current.position.set(fx, fy, fz);
      const pos = snowPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const fall = 5.2 * dt;
      for (let i = 0; i < snowCount; i++) {
        let y = arr[i * 3 + 1] - fall;
        if (y < -1) y = 27;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 0] += Math.sin(y * 0.4 + i) * dt * 1.2;
      }
      pos.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <ambientLight intensity={isRain ? preset.ambient * 0.72 : preset.ambient} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, 0.78]} />

      <primitive object={lightTarget} />
      <directionalLight
        ref={dirLightRef}
        position={preset.sunPos}
        intensity={isRain ? preset.sunIntensity * 0.45 : preset.sunIntensity}
        color={preset.sunColor}
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-65}
        shadow-camera-right={65}
        shadow-camera-top={65}
        shadow-camera-bottom={-65}
        shadow-camera-near={10}
        shadow-camera-far={260}
        shadow-bias={-0.0005}
      />

      {/* Procedural Sky Dome with gradient, sun/moon Mie glow & drifting clouds */}
      <mesh ref={skyMeshRef} geometry={skyGeo} material={skyMat} frustumCulled={false} renderOrder={-10} />

      {/* Clear-night starfield */}
      {timeOfDay === 'night' && weather === 'clear' && (
        <points ref={starsRef} geometry={starGeo} material={starMat} frustumCulled={false} />
      )}

      {/* Slanted monsoon rain streaks */}
      {rainGeo && rainCount > 0 && (
        <lineSegments ref={rainLinesRef} geometry={rainGeo} material={rainMat} frustumCulled={false} />
      )}

      {/* Himalayan snowfall */}
      {snowGeo && snowCount > 0 && (
        <points ref={snowPointsRef} geometry={snowGeo} material={snowMat} frustumCulled={false} />
      )}
    </>
  );
};
