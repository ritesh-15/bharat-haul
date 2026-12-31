import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { LED_OPTIONS, TRUCK_SPECS } from '../data/trucks';
import {
  getContactShadowTexture,
  getHeadlightPoolTexture,
  getLicensePlateTexture,
  getRearSloganTexture,
} from '../textures/canvasTextures';
import type { CargoCategory, FreightContract, HeadlightMode, IndicatorState, TruckCustomization, TruckId } from '../types/game';

export interface TruckVisualRefs {
  cabBody?: THREE.Group | null;
  wheels?: Array<THREE.Object3D | null>;
  frontPivots?: Array<THREE.Object3D | null>;
  trailer?: THREE.Group | null;
  steeringWheel?: THREE.Object3D | null;
  garland?: THREE.Object3D | null;
  leftBlinkMats?: THREE.MeshStandardMaterial[];
  rightBlinkMats?: THREE.MeshStandardMaterial[];
  brakeMats?: THREE.MeshStandardMaterial[];
  reverseMats?: THREE.MeshStandardMaterial[];
  headlightConeL?: THREE.Mesh | null;
  headlightConeR?: THREE.Mesh | null;
  spotLight?: THREE.SpotLight | null;
}

interface TruckModelProps {
  truckId: TruckId;
  customization: TruckCustomization;
  cargoVisual?: FreightContract['cargoVisual'] | CargoCategory | null;
  headlights?: HeadlightMode;
  indicator?: IndicatorState;
  showInteriorDetails?: boolean;
  showGroundEffects?: boolean;
  lowVisibility?: boolean;
  visualRefs?: React.MutableRefObject<TruckVisualRefs>;
  castShadow?: boolean;
}

function WheelMesh({ radius, width }: { radius: number; width: number }) {
  return (
    <group>
      {/* Tire */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, width, 16]} />
        <meshStandardMaterial color="#18181b" roughness={0.92} metalness={0.05} />
      </mesh>
      {/* Metallic Rim */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.56, radius * 0.56, width + 0.02, 12]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.7} />
      </mesh>
      {/* Hub cap */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.24, radius * 0.24, width + 0.05, 8]} />
        <meshStandardMaterial color="#b45309" roughness={0.4} metalness={0.5} />
      </mesh>
    </group>
  );
}

function CargoStack({
  visual,
  bedWidth,
  bedLength,
  bedY,
}: {
  visual: FreightContract['cargoVisual'] | CargoCategory | null | undefined;
  bedWidth: number;
  bedLength: number;
  bedY: number;
}) {
  if (!visual || visual === 'tanker') return null;

  const w = bedWidth * 0.86;
  const l = bedLength * 0.86;

  if (visual === 'oranges' || visual === 'perishable') {
    return (
      <group position={[0, bedY, 0]}>
        <mesh position={[0, 0.42, 0]} castShadow>
          <boxGeometry args={[w, 0.84, l]} />
          <meshStandardMaterial color="#9a5d29" roughness={0.85} />
        </mesh>
        {/* Top mound of bright Nagpur oranges / mangoes */}
        {[-0.25, 0.25].map((fx, xi) =>
          [-0.3, 0, 0.3].map((fz, zi) => (
            <mesh key={`${xi}_${zi}`} position={[fx * w, 0.88, fz * l]} castShadow>
              <boxGeometry args={[w * 0.42, 0.22, l * 0.27]} />
              <meshStandardMaterial color={(xi + zi) % 2 === 0 ? '#f97316' : '#facc15'} roughness={0.65} />
            </mesh>
          ))
        )}
      </group>
    );
  }

  if (visual === 'cement' || visual === 'heavy') {
    return (
      <group position={[0, bedY, 0]}>
        <mesh position={[0, 0.36, -l * 0.14]} castShadow>
          <boxGeometry args={[w, 0.72, l * 0.65]} />
          <meshStandardMaterial color="#9ca3af" roughness={0.95} />
        </mesh>
        {/* TMT steel rod bundle */}
        <mesh position={[0, 0.55, l * 0.28]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.24, l * 0.48, 8]} />
          <meshStandardMaterial color="#374151" roughness={0.5} metalness={0.7} />
        </mesh>
      </group>
    );
  }

  if (visual === 'electronics' || visual === 'fragile') {
    return (
      <group position={[0, bedY, 0]}>
        <mesh position={[0, 0.68, 0]} castShadow>
          <boxGeometry args={[w * 0.94, 1.36, l * 0.94]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <boxGeometry args={[w * 0.96, 0.18, l * 0.96]} />
          <meshStandardMaterial color="#facc15" roughness={0.5} />
        </mesh>
      </group>
    );
  }

  // crates default
  return (
    <group position={[0, bedY, 0]}>
      <mesh position={[-w * 0.23, 0.48, -l * 0.22]} castShadow>
        <boxGeometry args={[w * 0.44, 0.96, l * 0.44]} />
        <meshStandardMaterial color="#a16207" roughness={0.85} />
      </mesh>
      <mesh position={[w * 0.23, 0.48, l * 0.22]} castShadow>
        <boxGeometry args={[w * 0.44, 0.96, l * 0.44]} />
        <meshStandardMaterial color="#ca8a04" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[w * 0.85, 0.72, l * 0.35]} />
        <meshStandardMaterial color="#78350f" roughness={0.9} />
      </mesh>
    </group>
  );
}

