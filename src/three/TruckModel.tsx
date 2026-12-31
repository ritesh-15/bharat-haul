import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { LED_OPTIONS, TRUCK_SPECS } from '../data/trucks';
import {
  getContactShadowTexture,
  getContainerSideTexture,
  getCrownMuralTexture,
  getDoorMuralTexture,
  getHazardPlacardTexture,
  getHeadlightPoolTexture,
  getLicensePlateTexture,
  getMudflapTexture,
  getRearSloganTexture,
  getTankerSideTexture,
  getTarpaulinTexture,
  getWheelHubTexture,
  getWoodSlatBodyTexture,
} from '../textures/canvasTextures';
import type { CargoCategory, FreightContract, HeadlightMode, IndicatorState, TruckCustomization, TruckId } from '../types/game';
import { CabinInterior } from './CabinInterior';

export interface TruckVisualRefs {
  cabBody?: THREE.Group | null;
  wheels?: Array<THREE.Object3D | null>;
  frontPivots?: Array<THREE.Object3D | null>;
  trailer?: THREE.Group | null;
  steeringWheel?: THREE.Object3D | null;
  garland?: THREE.Object3D | null;
  nimbuMirchi?: THREE.Object3D | null;
  ganeshIdol?: THREE.Object3D | null;
  speedNeedle?: THREE.Object3D | null;
  rpmNeedle?: THREE.Object3D | null;
  gearLever?: THREE.Object3D | null;
  indicatorStalk?: THREE.Object3D | null;
  wiperL?: THREE.Object3D | null;
  wiperR?: THREE.Object3D | null;
  leftBlinkMats?: THREE.MeshStandardMaterial[];
  rightBlinkMats?: THREE.MeshStandardMaterial[];
  brakeMats?: THREE.MeshStandardMaterial[];
  reverseMats?: THREE.MeshStandardMaterial[];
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

function WheelMesh({
  radius,
  width,
  dual = false,
  side = 1,
  hubTex,
}: {
  radius: number;
  width: number;
  dual?: boolean;
  side?: -1 | 1;
  hubTex: THREE.CanvasTexture;
}) {
  const singleW = dual ? width * 0.62 : width;
  const offsets = dual ? [-width * 0.38, width * 0.38] : [0];
  const outerFaceX = side * ((dual ? width * 0.38 + singleW * 0.5 : singleW * 0.5) + 0.015);

  return (
    <group>
      {offsets.map((ox, i) => (
        <mesh key={i} position={[ox, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[radius, radius, singleW, 18]} />
          <meshStandardMaterial color="#18181b" roughness={0.92} metalness={0.05} />
        </mesh>
      ))}
      {/* Inner spacer drum on dual tires */}
      {dual && (
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[radius * 0.62, radius * 0.62, width * 0.9, 12]} />
          <meshStandardMaterial color="#1f2937" roughness={0.75} metalness={0.5} />
        </mesh>
      )}
      {/* Painted Indian commercial hub cap with 8 steel lug nuts */}
      <mesh position={[outerFaceX, 0, 0]} rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
        <circleGeometry args={[radius * 0.58, 18]} />
        <meshStandardMaterial map={hubTex} roughness={0.35} metalness={0.55} />
      </mesh>
    </group>
  );
}

function AxleHousing({ y, z, width }: { y: number; z: number; width: number }) {
  return (
    <group position={[0, y, z]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.075, 0.075, width * 0.92, 8]} />
        <meshStandardMaterial color="#1f2937" roughness={0.7} metalness={0.65} />
      </mesh>
      {/* Center differential pumpkin */}
      <mesh>
        <sphereGeometry args={[0.17, 8, 8]} />
        <meshStandardMaterial color="#111827" roughness={0.75} metalness={0.6} />
      </mesh>
    </group>
  );
}

