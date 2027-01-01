import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  getDhabaFacadeTexture,
  getDhabaSignTexture,
  getFuelFasciaTexture,
  getFuelGlowPoolTexture,
  getFuelPriceBoardTexture,
} from '../textures/canvasTextures';
import type { RoadSpline } from '../engine/spline';
import type { LandmarkRef } from '../types/game';

interface HighwayStopsProps {
  spline: RoadSpline;
  nightMode: boolean;
}

const FuelStationStop: React.FC<{ spline: RoadSpline; lm: LandmarkRef; nightMode: boolean }> = ({
  spline,
  lm,
  nightMode,
}) => {
  const half = spline.totalHalfWidth;
  const { route } = spline;
  const s = lm.ratio * spline.totalLength;
  const f = useMemo(() => spline.getFrameAtS(s), [spline, s]);
  const fasciaTex = useMemo(() => getFuelFasciaTexture(lm.label), [lm.label]);
  const priceTex = useMemo(() => getFuelPriceBoardTexture(), []);
  const glowTex = useMemo(() => getFuelGlowPoolTexture(), []);
  const bayLen = lm.lengthM ?? 64;

  return (
    <group position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
      {/* Retaining stone plinth downward on cliff routes so apron never floats */}
      {route.cliffMode && (
        <mesh position={[-half - 9.0, -7.5, 0]}>
          <boxGeometry args={[18.2, 15.0, bayLen]} />
          <meshStandardMaterial color="#4b5563" roughness={0.96} />
        </mesh>
      )}

      {/* Paved concrete forecourt apron flush to highway left edge */}
      <mesh position={[-half - 8.6, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[17.6, bayLen]} />
        <meshStandardMaterial color="#374151" roughness={0.9} polygonOffset polygonOffsetFactor={-1} />
      </mesh>

      {/* Painted entry/exit yellow arrows guiding trucks through wide 6.8m bay */}
      {[16, 0, -16].map((az) => (
        <mesh key={`fa_${az}`} position={[-half - 3.6, 0.045, az]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.06]}>
          <coneGeometry args={[1.05, 2.4, 3]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.82} />
        </mesh>
      ))}

      {/* Glowing sky-blue refuel trigger pad right alongside outer highway edge */}
      <mesh position={[-half - 3.2, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 15.5]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.28} />
      </mesh>

      {/* Warm canopy soffit ground glow decal (zero dynamic PointLights!) */}
      <mesh position={[-half - 8.6, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[15.5, 26]} />
        <meshBasicMaterial
          map={glowTex}
          transparent
          opacity={nightMode ? 0.68 : 0.16}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Canopy roof centered outward at x = -half - 8.6 for generous 6.8m heavy truck lane */}
      <mesh position={[-half - 8.6, 5.4, 0]} castShadow>
        <boxGeometry args={[12.8, 1.35, 22]} />
        <meshStandardMaterial color="#0f3d91" roughness={0.42} />
      </mesh>
      {/* 4-sided Bharat Oil royal blue & saffron fascia */}
      <mesh position={[-half - 2.18, 5.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[21.8, 1.3]} />
        <meshStandardMaterial map={fasciaTex} emissive="#ff6b00" emissiveMap={fasciaTex} emissiveIntensity={nightMode ? 0.65 : 0.12} />
      </mesh>
      <mesh position={[-half - 15.02, 5.4, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[21.8, 1.3]} />
        <meshStandardMaterial map={fasciaTex} emissive="#ff6b00" emissiveMap={fasciaTex} emissiveIntensity={nightMode ? 0.5 : 0.1} />
      </mesh>
      <mesh position={[-half - 8.6, 5.4, 11.02]}>
        <planeGeometry args={[12.6, 1.3]} />
        <meshStandardMaterial map={fasciaTex} emissive="#ff6b00" emissiveMap={fasciaTex} emissiveIntensity={nightMode ? 0.65 : 0.12} />
      </mesh>
      <mesh position={[-half - 8.6, 5.4, -11.02]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[12.6, 1.3]} />
        <meshStandardMaterial map={fasciaTex} emissive="#ff6b00" emissiveMap={fasciaTex} emissiveIntensity={nightMode ? 0.5 : 0.1} />
      </mesh>

      {/* Warm LED soffit light tubes beneath canopy */}
      {[-6.5, 0, 6.5].map((lz) => (
        <mesh key={`sl_${lz}`} position={[-half - 8.6, 4.7, lz]}>
          <boxGeometry args={[10.8, 0.08, 0.45]} />
          <meshStandardMaterial color="#fef9c3" emissive="#fef08a" emissiveIntensity={nightMode ? 2.8 : 0.8} />
        </mesh>
      ))}

      {/* 2 raised concrete fuel islands moved outward to x = -half - 9.2 (safe drive-through width!) */}
      {[-5.2, 5.2].map((iz, idx) => (
        <group key={`isl_${idx}`} position={[-half - 9.2, 0, iz]}>
          {/* Raised concrete island curb */}
          <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.0, 0.28, 6.2]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
          </mesh>
          {/* Steel canopy support pillar */}
          <mesh position={[0, 2.75, 0]} castShadow>
            <boxGeometry args={[0.42, 5.2, 0.42]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.4} metalness={0.5} />
          </mesh>
          {/* Multi-nozzle diesel dispenser */}
          <mesh position={[0, 1.18, -1.6]} castShadow>
            <boxGeometry args={[0.92, 1.9, 0.68]} />
            <meshStandardMaterial color="#ff6b00" roughness={0.38} />
          </mesh>
          <mesh position={[0, 1.56, -1.25]}>
            <boxGeometry args={[0.62, 0.42, 0.04]} />
            <meshStandardMaterial color="#0f172a" emissive="#38bdf8" emissiveIntensity={nightMode ? 1.4 : 0.4} />
          </mesh>
          {/* Rubber fuel hose loop */}
          <mesh position={[0.48, 1.0, -1.6]} rotation={[0, 0, 0.2]}>
            <cylinderGeometry args={[0.035, 0.035, 1.2, 6]} />
            <meshStandardMaterial color="#18181b" roughness={0.95} />
          </mesh>
          {/* Red fire extinguisher & yellow crash bollards */}
          <mesh position={[0, 0.56, 2.2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.6, 8]} />
            <meshStandardMaterial color="#dc2626" roughness={0.4} />
          </mesh>
          {[-2.85, 2.85].map((bz) => (
            <mesh key={bz} position={[0, 0.55, bz]}>
              <cylinderGeometry args={[0.1, 0.12, 0.82, 8]} />
              <meshStandardMaterial color="#facc15" roughness={0.45} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Station Office, 24x7 Convenience Shop & Rooftop Sintex Water Tank */}
      <group position={[-half - 14.5, 0, -18]}>
        <mesh position={[0, 1.85, 0]} castShadow>
          <boxGeometry args={[5.5, 3.7, 11.5]} />
          <meshStandardMaterial color="#f1f5f9" roughness={0.8} />
        </mesh>
        <mesh position={[0, 3.8, 0]}>
          <boxGeometry args={[6.1, 0.35, 12.1]} />
          <meshStandardMaterial color="#0f3d91" roughness={0.5} />
        </mesh>
        {/* Lit shopfront window */}
        <mesh position={[2.78, 1.5, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[7.2, 1.8]} />
          <meshStandardMaterial color="#1e293b" emissive="#fef08a" emissiveIntensity={nightMode ? 0.65 : 0.05} />
        </mesh>
        {/* Blue Sintex rooftop tank */}
        <mesh position={[-0.6, 4.6, 2.4]}>
          <cylinderGeometry args={[0.72, 0.72, 1.25, 12]} />
          <meshStandardMaterial color="#0284c7" roughness={0.55} />
        </mesh>
      </group>

      {/* Air / Water Service Tower */}
      <group position={[-half - 14.2, 0, 14]}>
        <mesh position={[0, 1.15, 0]}>
          <boxGeometry args={[0.65, 2.3, 0.55]} />
          <meshStandardMaterial color="#0284c7" roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.7, 0.29]}>
          <planeGeometry args={[0.38, 0.38]} />
          <meshStandardMaterial color="#f8fafc" emissive="#38bdf8" emissiveIntensity={nightMode ? 1.2 : 0.2} />
        </mesh>
      </group>

      {/* Tall Illuminated Fuel Price Totem at z = +21.5 facing oncoming traffic (+Z) */}
      <group position={[-half - 1.65, 0, 21.5]}>
        <mesh position={[0, 2.6, 0]} castShadow>
          <boxGeometry args={[0.45, 5.2, 0.45]} />
          <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 6.2, 0]} castShadow>
          <boxGeometry args={[2.55, 5.2, 0.42]} />
          <meshStandardMaterial color="#0c1f4a" roughness={0.4} />
        </mesh>
        <mesh position={[0, 6.2, 0.23]}>
          <planeGeometry args={[2.4, 5.0]} />
          <meshStandardMaterial
            map={priceTex}
            emissive="#ffffff"
            emissiveMap={priceTex}
            emissiveIntensity={nightMode ? 0.92 : 0.28}
          />
        </mesh>
      </group>

      {/* Static resting parked cargo lorry on far bay side */}
      <group position={[-half - 12.6, 0, 4.5]}>
        <mesh position={[0, 1.5, -2.0]} castShadow>
          <boxGeometry args={[2.1, 1.8, 1.8]} />
          <meshStandardMaterial color="#ea580c" roughness={0.45} />
        </mesh>
        <mesh position={[0, 1.85, 1.4]} castShadow>
          <boxGeometry args={[2.2, 2.2, 4.6]} />
          <meshStandardMaterial color="#92400e" roughness={0.85} />
        </mesh>
        {[-0.95, 0.95].map((wx) =>
          [-1.9, 2.1].map((wz) => (
            <mesh key={`pt_${wx}_${wz}`} position={[wx, 0.45, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.45, 0.45, 0.3, 10]} />
              <meshStandardMaterial color="#18181b" />
            </mesh>
          ))
        )}
      </group>
    </group>
  );
};

const DhabaStop: React.FC<{ spline: RoadSpline; lm: LandmarkRef; nightMode: boolean }> = ({
  spline,
  lm,
  nightMode,
}) => {
  const half = spline.totalHalfWidth;
  const { route } = spline;
  const s = lm.ratio * spline.totalLength;
  const f = useMemo(() => spline.getFrameAtS(s), [spline, s]);
  const facadeTex = useMemo(() => getDhabaFacadeTexture(lm.label), [lm.label]);
  const signTex = useMemo(() => getDhabaSignTexture(lm.label), [lm.label]);
  const steamRef = useRef<THREE.Group>(null);
  const steamClock = useRef(0);

  useFrame((_, delta) => {
    if (!steamRef.current) return;
    steamClock.current += Math.min(0.05, delta);
    const t = steamClock.current;
    const kids = steamRef.current.children;
    for (let i = 0; i < kids.length; i++) {
      const child = kids[i];
      const cyc = (t * 0.65 + i * 0.33) % 1;
      child.position.y = 1.2 + cyc * 1.4;
      const sc = 0.6 + cyc * 0.9;
      child.scale.set(sc, sc, sc);
    }
  });

  return (
    <group position={[f.position.x, f.position.y, f.position.z]} rotation={[0, f.heading, 0]}>
      {/* Retaining stone plinth downward on cliff routes */}
      {route.cliffMode && (
        <mesh position={[-half - 8.2, -7.5, 0]}>
          <boxGeometry args={[16.8, 15.0, 32]} />
          <meshStandardMaterial color="#57534e" roughness={0.96} />
        </mesh>
      )}

      {/* Dusty gravel/paved dhaba parking apron */}
      <mesh position={[-half - 7.8, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[16.0, 32]} />
        <meshStandardMaterial color="#574c3e" roughness={0.96} polygonOffset polygonOffsetFactor={-1} />
      </mesh>

      {/* Painted dhaba main building (front wall at x = -half - 9.4) */}
      <group position={[-half - 12.6, 0, 0]}>
        <mesh position={[0, 2.25, 0]} castShadow>
          <boxGeometry args={[6.4, 4.5, 16.5]} />
          <meshStandardMaterial color="#fde68a" roughness={0.88} />
        </mesh>
        {/* Front painted colorful facade facing highway */}
        <mesh position={[3.22, 2.25, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[16.4, 4.4]} />
          <meshStandardMaterial map={facadeTex} emissive="#7c2d12" emissiveMap={facadeTex} emissiveIntensity={nightMode ? 0.36 : 0.05} />
        </mesh>
        {/* Terracotta roof slab + Sintex water tank */}
        <mesh position={[0, 4.65, 0]} castShadow>
          <boxGeometry args={[7.2, 0.45, 17.5]} />
          <meshStandardMaterial color="#9a3412" roughness={0.85} />
        </mesh>
        <mesh position={[-1.0, 5.45, -4.5]}>
          <cylinderGeometry args={[0.68, 0.68, 1.2, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.65} />
        </mesh>
      </group>

      {/* Sloped corrugated tin awning resting on 5 steel posts (x from -half - 9.4 out to -half - 4.4) */}
      <mesh position={[-half - 6.9, 3.65, 0]} rotation={[0, 0, -0.18]} castShadow>
        <boxGeometry args={[5.4, 0.14, 16.8]} />
        <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.62} />
      </mesh>
      {[-7.2, -3.6, 0, 3.6, 7.2].map((pz) => (
        <mesh key={`ap_${pz}`} position={[-half - 4.6, 1.65, pz]} castShadow>
          <cylinderGeometry args={[0.09, 0.1, 3.3, 6]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}

      {/* Warm glowing fairy bulb strings under awning */}
      {[-6.5, -4.5, -2.5, -0.5, 1.5, 3.5, 5.5].map((bz) => (
        <mesh key={`fb_${bz}`} position={[-half - 4.4, 3.12, bz]}>
          <sphereGeometry args={[0.16, 6, 6]} />
          <meshStandardMaterial color="#fef08a" emissive="#facc15" emissiveIntensity={nightMode ? 3.2 : 0.9} />
        </mesh>
      ))}

      {/* 3 woven wooden charpais (iconic roadside resting cots!) */}
      {[-5.2, -1.8, 1.6].map((cz, i) => (
        <group key={`chp_${i}`} position={[-half - 6.8, 0, cz]}>
          <mesh position={[0, 0.42, 0]} castShadow>
            <boxGeometry args={[1.1, 0.08, 2.0]} />
            <meshStandardMaterial color="#d97706" roughness={0.92} />
          </mesh>
          {[-0.48, 0.48].map((lx) =>
            [-0.9, 0.9].map((lz) => (
              <mesh key={`cl_${lx}_${lz}`} position={[lx, 0.21, lz]}>
                <boxGeometry args={[0.08, 0.42, 0.08]} />
                <meshStandardMaterial color="#78350f" roughness={0.9} />
              </mesh>
            ))
          )}
        </group>
      ))}

      {/* Red & blue plastic highway tables + stools */}
      {[4.8, 6.9].map((tz, i) => (
        <group key={`tbl_${i}`} position={[-half - 6.6, 0, tz]}>
          <mesh position={[0, 0.68, 0]} castShadow>
            <boxGeometry args={[1.1, 0.07, 1.1]} />
            <meshStandardMaterial color={i === 0 ? '#dc2626' : '#2563eb'} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <cylinderGeometry args={[0.08, 0.14, 0.68, 6]} />
            <meshStandardMaterial color="#475569" />
          </mesh>
          {[-0.7, 0.7].map((sz) => (
            <mesh key={`st_${sz}`} position={[0, 0.26, sz]}>
              <boxGeometry args={[0.42, 0.52, 0.42]} />
              <meshStandardMaterial color="#facc15" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Chai stall boiler counter with gentle rising steam puffs */}
      <group position={[-half - 8.4, 0, -6.2]}>
        <mesh position={[0, 0.52, 0]} castShadow>
          <boxGeometry args={[1.2, 1.04, 2.2]} />
          <meshStandardMaterial color="#9a3412" roughness={0.78} />
        </mesh>
        <mesh position={[0, 1.16, 0]}>
          <cylinderGeometry args={[0.24, 0.28, 0.36, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
        </mesh>
        <group ref={steamRef}>
          {[0, 1, 2].map((si) => (
            <mesh key={si} position={[0, 1.4 + si * 0.4, 0]}>
              <sphereGeometry args={[0.16, 6, 6]} />
              <meshBasicMaterial color="#f8fafc" transparent opacity={0.32} depthWrite={false} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Bold vertical highway signboard set clear of pull-in bay path facing oncoming traffic (+Z) */}
      <group position={[-half - 5.2, 0, 11.4]}>
        {[-1.5, 1.5].map((px) => (
          <mesh key={`sp_${px}`} position={[px, 2.5, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.14, 5.0, 6]} />
            <meshStandardMaterial color="#475569" roughness={0.6} metalness={0.5} />
          </mesh>
        ))}
        <mesh position={[0, 4.9, 0]}>
          <boxGeometry args={[4.4, 1.75, 0.28]} />
          <meshStandardMaterial color="#7f1d1d" roughness={0.5} />
        </mesh>
        <mesh position={[0, 4.9, 0.16]}>
          <planeGeometry args={[4.2, 1.55]} />
          <meshStandardMaterial
            map={signTex}
            emissive="#facc15"
            emissiveMap={signTex}
            emissiveIntensity={nightMode ? 0.58 : 0.12}
          />
        </mesh>
      </group>

      {/* Resting auto-rickshaw parked outside dhaba with 3 grounded wheels */}
      <group position={[-half - 5.2, 0, -10.8]} rotation={[0, 0.35, 0]}>
        <mesh position={[0, 0.48, 0]} castShadow>
          <boxGeometry args={[1.22, 0.58, 2.2]} />
          <meshStandardMaterial color="#15803d" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.18, 0.06]}>
          <boxGeometry args={[1.16, 0.82, 1.85]} />
          <meshStandardMaterial color="#facc15" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.23, -0.88]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.23, 0.23, 0.16, 10]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
        <mesh position={[-0.58, 0.23, 0.72]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.23, 0.23, 0.16, 10]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
        <mesh position={[0.58, 0.23, 0.72]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.23, 0.23, 0.16, 10]} />
          <meshStandardMaterial color="#18181b" roughness={0.9} />
        </mesh>
      </group>
    </group>
  );
};

/**
 * Renders upgraded realistic Indian petrol pumps (Bharat Oil) and roadside dhabas.
 */
export const HighwayStops: React.FC<HighwayStopsProps> = ({ spline, nightMode }) => {
  return (
    <group>
      {spline.route.landmarks.map((lm) => {
        if (lm.type === 'fuel') {
          return <FuelStationStop key={lm.id} spline={spline} lm={lm} nightMode={nightMode} />;
        }
        if (lm.type === 'dhaba') {
          return <DhabaStop key={lm.id} spline={spline} lm={lm} nightMode={nightMode} />;
        }
        return null;
      })}
    </group>
  );
};
