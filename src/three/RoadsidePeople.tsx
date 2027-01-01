import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RoadSpline } from '../engine/spline';

interface RoadsidePeopleProps {
  spline: RoadSpline;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}

type PersonRole = 'villager' | 'dhaba' | 'fuel' | 'dispatcher' | 'toll' | 'police';

interface PersonEntry {
  x: number;
  y: number;
  z: number;
  heading: number;
  role: PersonRole;
  phase: number;
  shirtHex: string;
  pantsHex: string;
  skinHex: string;
  hatHex: string;
  hasHat: boolean;
  scale: number;
}

const SKIN_TONES = ['#c68642', '#a86b3a', '#d29b6c', '#8d5524'];
const SHIRT_COLORS = ['#ea580c', '#0284c7', '#15803d', '#ca8a04', '#dc2626', '#7c3aed', '#f8fafc', '#0f766e'];
const PANTS_COLORS = ['#1e293b', '#334155', '#451a03', '#1e3a8a', '#3f3f46'];
const TURBAN_COLORS = ['#f97316', '#dc2626', '#facc15', '#15803d', '#f8fafc'];

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Reusable scratch transform object to keep useFrame allocation-free
const SCRATCH_OBJ = new THREE.Object3D();

/**
 * Animated roadside Indian people rendered strictly via 5 InstancedMesh draw calls:
 * villagers, chai-stall patrons, fuel-pump attendants, Point A/B waving dispatchers,
 * toll booth staff, and white/navy Indian Traffic Police directing traffic at signals.
 * Distance-culled at 160m with zero setState inside useFrame.
 */