function WestCoastMirrors({ xOffset, y, z }: { xOffset: number; y: number; z: number }) {
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={`wcm_${side}`} position={[side * xOffset, y, z]}>
          {/* Top & bottom chrome tubular struts */}
          <mesh position={[-side * 0.14, 0.28, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.3, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[-side * 0.14, -0.26, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.3, 6]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* Vertical main flat mirror housing */}
          <mesh castShadow>
            <boxGeometry args={[0.12, 0.56, 0.07]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.038]}>
            <planeGeometry args={[0.095, 0.48]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.08} />
          </mesh>
          {/* Lower convex blind-spot round mirror */}
          <mesh position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.04, 12]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function NimbuMirchiCharm({
  x,
  y,
  z,
  innerRef,
}: {
  x: number;
  y: number;
  z: number;
  innerRef?: (el: THREE.Group | null) => void;
}) {
  return (
    <group position={[x, y, z]} ref={innerRef}>
      {/* Thread anchored cleanly under bumper (bottom tip stays well above y >= 0.16!) */}
      <mesh position={[0, -0.09, 0]}>
        <cylinderGeometry args={[0.006, 0.006, 0.18, 5]} />
        <meshStandardMaterial color="#d6d3d1" />
      </mesh>
      {/* Top black charcoal disc */}
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.024, 0.024, 0.018, 8]} />
        <meshStandardMaterial color="#111827" roughness={0.9} />
      </mesh>
      {/* Bright yellow nimbu (lemon) */}
      <mesh position={[0, -0.1, 0]}>
        <sphereGeometry args={[0.032, 8, 8]} />
        <meshStandardMaterial color="#facc15" roughness={0.55} />
      </mesh>
      {/* Clustered green chillies (mirchi) */}
      {[-0.022, 0, 0.022].map((mx, i) => (
        <mesh key={i} position={[mx, -0.175, i === 1 ? 0.01 : -0.008]} rotation={[0.15, 0, mx * 6]}>
          <coneGeometry args={[0.014, 0.09, 5]} />
          <meshStandardMaterial color="#16a34a" roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

function RoofLuggageCarrier({
  y,
  z,
  width,
  depth,
  tarpTex,
}: {
  y: number;
  z: number;
  width: number;
  depth: number;
  tarpTex: THREE.CanvasTexture;
}) {
  return (
    <group position={[0, y, z]}>
      {/* Steel tubular rack rails */}
      {[-width * 0.48, width * 0.48].map((rx, i) => (
        <mesh key={`rr_${i}`} position={[rx, 0.14, 0]}>
          <boxGeometry args={[0.05, 0.28, depth]} />
          <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 0.14, -depth * 0.48]}>
        <boxGeometry args={[width, 0.28, 0.05]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.14, depth * 0.48]}>
        <boxGeometry args={[width, 0.28, 0.05]} />
        <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
      </mesh>
      {/* Strapped blue HDPE tarpaulin cargo bundle */}
      <mesh position={[0, 0.28, 0]} castShadow>
        <boxGeometry args={[width * 0.88, 0.44, depth * 0.84]} />
        <meshStandardMaterial map={tarpTex} roughness={0.78} />
      </mesh>
      {/* Yellow rope cross straps */}
      {[-depth * 0.22, depth * 0.22].map((sz, i) => (
        <mesh key={`rs_${i}`} position={[0, 0.51, sz]}>
          <boxGeometry args={[width * 0.9, 0.025, 0.035]} />
          <meshStandardMaterial color="#facc15" roughness={0.6} />
        </mesh>
      ))}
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
        <mesh position={[0, 0.36, 0]} castShadow>
          <boxGeometry args={[w, 0.72, l]} />
          <meshStandardMaterial color="#9a5d29" roughness={0.85} />
        </mesh>
        {/* Wooden crate slat bands */}
        {[0.18, 0.42, 0.62].map((sy, i) => (
          <mesh key={i} position={[0, sy, 0]}>
            <boxGeometry args={[w + 0.03, 0.07, l + 0.03]} />
            <meshStandardMaterial color="#78350f" roughness={0.9} />
          </mesh>
        ))}
        {/* Mound of Nagpur oranges using dodecahedron clusters */}
        {[-0.28, 0, 0.28].map((fx, xi) =>
          [-0.32, -0.1, 0.12, 0.34].map((fz, zi) => (
            <mesh key={`${xi}_${zi}`} position={[fx * w, 0.84, fz * l]} castShadow>
              <dodecahedronGeometry args={[0.19, 0]} />
              <meshStandardMaterial color={(xi + zi) % 2 === 0 ? '#f97316' : '#fb923c'} roughness={0.62} />
            </mesh>
          ))
        )}
        {/* Green woven cargo net cap */}
        <mesh position={[0, 0.9, 0]}>
          <boxGeometry args={[w * 0.96, 0.02, l * 0.94]} />
          <meshStandardMaterial color="#15803d" wireframe transparent opacity={0.65} />
        </mesh>
      </group>
    );
  }

  if (visual === 'cement' || visual === 'heavy') {
    return (
      <group position={[0, bedY, 0]}>
        {/* Stacked woven cement sacks */}
        {[0.2, 0.46].map((sy, i) => (
          <mesh key={`sk_${i}`} position={[0, sy, -l * 0.18]} castShadow>
            <boxGeometry args={[w * (i === 0 ? 0.98 : 0.88), 0.24, l * 0.56]} />
            <meshStandardMaterial color={i === 0 ? '#9ca3af' : '#cbd5e1'} roughness={0.95} />
          </mesh>
        ))}
        {/* Multi-rod TMT steel rebar bundle */}
        {[-0.22, -0.07, 0.08, 0.23].map((rx, i) => (
          <mesh key={`rb_${i}`} position={[rx * w, 0.36 + (i % 2) * 0.12, l * 0.26]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.075, 0.075, l * 0.56, 8]} />
            <meshStandardMaterial color="#374151" roughness={0.48} metalness={0.78} />
          </mesh>
        ))}
        {/* Yellow ratchet straps */}
        {[-l * 0.32, l * 0.05].map((sz, i) => (
          <mesh key={`st_${i}`} position={[0, 0.36, sz]}>
            <boxGeometry args={[w + 0.04, 0.48, 0.07]} />
            <meshStandardMaterial color="#facc15" roughness={0.5} />
          </mesh>
        ))}
      </group>
    );
  }

  if (visual === 'electronics' || visual === 'fragile') {
    return (
      <group position={[0, bedY, 0]}>
        <mesh position={[0, 0.64, 0]} castShadow>
          <boxGeometry args={[w * 0.94, 1.28, l * 0.92]} />
          <meshStandardMaterial color="#1d4ed8" roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.92, 0]}>
          <boxGeometry args={[w * 0.96, 0.18, l * 0.94]} />
          <meshStandardMaterial color="#facc15" roughness={0.5} />
        </mesh>
        {/* Red fragile corner protectors */}
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`cg_${sx}_${sz}`} position={[sx * w * 0.47, 0.64, sz * l * 0.46]}>
              <boxGeometry args={[0.06, 1.3, 0.06]} />
              <meshStandardMaterial color="#dc2626" roughness={0.45} />
            </mesh>
          ))
        )}
      </group>
    );
  }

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
 * Renders one of the 4 distinct, authentic Indian commercial trucks.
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
  const paint = customization.paintColor;
  const accent = customization.accentColor;

  const sloganTex = useMemo(() => getRearSloganTexture(customization.slogan), [customization.slogan]);
  const plateTex = useMemo(() => getLicensePlateTexture(spec.plateNumber), [spec.plateNumber]);
  const contactShadowTex = useMemo(() => getContactShadowTexture(), []);
  const headlightPoolTex = useMemo(() => getHeadlightPoolTexture(), []);
  const doorMuralTex = useMemo(() => getDoorMuralTexture(paint, accent), [paint, accent]);
  const crownMuralTex = useMemo(() => getCrownMuralTexture(accent), [accent]);
  const woodSlatTex = useMemo(() => getWoodSlatBodyTexture(accent), [accent]);
  const mudflapTex = useMemo(() => getMudflapTexture(), []);
  const hazardTex = useMemo(() => getHazardPlacardTexture(), []);
  const tankerTex = useMemo(() => getTankerSideTexture(), []);
  const containerTex = useMemo(() => getContainerSideTexture(), []);
  const tarpTex = useMemo(() => getTarpaulinTexture(), []);
  const wheelHubTex = useMemo(() => getWheelHubTexture(), []);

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

  const isMini = truckId === 'chota_haathi';
  const isClassic = truckId === 'desi_samrat';
  const isHeavy = truckId === 'deccan_hauler';
  const isPrima = truckId === 'bharat_prima';

  const wheelR = isMini ? 0.36 : 0.52;
  const wheelW = isMini ? 0.22 : 0.42;
  const frontZ = isMini ? -1.3 : isClassic ? -2.25 : isHeavy ? -2.9 : -1.95;
  const rearZ1 = isMini ? 1.3 : isClassic ? 2.15 : isHeavy ? 1.9 : 1.75;
  const rearZ2 = isHeavy ? 3.25 : 2.95;
  const axleHalf = isMini ? spec.widthM * 0.48 : spec.widthM * 0.44;
  const headlightZ = isMini ? -1.92 : isClassic ? -3.62 : isHeavy ? -4.36 : -3.28;
  const bumperZ = isMini ? -1.94 : isClassic ? -3.66 : isHeavy ? -4.4 : -3.32;
  const poolLen = headlights === 2 ? 32 : 20;
  const poolW = headlights === 2 ? 14 : 10;

  const setWheelRef = (idx: number) => (el: THREE.Object3D | null) => {
    if (visualRefs) visualRefs.current.wheels![idx] = el;
  };
  const setPivotRef = (idx: number) => (el: THREE.Object3D | null) => {
    if (visualRefs) visualRefs.current.frontPivots![idx] = el;
  };

  const rearBacklightIntensity = headlights > 0 ? 0.28 : 0;
  const sloganBacklightIntensity = headlights > 0 ? 0.14 : 0;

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

      {/* Smooth twin-oval feathered halogen headlight pool (zero hard cutoff edges on all 4 sides!) */}
      {showGroundEffects && headlights > 0 && (
        <mesh
          position={[0, 0.048, headlightZ - poolLen * 0.44]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
        >
          <planeGeometry args={[poolW, poolLen]} />
          <meshBasicMaterial
            map={headlightPoolTex}
            transparent
            opacity={headlights === 2 ? (lowVisibility ? 0.88 : 0.34) : lowVisibility ? 0.62 : 0.2}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Single non-shadow SpotLight illuminating roadwork, cows & puddles during night/rain/fog */}
      {showGroundEffects && lowVisibility && headlights > 0 && (
        <>
          <primitive object={spotTarget} position={[0, 0.15, headlightZ - (headlights === 2 ? 36 : 22)]} />
          <spotLight
            ref={(el) => {
              spotLightRef.current = el;
              if (visualRefs) visualRefs.current.spotLight = el;
            }}
            position={[0, 1.08, headlightZ - 0.15]}
            angle={headlights === 2 ? 0.62 : 0.46}
            penumbra={0.78}
            distance={headlights === 2 ? 76 : 46}
            decay={1.35}
            intensity={headlights === 2 ? 22 : 13}
            color="#fff3c4"
            castShadow={false}
          />
        </>
      )}

      {/* Chassis frame rails */}
      <mesh position={[0, wheelR + 0.12, isPrima ? 0.1 : 0]} castShadow>
        <boxGeometry args={[spec.widthM * 0.62, 0.22, isPrima ? 5.6 : spec.lengthM * 0.92]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} metalness={0.5} />
      </mesh>

      {/* Spare tire slung cleanly under chassis on heavy trucks (y >= 0.45) */}
      {!isMini && (
        <mesh
          position={[0, 0.56, isClassic ? 0.3 : isHeavy ? 0.1 : 0.4]}
          rotation={[0, 0, 0]}
        >
          <cylinderGeometry args={[wheelR * 0.85, wheelR * 0.85, 0.22, 16]} />
          <meshStandardMaterial color="#18181b" roughness={0.95} />
        </mesh>
      )}

      {/* Rear axle tubes & differential housings */}
      <AxleHousing y={wheelR} z={rearZ1} width={axleHalf * 2} />
      {(isHeavy || isPrima) && <AxleHousing y={wheelR} z={rearZ2} width={axleHalf * 2} />}

      {/* Steerable front wheels */}
      <group ref={setPivotRef(0)} position={[-axleHalf, wheelR, frontZ]}>
        <group ref={setWheelRef(0)}>
          <WheelMesh radius={wheelR} width={isMini ? 0.22 : 0.3} side={-1} hubTex={wheelHubTex} />
        </group>
      </group>
      <group ref={setPivotRef(1)} position={[axleHalf, wheelR, frontZ]}>
        <group ref={setWheelRef(1)}>
          <WheelMesh radius={wheelR} width={isMini ? 0.22 : 0.3} side={1} hubTex={wheelHubTex} />
        </group>
      </group>

      {/* Rear driven axles (true dual tires on heavy trucks!) */}
      <group ref={setWheelRef(2)} position={[-axleHalf, wheelR, rearZ1]}>
        <WheelMesh radius={wheelR} width={wheelW} dual={!isMini} side={-1} hubTex={wheelHubTex} />
      </group>
      <group ref={setWheelRef(3)} position={[axleHalf, wheelR, rearZ1]}>
        <WheelMesh radius={wheelR} width={wheelW} dual={!isMini} side={1} hubTex={wheelHubTex} />
      </group>

      {(isHeavy || isPrima) && (
        <>
          <group ref={setWheelRef(4)} position={[-axleHalf, wheelR, rearZ2]}>
            <WheelMesh radius={wheelR} width={wheelW} dual={true} side={-1} hubTex={wheelHubTex} />
          </group>
          <group ref={setWheelRef(5)} position={[axleHalf, wheelR, rearZ2]}>
            <WheelMesh radius={wheelR} width={wheelW} dual={true} side={1} hubTex={wheelHubTex} />
          </group>
        </>
      )}

      {/* Cab + body suspension group (rolls, pitches & bounces dynamically in useFrame!) */}
      <group
        ref={(el) => {
          if (visualRefs) visualRefs.current.cabBody = el;
        }}
      >
        {/* =================== 1. CHOTA HAATHI 750 =================== */}
        {isMini && (
          <group>
            <mesh position={[0, 1.22, -1.1]} castShadow>
              <boxGeometry args={[1.72, 1.32, 1.55]} />
              <meshStandardMaterial color={paint} roughness={0.35} metalness={0.25} />
            </mesh>
            {!showInteriorDetails && (
              <mesh position={[0, 1.48, -1.89]}>
                <boxGeometry args={[1.52, 0.62, 0.04]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            <WestCoastMirrors xOffset={0.98} y={1.4} z={-1.56} />
            <mesh position={[0, 0.95, -1.1]}>
              <boxGeometry args={[1.74, 0.14, 1.56]} />
              <meshStandardMaterial color={accent} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.72, 0.95]} castShadow>
              <boxGeometry args={[1.78, 0.18, 2.55]} />
              <meshStandardMaterial color="#334155" roughness={0.8} />
            </mesh>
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
            {/* Rear tailgate slogan board with subtle night glow */}
            <mesh position={[0, 1.02, 2.24]}>
              <planeGeometry args={[1.72, 0.52]} />
              <meshStandardMaterial
                map={sloganTex}
                roughness={0.55}
                emissive="#fde68a"
                emissiveMap={sloganTex}
                emissiveIntensity={sloganBacklightIntensity}
              />
            </mesh>
            {/* Mini painted mudflaps (clearance y >= 0.16!) */}
            {[-0.7, 0.7].map((mx, i) => (
              <mesh key={`mmf_${i}`} position={[mx, 0.36, 2.18]}>
                <boxGeometry args={[0.32, 0.32, 0.04]} />
                <meshStandardMaterial map={mudflapTex} roughness={0.8} />
              </mesh>
            ))}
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
            <mesh position={[0, 1.22, -3.59]}>
              <boxGeometry args={[1.38, 0.62, 0.05]} />
              <meshStandardMaterial color="#facc15" roughness={0.35} metalness={0.6} />
            </mesh>
            {/* Main cab */}
            <mesh position={[0, 1.85, -1.85]} castShadow>
              <boxGeometry args={[2.28, 1.65, 1.65]} />
              <meshStandardMaterial color={paint} roughness={0.4} metalness={0.2} />
            </mesh>
            {/* Hand-painted SHUBH LABH cab door murals */}
            {[-1.15, 1.15].map((dx, i) => (
              <mesh key={`dm_${i}`} position={[dx, 1.56, -1.85]} rotation={[0, dx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                <planeGeometry args={[1.18, 0.96]} />
                <meshStandardMaterial map={doorMuralTex} roughness={0.45} />
              </mesh>
            ))}
            {/* Side boarding steps */}
            {[-1.18, 1.18].map((sx, i) => (
              <mesh key={`st_${i}`} position={[sx, 0.72, -1.85]}>
                <boxGeometry args={[0.18, 0.08, 0.72]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.4} />
              </mesh>
            ))}
            {/* Side diesel fuel tank */}
            <mesh position={[-1.02, 0.72, -0.35]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.26, 0.26, 1.25, 12]} />
              <meshStandardMaterial color="#64748b" metalness={0.72} roughness={0.35} />
            </mesh>
            {/* Iconic Indian hand-painted crown / Taj arch above cabin */}
            <mesh position={[0, 2.95, -2.1]} castShadow>
              <boxGeometry args={[2.32, 0.58, 1.15]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            <mesh position={[0, 2.95, -2.69]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[2.24, 0.54]} />
              <meshStandardMaterial map={crownMuralTex} roughness={0.4} />
            </mesh>
            <mesh position={[0, 3.3, -2.2]} castShadow>
              <boxGeometry args={[1.65, 0.28, 0.8]} />
              <meshStandardMaterial color="#dc2626" roughness={0.35} />
            </mesh>
            {/* Dual brass air horn trumpets on crown */}
            {[-0.65, 0.65].map((hx, i) => (
              <mesh key={`ch_${i}`} position={[hx, 3.32, -2.55]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.045, 0.09, 0.62, 8]} />
                <meshStandardMaterial color="#f59e0b" metalness={0.85} roughness={0.2} />
              </mesh>
            ))}
            {/* Strapped blue tarpaulin Roof Luggage Carrier */}
            <RoofLuggageCarrier y={3.14} z={-0.35} width={2.15} depth={1.85} tarpTex={tarpTex} />
            {!showInteriorDetails && (
              <mesh position={[0, 2.15, -2.69]}>
                <boxGeometry args={[2.02, 0.72, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            <WestCoastMirrors xOffset={1.32} y={2.12} z={-2.42} />
            {/* Teak wooden slat painted cargo body */}
            <mesh position={[0, 2.02, 1.38]} castShadow>
              <boxGeometry args={[2.4, 2.08, 4.74]} />
              <meshStandardMaterial map={woodSlatTex} roughness={0.78} />
            </mesh>
            {/* Side reflective red-white conspicuity strip */}
            {[-1.21, 1.21].map((sx, i) => (
              <mesh key={`rf_${i}`} position={[sx, 1.05, 1.38]}>
                <boxGeometry args={[0.03, 0.1, 4.65]} />
                <meshStandardMaterial color="#f8fafc" emissive="#dc2626" emissiveIntensity={headlights > 0 ? 0.5 : 0.1} />
              </mesh>
            ))}
            {/* Rear iconic HORN OK PLEASE board (offset cleanly past body to zero Z-fight!) */}
            <mesh position={[0, 1.98, 3.79]}>
              <planeGeometry args={[2.3, 1.18]} />
              <meshStandardMaterial
                map={sloganTex}
                roughness={0.5}
                emissive="#fde68a"
                emissiveMap={sloganTex}
                emissiveIntensity={sloganBacklightIntensity}
              />
            </mesh>
            {/* Rear reflective warning chevrons */}
            {[-0.95, 0.95].map((rx, i) => (
              <mesh key={`rc_${i}`} position={[rx, 1.08, 3.79]}>
                <planeGeometry args={[0.42, 0.14]} />
                <meshStandardMaterial color="#dc2626" emissive="#ef4444" emissiveIntensity={headlights > 0 ? 0.8 : 0.15} />
              </mesh>
            ))}
            {/* Painted KEEP DISTANCE mudflaps (bottom edge >= 0.24!) */}
            {[-0.95, 0.95].map((mx, i) => (
              <mesh key={`cmf_${i}`} position={[mx, 0.52, 3.72]}>
                <boxGeometry args={[0.5, 0.52, 0.05]} />
                <meshStandardMaterial map={mudflapTex} roughness={0.78} />
              </mesh>
            ))}
          </group>
        )}

        {/* =================== 3. DECCAN HAULER 2823 (10-Wheeler Heavy) =================== */}
        {isHeavy && (
          <group>
            <mesh position={[0, 2.0, -3.2]} castShadow>
              <boxGeometry args={[2.45, 2.35, 2.25]} />
              <meshStandardMaterial color={paint} roughness={0.3} metalness={0.38} />
            </mesh>
            <mesh position={[0, 3.3, -2.7]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[2.3, 0.48, 1.3]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            {/* Compact roof luggage rack behind aero spoiler */}
            <RoofLuggageCarrier y={3.18} z={-1.15} width={2.15} depth={1.25} tarpTex={tarpTex} />
            {/* Cab door murals */}
            {[-1.24, 1.24].map((dx, i) => (
              <mesh key={`hdm_${i}`} position={[dx, 1.66, -3.2]} rotation={[0, dx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                <planeGeometry args={[1.38, 1.02]} />
                <meshStandardMaterial map={doorMuralTex} roughness={0.42} />
              </mesh>
            ))}
            {/* Side boarding steps & diesel tank */}
            {[-1.28, 1.28].map((sx, i) => (
              <mesh key={`hst_${i}`} position={[sx, 0.72, -3.2]}>
                <boxGeometry args={[0.2, 0.08, 0.85]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.35} />
              </mesh>
            ))}
            <mesh position={[-1.08, 0.72, -0.95]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.3, 0.3, 1.5, 14]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.3} />
            </mesh>
            <WestCoastMirrors xOffset={1.42} y={2.25} z={-3.95} />
            {!showInteriorDetails && (
              <mesh position={[0, 2.28, -4.34]}>
                <boxGeometry args={[2.22, 0.94, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} transparent opacity={0.85} />
              </mesh>
            )}
            <mesh position={[0, 1.25, -4.34]}>
              <boxGeometry args={[1.95, 0.78, 0.06]} />
              <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.6} />
            </mesh>
            {[-0.65, 0.65].map((hx, i) => (
              <mesh key={i} position={[hx, 3.25, -3.8]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.04, 0.09, 0.65, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
              </mesh>
            ))}
            {cargoVisual === 'tanker' ? (
              <group>
                <mesh position={[0, 2.15, 1.25]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[1.06, 1.06, 6.2, 20]} />
                  <meshStandardMaterial color="#e2e8f0" roughness={0.25} metalness={0.65} />
                </mesh>
                {[-1.08, 1.08].map((sx, i) => (
                  <mesh key={`hp_${i}`} position={[sx, 2.15, 1.25]} rotation={[0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                    <planeGeometry args={[0.92, 0.92]} />
                    <meshStandardMaterial map={hazardTex} transparent roughness={0.4} />
                  </mesh>
                ))}
              </group>
            ) : (
              <>
                <mesh position={[0, 1.15, 1.25]} castShadow>
                  <boxGeometry args={[2.52, 0.55, 6.35]} />
                  <meshStandardMaterial color="#334155" roughness={0.7} />
                </mesh>
                <mesh position={[0, 2.25, 1.25]} castShadow>
                  <boxGeometry args={[2.5, 1.85, 6.3]} />
                  <meshStandardMaterial map={woodSlatTex} roughness={0.72} />
                </mesh>
              </>
            )}
            <mesh position={[0, 2.15, 4.42]}>
              <planeGeometry args={[2.32, 1.15]} />
              <meshStandardMaterial
                map={sloganTex}
                roughness={0.5}
                emissive="#fde68a"
                emissiveMap={sloganTex}
                emissiveIntensity={sloganBacklightIntensity}
              />
            </mesh>
            {[-0.95, 0.95].map((mx, i) => (
              <mesh key={`hmf_${i}`} position={[mx, 0.52, 4.38]}>
                <boxGeometry args={[0.5, 0.52, 0.05]} />
                <meshStandardMaterial map={mudflapTex} roughness={0.78} />
              </mesh>
            ))}
          </group>
        )}

        {/* =================== 4. BHARAT PRIMA 5530 (Tractor-Trailer) =================== */}
        {isPrima && (
          <group>
            <mesh position={[0, 2.02, -2.0]} castShadow>
              <boxGeometry args={[2.52, 2.42, 2.46]} />
              <meshStandardMaterial color={paint} roughness={0.28} metalness={0.42} />
            </mesh>
            <mesh position={[0, 3.36, -1.52]} rotation={[0.16, 0, 0]} castShadow>
              <boxGeometry args={[2.46, 0.44, 1.72]} />
              <meshStandardMaterial color={paint} roughness={0.28} metalness={0.42} />
            </mesh>
            {[-1.23, 1.23].map((sx, i) => (
              <mesh key={`sf_${i}`} position={[sx, 2.25, -0.68]}>
                <boxGeometry args={[0.08, 2.3, 0.44]} />
                <meshStandardMaterial color={paint} roughness={0.3} metalness={0.35} />
              </mesh>
            ))}
            <mesh position={[0, 1.48, -2.0]}>
              <boxGeometry args={[2.56, 0.22, 2.5]} />
              <meshStandardMaterial color={accent} roughness={0.35} />
            </mesh>
            {[-1.27, 1.27].map((sx, i) => (
              <mesh key={`sw_${i}`} position={[sx, 2.36, -2.35]}>
                <boxGeometry args={[0.04, 0.86, 1.2]} />
                <meshStandardMaterial color="#0f172a" roughness={0.12} metalness={0.85} />
              </mesh>
            ))}
            {/* Dual boarding steps */}
            {[-1.3, 1.3].map((sx, i) => (
              <mesh key={`pst_${i}`} position={[sx, 0.72, -2.1]}>
                <boxGeometry args={[0.18, 0.08, 0.82]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.3} />
              </mesh>
            ))}
            <WestCoastMirrors xOffset={1.45} y={2.32} z={-2.88} />
            {[-1.08, 1.08].map((tx, i) => (
              <mesh key={`ft_${i}`} position={[tx, 0.72, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.32, 0.32, 1.55, 14]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
              </mesh>
            ))}
            {[-1.18, 1.18].map((fx, i) => (
              <mesh key={`rf_${i}`} position={[fx, 1.13, 2.35]}>
                <boxGeometry args={[0.56, 0.1, 2.55]} />
                <meshStandardMaterial color="#1e293b" roughness={0.65} />
              </mesh>
            ))}
            {!showInteriorDetails && (
              <mesh position={[0, 2.38, -3.26]}>
                <boxGeometry args={[2.28, 0.98, 0.05]} />
                <meshStandardMaterial color="#0f172a" roughness={0.1} metalness={0.9} transparent opacity={0.85} />
              </mesh>
            )}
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
            <mesh position={[0, 0.9, -3.35]}>
              <boxGeometry args={[2.2, 0.14, 0.12]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
            </mesh>
            {/* Dual roof air horns */}
            {[-0.68, 0.68].map((hx, i) => (
              <mesh key={`ph_${i}`} position={[hx, 3.3, -2.9]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.04, 0.085, 0.68, 8]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.92} roughness={0.18} />
              </mesh>
            ))}
            {[-1.12, 1.12].map((ex, i) => (
              <mesh key={i} position={[ex, 2.35, -0.68]}>
                <cylinderGeometry args={[0.08, 0.08, 2.3, 10]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.18} />
              </mesh>
            ))}
            <mesh position={[0, 1.0, 2.05]}>
              <cylinderGeometry args={[0.62, 0.62, 0.16, 12]} />
              <meshStandardMaterial color="#1f2937" roughness={0.7} metalness={0.6} />
            </mesh>
          </group>
        )}

        {/* Shared Front Bumper + Yellow Indian Plate + Swaying Nimbu-Mirchi & Red/Orange Tassels */}
        <mesh position={[0, 0.56, bumperZ]}>
          <boxGeometry args={[spec.widthM * 0.96, 0.28, 0.18]} />
          <meshStandardMaterial color={accent} roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.56, bumperZ - 0.1]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.62, 0.16]} />
          <meshStandardMaterial
            map={plateTex}
            roughness={0.45}
            emissive="#fef08a"
            emissiveMap={plateTex}
            emissiveIntensity={rearBacklightIntensity * 0.6}
          />
        </mesh>

        {/* Swaying front bumper Nimbu-Mirchi charm & side tassels (bottom >= y=0.20!) */}
        <NimbuMirchiCharm
          x={0}
          y={0.45}
          z={bumperZ - 0.12}
          innerRef={(el) => {
            if (visualRefs) visualRefs.current.nimbuMirchi = el;
          }}
        />
        {[-spec.widthM * 0.44, spec.widthM * 0.44].map((tx, i) => (
          <mesh key={`bt_${i}`} position={[tx, 0.34, bumperZ - 0.08]}>
            <coneGeometry args={[0.045, 0.2, 6]} />
            <meshStandardMaterial color={i === 0 ? '#dc2626' : '#f97316'} roughness={0.75} />
          </mesh>
        ))}

        {/* Headlights */}
        {[-spec.widthM * 0.34, spec.widthM * 0.34].map((hx, i) => (
          <mesh key={i} position={[hx, 0.85, headlightZ]}>
            <boxGeometry args={[0.32, 0.18, 0.08]} />
            <meshStandardMaterial
              color="#fef9c3"
              emissive="#fef08a"
              emissiveIntensity={headlights === 2 ? 3.2 : headlights === 1 ? 2.0 : 0.15}
            />
          </mesh>
        ))}

        {/* Side Turn Indicators (front) */}
        <mesh position={[-spec.widthM * 0.45, 0.85, headlightZ + 0.04]} material={blinkMats.left}>
          <boxGeometry args={[0.14, 0.14, 0.09]} />
        </mesh>
        <mesh position={[spec.widthM * 0.45, 0.85, headlightZ + 0.04]} material={blinkMats.right}>
          <boxGeometry args={[0.14, 0.14, 0.09]} />
        </mesh>

        {/* Rear Tail/Brake/Indicator Lights + Backlit Rear Plate (non-trailer trucks) */}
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
              <meshStandardMaterial
                map={plateTex}
                roughness={0.45}
                emissive="#fef08a"
                emissiveMap={plateTex}
                emissiveIntensity={rearBacklightIntensity}
              />
            </mesh>
          </group>
        )}

        {/* LED Strip Accent Underglow / Cab Accent */}
        {hasLed && (
          <>
            <mesh position={[0, 0.42, bumperZ + 0.09]}>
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
            <mesh position={[0, isMini ? 1.88 : isClassic ? 3.2 : 3.16, isMini ? -1.82 : isClassic ? -2.68 : isHeavy ? -4.2 : -3.1]}>
              <boxGeometry args={[spec.widthM * 0.74, 0.07, 0.07]} />
              <meshStandardMaterial color={ledSpec.hex} emissive={ledSpec.hex} emissiveIntensity={2.5} />
            </mesh>
          </>
        )}

        {/* Enclosed Hyper-Realistic 3D Cabin Interior (only rendered in cabin view!) */}
        {showInteriorDetails && (
          <CabinInterior
            truckId={truckId}
            paintColor={paint}
            accentColor={accent}
            lowVisibility={lowVisibility}
            visualRefs={visualRefs}
          />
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
          {cargoVisual === 'tanker' ? (
            <group>
              <mesh position={[0, 2.38, 3.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[1.15, 1.15, 7.0, 24]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.28} metalness={0.7} />
              </mesh>
              <mesh position={[0, 2.38, 0.1]} scale={[1, 1, 0.42]}>
                <sphereGeometry args={[1.15, 20, 14]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.72} />
              </mesh>
              <mesh position={[0, 2.38, 7.1]} scale={[1, 1, 0.42]}>
                <sphereGeometry args={[1.15, 20, 14]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.72} />
              </mesh>
              {/* Tanker side branding stripe decals (shifted forward of rear hazard diamond) */}
              {[-1.175, 1.175].map((sx, i) => (
                <mesh key={`tb_${i}`} position={[sx, 2.38, 2.75]} rotation={[0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                  <planeGeometry args={[3.9, 0.62]} />
                  <meshStandardMaterial map={tankerTex} roughness={0.35} />
                </mesh>
              ))}
              {/* FLAMMABLE 3 UN 1203 diamond placards (positioned cleanly aft of lettering!) */}
              {[-1.185, 1.185].map((sx, i) => (
                <mesh key={`fp_${i}`} position={[sx, 2.36, 5.55]} rotation={[0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                  <planeGeometry args={[0.82, 0.82]} />
                  <meshStandardMaterial map={hazardTex} transparent roughness={0.4} />
                </mesh>
              ))}
              {[1.1, 2.75, 4.45, 6.1].map((bz, bi) => (
                <mesh key={bi} position={[0, 2.38, bz]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[1.19, 1.19, 0.24, 24]} />
                  <meshStandardMaterial color={bi === 1 || bi === 2 ? '#f59e0b' : '#b91c1c'} roughness={0.4} metalness={0.35} />
                </mesh>
              ))}
              {/* Top safety walkway & manhole valves */}
              <mesh position={[0, 3.56, 3.6]}>
                <boxGeometry args={[0.52, 0.08, 6.2]} />
                <meshStandardMaterial color="#334155" roughness={0.75} metalness={0.5} />
              </mesh>
              {[1.9, 3.6, 5.3].map((vz, vi) => (
                <mesh key={vi} position={[0, 3.66, vz]}>
                  <cylinderGeometry args={[0.24, 0.24, 0.18, 12]} />
                  <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.5} />
                </mesh>
              ))}
              {/* Vertical chrome rear access ladder mounted on outer right edge (zero slogan board overlap!) */}
              {[0.88, 1.16].map((lx, i) => (
                <mesh key={`lr_${i}`} position={[lx, 2.28, 7.68]}>
                  <cylinderGeometry args={[0.022, 0.022, 2.48, 6]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
                </mesh>
              ))}
              {[1.3, 1.75, 2.2, 2.65, 3.1].map((ry, i) => (
                <mesh key={`rg_${i}`} position={[1.02, ry, 7.68]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.016, 0.016, 0.3, 6]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
                </mesh>
              ))}
            </group>
          ) : (
            <group>
              <mesh position={[0, 2.48, 3.6]} castShadow>
                <boxGeometry args={[2.52, 2.48, 7.45]} />
                <meshStandardMaterial color="#1e3a8a" roughness={0.5} metalness={0.35} />
              </mesh>
              {/* Corrugated steel BHARAT LOGISTICS container side murals */}
              {[-1.27, 1.27].map((sx, i) => (
                <mesh key={`cs_${i}`} position={[sx, 2.48, 3.6]} rotation={[0, sx > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}>
                  <planeGeometry args={[7.36, 2.42]} />
                  <meshStandardMaterial map={containerTex} roughness={0.48} metalness={0.3} />
                </mesh>
              ))}
              {/* Rear stainless steel container locking bars */}
              {[-0.36, 0.36].map((bx, i) => (
                <mesh key={`lb_${i}`} position={[bx, 2.48, 7.36]}>
                  <cylinderGeometry args={[0.032, 0.032, 2.38, 6]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.88} roughness={0.22} />
                </mesh>
              ))}
            </group>
          )}
          {/* Trailer rear mudguard fenders & painted mudflaps (raised to y=1.13 for crisp tire clearance!) */}
          {[-1.2, 1.2].map((fx, i) => (
            <React.Fragment key={`tf_${i}`}>
              <mesh position={[fx, 1.13, 5.68]}>
                <boxGeometry args={[0.52, 0.1, 2.65]} />
                <meshStandardMaterial color="#1e293b" roughness={0.7} />
              </mesh>
              <mesh position={[fx, 0.52, 7.1]}>
                <boxGeometry args={[0.5, 0.52, 0.05]} />
                <meshStandardMaterial map={mudflapTex} roughness={0.78} />
              </mesh>
            </React.Fragment>
          ))}
          {/* Trailer rear slogan board with warm backlight (shifted clear of tanker right-edge ladder) */}
          <mesh
            position={[cargoVisual === 'tanker' ? -0.18 : 0, 2.32, cargoVisual === 'tanker' ? 7.66 : 7.39]}
          >
            <planeGeometry args={[cargoVisual === 'tanker' ? 1.82 : 2.32, cargoVisual === 'tanker' ? 0.98 : 1.18]} />
            <meshStandardMaterial
              map={sloganTex}
              roughness={0.5}
              emissive="#fde68a"
              emissiveMap={sloganTex}
              emissiveIntensity={sloganBacklightIntensity}
            />
          </mesh>
          {/* Trailer rear lights & backlit plate */}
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
            <meshStandardMaterial
              map={plateTex}
              roughness={0.45}
              emissive="#fef08a"
              emissiveMap={plateTex}
              emissiveIntensity={rearBacklightIntensity}
            />
          </mesh>
          {/* Trailer tandem dual rear axles (registered so wheels spin cleanly in useFrame!) */}
          {[5.1, 6.25].map((tz, ti) => (
            <React.Fragment key={ti}>
              <AxleHousing y={wheelR} z={tz} width={2.44} />
              <group ref={setWheelRef(6 + ti * 2)} position={[-1.12, wheelR, tz]}>
                <WheelMesh radius={wheelR} width={0.42} dual={true} side={-1} hubTex={wheelHubTex} />
              </group>
              <group ref={setWheelRef(7 + ti * 2)} position={[1.12, wheelR, tz]}>
                <WheelMesh radius={wheelR} width={0.42} dual={true} side={1} hubTex={wheelHubTex} />
              </group>
            </React.Fragment>
          ))}
        </group>
      )}
    </group>
  );
};
