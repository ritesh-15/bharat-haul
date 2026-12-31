import React, { useMemo, useRef } from 'react';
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

const SKY_PRESETS: Record<
  TimeOfDay,
  { bg: string; fog: string; sunColor: string; sunIntensity: number; ambient: number; hemiSky: string; hemiGround: string; sunPos: [number, number, number] }
> = {
  morning: {
    bg: '#b9d8f0',
    fog: '#cfe0ee',
    sunColor: '#ffe7c2',
    sunIntensity: 1.9,
    ambient: 0.52,
    hemiSky: '#c7e3ff',
    hemiGround: '#7a654a',
    sunPos: [90, 62, 60],
  },
  afternoon: {
    bg: '#68a6df',
    fog: '#b8d1e8',
    sunColor: '#fff6e5',
    sunIntensity: 2.35,
    ambient: 0.55,
    hemiSky: '#b3d8ff',
    hemiGround: '#7c6244',
    sunPos: [60, 120, 40],
  },
  sunset: {
    bg: '#cf6f4a',
    fog: '#d98a64',
    sunColor: '#ff964f',
    sunIntensity: 2.0,
    ambient: 0.42,
    hemiSky: '#f5a57a',
    hemiGround: '#4a3525',
    sunPos: [-110, 28, -90],
  },
  night: {
    bg: '#070e1d',
    fog: '#0c1528',
    sunColor: '#9fb8e8',
    sunIntensity: 0.48,
    ambient: 0.24,
    hemiSky: '#1e2d4a',
    hemiGround: '#0d111a',
    sunPos: [-50, 85, -40],
  },
};

export const WeatherFX: React.FC<WeatherFXProps> = ({ timeOfDay, weather, snowMode, quality, focusRef }) => {
  const preset = SKY_PRESETS[timeOfDay];
  const fogColor = weather === 'fog' ? (timeOfDay === 'night' ? '#1c2432' : '#cbd5e1') : weather === 'rain' ? (timeOfDay === 'night' ? '#0b1220' : '#64748b') : preset.fog;
  const bgColor = weather === 'fog' ? fogColor : weather === 'rain' && timeOfDay !== 'night' ? '#516072' : preset.bg;
  const fogNear = weather === 'fog' ? 28 : weather === 'rain' ? 55 : 95;
  const fogFar = weather === 'fog' ? 145 : weather === 'rain' ? 240 : quality === 'low' ? 320 : 480;

  const particleCount = weather === 'rain' ? (quality === 'low' ? 450 : 950) : weather === 'fog' && snowMode ? (quality === 'low' ? 320 : 700) : 0;

  const rainGeo = useMemo(() => {
    if (particleCount === 0) return null;
    const arr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      arr[i * 3 + 0] = (Math.random() - 0.5) * 65;
      arr[i * 3 + 1] = Math.random() * 28;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 65;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return geo;
  }, [particleCount]);

  const pointsRef = useRef<THREE.Points>(null);

  useFrame((_, delta) => {
    if (!pointsRef.current || particleCount === 0) return;
    const dt = Math.min(0.05, delta);
    pointsRef.current.position.set(focusRef.current.x, focusRef.current.y, focusRef.current.z);
    const pos = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const fallSpeed = weather === 'rain' ? 32 : 5.2;
    for (let i = 0; i < particleCount; i++) {
      let y = arr[i * 3 + 1] - fallSpeed * dt;
      if (y < -1) y = 27;
      arr[i * 3 + 1] = y;
      if (snowMode && weather === 'fog') {
        arr[i * 3 + 0] += Math.sin(y * 0.4 + i) * dt * 1.2;
      }
    }
    pos.needsUpdate = true;
  });

  return (
    <>
      <color attach="background" args={[bgColor]} />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <ambientLight intensity={weather === 'rain' ? preset.ambient * 0.72 : preset.ambient} />
      <hemisphereLight args={[preset.hemiSky, preset.hemiGround, 0.75]} />
      <directionalLight
        position={preset.sunPos}
        intensity={weather === 'rain' ? preset.sunIntensity * 0.45 : preset.sunIntensity}
        color={preset.sunColor}
        castShadow={quality === 'high'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-60}
        shadow-camera-right={60}
        shadow-camera-top={60}
        shadow-camera-bottom={-60}
        shadow-camera-near={10}
        shadow-camera-far={240}
      />

      {rainGeo && particleCount > 0 && (
        <points ref={pointsRef} geometry={rainGeo}>
          <pointsMaterial
            color={snowMode && weather === 'fog' ? '#f8fafc' : '#cbd5e1'}
            size={snowMode && weather === 'fog' ? 0.34 : 0.22}
            transparent
            opacity={snowMode && weather === 'fog' ? 0.85 : 0.55}
            depthWrite={false}
          />
        </points>
      )}
    </>
  );
};
