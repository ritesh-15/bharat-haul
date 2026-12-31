import React from 'react';
import type { TrafficEntity } from '../engine/trafficAI';

interface TrafficMeshProps {
  entity: TrafficEntity;
  headlightsOn: boolean;
  meshRef: (el: THREE.Group | null) => void;
}

import type * as THREE from 'three';

/**
 * Procedural 3D Indian road traffic vehicles:
 * - Auto-Rickshaw (iconic green body + yellow roof canopy!)
 * - Hatchback / Sedan
 * - Intercity Sleeper Bus
 * - Rival Indian Goods Truck
 */
export const TrafficMesh: React.FC<TrafficMeshProps> = ({ entity, headlightsOn, meshRef }) => {
  const { type, color, widthM, lengthM } = entity;

  return (
    <group ref={meshRef} position={[entity.x, entity.y, entity.z]} rotation={[0, entity.heading, 0]}>
      {type === 'auto' && (
        <group>
          {/* Classic Bajaj-inspired Auto-Rickshaw: green lower body, yellow canopy */}
          <mesh position={[0, 0.52, 0]} castShadow>
            <boxGeometry args={[1.28, 0.62, 2.3]} />
            <meshStandardMaterial color="#15803d" roughness={0.5} />
          </mesh>
          <mesh position={[0, 1.24, 0.08]} castShadow>
            <boxGeometry args={[1.22, 0.85, 1.95]} />
            <meshStandardMaterial color="#facc15" roughness={0.6} />
          </mesh>
          {/* Front windshield */}
          <mesh position={[0, 1.2, -0.92]}>
            <boxGeometry args={[1.05, 0.52, 0.05]} />
            <meshStandardMaterial color="#0f172a" roughness={0.2} metalness={0.7} />
          </mesh>
          {/* 3 wheels */}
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
          {/* Single center headlight */}
          <mesh position={[0, 0.65, -1.16]}>
            <boxGeometry args={[0.24, 0.16, 0.06]} />
            <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightsOn ? 2.2 : 0.2} />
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
            <mesh key={`h${idx}`} position={[lx, 0.62, -lengthM * 0.5 - 0.02]}>
              <boxGeometry args={[0.32, 0.14, 0.06]} />
              <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightsOn ? 2.4 : 0.15} />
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
          {/* Window band */}
          <mesh position={[0, 2.15, 0]}>
            <boxGeometry args={[widthM + 0.04, 0.85, lengthM * 0.94]} />
            <meshStandardMaterial color="#0f172a" roughness={0.18} metalness={0.75} />
          </mesh>
          {/* White AC stripe */}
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
            <mesh key={`bh${idx}`} position={[lx, 0.95, -lengthM * 0.5 - 0.03]}>
              <boxGeometry args={[0.36, 0.18, 0.06]} />
              <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightsOn ? 2.4 : 0.2} />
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
            <mesh key={`th${idx}`} position={[lx, 0.85, -3.52]}>
              <boxGeometry args={[0.3, 0.16, 0.06]} />
              <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={headlightsOn ? 2.4 : 0.2} />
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
    </group>
  );
};
