import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getRpmGaugeTexture, getSpeedGaugeTexture } from '../textures/canvasTextures';
import type { TruckId } from '../types/game';
import type { TruckVisualRefs } from './TruckModel';

interface CabinInteriorProps {
  truckId: TruckId;
  paintColor: string;
  accentColor: string;
  lowVisibility: boolean;
  visualRefs?: React.MutableRefObject<TruckVisualRefs>;
}

interface CabDimensions {
  dashY: number;
  dashZ: number;
  cabW: number;
  roofH: number; // height above dashY
  windZOffset: number; // relative to dashZ (negative = forward toward nose)
  rearZOffset: number; // relative to dashZ (positive = behind driver seat)
  wheelX: number;
}

const CAB_DIMS: Record<TruckId, CabDimensions> = {
  chota_haathi: {
    dashY: 1.16,
    dashZ: -1.58,
    cabW: 1.72,
    roofH: 0.72,
    windZOffset: -0.26,
    rearZOffset: 1.18,
    wheelX: 0.26,
  },
  desi_samrat: {
    dashY: 2.08,
    dashZ: -2.45,
    cabW: 2.28,
    roofH: 0.76,
    windZOffset: -0.22,
    rearZOffset: 1.38,
    wheelX: 0.36,
  },
  deccan_hauler: {
    dashY: 2.2,
    dashZ: -3.98,
    cabW: 2.45,
    roofH: 0.86,
    windZOffset: -0.28,
    rearZOffset: 1.72,
    wheelX: 0.38,
  },
  bharat_prima: {
    dashY: 2.24,
    dashZ: -2.95,
    cabW: 2.52,
    roofH: 0.88,
    windZOffset: -0.26,
    rearZOffset: 1.82,
    wheelX: 0.38,
  },
};

/**
 * Enclosed, hyper-detailed Indian RHD truck cabin interior rendered only in cabin camera view.
 * Sits inside TruckModel's `cabBody` group so the entire cockpit rolls, pitches, and bounces
 * realistically with the suspension.
 */