export const RoadsidePeople: React.FC<RoadsidePeopleProps> = ({ spline, focusRef }) => {
  const half = spline.totalHalfWidth;

  const people = useMemo<PersonEntry[]>(() => {
    const rand = seededRand(spline.route.id.length * 4931 + 777);
    const list: PersonEntry[] = [];

    const addPerson = (
      s: number,
      lat: number,
      faceHeadingOffset: number,
      role: PersonRole
    ) => {
      const f = spline.getFrameAtS(Math.max(12, Math.min(spline.totalLength - 12, s)));
      const isPolice = role === 'police';
      const isFuel = role === 'fuel';
      const isToll = role === 'toll';
      const isDispatcher = role === 'dispatcher';
      const isVillager = role === 'villager';

      list.push({
        x: f.position.x + f.right.x * lat,
        y: f.position.y,
        z: f.position.z + f.right.z * lat,
        heading: f.heading + faceHeadingOffset,
        role,
        phase: rand() * Math.PI * 2,
        shirtHex: isPolice
          ? '#f8fafc'
          : isFuel
          ? '#f97316'
          : isToll
          ? '#facc15'
          : isDispatcher
          ? '#10b981'
          : SHIRT_COLORS[Math.floor(rand() * SHIRT_COLORS.length)],
        pantsHex: isPolice
          ? '#1e3a8a'
          : isFuel
          ? '#1e3a8a'
          : PANTS_COLORS[Math.floor(rand() * PANTS_COLORS.length)],
        skinHex: SKIN_TONES[Math.floor(rand() * SKIN_TONES.length)],
        hatHex: isPolice
          ? '#f8fafc'
          : isDispatcher
          ? '#facc15'
          : isToll
          ? '#0f2942'
          : isFuel
          ? '#1e3a8a'
          : TURBAN_COLORS[Math.floor(rand() * TURBAN_COLORS.length)],
        hasHat: isPolice || isDispatcher || isToll || isFuel || (isVillager && rand() < 0.55) || rand() < 0.35,
        scale: 0.92 + rand() * 0.16,
      });
    };

    // Point A dispatchers waving trucks off
    addPerson(44, -(half + 1.4), Math.PI * 0.5, 'dispatcher');
    addPerson(52, -(half + 2.2), Math.PI * 0.4, 'dispatcher');

    // Point B unloading bay dispatchers guiding truck into green box
    const bay = spline.getParkingBayCenter();
    addPerson(bay.s - 8, -(half + 1.2), Math.PI * 0.45, 'dispatcher');
    addPerson(bay.s + 6, -(half + 1.5), Math.PI * 0.55, 'dispatcher');

    // Landmark people
    for (const lm of spline.route.landmarks) {
      const s = lm.ratio * spline.totalLength;
      if (lm.type === 'dhaba') {
        // Chai-stall patrons & cook standing cleanly on the front apron outside awning posts (-half - 4.6)
        addPerson(s - 5.4, -(half + 2.7), Math.PI * 0.35, 'dhaba');
        addPerson(s - 2.4, -(half + 3.8), -Math.PI * 0.25, 'dhaba');
        addPerson(s + 1.8, -(half + 2.9), Math.PI * 0.6, 'dhaba');
        addPerson(s + 5.2, -(half + 4.1), Math.PI * 0.5, 'dhaba');
      } else if (lm.type === 'fuel') {
        // Fuel pump attendants beside outward pump islands (-half - 9.2)
        addPerson(s - 5.0, -(half + 7.6), Math.PI * 0.5, 'fuel');
        addPerson(s + 5.0, -(half + 7.6), Math.PI * 0.5, 'fuel');
      } else if (lm.type === 'toll') {
        // Toll plaza attendant standing safely by left outer pillar
        addPerson(s + 1.2, -(half + 1.6), Math.PI * 0.5, 'toll');
      } else if (lm.type === 'signal') {
        // Iconic white/navy Indian Traffic Police officer directing traffic at junction!
        addPerson(s - 3.5, -(half + 0.9), Math.PI * 0.45, 'police');
        addPerson(s - 5.0, half + 1.1, -Math.PI * 0.45, 'police');
      }
    }

    // Scattered villagers along safe outer shoulders (clear of sea_bridge & open ocean!)
    for (let s = 140; s < spline.totalLength - 140; s += 165) {
      const ratio = s / spline.totalLength;
      const nearLandmark = spline.route.landmarks.some((lm) => {
        if (lm.type === 'sea_bridge') {
          return Math.abs(s - lm.ratio * spline.totalLength) < (lm.lengthM ?? 480) * 0.5 + 24;
        }
        return Math.abs(ratio - lm.ratio) < 0.03;
      });
      if (nearLandmark) continue;
      const side = spline.route.coastalMode ? 1 : rand() > 0.35 ? -1 : 1;
      const lat = side * (half + 2.4 + rand() * 3.8);
      addPerson(s + (rand() - 0.5) * 28, lat, side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5, 'villager');
      if (rand() > 0.55) {
        addPerson(s + 2.2 + rand() * 1.4, lat + side * 0.9, side === -1 ? Math.PI * 0.3 : -Math.PI * 0.3, 'villager');
      }
    }

    return list;
  }, [spline, half]);

  const legsRef = useRef<THREE.InstancedMesh>(null);
  const torsoRef = useRef<THREE.InstancedMesh>(null);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const armRef = useRef<THREE.InstancedMesh>(null);
  const hatRef = useRef<THREE.InstancedMesh>(null);
  const animClockRef = useRef(0);

  const geos = useMemo(() => {
    const arm = new THREE.BoxGeometry(0.14, 0.58, 0.14);
    // Pivot arms at shoulder socket so waving rotates naturally from shoulder top
    arm.translate(0, -0.22, 0);
    return {
      legs: new THREE.BoxGeometry(0.36, 0.84, 0.24),
      torso: new THREE.BoxGeometry(0.46, 0.66, 0.28),
      head: new THREE.SphereGeometry(0.18, 8, 8),
      arm,
      hat: new THREE.CylinderGeometry(0.19, 0.22, 0.14, 8),
    };
  }, []);

  // NOTE: Do NOT set vertexColors: true when coloring instances with setColorAt!
  const mats = useMemo(
    () => ({
      legs: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
      torso: new THREE.MeshStandardMaterial({ roughness: 0.82 }),
      head: new THREE.MeshStandardMaterial({ roughness: 0.78 }),
      arm: new THREE.MeshStandardMaterial({ roughness: 0.82 }),
      hat: new THREE.MeshStandardMaterial({ roughness: 0.75 }),
    }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    };
  }, [geos, mats]);

  // Populate initial transforms & per-instance colors once
  useEffect(() => {
    const color = new THREE.Color();
    if (!legsRef.current || !torsoRef.current || !headRef.current || !armRef.current || !hatRef.current) return;

    people.forEach((p, i) => {
      const s = p.scale;

      SCRATCH_OBJ.position.set(p.x, p.y + 0.42 * s, p.z);
      SCRATCH_OBJ.rotation.set(0, p.heading, 0);
      SCRATCH_OBJ.scale.set(s, s, s);
      SCRATCH_OBJ.updateMatrix();
      legsRef.current!.setMatrixAt(i, SCRATCH_OBJ.matrix);
      legsRef.current!.setColorAt(i, color.set(p.pantsHex));

      SCRATCH_OBJ.position.set(p.x, p.y + 1.15 * s, p.z);
      SCRATCH_OBJ.updateMatrix();
      torsoRef.current!.setMatrixAt(i, SCRATCH_OBJ.matrix);
      torsoRef.current!.setColorAt(i, color.set(p.shirtHex));

      SCRATCH_OBJ.position.set(p.x, p.y + 1.66 * s, p.z);
      SCRATCH_OBJ.updateMatrix();
      headRef.current!.setMatrixAt(i, SCRATCH_OBJ.matrix);
      headRef.current!.setColorAt(i, color.set(p.skinHex));

      const rx = Math.cos(p.heading);
      const rz = -Math.sin(p.heading);
      SCRATCH_OBJ.position.set(p.x + rx * 0.3 * s, p.y + 1.44 * s, p.z + rz * 0.3 * s);
      SCRATCH_OBJ.rotation.set(0, p.heading, 0.25);
      SCRATCH_OBJ.updateMatrix();
      armRef.current!.setMatrixAt(i, SCRATCH_OBJ.matrix);
      armRef.current!.setColorAt(i, color.set(p.shirtHex));

      SCRATCH_OBJ.position.set(p.x, p.y + 1.84 * s, p.z);
      SCRATCH_OBJ.rotation.set(0, p.heading, 0);
      SCRATCH_OBJ.scale.set(p.hasHat ? s : 0.001, p.hasHat ? s : 0.001, p.hasHat ? s : 0.001);
      SCRATCH_OBJ.updateMatrix();
      hatRef.current!.setMatrixAt(i, SCRATCH_OBJ.matrix);
      hatRef.current!.setColorAt(i, color.set(p.hatHex));
    });

    [legsRef.current, torsoRef.current, headRef.current, armRef.current, hatRef.current].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [people]);

  // Animate nearby waving arms & gentle idle bob (distance-culled at 160m, zero allocations!)
  useFrame((_, delta) => {
    if (!armRef.current || !torsoRef.current || !headRef.current || !hatRef.current) return;
    animClockRef.current += Math.min(0.05, delta);
    const t = animClockRef.current;
    const fx = focusRef.current.x;
    const fz = focusRef.current.z;
    const maxDistSq = 160 * 160;
    let dirty = false;

    for (let i = 0; i < people.length; i++) {
      const p = people[i];
      const dx = p.x - fx;
      const dz = p.z - fz;
      if (dx * dx + dz * dz >= maxDistSq) continue;

      const s = p.scale;
      const isWaver = p.role === 'police' || p.role === 'dispatcher' || p.role === 'toll' || p.role === 'fuel';
      const bob = Math.sin(t * 2.4 + p.phase) * 0.025 * s;
      const armWave = isWaver
        ? 1.9 + Math.sin(t * (p.role === 'police' ? 6.2 : 4.2) + p.phase) * 0.65
        : 0.18 + Math.sin(t * 1.8 + p.phase) * 0.14;

      const rx = Math.cos(p.heading);
      const rz = -Math.sin(p.heading);

      SCRATCH_OBJ.position.set(p.x, p.y + 1.15 * s + bob, p.z);
      SCRATCH_OBJ.rotation.set(0, p.heading, 0);
      SCRATCH_OBJ.scale.set(s, s, s);
      SCRATCH_OBJ.updateMatrix();
      torsoRef.current.setMatrixAt(i, SCRATCH_OBJ.matrix);

      SCRATCH_OBJ.position.set(p.x, p.y + 1.66 * s + bob, p.z);
      SCRATCH_OBJ.updateMatrix();
      headRef.current.setMatrixAt(i, SCRATCH_OBJ.matrix);

      if (p.hasHat) {
        SCRATCH_OBJ.position.set(p.x, p.y + 1.84 * s + bob, p.z);
        SCRATCH_OBJ.updateMatrix();
        hatRef.current.setMatrixAt(i, SCRATCH_OBJ.matrix);
      }

      const armLiftY = 1.44 * s + bob;
      SCRATCH_OBJ.position.set(p.x + rx * 0.3 * s, p.y + armLiftY, p.z + rz * 0.3 * s);
      SCRATCH_OBJ.rotation.set(0, p.heading, armWave);
      SCRATCH_OBJ.updateMatrix();
      armRef.current.setMatrixAt(i, SCRATCH_OBJ.matrix);
      dirty = true;
    }

    if (dirty) {
      torsoRef.current.instanceMatrix.needsUpdate = true;
      headRef.current.instanceMatrix.needsUpdate = true;
      hatRef.current.instanceMatrix.needsUpdate = true;
      armRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  if (people.length === 0) return null;

  return (
    <group>
      <instancedMesh ref={legsRef} args={[geos.legs, mats.legs, people.length]} />
      <instancedMesh ref={torsoRef} args={[geos.torso, mats.torso, people.length]} castShadow />
      <instancedMesh ref={headRef} args={[geos.head, mats.head, people.length]} />
      <instancedMesh ref={armRef} args={[geos.arm, mats.arm, people.length]} />
      <instancedMesh ref={hatRef} args={[geos.hat, mats.hat, people.length]} />
    </group>
  );
};
