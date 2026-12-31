import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { getContactShadowTexture } from '../textures/canvasTextures';
import type { TrafficEntity } from '../engine/trafficAI';

export interface TrafficVisualHandle {
  root: THREE.Group | null;
  headlightMat: THREE.MeshStandardMaterial | null;
  cowBody: THREE.Group | null;
  bikeTilt: THREE.Group | null;
}

interface TrafficMeshProps {
  entity: TrafficEntity;
  headlightsOn: boolean;
  meshRef: (el: THREE.Group | null) => void;
  visualRef?: (handle: TrafficVisualHandle | null) => void;
}

/**
 * Procedural 3D Indian road traffic entities:
 * - Auto-Rickshaw (green body + yellow canopy)
 * - Hatchback / Sedan
 * - Intercity Sleeper Bus
 * - Rival Indian Goods Truck
 * - Motorcycle + leaning rider + helmet
 * - Iconic stray Desi Zebu cow with shoulder hump & curved horns
 */
export const TrafficMesh: React.FC<TrafficMeshProps> = ({ entity, headlightsOn, meshRef, visualRef }) => {
  const { type, color, widthM, lengthM } = entity;
  const shadowTex = useMemo(() => getContactShadowTexture(), []);

  // Local headlight material for imperative road-rage strobe flashes in useFrame
  const headlightMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fef08a',
        emissiveIntensity: headlightsOn ? 2.4 : 0.2,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    headlightMat.emissiveIntensity = headlightsOn ? 2.4 : 0.2;
  }, [headlightMat, headlightsOn]);

  useEffect(() => {
    return () => {
      headlightMat.dispose();
    };
  }, [headlightMat]);

  const handleRef = React.useRef<TrafficVisualHandle>({
    root: null,
    headlightMat,
    cowBody: null,
    bikeTilt: null,
  });
  handleRef.current.headlightMat = headlightMat;

  useEffect(() => {
    visualRef?.(handleRef.current);
    return () => {
      visualRef?.(null);
    };
  }, [visualRef]);

  return (
    <group
      ref={(el) => {
        handleRef.current.root = el;
        meshRef(el);
      }}
      position={[entity.x, entity.y, entity.z]}
      rotation={[entity.pitch, entity.heading, 0, 'YXZ']}
    >
      {/* Grounded contact shadow under every traffic entity */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[Math.max(1.25, widthM * 1.4), Math.max(1.9, lengthM * 1.2)]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={type === 'bike' || type === 'cow' ? 0.56 : 0.72}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
        />
      </mesh>

      {type === 'auto' && (
        <group>
          <mesh position={[0, 0.52, 0]} castShadow>
            <boxGeometry args={[1.28, 0.62, 2.3]} />
            <meshStandardMaterial color="#15803d" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.24, 0.08]} castShadow>
            <boxGeometry args={[1.22, 0.85, 1.95]} />
            <meshStandardMaterial color="#facc15" roughness={0.6} />
          </mesh>
          <mesh position={[0, 1.2, -0.92]}>
            <boxGeometry args={[1.05, 0.52, 0.05]} />
            <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.24, -0.95]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.24, 0.24, 0.16, 10]} />
            <meshStandardMaterial color="#18181b" />
          </mesh>
          <mesh position={[-0.6, 0.24, 0.78]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.24, 0.24, 0.16, 10]} />
            <meshStandardMaterial color="#18181b" />
          </mesh>
          <mesh position={[0.6, 0.24, 0.78]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.24, 0.24, 0.16, 10]} />
            <meshStandardMaterial color="#18181b" />
          </mesh>
          <mesh position={[0, 0.65, -1.16]} material={headlightMat}>
            <boxGeometry args={[0.24, 0.16, 0.06]} />
          </mesh>
          <mesh position={[-0.45, 0.58, 1.16]}>
            <boxGeometry args={[0.16, 0.12, 0.05]} />
            <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.6} />
          </mesh>
          <mesh position={[0.45, 0.58, 1.16]}>
            <boxGeometry args={[0.16, 0.12, 0.05]} />
            <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.6} />
          </mesh>
        </group>
      )}

      {type === 'car' && (
        <group>
          <mesh position={[0, 0.58, 0]} castShadow>
            <boxGeometry args={[widthM, 0.68, lengthM]} />
            <meshStandardMaterial color={color} roughness={0.32} metalness={0.45} />
          </mesh>
          <mesh position={[0, 1.14, 0.18]} castShadow>
            <boxGeometry args={[widthM * 0.86, 0.54, lengthM * 0.54]} />
            <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.78} />
          </mesh>
          {[
            [-0.8, -1.25], [0.8, -1.25], [-0.8, 1.25], [0.8, 1.25],
          ].map(([wx, wz], idx) => (
            <mesh key={idx} position={[wx, 0.3, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.3, 0.3, 0.2, 10]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
          ))}
          {[-0.6, 0.6].map((lx, idx) => (
            <mesh key={`h${idx}`} position={[lx, 0.62, -lengthM * 0.5 - 0.02]} material={headlightMat}>
              <boxGeometry args={[0.32, 0.14, 0.06]} />
            </mesh>
          ))}
          {[-0.6, 0.6].map((lx, idx) => (
            <mesh key={`t${idx}`} position={[lx, 0.65, lengthM * 0.5 + 0.02]}>
              <boxGeometry args={[0.34, 0.14, 0.06]} />
              <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.75} />
            </mesh>
          ))}
        </group>
      )}

      {type === 'bus' && (
        <group>
          <mesh position={[0, 1.75, 0]} castShadow>
            <boxGeometry args={[widthM, 2.5, lengthM]} />
            <meshStandardMaterial color={color} roughness={0.42} metalness={0.2} />
          </mesh>
          <mesh position={[0, 2.15, 0]}>
            <boxGeometry args={[widthM + 0.04, 0.85, lengthM * 0.94]} />
            <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.75} />
          </mesh>
          <mesh position={[0, 1.35, 0]}>
            <boxGeometry args={[widthM + 0.05, 0.28, lengthM + 0.02]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.4} />
          </mesh>
          {[
            [-1.15, -3.2], [1.15, -3.2], [-1.15, 3.0], [1.15, 3.0],
          ].map(([wx, wz], idx) => (
            <mesh key={idx} position={[wx, 0.48, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.48, 0.48, 0.3, 10]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
          ))}
          {[-0.85, 0.85].map((lx, idx) => (
            <mesh key={`bh${idx}`} position={[lx, 0.95, -lengthM * 0.5 - 0.03]} material={headlightMat}>
              <boxGeometry args={[0.36, 0.18, 0.06]} />
            </mesh>
          ))}
          {[-0.9, 0.9].map((lx, idx) => (
            <mesh key={`bt${idx}`} position={[lx, 0.95, lengthM * 0.5 + 0.03]}>
              <boxGeometry args={[0.36, 0.2, 0.06]} />
              <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.8} />
            </mesh>
          ))}
        </group>
      )}

      {type === 'truck' && (
        <group>
          <mesh position={[0, 1.5, -2.5]} castShadow>
            <boxGeometry args={[2.25, 1.8, 2.0]} />
            <meshStandardMaterial color={color} roughness={0.45} />
          </mesh>
          <mesh position={[0, 1.85, 1.1]} castShadow>
            <boxGeometry args={[2.35, 2.2, 4.9]} />
            <meshStandardMaterial color="#b45309" roughness={0.82} />
          </mesh>
          <mesh position={[0, 1.85, 3.57]}>
            <boxGeometry args={[2.1, 1.1, 0.06]} />
            <meshStandardMaterial color="#facc15" roughness={0.5} />
          </mesh>
          {[
            [-1.08, -2.4], [1.08, -2.4], [-1.08, 2.0], [1.08, 2.0],
          ].map(([wx, wz], idx) => (
            <mesh key={idx} position={[wx, 0.48, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.48, 0.48, 0.3, 10]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
          ))}
          {[-0.82, 0.82].map((lx, idx) => (
            <mesh key={`th${idx}`} position={[lx, 0.85, -3.52]} material={headlightMat}>
              <boxGeometry args={[0.3, 0.16, 0.06]} />
            </mesh>
          ))}
          {[-0.9, 0.9].map((lx, idx) => (
            <mesh key={`tt${idx}`} position={[lx, 0.72, 3.58]}>
              <boxGeometry args={[0.34, 0.16, 0.06]} />
              <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.8} />
            </mesh>
          ))}
        </group>
      )}

      {type === 'bike' && (
        <group
          ref={(el) => {
            handleRef.current.bikeTilt = el;
          }}
        >
          {/* Front & rear tires */}
          <mesh position={[0, 0.32, -0.72]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.32, 0.32, 0.12, 12]} />
            <meshStandardMaterial color="#18181b" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.32, 0.68]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.32, 0.32, 0.14, 12]} />
            <meshStandardMaterial color="#18181b" roughness={0.9} />
          </mesh>
          {/* Frame & painted fuel tank */}
          <mesh position={[0, 0.56, 0]} castShadow>
            <boxGeometry args={[0.26, 0.3, 1.15]} />
            <meshStandardMaterial color="#1f2937" roughness={0.65} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.78, -0.22]} castShadow>
            <boxGeometry args={[0.32, 0.24, 0.52]} />
            <meshStandardMaterial color={color} roughness={0.32} metalness={0.45} />
          </mesh>
          {/* Handlebar */}
          <mesh position={[0, 0.94, -0.56]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.025, 0.025, 0.66, 6]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
          </mesh>
          {/* Headlight & taillight */}
          <mesh position={[0, 0.78, -0.84]} material={headlightMat}>
            <boxGeometry args={[0.16, 0.14, 0.08]} />
          </mesh>
          <mesh position={[0, 0.68, 0.9]}>
            <boxGeometry args={[0.14, 0.09, 0.06]} />
            <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={0.85} />
          </mesh>
          {/* Rider legs, leaning torso & helmet */}
          <mesh position={[0, 0.64, 0.22]}>
            <boxGeometry args={[0.34, 0.42, 0.34]} />
            <meshStandardMaterial color="#1e3a8a" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.05, 0.04]} rotation={[-0.26, 0, 0]} castShadow>
            <boxGeometry args={[0.38, 0.56, 0.26]} />
            <meshStandardMaterial color="#0f172a" roughness={0.75} />
          </mesh>
          <mesh position={[0, 1.46, -0.06]} castShadow>
            <sphereGeometry args={[0.165, 10, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.25} metalness={0.2} />
          </mesh>
          {/* Helmet dark visor */}
          <mesh position={[0, 1.46, -0.2]}>
            <boxGeometry args={[0.2, 0.09, 0.08]} />
            <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} />
          </mesh>
        </group>
      )}

      {type === 'cow' && (
        <group
          ref={(el) => {
            handleRef.current.cowBody = el;
          }}
        >
          {/* Iconic Desi Zebu cow: barrel torso, raised shoulder hump, floppy ears, curved horns */}
          <mesh position={[0, 0.92, 0.05]} castShadow>
            <boxGeometry args={[0.72, 0.66, 1.42]} />
            <meshStandardMaterial color={color} roughness={0.92} />
          </mesh>
          {/* Distinctive Zebu shoulder hump */}
          <mesh position={[0, 1.32, -0.36]} castShadow>
            <sphereGeometry args={[0.24, 8, 8]} />
            <meshStandardMaterial color={color} roughness={0.92} />
          </mesh>
          {/* Neck & head */}
          <mesh position={[0, 1.04, -0.78]} rotation={[-0.35, 0, 0]} castShadow>
            <boxGeometry args={[0.36, 0.42, 0.46]} />
            <meshStandardMaterial color={color} roughness={0.92} />
          </mesh>
          <mesh position={[0, 1.12, -1.04]} castShadow>
            <boxGeometry args={[0.28, 0.28, 0.42]} />
            <meshStandardMaterial color={color} roughness={0.92} />
          </mesh>
          {/* Muzzle */}
          <mesh position={[0, 1.05, -1.27]}>
            <boxGeometry args={[0.22, 0.16, 0.12]} />
            <meshStandardMaterial color="#44403c" roughness={0.85} />
          </mesh>
          {/* Floppy ears */}
          {[-0.2, 0.2].map((ex, i) => (
            <mesh key={`e_${i}`} position={[ex, 1.18, -0.98]} rotation={[0, 0, ex < 0 ? 0.55 : -0.55]}>
              <boxGeometry args={[0.14, 0.05, 0.18]} />
              <meshStandardMaterial color={color} roughness={0.9} />
            </mesh>
          ))}
          {/* Curved ivory horns */}
          {[-0.12, 0.12].map((hx, i) => (
            <mesh key={`hn_${i}`} position={[hx, 1.31, -0.96]} rotation={[0.25, 0, hx < 0 ? 0.48 : -0.48]}>
              <coneGeometry args={[0.035, 0.22, 6]} />
              <meshStandardMaterial color="#d6d3d1" roughness={0.65} />
            </mesh>
          ))}
          {/* 4 thin legs */}
          {[
            [-0.22, -0.48], [0.22, -0.48], [-0.22, 0.56], [0.22, 0.56],
          ].map(([lx, lz], i) => (
            <mesh key={`lg_${i}`} position={[lx, 0.34, lz]} castShadow>
              <cylinderGeometry args={[0.065, 0.055, 0.68, 6]} />
              <meshStandardMaterial color={color} roughness={0.92} />
            </mesh>
          ))}
          {/* Swinging tail */}
          <mesh position={[0, 0.78, 0.82]} rotation={[0.35, 0, 0]}>
            <cylinderGeometry args={[0.03, 0.02, 0.55, 5]} />
            <meshStandardMaterial color="#78716c" roughness={0.95} />
          </mesh>
        </group>
      )}
    </group>
  );
};