export const CabinInterior: React.FC<CabinInteriorProps> = ({
  truckId,
  paintColor,
  accentColor,
  lowVisibility,
  visualRefs,
}) => {
  const dim = CAB_DIMS[truckId];
  const halfW = dim.cabW * 0.5;
  const cabDepth = dim.rearZOffset - dim.windZOffset;
  const midZ = (dim.windZOffset + dim.rearZOffset) * 0.5;
  const isMini = truckId === 'chota_haathi';

  const speedTex = useMemo(() => getSpeedGaugeTexture(), []);
  const rpmTex = useMemo(() => getRpmGaugeTexture(), []);

  // Disposable local materials/geometries for clean unmount
  const res = useMemo(() => {
    const speedNeedleGeo = new THREE.BoxGeometry(0.007, 0.048, 0.003);
    speedNeedleGeo.translate(0, 0.02, 0);
    const rpmNeedleGeo = new THREE.BoxGeometry(0.007, 0.046, 0.003);
    rpmNeedleGeo.translate(0, 0.019, 0);
    const wiperBladeGeo = new THREE.BoxGeometry(0.018, 0.44, 0.018);
    wiperBladeGeo.translate(0, 0.22, 0);

    const needleMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#2d3748',
      roughness: 0.72,
      emissive: '#1e293b',
      emissiveIntensity: 0.24,
    });
    const headlinerMat = new THREE.MeshStandardMaterial({
      color: '#4b453e',
      roughness: 0.88,
      emissive: '#1e1b18',
      emissiveIntensity: 0.28,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.82, roughness: 0.25 });

    return {
      speedNeedleGeo,
      rpmNeedleGeo,
      wiperBladeGeo,
      needleMat,
      darkTrimMat,
      headlinerMat,
      chromeMat,
      brassMat,
    };
  }, []);

  useEffect(() => {
    res.headlinerMat.emissiveIntensity = lowVisibility ? 0.42 : 0.28;
  }, [res, lowVisibility]);

  useEffect(() => {
    return () => {
      res.speedNeedleGeo.dispose();
      res.rpmNeedleGeo.dispose();
      res.wiperBladeGeo.dispose();
      res.needleMat.dispose();
      res.darkTrimMat.dispose();
      res.headlinerMat.dispose();
      res.chromeMat.dispose();
      res.brassMat.dispose();
    };
  }, [res]);

  const garlandCount = 13;
  const garlandSpan = isMini ? 1.24 : 1.72;
  const gaugeY = 0.272;
  const gaugeZ = 0.105;
  const gaugeSep = isMini ? 0.115 : 0.138;
  const gaugeR = isMini ? 0.072 : 0.084;

  return (
    <group position={[0, dim.dashY, dim.dashZ]}>
      {/* ================= ENCLOSED CAB STRUCTURE ================= */}
      {/* Sloped left & right A-pillars framing the panoramic windshield */}
      {[-1, 1].map((side) => (
        <group
          key={`ap_${side}`}
          position={[side * (halfW - 0.05), dim.roofH * 0.48, dim.windZOffset + 0.06]}
          rotation={[-0.14, 0, side * 0.06]}
        >
          <mesh material={res.darkTrimMat}>
            <boxGeometry args={[0.09, dim.roofH + 0.12, 0.12]} />
          </mesh>
          {/* Painted outer pillar reveal */}
          <mesh position={[side * 0.04, 0, -0.02]}>
            <boxGeometry args={[0.03, dim.roofH + 0.1, 0.1]} />
            <meshStandardMaterial color={paintColor} roughness={0.38} metalness={0.25} />
          </mesh>
        </group>
      ))}

      {/* B-pillars behind side doors */}
      {[-1, 1].map((side) => (
        <mesh
          key={`bp_${side}`}
          position={[side * (halfW - 0.05), dim.roofH * 0.46, dim.rearZOffset - 0.08]}
          material={res.darkTrimMat}
        >
          <boxGeometry args={[0.1, dim.roofH + 0.16, 0.16]} />
        </mesh>
      ))}

      {/* Side door cards (lower interior panels + armrests + chrome latches + window sills) */}
      {[-1, 1].map((side) => (
        <group key={`door_${side}`} position={[side * (halfW - 0.04), -0.05, midZ]}>
          {/* Lower painted/upholstered door card */}
          <mesh position={[0, -0.14, 0]}>
            <boxGeometry args={[0.08, 0.56, cabDepth]} />
            <meshStandardMaterial color={paintColor} roughness={0.5} />
          </mesh>
          {/* Dark leatherette upper trim sill */}
          <mesh position={[-side * 0.035, 0.14, 0]} material={res.darkTrimMat}>
            <boxGeometry args={[0.06, 0.07, cabDepth]} />
          </mesh>
          {/* Padded armrest */}
          <mesh position={[-side * 0.07, -0.02, -0.05]} material={res.darkTrimMat}>
            <boxGeometry args={[0.08, 0.07, 0.44]} />
          </mesh>
          {/* Chrome interior door latch */}
          <mesh position={[-side * 0.06, 0.05, -0.34]} material={res.chromeMat}>
            <boxGeometry args={[0.03, 0.035, 0.12]} />
          </mesh>
        </group>
      ))}

      {/* Rear bulkhead wall behind seats */}
      <mesh position={[0, dim.roofH * 0.2, dim.rearZOffset]} material={res.headlinerMat}>
        <boxGeometry args={[dim.cabW, dim.roofH + 0.72, 0.1]} />
      </mesh>
      {/* Rear cab tinted window trim accent */}
      <mesh position={[0, dim.roofH * 0.42, dim.rearZOffset - 0.055]}>
        <boxGeometry args={[dim.cabW * 0.65, 0.36, 0.02]} />
        <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.7} />
      </mesh>

      {/* Quilted roof headliner + warm interior dome lamp */}
      <mesh position={[0, dim.roofH + 0.04, midZ]} material={res.headlinerMat}>
        <boxGeometry args={[dim.cabW, 0.08, cabDepth + 0.12]} />
      </mesh>
      {/* Warm dome lamp glow (brighter at night) */}
      <mesh position={[0, dim.roofH - 0.015, midZ - 0.18]}>
        <boxGeometry args={[0.18, 0.03, 0.1]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive="#f59e0b"
          emissiveIntensity={lowVisibility ? 1.8 : 0.22}
        />
      </mesh>

      {/* Front roof header beam + dual fold-down sun visors */}
      <mesh position={[0, dim.roofH - 0.02, dim.windZOffset + 0.05]} material={res.darkTrimMat}>
        <boxGeometry args={[dim.cabW, 0.09, 0.16]} />
      </mesh>
      {[-0.36, 0.36].map((vx, i) => (
        <mesh
          key={`sv_${i}`}
          position={[vx * dim.cabW * 0.62, dim.roofH - 0.08, dim.windZOffset + 0.14]}
          rotation={[0.45, 0, 0]}
          material={res.darkTrimMat}
        >
          <boxGeometry args={[dim.cabW * 0.34, 0.018, 0.16]} />
        </mesh>
      ))}

      {/* Subtle panoramic windshield glass rim (ultra-clear opacity so highway stays crisp!) */}
      <mesh position={[0, dim.roofH * 0.44, dim.windZOffset + 0.01]}>
        <planeGeometry args={[dim.cabW - 0.14, dim.roofH - 0.08]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.05} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      {/* Overhead CB Radio + coiled mic hanger clipped to header */}
      <group position={[-0.08, dim.roofH - 0.09, dim.windZOffset + 0.22]}>
        <mesh material={res.darkTrimMat}>
          <boxGeometry args={[0.24, 0.07, 0.14]} />
        </mesh>
        <mesh position={[-0.06, 0, 0.072]}>
          <boxGeometry args={[0.08, 0.025, 0.01]} />
          <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={1.6} />
        </mesh>
        <mesh position={[0.08, -0.055, 0.04]} rotation={[0.2, 0, 0.15]} material={res.darkTrimMat}>
          <boxGeometry args={[0.045, 0.085, 0.035]} />
        </mesh>
      </group>

      {/* ================= THICK 13-FLOWER MARIGOLD GARLAND (TORAN) ================= */}
      <group position={[0, dim.roofH - 0.14, dim.windZOffset + 0.1]}>
        {/* Dark crimson hanging cord */}
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[garlandSpan + 0.08, 0.012, 0.012]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.9} />
        </mesh>
        {Array.from({ length: garlandCount }).map((_, i) => {
          const frac = i / (garlandCount - 1) - 0.5;
          const gx = frac * garlandSpan;
          const sag = (0.25 - frac * frac) * 0.14;
          const isLeaf = i % 3 === 1;
          return (
            <group key={`mg_${i}`} position={[gx, 0.03 - sag, 0]}>
              <mesh>
                <sphereGeometry args={[0.044, 7, 7]} />
                <meshStandardMaterial
                  color={i % 2 === 0 ? '#f97316' : '#facc15'}
                  roughness={0.68}
                />
              </mesh>
              {isLeaf && (
                <mesh position={[0, -0.055, -0.005]} rotation={[0, 0, Math.PI]}>
                  <coneGeometry args={[0.024, 0.075, 4]} />
                  <meshStandardMaterial color="#15803d" roughness={0.8} />
                </mesh>
              )}
            </group>
          );
        })}
        {/* Swaying central brass lotus tassel */}
        <group
          position={[0, -0.015, 0.02]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.garland = el;
          }}
        >
          <mesh position={[0, -0.09, 0]}>
            <cylinderGeometry args={[0.007, 0.007, 0.18, 6]} />
            <meshStandardMaterial color="#dc2626" />
          </mesh>
          <mesh position={[0, -0.2, 0]} material={res.brassMat}>
            <octahedronGeometry args={[0.046, 0]} />
          </mesh>
        </group>
      </group>

      {/* Floor mat & engine cowl hump */}
      <mesh position={[0, -0.58, midZ - 0.1]}>
        <boxGeometry args={[dim.cabW - 0.12, 0.06, cabDepth]} />
        <meshStandardMaterial color="#0f172a" roughness={0.95} />
      </mesh>
      <mesh position={[-0.08, -0.28, 0.25]} material={res.darkTrimMat}>
        <boxGeometry args={[0.42, 0.44, 0.65]} />
      </mesh>

      {/* ================= DASHBOARD, LIVE GAUGES & CONTROLS ================= */}
      {/* Main dash shelf */}
      <mesh position={[0, -0.01, -0.04]} material={res.darkTrimMat}>
        <boxGeometry args={[dim.cabW * 0.96, 0.34, 0.56]} />
      </mesh>
      {/* Accent highway trim strip along dash lip */}
      <mesh position={[0, 0.16, 0.23]}>
        <boxGeometry args={[dim.cabW * 0.94, 0.024, 0.03]} />
        <meshStandardMaterial color={accentColor} roughness={0.38} emissive={accentColor} emissiveIntensity={lowVisibility ? 0.55 : 0.18} />
      </mesh>

      {/* Recessed instrument gauge binnacle (pushed cleanly behind dial faces so needles stay crisp!) */}
      <mesh position={[dim.wheelX, 0.267, 0.032]} rotation={[-0.24, 0, 0]} material={res.darkTrimMat}>
        <boxGeometry args={[gaugeSep * 2 + 0.21, 0.175, 0.055]} />
      </mesh>

      {/* Live Textured Speedometer Dial + 3D Rotating Red Needle */}
      <group position={[dim.wheelX - gaugeSep, gaugeY, gaugeZ]} rotation={[-0.24, 0, 0]}>
        <mesh>
          <circleGeometry args={[gaugeR, 24]} />
          <meshStandardMaterial
            map={speedTex}
            emissive="#ffdd99"
            emissiveMap={speedTex}
            emissiveIntensity={lowVisibility ? 1.15 : 0.38}
            roughness={0.3}
          />
        </mesh>
        <group
          position={[0, 0, 0.008]}
          rotation={[0, 0, (130 * Math.PI) / 180]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.speedNeedle = el;
          }}
        >
          <mesh geometry={res.speedNeedleGeo} material={res.needleMat} />
        </group>
        <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]} material={res.chromeMat}>
          <cylinderGeometry args={[0.01, 0.01, 0.01, 10]} />
        </mesh>
      </group>

      {/* Live Textured Tachometer / RPM Dial + 3D Rotating Red Needle */}
      <group position={[dim.wheelX + gaugeSep, gaugeY, gaugeZ]} rotation={[-0.24, 0, 0]}>
        <mesh>
          <circleGeometry args={[gaugeR, 24]} />
          <meshStandardMaterial
            map={rpmTex}
            emissive="#ffdd99"
            emissiveMap={rpmTex}
            emissiveIntensity={lowVisibility ? 1.15 : 0.38}
            roughness={0.3}
          />
        </mesh>
        <group
          position={[0, 0, 0.008]}
          rotation={[0, 0, (130 * Math.PI) / 180]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.rpmNeedle = el;
          }}
        >
          <mesh geometry={res.rpmNeedleGeo} material={res.needleMat} />
        </group>
        <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]} material={res.chromeMat}>
          <cylinderGeometry args={[0.01, 0.01, 0.01, 10]} />
        </mesh>
      </group>

      {/* Brass Ganesh / Mascot Idol resting on crimson velvet mat on center dash */}
      <group position={[isMini ? -0.18 : -0.14, 0.165, -0.06]}>
        {/* Crimson velvet cushion */}
        <mesh position={[0, 0.01, 0]}>
          <boxGeometry args={[0.16, 0.02, 0.14]} />
          <meshStandardMaterial color="#991b1b" roughness={0.95} />
        </mesh>
        {/* Subtle bouncing brass idol */}
        <group
          position={[0, 0.02, 0]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.ganeshIdol = el;
          }}
        >
          {/* Lotus pedestal */}
          <mesh position={[0, 0.015, 0]} material={res.brassMat}>
            <cylinderGeometry args={[0.055, 0.062, 0.03, 10]} />
          </mesh>
          {/* Seated torso */}
          <mesh position={[0, 0.065, 0]} material={res.brassMat}>
            <sphereGeometry args={[0.042, 10, 10]} />
          </mesh>
          {/* Head & crown */}
          <mesh position={[0, 0.125, 0]} material={res.brassMat}>
            <sphereGeometry args={[0.03, 10, 10]} />
          </mesh>
          <mesh position={[0, 0.165, 0]} material={res.brassMat}>
            <coneGeometry args={[0.024, 0.046, 8]} />
          </mesh>
          {/* Halo backing disc */}
          <mesh position={[0, 0.11, -0.035]}>
            <torusGeometry args={[0.052, 0.006, 6, 16]} />
            <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={lowVisibility ? 0.9 : 0.25} />
          </mesh>
        </group>
      </group>

      {/* Steering Column Shroud, Turn-Indicator Stalk & 3-Spoke Steering Wheel */}
      <group position={[dim.wheelX, 0.128, 0.2]} rotation={[0.42, 0, 0]}>
        {/* Column shaft */}
        <mesh position={[0, 0, -0.1]} rotation={[Math.PI / 2, 0, 0]} material={res.darkTrimMat}>
          <cylinderGeometry args={[0.045, 0.055, 0.24, 10]} />
        </mesh>
        {/* Animated turn-indicator stalk */}
        <group
          position={[0.06, 0.01, -0.06]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.indicatorStalk = el;
          }}
        >
          <mesh position={[0.065, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={res.darkTrimMat}>
            <cylinderGeometry args={[0.009, 0.012, 0.13, 6]} />
          </mesh>
          <mesh position={[0.13, 0, 0]}>
            <sphereGeometry args={[0.017, 6, 6]} />
            <meshStandardMaterial color="#f8fafc" emissive="#e2e8f0" emissiveIntensity={0.35} roughness={0.3} />
          </mesh>
        </group>

        {/* Rotating 3-spoke steering wheel */}
        <group
          position={[0, 0.02, 0.05]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.steeringWheel = el;
          }}
        >
          <mesh material={res.darkTrimMat}>
            <torusGeometry args={[0.165, 0.022, 10, 28]} />
          </mesh>
          <mesh material={res.chromeMat}>
            <boxGeometry args={[0.31, 0.03, 0.024]} />
          </mesh>
          <mesh position={[0, -0.078, 0]} material={res.chromeMat}>
            <boxGeometry args={[0.03, 0.155, 0.024]} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={res.brassMat}>
            <cylinderGeometry args={[0.046, 0.046, 0.042, 12]} />
          </mesh>
        </group>
      </group>

      {/* Animated 3D Gear Lever in ribbed rubber boot (center-left of driver!) */}
      <group position={[isMini ? -0.1 : -0.16, -0.02, 0.25]}>
        {/* Ribbed boot base */}
        <mesh position={[0, 0.02, 0]} material={res.darkTrimMat}>
          <coneGeometry args={[0.068, 0.11, 8]} />
        </mesh>
        <group
          position={[0, 0.04, 0]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.gearLever = el;
          }}
        >
          <mesh position={[0, 0.13, 0]} material={res.chromeMat}>
            <cylinderGeometry args={[0.01, 0.012, 0.26, 8]} />
          </mesh>
          <mesh position={[0, 0.27, 0]}>
            <sphereGeometry args={[0.032, 10, 10]} />
            <meshStandardMaterial color="#b45309" roughness={0.35} metalness={0.3} />
          </mesh>
        </group>
      </group>

      {/* Dual Animated 3D Windshield Wipers mounted at lower windshield cowl */}
      {[-0.4, 0.28].map((wx, wi) => (
        <group
          key={`wp_${wi}`}
          position={[wx * (isMini ? 0.85 : 1), 0.16, dim.windZOffset + 0.035]}
          rotation={[0.08, 0, -1.25]}
          ref={(el) => {
            if (!visualRefs) return;
            if (wi === 0) visualRefs.current.wiperL = el;
            else visualRefs.current.wiperR = el;
          }}
        >
          <mesh geometry={res.wiperBladeGeo} material={res.darkTrimMat} />
          <mesh position={[0, 0.24, 0.01]} material={res.chromeMat}>
            <boxGeometry args={[0.012, 0.34, 0.008]} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
