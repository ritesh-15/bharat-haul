import React, { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { TruckModel } from './TruckModel';
import type { TruckCustomization, TruckId } from '../types/game';

interface TurntableProps {
  truckId: TruckId;
  customization: TruckCustomization;
}

const CameraRig: React.FC<{ truckId: TruckId; controlsRef: React.RefObject<OrbitControlsImpl | null> }> = ({
  truckId,
  controlsRef,
}) => {
  const { camera } = useThree();
  useEffect(() => {
    const isLong = truckId === 'bharat_prima';
    const isHeavy = truckId === 'deccan_hauler';
    const isMini = truckId === 'chota_haathi';
    // Front-3/4 showroom angle (nose faces -Z, so negative Z / positive X shows front-right!)
    if (isLong) {
      camera.position.set(11.5, 4.6, -12.5);
    } else if (isHeavy) {
      camera.position.set(8.6, 3.8, -9.2);
    } else if (isMini) {
      camera.position.set(5.6, 2.8, -6.2);
    } else {
      camera.position.set(8.0, 3.8, -8.8);
    }
    if (controlsRef.current) {
      controlsRef.current.target.set(0, isMini ? 1.1 : 1.75, 0);
      controlsRef.current.update();
    }
  }, [truckId, camera, controlsRef]);
  return null;
};

const TurntableTruck: React.FC<TurntableProps> = ({ truckId, customization }) => {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += Math.min(0.05, delta) * 0.22;
    }
  });

  const isLong = truckId === 'bharat_prima';
  const offsetZ = isLong ? -3.1 : 0;
  const ringR = isLong ? 8.8 : truckId === 'deccan_hauler' ? 6.2 : 5.4;

  return (
    <group ref={groupRef}>
      <group position={[0, 0, offsetZ]}>
        <TruckModel
          truckId={truckId}
          customization={customization}
          cargoVisual={truckId === 'bharat_prima' ? 'tanker' : truckId === 'chota_haathi' ? 'oranges' : 'crates'}
          headlights={1}
          showInteriorDetails={false}
        />
      </group>
      {/* Turntable rotating disc */}
      <mesh position={[0, -0.09, 0]} receiveShadow>
        <cylinderGeometry args={[ringR, ringR + 0.45, 0.18, 64]} />
        <meshStandardMaterial color="#1e293b" roughness={0.42} metalness={0.55} />
      </mesh>
      {/* Glowing saffron rim ring */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[ringR - 0.18, ringR + 0.05, 64]} />
        <meshBasicMaterial color="#f59e0b" />
      </mesh>
    </group>
  );
};

interface GarageSceneProps {
  truckId: TruckId;
  customization: TruckCustomization;
}

export const GarageScene: React.FC<GarageSceneProps> = ({ truckId, customization }) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [5.6, 2.8, -6.2], fov: 42 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#0d1424']} />
      <fog attach="fog" args={['#0d1424', 24, 52]} />

      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#f1f5f9', '#475569', 1.1]} />
      <spotLight position={[12, 18, -12]} intensity={3.2} angle={0.52} penumbra={0.65} color="#fff7ed" castShadow />
      <directionalLight position={[-12, 10, 10]} intensity={1.35} color="#fbbf24" />
      <directionalLight position={[10, 6, 14]} intensity={1.1} color="#7dd3fc" />

      {/* Workshop floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#111827" roughness={0.78} metalness={0.22} />
      </mesh>

      <CameraRig truckId={truckId} controlsRef={controlsRef} />
      <TurntableTruck truckId={truckId} customization={customization} />
      <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={26} blur={2.4} far={8} />

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={4.8}
        maxDistance={26}
        minPolarAngle={0.22}
        maxPolarAngle={Math.PI * 0.47}
        target={[0, 1.4, 0]}
      />
    </Canvas>
  );
};
