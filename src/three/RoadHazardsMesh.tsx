import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  getBarricadeTexture,
  getPotholeTexture,
  getSpeedBreakerTexture,
  getTrafficConeTexture,
} from '../textures/canvasTextures';
import type { RoadHazard } from '../engine/roadHazards';

interface RoadHazardsMeshProps {
  hazards: RoadHazard[];
}

/**
 * Renders all route road hazards via InstancedMesh (~6 draw calls total, zero useFrame work!).
 */
export const RoadHazardsMesh: React.FC<RoadHazardsMeshProps> = ({ hazards }) => {
  const potholeTex = useMemo(() => getPotholeTexture(), []);
  const sbTex = useMemo(() => getSpeedBreakerTexture(), []);
  const barricadeTex = useMemo(() => getBarricadeTexture(), []);
  const coneTex = useMemo(() => getTrafficConeTexture(), []);

  const potholes = useMemo(() => hazards.filter((h) => h.type === 'pothole'), [hazards]);
  const breakers = useMemo(() => hazards.filter((h) => h.type === 'speed_breaker'), [hazards]);
  const rumbles = useMemo(() => hazards.filter((h) => h.type === 'rumble_strip'), [hazards]);
  const roadworks = useMemo(() => hazards.filter((h) => h.type === 'roadwork'), [hazards]);
  const barricades = useMemo(() => roadworks.filter((h) => h.blockedLaneIdx !== undefined), [roadworks]);
  const cones = useMemo(() => roadworks.flatMap((h) => h.cones ?? []), [roadworks]);

  // 4 painted transverse bars per rumble zone
  const rumbleBarCount = rumbles.length * 4;
  // 2 dark metal frame legs per barricade board
  const legCount = barricades.length * 2;

  const potholeRef = useRef<THREE.InstancedMesh>(null);
  const breakerRef = useRef<THREE.InstancedMesh>(null);
  const rumbleRef = useRef<THREE.InstancedMesh>(null);
  const barricadeRef = useRef<THREE.InstancedMesh>(null);
  const legRef = useRef<THREE.InstancedMesh>(null);
  const coneRef = useRef<THREE.InstancedMesh>(null);

  const geos = useMemo(
    () => ({
      pothole: new THREE.PlaneGeometry(1, 1),
      breaker: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
      rumble: new THREE.BoxGeometry(1, 0.035, 0.42),
      barricade: new THREE.BoxGeometry(1, 0.92, 0.14),
      leg: new THREE.BoxGeometry(0.1, 1.15, 0.52),
      cone: new THREE.ConeGeometry(0.26, 0.78, 10),
    }),
    []
  );

  const mats = useMemo(
    () => ({
      pothole: new THREE.MeshStandardMaterial({
        map: potholeTex,
        transparent: true,
        roughness: 0.95,
        metalness: 0.05,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      breaker: new THREE.MeshStandardMaterial({
        map: sbTex,
        roughness: 0.85,
        metalness: 0.05,
      }),
      rumble: new THREE.MeshStandardMaterial({
        roughness: 0.82,
        metalness: 0.04,
      }),
      barricade: new THREE.MeshStandardMaterial({
        map: barricadeTex,
        roughness: 0.42,
        metalness: 0.25,
      }),
      leg: new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.7,
        metalness: 0.55,
      }),
      cone: new THREE.MeshStandardMaterial({
        map: coneTex,
        roughness: 0.52,
        metalness: 0.12,
      }),
    }),
    [potholeTex, sbTex, barricadeTex, coneTex]
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    if (potholeRef.current && potholes.length > 0) {
      potholes.forEach((h, i) => {
        dummy.position.set(h.x, h.y + 0.035, h.z);
        dummy.rotation.set(-Math.PI / 2, 0, h.heading);
        dummy.scale.set(h.widthM, h.lengthM, 1);
        dummy.updateMatrix();
        potholeRef.current!.setMatrixAt(i, dummy.matrix);
      });
      potholeRef.current.instanceMatrix.needsUpdate = true;
    }

    if (breakerRef.current && breakers.length > 0) {
      breakers.forEach((h, i) => {
        // Horizontal flattened rounded bump spanning carriageway width
        dummy.position.set(h.x, h.y + 0.02, h.z);
        dummy.rotation.set(0, h.heading, Math.PI / 2);
        dummy.scale.set(0.32, h.widthM, h.lengthM);
        dummy.updateMatrix();
        breakerRef.current!.setMatrixAt(i, dummy.matrix);
      });
      breakerRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rumbleRef.current && rumbles.length > 0) {
      let bi = 0;
      rumbles.forEach((h) => {
        const fx = -Math.sin(h.heading);
        const fz = -Math.cos(h.heading);
        for (let b = 0; b < 4; b++) {
          const offset = (b - 1.5) * 1.35;
          dummy.position.set(h.x + fx * offset, h.y + 0.025, h.z + fz * offset);
          dummy.rotation.set(0, h.heading, 0);
          dummy.scale.set(h.widthM, 1, 1);
          dummy.updateMatrix();
          rumbleRef.current!.setMatrixAt(bi, dummy.matrix);
          color.set(b % 2 === 0 ? '#facc15' : '#f8fafc');
          rumbleRef.current!.setColorAt(bi, color);
          bi++;
        }
      });
      rumbleRef.current.instanceMatrix.needsUpdate = true;
      if (rumbleRef.current.instanceColor) rumbleRef.current.instanceColor.needsUpdate = true;
    }

    if (barricadeRef.current && barricades.length > 0) {
      barricades.forEach((h, i) => {
        dummy.position.set(h.x, h.y + 0.72, h.z);
        dummy.rotation.set(0, h.heading, 0);
        dummy.scale.set(h.widthM, 1, 1);
        dummy.updateMatrix();
        barricadeRef.current!.setMatrixAt(i, dummy.matrix);
      });
      barricadeRef.current.instanceMatrix.needsUpdate = true;
    }

    if (legRef.current && barricades.length > 0) {
      let li = 0;
      barricades.forEach((h) => {
        const rx = Math.cos(h.heading);
        const rz = -Math.sin(h.heading);
        const span = Math.max(0.5, h.widthM * 0.42);
        for (const side of [-1, 1]) {
          dummy.position.set(h.x + rx * side * span, h.y + 0.56, h.z + rz * side * span);
          dummy.rotation.set(0, h.heading, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          legRef.current!.setMatrixAt(li++, dummy.matrix);
        }
      });
      legRef.current.instanceMatrix.needsUpdate = true;
    }

    if (coneRef.current && cones.length > 0) {
      cones.forEach((c, i) => {
        dummy.position.set(c.x, c.y + 0.39, c.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coneRef.current!.setMatrixAt(i, dummy.matrix);
      });
      coneRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [potholes, breakers, rumbles, barricades, cones]);

  return (
    <group>
      {potholes.length > 0 && (
        <instancedMesh
          ref={potholeRef}
          args={[geos.pothole, mats.pothole, potholes.length]}
          receiveShadow
        />
      )}
      {breakers.length > 0 && (
        <instancedMesh
          ref={breakerRef}
          args={[geos.breaker, mats.breaker, breakers.length]}
          receiveShadow
        />
      )}
      {rumbleBarCount > 0 && (
        <instancedMesh
          ref={rumbleRef}
          args={[geos.rumble, mats.rumble, rumbleBarCount]}
          receiveShadow
        />
      )}
      {barricades.length > 0 && (
        <instancedMesh
          ref={barricadeRef}
          args={[geos.barricade, mats.barricade, barricades.length]}
          castShadow
        />
      )}
      {legCount > 0 && (
        <instancedMesh ref={legRef} args={[geos.leg, mats.leg, legCount]} />
      )}
      {cones.length > 0 && (
        <instancedMesh ref={coneRef} args={[geos.cone, mats.cone, cones.length]} castShadow />
      )}
    </group>
  );
};