/**
 * Renders one of the 4 distinct, authentic Indian-inspired trucks.
 * Local nose points along -Z, rear along +Z, ground at y = 0.
 */
export const TruckModel: React.FC<TruckModelProps> = ({
  truckId,
  customization,
  cargoVisual = 'oranges',
  headlights = 0,
  showInteriorDetails = false,
  showGroundEffects = false,
  lowVisibility = false,
  visualRefs,
}) => {
  const spec = TRUCK_SPECS[truckId];
  const sloganTex = useMemo(() => getRearSloganTexture(customization.slogan), [customization.slogan]);
  const plateTex = useMemo(() => getLicensePlateTexture(spec.plateNumber), [spec.plateNumber]);
  const contactShadowTex = useMemo(() => getContactShadowTexture(), []);
  const headlightPoolTex = useMemo(() => getHeadlightPoolTexture(), []);
  const ledSpec = LED_OPTIONS.find((l) => l.id === customization.ledColor) ?? LED_OPTIONS[0];
  const hasLed = customization.ledColor !== 'none';

  // Local materials exposed for imperative mutation in useFrame (no setState!)
  const blinkMats = useMemo(
    () => ({
      left: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0 }),
      right: new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0 }),
      brake: new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#ef4444', emissiveIntensity: 0.2 }),
      reverse: new THREE.MeshStandardMaterial({ color: '#e2e8f0', emissive: '#ffffff', emissiveIntensity: 0 }),
    }),
    []
  );

  // Target object for the non-shadow headlight SpotLight so beams rotate with the truck
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const spotLightRef = React.useRef<THREE.SpotLight | null>(null);

  useEffect(() => {
    return () => {
      blinkMats.left.dispose();
      blinkMats.right.dispose();
      blinkMats.brake.dispose();
      blinkMats.reverse.dispose();
    };
  }, [blinkMats]);

  useEffect(() => {
    if (spotLightRef.current) {
      spotLightRef.current.target = spotTarget;
    }
  }, [spotTarget, showGroundEffects, lowVisibility, headlights]);

  // Sync material refs once
  if (visualRefs) {
    visualRefs.current.leftBlinkMats = [blinkMats.left];
    visualRefs.current.rightBlinkMats = [blinkMats.right];
    visualRefs.current.brakeMats = [blinkMats.brake];
    visualRefs.current.reverseMats = [blinkMats.reverse];
    if (!visualRefs.current.wheels) visualRefs.current.wheels = [];
    if (!visualRefs.current.frontPivots) visualRefs.current.frontPivots = [];
  }

  const paint = customization.paintColor;
  const accent = customization.accentColor;
  const isMini = truckId === 'chota_haathi';
  const isClassic = truckId === 'desi_samrat';
  const isHeavy = truckId === 'deccan_hauler';
  const isPrima = truckId === 'bharat_prima';

  const wheelR = isMini ? 0.36 : 0.52;
  const wheelW = isMini ? 0.22 : 0.32;
  const frontZ = isMini ? -1.3 : isClassic ? -2.25 : isHeavy ? -2.9 : -1.95;
  const rearZ1 = isMini ? 1.3 : isClassic ? 2.15 : isHeavy ? 1.9 : 1.75;
  const rearZ2 = isHeavy ? 3.25 : 2.95;
  const axleHalf = spec.widthM * 0.48;
  const headlightZ = isMini ? -1.92 : isClassic ? -3.62 : isHeavy ? -4.36 : -3.28;
  const beamLen = headlights === 2 ? 22 : 13;
  const poolLen = headlights === 2 ? 28 : 17;
  const poolW = headlights === 2 ? 12.5 : 8.5;

  const setWheelRef = (idx: number) => (el: THREE.Object3D | null) => {
    if (visualRefs) visualRefs.current.wheels![idx] = el;
  };
  const setPivotRef = (idx: number) => (el: THREE.Object3D | null) => {
    if (visualRefs) visualRefs.current.frontPivots![idx] = el;
  };

  return (
    <group>
      {/* Grounded contact shadow under tractor / chassis (only in driving scene; Garage uses ContactShadows!) */}
      {showGroundEffects && (
        <mesh
          position={[0, 0.03, isPrima ? 0.25 : 0.1]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={1}
        >
          <planeGeometry args={[spec.widthM * 1.45, (isPrima ? 6.8 : spec.lengthM) * 1.18]} />
          <meshBasicMaterial
            map={contactShadowTex}
            transparent
            opacity={0.78}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
          />
        </mesh>
      )}

      {/* Twin-fan additive headlight road pool decal */}
      {showGroundEffects && headlights > 0 && (
        <mesh
          position={[0, 0.048, headlightZ - poolLen * 0.5]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
        >
          <planeGeometry args={[poolW, poolLen]} />
          <meshBasicMaterial
            map={headlightPoolTex}
            transparent
            opacity={headlights === 2 ? (lowVisibility ? 0.85 : 0.35) : lowVisibility ? 0.58 : 0.22}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Single non-shadow SpotLight to illuminate hazards, cows & roadwork during night/rain/fog */}
      {showGroundEffects && lowVisibility && headlights > 0 && (
        <>
          <primitive object={spotTarget} position={[0, 0.2, headlightZ - (headlights === 2 ? 32 : 18)]} />
          <spotLight
            ref={(el) => {
              spotLightRef.current = el;
              if (visualRefs) visualRefs.current.spotLight = el;
            }}
            position={[0, 1.05, headlightZ - 0.1]}
            angle={headlights === 2 ? 0.58 : 0.44}
            penumbra={0.68}
            distance={headlights === 2 ? 68 : 42}
            decay={1.4}
            intensity={headlights === 2 ? 18 : 11}
            color="#fff3c4"
            castShadow={false}
          />
        </>
      )}

      {/* Subtle mid-air headlight haze cones anchored precisely at the nose lenses */}
      <mesh
        ref={(el) => { if (visualRefs) visualRefs.current.headlightConeL = el; }}
        position={[-spec.widthM * 0.34, 0.82, headlightZ - beamLen * 0.5]}
        rotation={[Math.PI / 2, 0, 0]}
        visible={headlights > 0}
      >
        <coneGeometry args={[headlights === 2 ? 3.8 : 2.3, beamLen, 14, 1, true]} />
        <meshBasicMaterial
          color="#fef08a"
          transparent
          opacity={headlights === 2 ? (lowVisibility ? 0.08 : 0.04) : lowVisibility ? 0.045 : 0.025}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        ref={(el) => { if (visualRefs) visualRefs.current.headlightConeR = el; }}
        position={[spec.widthM * 0.34, 0.82, headlightZ - beamLen * 0.5]}
        rotation={[Math.PI / 2, 0, 0]}
        visible={headlights > 0}
      >
        <coneGeometry args={[headlights === 2 ? 3.8 : 2.3, beamLen, 14, 1, true]} />
        <meshBasicMaterial
          color="#fef08a"
          transparent
          opacity={headlights === 2 ? (lowVisibility ? 0.08 : 0.04) : lowVisibility ? 0.045 : 0.025}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Chassis frame */}
      <mesh position={[0, wheelR + 0.12, isPrima ? 0.1 : 0]} castShadow>
        <boxGeometry args={[spec.widthM * 0.62, 0.22, isPrima ? 5.6 : spec.lengthM * 0.92]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} metalness={0.5} />
      </mesh>

      {/* Steerable front wheels */}
      <group ref={setPivotRef(0)} position={[-axleHalf, wheelR, frontZ]}>
        <group ref={setWheelRef(0)}>
          <WheelMesh radius={wheelR} width={wheelW} />
        </group>
      </group>
      <group ref={setPivotRef(1)} position={[axleHalf, wheelR, frontZ]}>
        <group ref={setWheelRef(1)}>
          <WheelMesh radius={wheelR} width={wheelW} />
        </group>
      </group>

      {/* Rear driven axles */}
      <group ref={setWheelRef(2)} position={[-axleHalf, wheelR, rearZ1]}>
        <WheelMesh radius={wheelR} width={wheelW * (isMini ? 1 : 1.35)} />
      </group>
      <group ref={setWheelRef(3)} position={[axleHalf, wheelR, rearZ1]}>
        <WheelMesh radius={wheelR} width={wheelW * (isMini ? 1 : 1.35)} />
      </group>

      {(isHeavy || isPrima) && (
        <>
          <group ref={setWheelRef(4)} position={[-axleHalf, wheelR, rearZ2]}>
            <WheelMesh radius={wheelR} width={wheelW * 1.35} />
          </group>
          <group ref={setWheelRef(5)} position={[axleHalf, wheelR, rearZ2]}>
            <WheelMesh radius={wheelR} width={wheelW * 1.35} />
          </group>
        </>
      )}

      {/* Cab + body suspension group (rolls & pitches dynamically in useFrame!) */}
      <group
        ref={(el) => {
          if (visualRefs) visualRefs.current.cabBody = el;
        }}
      >
        {/* =================== 1. CHOTA HAATHI 750 =================== */}
        {isMini && (
          <group>
            {/* Cab box */}
            <mesh position={[0, 1.22, -1.1]} castShadow>
              <boxGeometry args={[1.72, 1.32, 1.55]} />
              <meshStandardMaterial color={paint} roughness={0.35} metalness={0.25} />
            </mesh>
            {/* Windshield (hidden in interior cabin cam for crisp panoramic view) */}
            {!showInteriorDetails && (
              <mesh position={[0, 1.48, -1.89]}>
                <boxGeometry args={[1.52, 0.62, 0.04]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            {/* Side stripe */}
            <mesh position={[0, 0.95, -1.1]}>
              <boxGeometry args={[1.74, 0.14, 1.56]} />
              <meshStandardMaterial color={accent} roughness={0.4} />
            </mesh>
            {/* Open cargo bed */}
            <mesh position={[0, 0.72, 0.95]} castShadow>
              <boxGeometry args={[1.78, 0.18, 2.55]} />
              <meshStandardMaterial color="#334155" roughness={0.8} />
            </mesh>
            {/* Bed rails */}
            {[-0.84, 0.84].map((sx, i) => (
              <mesh key={i} position={[sx, 1.05, 0.95]} castShadow>
                <boxGeometry args={[0.08, 0.56, 2.55]} />
                <meshStandardMaterial color={accent} roughness={0.5} />
              </mesh>
            ))}
            <mesh position={[0, 1.05, -0.3]} castShadow>
              <boxGeometry args={[1.78, 0.56, 0.08]} />
              <meshStandardMaterial color={paint} roughness={0.4} />
            </mesh>
            {/* Rear tailgate slogan board */}
            <mesh position={[0, 1.02, 2.24]}>
              <planeGeometry args={[1.72, 0.52]} />
              <meshStandardMaterial map={sloganTex} roughness={0.55} />
            </mesh>
            {/* Cargo load */}
            <CargoStack visual={cargoVisual} bedWidth={1.65} bedLength={2.3} bedY={0.81} />
          </group>
        )}

        {/* =================== 2. DESI SAMRAT 1613 (Classic Painted Lorry) =================== */}
        {isClassic && (
          <group>
            {/* Engine nose bonnet */}
            <mesh position={[0, 1.25, -2.95]} castShadow>
              <boxGeometry args={[1.85, 0.95, 1.25]} />
              <meshStandardMaterial color={paint} roughness={0.4} metalness={0.2} />
            </mesh>
            {/* Front grille */}
            <mesh position={[0, 1.22, -3.59]}>
              <boxGeometry args={[1.38, 0.62, 0.05]} />
              <meshStandardMaterial color="#facc15" roughness={0.35} metalness={0.6} />
            </mesh>
            {/* Main cab */}
            <mesh position={[0, 1.85, -1.85]} castShadow>
              <boxGeometry args={[2.28, 1.65, 1.65]} />
              <meshStandardMaterial color={paint} roughness={0.4} metalness={0.2} />
            </mesh>
            {/* Iconic Indian hand-painted crown / Taj arch above cabin */}
            <mesh position={[0, 2.95, -2.1]} castShadow>
              <boxGeometry args={[2.32, 0.58, 1.15]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            <mesh position={[0, 3.3, -2.2]} castShadow>
              <boxGeometry args={[1.65, 0.28, 0.8]} />
              <meshStandardMaterial color="#dc2626" roughness={0.35} />
            </mesh>
            {/* Windshield */}
            {!showInteriorDetails && (
              <mesh position={[0, 2.15, -2.69]}>
                <boxGeometry args={[2.02, 0.72, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            {/* Hand-painted wooden cargo body */}
            <mesh position={[0, 2.02, 1.38]} castShadow>
              <boxGeometry args={[2.4, 2.08, 4.75]} />
              <meshStandardMaterial color="#92400e" roughness={0.82} />
            </mesh>
            {/* Side ornamental paint stripes (trimmed to avoid Z-fighting with rear slogan board) */}
            <mesh position={[0, 1.55, 1.38]}>
              <boxGeometry args={[2.44, 0.34, 4.74]} />
              <meshStandardMaterial color={accent} roughness={0.45} />
            </mesh>
            <mesh position={[0, 2.45, 1.38]}>
              <boxGeometry args={[2.44, 0.24, 4.74]} />
              <meshStandardMaterial color="#15803d" roughness={0.45} />
            </mesh>
            {/* Rear iconic HORN OK PLEASE board */}
            <mesh position={[0, 1.98, 3.79]}>
              <planeGeometry args={[2.3, 1.18]} />
              <meshStandardMaterial map={sloganTex} roughness={0.5} />
            </mesh>
            {/* Rear mudflaps */}
            <mesh position={[-0.95, 0.55, 3.72]}>
              <boxGeometry args={[0.48, 0.55, 0.06]} />
              <meshStandardMaterial color="#111827" />
            </mesh>
            <mesh position={[0.95, 0.55, 3.72]}>
              <boxGeometry args={[0.48, 0.55, 0.06]} />
              <meshStandardMaterial color="#111827" />
            </mesh>
          </group>
        )}

        {/* =================== 3. DECCAN HAULER 2823 (10-Wheeler Heavy) =================== */}
        {isHeavy && (
          <group>
            {/* Modern high-roof cab */}
            <mesh position={[0, 2.0, -3.2]} castShadow>
              <boxGeometry args={[2.45, 2.35, 2.25]} />
              <meshStandardMaterial color={paint} roughness={0.3} metalness={0.38} />
            </mesh>
            {/* Aerodynamic roof spoiler */}
            <mesh position={[0, 3.3, -2.7]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[2.3, 0.48, 1.3]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            {/* Windshield */}
            {!showInteriorDetails && (
              <mesh position={[0, 2.28, -4.34]}>
                <boxGeometry args={[2.22, 0.94, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            {/* Grille slats */}
            <mesh position={[0, 1.25, -4.34]}>
              <boxGeometry args={[1.95, 0.78, 0.06]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.6} />
            </mesh>
            {/* Dual air horn trumpets on roof */}
            {[-0.65, 0.65].map((hx, i) => (
              <mesh key={i} position={[hx, 3.25, -3.8]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.04, 0.09, 0.65, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
            {/* Heavy reinforced cargo body or tanker */}
            {cargoVisual === 'tanker' ? (
              <mesh position={[0, 2.15, 1.25]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[1.06, 1.06, 6.2, 18]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.65} />
              </mesh>
            ) : (
              <>
                <mesh position={[0, 1.15, 1.25]} castShadow>
                  <boxGeometry args={[2.52, 0.55, 6.35]} />
                  <meshStandardMaterial color="#334155" roughness={0.7} />
                </mesh>
                <mesh position={[0, 2.25, 1.25]} castShadow>
                  <boxGeometry args={[2.5, 1.85, 6.3]} />
                  <meshStandardMaterial color={accent} roughness={0.48} metalness={0.2} />
                </mesh>
              </>
            )}
            {/* Rear slogan board */}
            <mesh position={[0, 2.15, 4.42]}>
              <planeGeometry args={[2.32, 1.15]} />
              <meshStandardMaterial map={sloganTex} roughness={0.5} />
            </mesh>
          </group>
        )}

        {/* =================== 4. BHARAT PRIMA 5530 (Tractor-Trailer) =================== */}
        {isPrima && (
          <group>
            {/* Sculpted flagship prime mover cab */}
            <mesh position={[0, 2.02, -2.0]} castShadow>
              <boxGeometry args={[2.52, 2.42, 2.46]} />
              <meshStandardMaterial color={paint} roughness={0.28} metalness={0.42} />
            </mesh>
            {/* Cab sleeper extension / integrated rear aero fairing */}
            <mesh position={[0, 3.36, -1.52]} rotation={[0.16, 0, 0]} castShadow>
              <boxGeometry args={[2.46, 0.44, 1.72]} />
              <meshStandardMaterial color={paint} roughness={0.28} metalness={0.42} />
            </mesh>
            {/* Side aero wing fairings */}
            {[-1.23, 1.23].map((sx, i) => (
              <mesh key={`sf_${i}`} position={[sx, 2.25, -0.68]}>
                <boxGeometry args={[0.08, 2.3, 0.44]} />
                <meshStandardMaterial color={paint} roughness={0.3} metalness={0.35} />
              </mesh>
            ))}
            {/* Accent trim */}
            <mesh position={[0, 1.48, -2.0]}>
              <boxGeometry args={[2.56, 0.22, 2.5]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            {/* Side cab windows */}
            {[-1.27, 1.27].map((sx, i) => (
              <mesh key={`sw_${i}`} position={[sx, 2.36, -2.35]}>
                <boxGeometry args={[0.04, 0.86, 1.2]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} />
              </mesh>
            ))}
            {/* Wing mirrors */}
            {[-1.42, 1.42].map((mx, i) => (
              <group key={`wm_${i}`} position={[mx, 2.32, -2.85]}>
                <mesh>
                  <boxGeometry args={[0.16, 0.56, 0.14]} />
                  <meshStandardMaterial color="#1f2937" roughness={0.5} />
                </mesh>
                <mesh position={[mx < 0 ? 0.12 : -0.12, 0.08, 0]}>
                  <boxGeometry args={[0.22, 0.05, 0.05]} />
                  <meshStandardMaterial color="#475569" />
                </mesh>
              </group>
            ))}
            {/* Chassis side diesel tanks */}
            {[-1.08, 1.08].map((tx, i) => (
              <mesh key={`ft_${i}`} position={[tx, 0.72, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 1.55, 14]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
              </mesh>
            ))}
            {/* Rear tractor wheel fenders */}
            {[-1.18, 1.18].map((fx, i) => (
              <mesh key={`rf_${i}`} position={[fx, 1.08, 2.35]}>
                <boxGeometry args={[0.56, 0.12, 2.55]} />
                <meshStandardMaterial color="#1e293b" roughness={0.65} />
              </mesh>
            ))}
            {/* Windshield */}
            {!showInteriorDetails && (
              <mesh position={[0, 2.38, -3.26]}>
                <boxGeometry args={[2.28, 0.98, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.1} metalness={0.9} transparent opacity={0.85} />
              </mesh>
            )}
            {/* Prominent front chrome grille */}
            <mesh position={[0, 1.25, -3.26]}>
              <boxGeometry args={[2.05, 0.9, 0.06]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.7} />
            </mesh>
            {[0.96, 1.15, 1.34, 1.53].map((gy, i) => (
              <mesh key={`gs_${i}`} position={[0, gy, -3.3]}>
                <boxGeometry args={[1.82, 0.06, 0.03]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
            {/* Chrome bullbars */}
            <mesh position={[0, 0.9, -3.35]}>
              <boxGeometry args={[2.2, 0.14, 0.12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
            {/* Exhaust stacks behind cab */}
            {[-1.12, 1.12].map((ex, i) => (
              <mesh key={i} position={[ex, 2.35, -0.68]}>
                <cylinderGeometry args={[0.08, 0.08, 2.3, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
              </mesh>
            ))}
            {/* Fifth-wheel hitch */}
            <mesh position={[0, 1.0, 2.05]}>
              <cylinderGeometry args={[0.62, 0.62, 0.16, 12]} />
              <meshStandardMaterial color="#1f2937" roughness={0.7} metalness={0.6} />
            </mesh>
          </group>
        )}

        {/* Shared Front Bumper + Yellow Indian Commercial Plate + Headlights */}
        <mesh position={[0, 0.56, isMini ? -1.94 : isClassic ? -3.66 : isHeavy ? -4.4 : -3.32]}>
          <boxGeometry args={[spec.widthM * 0.96, 0.28, 0.18]} />
          <meshStandardMaterial color={accent} roughness={0.45} metalness={0.4} />
        </mesh>
        {/* Front license plate */}
        <mesh position={[0, 0.56, (isMini ? -1.94 : isClassic ? -3.66 : isHeavy ? -4.4 : -3.32) - 0.1]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.62, 0.16]} />
          <meshStandardMaterial map={plateTex} roughness={0.45} />
        </mesh>
        {/* Headlights */}
        {[-spec.widthM * 0.34, spec.widthM * 0.34].map((hx, i) => (
          <mesh key={i} position={[hx, 0.85, (isMini ? -1.92 : isClassic ? -3.62 : isHeavy ? -4.36 : -3.28)]}>
            <boxGeometry args={[0.32, 0.18, 0.08]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fef08a"
              emissiveIntensity={headlights === 2 ? 3.0 : headlights === 1 ? 1.8 : 0.15}
            />
          </mesh>
        ))}

        {/* Side Turn Indicators (front & rear) */}
        <mesh position={[-spec.widthM * 0.45, 0.85, (isMini ? -1.88 : isClassic ? -3.6 : isHeavy ? -4.34 : -3.26)]} material={blinkMats.left}>
          <boxGeometry args={[0.14, 0.14, 0.09]} />
        </mesh>
        <mesh position={[spec.widthM * 0.45, 0.85, (isMini ? -1.88 : isClassic ? -3.6 : isHeavy ? -4.34 : -3.26)]} material={blinkMats.right}>
          <boxGeometry args={[0.14, 0.14, 0.09]} />
        </mesh>

        {/* Rear Tail/Brake/Indicator Lights + Rear Plate (non-trailer trucks) */}
        {!isPrima && (
          <group position={[0, 0.65, isMini ? 2.26 : isClassic ? 3.79 : 4.44]}>
            <mesh position={[-spec.widthM * 0.34, 0, 0]} material={blinkMats.brake}>
              <boxGeometry args={[0.36, 0.16, 0.08]} />
            </mesh>
            <mesh position={[spec.widthM * 0.34, 0, 0]} material={blinkMats.brake}>
              <boxGeometry args={[0.36, 0.16, 0.08]} />
            </mesh>
            <mesh position={[-spec.widthM * 0.45, 0, 0]} material={blinkMats.left}>
              <boxGeometry args={[0.14, 0.16, 0.08]} />
            </mesh>
            <mesh position={[spec.widthM * 0.45, 0, 0]} material={blinkMats.right}>
              <boxGeometry args={[0.14, 0.16, 0.08]} />
            </mesh>
            <mesh position={[0, -0.02, 0.01]} material={blinkMats.reverse}>
              <boxGeometry args={[0.24, 0.1, 0.06]} />
            </mesh>
            <mesh position={[0, -0.22, 0.01]}>
              <planeGeometry args={[0.68, 0.18]} />
              <meshStandardMaterial map={plateTex} roughness={0.45} />
            </mesh>
          </group>
        )}

        {/* LED Strip Accent Underglow / Cab Accent */}
        {hasLed && (
          <>
            <mesh position={[0, 0.42, isMini ? -1.85 : isClassic ? -3.55 : isHeavy ? -4.28 : -3.22]}>
              <boxGeometry args={[spec.widthM * 0.86, 0.06, 0.06]} />
              <meshStandardMaterial color={ledSpec.hex} emissive={ledSpec.hex} emissiveIntensity={2.8} />
            </mesh>
            <mesh position={[-spec.widthM * 0.48, 0.44, 0]}>
              <boxGeometry args={[0.05, 0.05, isPrima ? 4.2 : spec.lengthM * 0.72]} />
              <meshStandardMaterial color={ledSpec.hex} emissive={ledSpec.hex} emissiveIntensity={2.6} />
            </mesh>
            <mesh position={[spec.widthM * 0.48, 0.44, 0]}>
              <boxGeometry args={[0.05, 0.05, isPrima ? 4.2 : spec.lengthM * 0.72]} />
              <meshStandardMaterial color={ledSpec.hex} emissive={ledSpec.hex} emissiveIntensity={2.6} />
            </mesh>
            {/* Roof marquee strip */}
            <mesh position={[0, isMini ? 1.88 : isClassic ? 3.2 : 3.16, isMini ? -1.82 : isClassic ? -2.68 : isHeavy ? -4.2 : -3.1]}>
              <boxGeometry args={[spec.widthM * 0.74, 0.07, 0.07]} />
              <meshStandardMaterial color={ledSpec.hex} emissive={ledSpec.hex} emissiveIntensity={2.5} />
            </mesh>
          </>
        )}

        {/* Interior Cabin Dashboard (rendered with detail when in Cabin Cam) */}
        {showInteriorDetails && (
          <group
            position={[
              0,
              isMini ? 1.16 : isClassic ? 2.08 : isHeavy ? 2.2 : 2.24,
              isMini ? -1.58 : isClassic ? -2.45 : isHeavy ? -3.98 : -2.95,
            ]}
          >
            {/* Dashboard console */}
            <mesh position={[0, -0.02, -0.08]}>
              <boxGeometry args={[spec.widthM * 0.92, 0.34, 0.56]} />
              <meshStandardMaterial color="#111827" roughness={0.7} />
            </mesh>
            {/* Amber highway trim strip along dashboard lip */}
            <mesh position={[0, 0.145, 0.19]}>
              <boxGeometry args={[spec.widthM * 0.9, 0.02, 0.03]} />
              <meshStandardMaterial color="#f59e0b" roughness={0.4} emissive="#b45309" emissiveIntensity={0.45} />
            </mesh>
            {/* Illuminated instrument cluster dials */}
            <mesh position={[isMini ? 0.26 : isClassic ? 0.36 : 0.38, 0.24, 0.07]} rotation={[-0.28, 0, 0]}>
              <boxGeometry args={[0.46, 0.15, 0.04]} />
              <meshStandardMaterial color="#0f172a" roughness={0.35} />
            </mesh>
            {[-0.1, 0.1].map((ox, di) => (
              <group
                key={di}
                position={[(isMini ? 0.26 : isClassic ? 0.36 : 0.38) + ox, 0.245, 0.1]}
                rotation={[-0.28, 0, 0]}
              >
                <mesh>
                  <circleGeometry args={[0.058, 18]} />
                  <meshStandardMaterial
                    color="#0f172a"
                    emissive={di === 0 ? '#f59e0b' : '#38bdf8'}
                    emissiveIntensity={1.35}
                  />
                </mesh>
                <mesh position={[0, 0, 0.004]} rotation={[0, 0, di === 0 ? 1.15 : 0.65]}>
                  <boxGeometry args={[0.008, 0.044, 0.002]} />
                  <meshBasicMaterial color="#dc2626" />
                </mesh>
              </group>
            ))}
            {/* Right-hand drive (India RHD!) steering wheel */}
            <group
              position={[isMini ? 0.26 : isClassic ? 0.36 : 0.38, 0.18, 0.24]}
              rotation={[0.42, 0, 0]}
              ref={(el) => {
                if (visualRefs) visualRefs.current.steeringWheel = el;
              }}
            >
              <mesh>
                <torusGeometry args={[0.16, 0.022, 10, 28]} />
                <meshStandardMaterial color="#1f2937" roughness={0.55} />
              </mesh>
              <mesh>
                <boxGeometry args={[0.3, 0.032, 0.026]} />
                <meshStandardMaterial color="#475569" roughness={0.45} />
              </mesh>
              <mesh position={[0, -0.075, 0]}>
                <boxGeometry args={[0.032, 0.15, 0.026]} />
                <meshStandardMaterial color="#475569" roughness={0.45} />
              </mesh>
              <mesh>
                <cylinderGeometry args={[0.044, 0.044, 0.042, 12]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.35} />
              </mesh>
            </group>
            {/* Glowing marigold garland across top of windshield with connecting string & header beam */}
            <group position={[isMini ? 0.1 : 0.12, 0.56, -0.04]}>
              {/* Subtle top cab roof header frame */}
              <mesh position={[0.05, 0.14, 0.02]}>
                <boxGeometry args={[spec.widthM * 1.1, 0.08, 0.12]} />
                <meshStandardMaterial color="#0f172a" roughness={0.85} />
              </mesh>
              {/* Red hanging thread connecting marigold flowers */}
              <mesh position={[0.05, 0.085, 0]}>
                <boxGeometry args={[1.38, 0.01, 0.01]} />
                <meshStandardMaterial color="#991b1b" />
              </mesh>
              {[-0.58, -0.4, -0.22, -0.04, 0.14, 0.32, 0.5, 0.68].map((gx, i) => (
                <mesh key={i} position={[gx, -Math.abs(gx - 0.06) * 0.09 + 0.08, 0]}>
                  <sphereGeometry args={[0.048, 8, 8]} />
                  <meshStandardMaterial color={i % 2 === 0 ? '#f97316' : '#facc15'} roughness={0.65} />
                </mesh>
              ))}
              {/* Swaying central mascot / lotus charm */}
              <group
                position={[0.05, 0.04, 0.02]}
                ref={(el) => {
                  if (visualRefs) visualRefs.current.garland = el;
                }}
              >
                <mesh position={[0, -0.09, 0]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.18, 6]} />
                  <meshStandardMaterial color="#dc2626" />
                </mesh>
                <mesh position={[0, -0.2, 0]}>
                  <octahedronGeometry args={[0.048, 0]} />
                  <meshStandardMaterial color="#facc15" metalness={0.7} roughness={0.25} emissive="#b45309" emissiveIntensity={0.65} />
                </mesh>
              </group>
            </group>
          </group>
        )}
      </group>

      {/* Articulated Trailer for Bharat Prima 5530 */}
      {isPrima && (
        <group
          position={[0, 0, 2.05]}
          ref={(el) => {
            if (visualRefs) visualRefs.current.trailer = el;
          }}
        >
          {/* Grounded trailer contact shadow rotating with articulated hitch */}
          {showGroundEffects && (
            <mesh position={[0, 0.03, 3.8]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
              <planeGeometry args={[3.7, 9.2]} />
              <meshBasicMaterial
                map={contactShadowTex}
                transparent
                opacity={0.78}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-1}
              />
            </mesh>
          )}
          {/* Trailer deck & chassis extending backward (+Z) */}
          <mesh position={[0, 1.1, 3.6]} castShadow>
            <boxGeometry args={[2.55, 0.28, 7.6]} />
            <meshStandardMaterial color="#1f2937" roughness={0.75} />
          </mesh>
          {/* Container or tanker */}
          {cargoVisual === 'tanker' ? (
            <group>
              <mesh position={[0, 2.38, 3.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[1.15, 1.15, 7.0, 24]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.28} metalness={0.7} />
              </mesh>
              {/* Domed front & rear tanker caps */}
              <mesh position={[0, 2.38, 0.1]} scale={[1, 1, 0.42]}>
                <sphereGeometry args={[1.15, 20, 14]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0, 2.38, 7.1]} scale={[1, 1, 0.42]}>
                <sphereGeometry args={[1.15, 20, 14]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.72} />
              </mesh>
              {/* Structural saffron/amber hazard reinforcement bands */}
              {[1.1, 2.75, 4.45, 6.1].map((bz, bi) => (
                <mesh key={bi} position={[0, 2.38, bz]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[1.17, 1.17, 0.24, 24]} />
                  <meshStandardMaterial color={bi === 1 || bi === 2 ? '#f59e0b' : '#b91c1c'} roughness={0.4} metalness={0.35} />
                </mesh>
              ))}
              {/* Top safety walkway & manhole valves */}
              <mesh position={[0, 3.55, 3.6]}>
                <boxGeometry args={[0.52, 0.08, 6.2]} />
                <meshStandardMaterial color="#334155" roughness={0.75} metalness={0.5} />
              </mesh>
              {[1.9, 3.6, 5.3].map((vz, vi) => (
                <mesh key={vi} position={[0, 3.65, vz]}>
                  <cylinderGeometry args={[0.24, 0.24, 0.18, 12]} />
                  <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.5} />
                </mesh>
              ))}
            </group>
          ) : (
            <>
              <mesh position={[0, 2.48, 3.6]} castShadow>
                <boxGeometry args={[2.52, 2.48, 7.45]} />
                <meshStandardMaterial color="#1e3a8a" roughness={0.5} metalness={0.35} />
              </mesh>
              {/* Side Bharat Haul gold stripe */}
              <mesh position={[0, 2.48, 3.6]}>
                <boxGeometry args={[2.56, 0.36, 7.3]} />
                <meshStandardMaterial color="#f59e0b" roughness={0.4} />
              </mesh>
            </>
          )}
          {/* Trailer rear mudguard fenders */}
          {[-1.2, 1.2].map((fx, i) => (
            <mesh key={`tf_${i}`} position={[fx, 1.06, 5.68]}>
              <boxGeometry args={[0.52, 0.12, 2.65]} />
              <meshStandardMaterial color="#1e293b" roughness={0.7} />
            </mesh>
          ))}
          {/* Trailer rear slogan board */}
          <mesh position={[0, 2.32, cargoVisual === 'tanker' ? 7.62 : 7.35]}>
            <planeGeometry args={[2.32, 1.18]} />
            <meshStandardMaterial map={sloganTex} roughness={0.5} />
          </mesh>
          {/* Trailer rear lights & plate */}
          <mesh position={[-0.9, 0.72, 7.42]} material={blinkMats.brake}>
            <boxGeometry args={[0.42, 0.16, 0.08]} />
          </mesh>
          <mesh position={[0.9, 0.72, 7.42]} material={blinkMats.brake}>
            <boxGeometry args={[0.42, 0.16, 0.08]} />
          </mesh>
          <mesh position={[-1.14, 0.72, 7.42]} material={blinkMats.left}>
            <boxGeometry args={[0.16, 0.16, 0.08]} />
          </mesh>
          <mesh position={[1.14, 0.72, 7.42]} material={blinkMats.right}>
            <boxGeometry args={[0.16, 0.16, 0.08]} />
          </mesh>
          <mesh position={[0, 0.56, 7.42]}>
            <planeGeometry args={[0.72, 0.18]} />
            <meshStandardMaterial map={plateTex} roughness={0.45} />
          </mesh>
          {/* Trailer tandem rear axles (registered so wheels spin cleanly in useFrame!) */}
          {[5.1, 6.25].map((tz, ti) => (
            <React.Fragment key={ti}>
              <group ref={setWheelRef(6 + ti * 2)} position={[-1.22, wheelR, tz]}>
                <WheelMesh radius={wheelR} width={0.42} />
              </group>
              <group ref={setWheelRef(7 + ti * 2)} position={[1.22, wheelR, tz]}>
                <WheelMesh radius={wheelR} width={0.42} />
              </group>
            </React.Fragment>
          ))}
        </group>
      )}
    </group>
  );
};
