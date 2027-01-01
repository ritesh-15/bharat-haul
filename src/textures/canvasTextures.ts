import * as THREE from 'three';
import type { RearSloganId, RouteSpec } from '../types/game';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  options?: { repeatX?: number; repeatY?: number; srgb?: boolean }
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options?.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (options?.repeatX || options?.repeatY) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Deterministic Mulberry32-style PRNG so procedural textures are reproducible. */
function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashKey(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Disposes all cached procedural textures (utility for tests/teardown). */
export function disposeTextureCache(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}

/**
 * Generates high-detail highway asphalt with crisp Indian LHT markings, shoulders,
 * rumble strips, subtle tarmac aggregate grain, and tire wear bands.
 */
export function getRoadTexture(route: RouteSpec): THREE.CanvasTexture {
  return makeTexture(
    `road_${route.id}`,
    512,
    512,
    (ctx, w, h) => {
      const rand = seededRand(hashKey(`road_${route.id}`));

      // Base asphalt
      ctx.fillStyle = route.roadSurfaceColor;
      ctx.fillRect(0, 0, w, h);

      // Subtle tarmac noise
      for (let i = 0; i < 6500; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const shade = rand() > 0.5 ? 255 : 0;
        ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.03 + rand() * 0.04})`;
        ctx.fillRect(x, y, 2, 2);
      }

      const carriageHalf = route.medianHalfWidthM + route.lanesPerSide * route.laneWidthM;
      const totalHalf = carriageHalf + route.shoulderWidthM;
      const xToPx = (lat: number) => ((lat + totalHalf) / (2 * totalHalf)) * w;

      // Dusty Indian shoulder strip
      ctx.fillStyle = route.snowCaps ? '#7a7870' : '#6c5a44';
      const leftEdgePx = xToPx(-carriageHalf);
      const rightEdgePx = xToPx(carriageHalf);
      ctx.fillRect(0, 0, leftEdgePx, h);
      ctx.fillRect(rightEdgePx, 0, w - rightEdgePx, h);

      // Subtle shoulder gravel speckle
      for (let i = 0; i < 1500; i++) {
        const side = rand() > 0.5;
        const x = side ? rand() * leftEdgePx : rightEdgePx + rand() * (w - rightEdgePx);
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,220,0.08)' : 'rgba(20,10,0,0.12)';
        ctx.fillRect(x, y, 2, 2);
      }

      // Faint dark tire wear tracks per lane
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let side = -1; side <= 1; side += 2) {
        for (let lane = 0; lane < route.lanesPerSide; lane++) {
          const centerLat = side * (route.medianHalfWidthM + (lane + 0.5) * route.laneWidthM);
          const cx = xToPx(centerLat);
          ctx.fillRect(cx - 18, 0, 10, h);
          ctx.fillRect(cx + 8, 0, 10, h);
        }
      }

      // Solid white outer carriageway lines
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(leftEdgePx - 2, 0, 5, h);
      ctx.fillRect(rightEdgePx - 3, 0, 5, h);

      // Dashed white lane dividers between same-direction lanes
      ctx.fillStyle = 'rgba(248,250,252,0.92)';
      for (let side = -1; side <= 1; side += 2) {
        for (let lane = 1; lane < route.lanesPerSide; lane++) {
          const divLat = side * (route.medianHalfWidthM + lane * route.laneWidthM);
          const px = xToPx(divLat);
          ctx.fillRect(px - 2.5, 40, 5, 190);
          ctx.fillRect(px - 2.5, 300, 5, 190);
        }
      }

      // Centerline / median edge markings
      if (route.medianHalfWidthM > 0) {
        const medL = xToPx(-route.medianHalfWidthM);
        const medR = xToPx(route.medianHalfWidthM);
        // Solid yellow edge next to median
        ctx.fillStyle = '#facc15';
        ctx.fillRect(medL - 5, 0, 5, h);
        ctx.fillRect(medR, 0, 5, h);
        // Concrete median base painted black/yellow zebra kerb style
        ctx.fillStyle = '#475569';
        ctx.fillRect(medL, 0, medR - medL, h);
        for (let y = 0; y < h; y += 64) {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(medL, y, 3, 32);
          ctx.fillRect(medR - 3, y, 3, 32);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(medL, y + 32, 3, 32);
          ctx.fillRect(medR - 3, y + 32, 3, 32);
        }
      } else {
        // Undivided 2-lane Himalayan road: double dashed yellow center line
        const cx = xToPx(0);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 4, 30, 3, 180);
        ctx.fillRect(cx + 1, 30, 3, 180);
        ctx.fillRect(cx - 4, 290, 3, 180);
        ctx.fillRect(cx + 1, 290, 3, 180);
      }
    },
    { repeatX: 1, repeatY: 1 }
  );
}

/**
 * Linear-space asphalt bump map with tarmac aggregate, hairline cracks, and gravel shoulders.
 */
export function getRoadBumpTexture(route: RouteSpec): THREE.CanvasTexture {
  return makeTexture(
    `road_bump_${route.id}`,
    512,
    512,
    (ctx, w, h) => {
      const rand = seededRand(hashKey(`road_bump_${route.id}`));
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);

      // Asphalt mineral aggregate
      for (let i = 0; i < 12000; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const v = Math.floor(92 + rand() * 72);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
      }

      const carriageHalf = route.medianHalfWidthM + route.lanesPerSide * route.laneWidthM;
      const totalHalf = carriageHalf + route.shoulderWidthM;
      const xToPx = (lat: number) => ((lat + totalHalf) / (2 * totalHalf)) * w;
      const leftEdgePx = xToPx(-carriageHalf);
      const rightEdgePx = xToPx(carriageHalf);

      // Coarser gravel bump along dusty shoulders
      for (let i = 0; i < 3200; i++) {
        const left = rand() > 0.5;
        const x = left ? rand() * leftEdgePx : rightEdgePx + rand() * (w - rightEdgePx);
        const y = rand() * h;
        const v = Math.floor(40 + rand() * 175);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2 + rand() * 2, 2 + rand() * 2);
      }

      // Subtle tar-sealed cracks
      ctx.strokeStyle = 'rgba(28,28,28,0.55)';
      ctx.lineWidth = 1.4;
      for (let c = 0; c < 14; c++) {
        let cx = leftEdgePx + rand() * (rightEdgePx - leftEdgePx);
        let cy = rand() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 5; s++) {
          cx += (rand() - 0.5) * 26;
          cy += (rand() - 0.3) * 32;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }

      // Faint concrete expansion joint
      ctx.fillStyle = 'rgba(42,42,42,0.35)';
      ctx.fillRect(leftEdgePx, 255, rightEdgePx - leftEdgePx, 2);
    },
    { repeatX: 1, repeatY: 1, srgb: false }
  );
}

/**
 * Linear-space roughness map: matte shoulders, medium tarmac, darker glossy tire-wear tracks
 * and puddle blotches that gleam convincingly during monsoon rain.
 */
export function getRoadRoughnessTexture(route: RouteSpec): THREE.CanvasTexture {
  return makeTexture(
    `road_rough_${route.id}`,
    512,
    512,
    (ctx, w, h) => {
      const rand = seededRand(hashKey(`road_rough_${route.id}`));

      // Base asphalt (~0.80 roughness)
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(0, 0, w, h);

      const carriageHalf = route.medianHalfWidthM + route.lanesPerSide * route.laneWidthM;
      const totalHalf = carriageHalf + route.shoulderWidthM;
      const xToPx = (lat: number) => ((lat + totalHalf) / (2 * totalHalf)) * w;
      const leftEdgePx = xToPx(-carriageHalf);
      const rightEdgePx = xToPx(carriageHalf);

      // Matte dusty shoulders (~0.96 roughness)
      ctx.fillStyle = '#f5f5f5';
      ctx.fillRect(0, 0, leftEdgePx, h);
      ctx.fillRect(rightEdgePx, 0, w - rightEdgePx, h);

      // Subtle tarmac roughness variation
      for (let i = 0; i < 4000; i++) {
        const x = leftEdgePx + rand() * (rightEdgePx - leftEdgePx);
        const y = rand() * h;
        const v = Math.floor(175 + rand() * 55);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 3, 3);
      }

      // Glossy darker tire-wear tracks per lane (~0.42–0.52 roughness)
      for (let side = -1; side <= 1; side += 2) {
        for (let lane = 0; lane < route.lanesPerSide; lane++) {
          const centerLat = side * (route.medianHalfWidthM + (lane + 0.5) * route.laneWidthM);
          const cx = xToPx(centerLat);
          const g1 = ctx.createLinearGradient(cx - 22, 0, cx - 4, 0);
          g1.addColorStop(0, 'rgba(90,90,90,0)');
          g1.addColorStop(0.5, 'rgba(72,72,72,0.75)');
          g1.addColorStop(1, 'rgba(90,90,90,0)');
          ctx.fillStyle = g1;
          ctx.fillRect(cx - 22, 0, 18, h);

          const g2 = ctx.createLinearGradient(cx + 4, 0, cx + 22, 0);
          g2.addColorStop(0, 'rgba(90,90,90,0)');
          g2.addColorStop(0.5, 'rgba(72,72,72,0.75)');
          g2.addColorStop(1, 'rgba(90,90,90,0)');
          ctx.fillStyle = g2;
          ctx.fillRect(cx + 4, 0, 18, h);
        }
      }

      // Glossy puddle blotches (subtle dry, crisp specular reflections when rain lowers scalar roughness)
      for (let p = 0; p < 14; p++) {
        const px = leftEdgePx + 12 + rand() * Math.max(10, rightEdgePx - leftEdgePx - 24);
        const py = rand() * h;
        const rx = 14 + rand() * 34;
        const ry = 22 + rand() * 48;
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, ry / rx);
        const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
        grad.addColorStop(0, 'rgba(32,32,32,0.85)');
        grad.addColorStop(0.65, 'rgba(48,48,48,0.5)');
        grad.addColorStop(1, 'rgba(48,48,48,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Slightly smoother painted lines
      ctx.fillStyle = '#a0a0a0';
      ctx.fillRect(leftEdgePx - 2, 0, 5, h);
      ctx.fillRect(rightEdgePx - 3, 0, 5, h);
    },
    { repeatX: 1, repeatY: 1, srgb: false }
  );
}

/** Procedural mottled ground texture matching each route biome. */
export function getTerrainTexture(route: RouteSpec): THREE.CanvasTexture {
  const tex = makeTexture(
    `terrain_${route.id}`,
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(hashKey(`terrain_${route.id}`));
      ctx.fillStyle = route.terrainColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 4 + rand() * 18;
        ctx.fillStyle = i % 2 === 0 ? route.terrainAltColor : route.terrainColor;
        ctx.globalAlpha = 0.28 + rand() * 0.22;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 1600; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
        ctx.fillRect(x, y, 2, 2);
      }
    },
    { repeatX: 4, repeatY: 22 }
  );
  return tex;
}

/** Linear-space soil & rock bump texture for highway terrain skirts. */
export function getTerrainBumpTexture(route: RouteSpec): THREE.CanvasTexture {
  return makeTexture(
    `terrain_bump_${route.id}`,
    256,
    256,
    (ctx, w, h) => {
      const rand = seededRand(hashKey(`terrain_bump_${route.id}`));
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 360; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 5 + rand() * 20;
        const shade = Math.floor(60 + rand() * 140);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(${shade},${shade},${shade},0.55)`);
        grad.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 2400; i++) {
        const v = Math.floor(45 + rand() * 170);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(rand() * w, rand() * h, 2, 2);
      }
    },
    { repeatX: 4, repeatY: 22, srgb: false }
  );
}

/** Hand-painted Indian truck rear slogan art board. */
export function getRearSloganTexture(slogan: RearSloganId): THREE.CanvasTexture {
  return makeTexture(`slogan_${slogan}`, 512, 256, (ctx, w, h) => {
    // Rich painted wood/metal background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (slogan === 'horn_ok') {
      bgGrad.addColorStop(0, '#c2410c');
      bgGrad.addColorStop(1, '#7c2d12');
    } else if (slogan === 'buri_nazar') {
      bgGrad.addColorStop(0, '#1e3a8a');
      bgGrad.addColorStop(1, '#0f172a');
    } else if (slogan === 'mera_bharat') {
      bgGrad.addColorStop(0, '#ff7b00');
      bgGrad.addColorStop(0.5, '#f8fafc');
      bgGrad.addColorStop(1, '#15803d');
    } else {
      bgGrad.addColorStop(0, '#b45309');
      bgGrad.addColorStop(1, '#78350f');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Ornate marigold & black truck-art border
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Decorative lotus dots in corners
    const corners = [
      [34, 34], [w - 34, 34], [34, h - 34], [w - 34, h - 34],
    ];
    corners.forEach(([cx, cy]) => {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (slogan === 'horn_ok') {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 46px "Rajdhani", sans-serif';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 5;
      ctx.strokeText('HORN', 105, 90);
      ctx.fillText('HORN', 105, 90);
      ctx.strokeText('PLEASE', 402, 90);
      ctx.fillText('PLEASE', 402, 90);

      // Center bright yellow medallion with OK
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(w / 2, 106, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.font = 'bold 58px "Rajdhani", sans-serif';
      ctx.fillText('OK', w / 2, 109);

      // Bottom tagline
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 28px "Rajdhani", sans-serif';
      ctx.fillText('• USE DIPPER AT NIGHT •', w / 2, 198);
    } else if (slogan === 'buri_nazar') {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 42px "Rajdhani", sans-serif';
      ctx.fillText('BURI NAZAR WALE', w / 2, 92);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 38px "Rajdhani", sans-serif';
      ctx.fillText('TERA MUH KAALA', w / 2, 148);
      ctx.fillStyle = '#fb923c';
      ctx.font = 'bold 22px "Rajdhani", sans-serif';
      ctx.fillText('WAIT FOR SIDE • KEEP DISTANCE', w / 2, 200);
    } else if (slogan === 'mera_bharat') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 5;
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 48px "Rajdhani", sans-serif';
      ctx.fillText('MERA BHARAT MAHAN', w / 2, 128);
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(w / 2, 62, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 24px "Rajdhani", sans-serif';
      ctx.fillText('ALL INDIA GOODS CARRIER', w / 2, 196);
    } else {
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 46px "Rajdhani", sans-serif';
      ctx.fillText('ALL INDIA PERMIT', w / 2, 95);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px "Rajdhani", sans-serif';
      ctx.fillText('MAX SPEED • 80 KM/H', w / 2, 152);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 22px "Rajdhani", sans-serif';
      ctx.fillText('• HORN OK PLEASE •', w / 2, 202);
    }
  });
}

/** Authentic yellow commercial Indian license plate texture. */
export function getLicensePlateTexture(plateNumber: string): THREE.CanvasTexture {
  return makeTexture(`plate_${plateNumber}`, 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.strokeRect(2, 2, w - 4, h - 4);
    // Blue IND strip
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(5, 5, 28, h - 10);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IND', 19, h - 16);
    // Plate number
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.fillText(plateNumber, w / 2 + 12, h / 2 + 1);
  });
}

/** Green NHAI highway overhead gantry signboard. */
export function getNHAISignTexture(highwayCode: string, destination: string, distKmText: string): THREE.CanvasTexture {
  const key = `nhai_${highwayCode}_${destination}_${distKmText}`;
  return makeTexture(key, 512, 180, (ctx, w, h) => {
    ctx.fillStyle = '#006a4e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);

    // Highway badge top-left
    ctx.fillStyle = '#facc15';
    ctx.fillRect(26, 26, 118, 44);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(highwayCode, 85, 49);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px "Inter", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('KEEP LEFT • LHT', w - 28, 48);

    // Destination text + arrow
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 38px "Rajdhani", sans-serif';
    ctx.fillText(`↑ ${destination.toUpperCase()}`, 28, 122);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 36px "JetBrains Mono", monospace';
    ctx.fillText(distKmText, w - 28, 122);
  });
}

/** Indian circular red-border speed limit sign. */
export function getSpeedSignTexture(limit: number): THREE.CanvasTexture {
  return makeTexture(`speedsign_${limit}`, 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 100, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 112px "Rajdhani", sans-serif';
    ctx.fillText(String(limit), w / 2, h / 2 + 6);
  });
}

/** FASTag Toll Plaza canopy banner. */
export function getTollBannerTexture(label: string): THREE.CanvasTexture {
  return makeTexture(`toll_${label}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f2942';
    ctx.fillRect(0, 0, w, h);
    // Saffron & orange stripe
    ctx.fillStyle = '#ff7b00';
    ctx.fillRect(0, 0, w, 14);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(0, h - 14, w, 14);
    // FASTag emblem
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 40px "Rajdhani", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('FASTag', 24, h / 2 - 4);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.toUpperCase(), w / 2 + 25, h / 2 - 12);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('MAX 20 KM/H • FEE ₹150', w / 2 + 25, h / 2 + 24);
  });
}

/** Fuel station canopy fascia texture. */
export function getFuelCanopyTexture(label: string): THREE.CanvasTexture {
  return makeTexture(`fuel_${label}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 34, w, 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Inter", sans-serif';
    ctx.fillText('24×7 HIGHWAY DIESEL & REST BAY', w / 2, 18);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 40px "Rajdhani", sans-serif';
    ctx.fillText(label.toUpperCase(), w / 2, 82);
  });
}

/** Dhaba colorful signage texture. */
export function getDhabaSignTexture(label: string): THREE.CanvasTexture {
  return makeTexture(`dhaba_${label}`, 512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 42px "Rajdhani", sans-serif';
    ctx.fillText(label.toUpperCase(), w / 2, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Inter", sans-serif';
    ctx.fillText('CHAI • PARATHA • DAL TADKA • PARKING', w / 2, 118);
  });
}

/** Point B green depot bay chevron sign. */
export function getDepotBannerTexture(title: string, isDestination: boolean): THREE.CanvasTexture {
  return makeTexture(`depot_${isDestination}_${title}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = isDestination ? '#065f46' : '#7c2d12';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = isDestination ? '#34d399' : '#f59e0b';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 28px "Inter", sans-serif';
    ctx.fillText(isDestination ? 'POINT B • UNLOADING BAY' : 'POINT A • DISPATCH DEPOT', w / 2, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.fillText(title.toUpperCase(), w / 2, 90);
  });
}

/** Weathered cracked asphalt pothole decal with muddy pooling and broken gravel lip. */
export function getPotholeTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_pothole', 256, 256, (ctx, w, h) => {
    const rand = seededRand(712341);
    ctx.clearRect(0, 0, w, h);

    // Build organic jagged outer polygon
    const cx = w * 0.5;
    const cy = h * 0.5;
    const buildPoly = (rx: number, ry: number, jitter: number) => {
      ctx.beginPath();
      const segs = 20;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const j = 1 + (rand() - 0.5) * jitter;
        const px = cx + Math.cos(a) * rx * j;
        const py = cy + Math.sin(a) * ry * j;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };

    // Crumbling light-gray exposed concrete/gravel rim
    buildPoly(92, 74, 0.24);
    ctx.fillStyle = 'rgba(130, 122, 110, 0.92)';
    ctx.fill();

    // Inner broken asphalt wall shadow
    buildPoly(74, 58, 0.22);
    const innerGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 78);
    innerGrad.addColorStop(0, '#0a0c10');
    innerGrad.addColorStop(0.58, '#1e1b18');
    innerGrad.addColorStop(1, '#4b443c');
    ctx.fillStyle = innerGrad;
    ctx.fill();

    // Shallow murky rain-water sheen inside crater
    ctx.fillStyle = 'rgba(42, 54, 62, 0.52)';
    ctx.beginPath();
    ctx.ellipse(cx - 8, cy + 4, 34, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Radial hairline fracture cracks
    ctx.strokeStyle = 'rgba(15, 15, 15, 0.78)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
      let px = cx + Math.cos(a) * 68;
      let py = cy + Math.sin(a) * 52;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 3; s++) {
        px += Math.cos(a + (rand() - 0.5) * 0.9) * (10 + rand() * 14);
        py += Math.sin(a + (rand() - 0.5) * 0.9) * (10 + rand() * 12);
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Scattered loose grit pebbles around edge
    for (let i = 0; i < 140; i++) {
      const a = rand() * Math.PI * 2;
      const dist = 54 + rand() * 48;
      const px = cx + Math.cos(a) * dist;
      const py = cy + Math.sin(a) * dist * 0.8;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(180,170,152,0.75)' : 'rgba(20,18,16,0.7)';
      ctx.fillRect(px, py, 2 + rand() * 3, 2 + rand() * 2);
    }
  });
}

/**
 * Authentic Indian highway yellow-and-black weathered speed breaker stripes.
 * Oriented along Y (cylinder height / road width axis) with longitudinal crown shading along X.
 */
export function getSpeedBreakerTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_speed_breaker', 256, 256, (ctx, w, h) => {
    const rand = seededRand(99217);
    ctx.fillStyle = '#202328';
    ctx.fillRect(0, 0, w, h);

    // Alternating diagonal yellow/dark bars repeating along road-width axis (Y -> cylinder V)
    const stripeH = 32;
    for (let y = -w; y < h + w; y += stripeH * 2) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + 26);
      ctx.lineTo(w, y + stripeH + 26);
      ctx.lineTo(0, y + stripeH);
      ctx.closePath();
      ctx.fill();
    }

    // Crown highlight running along circumference top/bottom
    const shade = ctx.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, 'rgba(0,0,0,0.4)');
    shade.addColorStop(0.25, 'rgba(255,255,255,0.12)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0.4)');
    shade.addColorStop(0.75, 'rgba(255,255,255,0.12)');
    shade.addColorStop(1, 'rgba(0,0,0,0.4)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    // Tire scuffing / paint wear
    for (let i = 0; i < 950; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(28,28,32,0.28)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 2);
    }
  });
}

/** NHAI orange-and-white reflective chevron roadwork barricade board. */
export function getBarricadeTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_barricade', 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);

    // Bold orange-white angled hazard stripes
    const sw = 48;
    ctx.fillStyle = '#ea580c';
    for (let x = -h; x < w + h; x += sw * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + sw, 0);
      ctx.lineTo(x + sw - 46, h);
      ctx.lineTo(x - 46, h);
      ctx.closePath();
      ctx.fill();
    }

    // Dark center placard for crisp legibility
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(108, 20, w - 216, h - 40);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.strokeRect(110, 22, w - 220, h - 44);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.fillText('SLOW • ROAD WORK', w / 2, h / 2 - 11);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px "Inter", sans-serif';
    ctx.fillText('NHAI • MERGE LANE', w / 2, h / 2 + 21);

    // Subtle dark metal border frame
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
  });
}

/** Reflective orange-and-white Indian highway traffic cone wrap texture. */
export function getTrafficConeTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_cone', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, Math.floor(h * 0.28), w, Math.floor(h * 0.16));
    ctx.fillRect(0, Math.floor(h * 0.56), w, Math.floor(h * 0.14));
  });
}

/** Soft elliptical ground contact shadow under vehicles & trailers. */
export function getContactShadowTexture(): THREE.CanvasTexture {
  return makeTexture('fx_contact_shadow', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(0.84, 1.0);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, 120);
    grad.addColorStop(0, 'rgba(0,0,0,0.72)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.44)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0.14)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

/**
 * Smooth twin-oval feathered halogen headlight pool fading to zero alpha at ALL 4 borders
 * so there is never a hard cutoff line at the bumper or edges during night driving.
 */
export function getHeadlightPoolTexture(): THREE.CanvasTexture {
  return makeTexture('fx_headlight_pool_v2', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    const drawOvalBeam = (cx: number, cy: number, rx: number, ry: number, angle: number, intensity: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.scale(rx, ry);
      const grad = ctx.createRadialGradient(0, 0, 0.04, 0, 0, 1.0);
      grad.addColorStop(0.0, `rgba(255, 246, 200, ${0.82 * intensity})`);
      grad.addColorStop(0.28, `rgba(255, 232, 162, ${0.46 * intensity})`);
      grad.addColorStop(0.58, `rgba(245, 210, 128, ${0.18 * intensity})`);
      grad.addColorStop(0.84, `rgba(220, 180, 96, ${0.04 * intensity})`);
      grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Dual elongated oval beams starting softly past bumper (+Z = bottom edge) and fanning forward (-Z = top edge)
    drawOvalBeam(w * 0.36, h * 0.54, w * 0.22, h * 0.38, -0.09, 0.92);
    drawOvalBeam(w * 0.64, h * 0.54, w * 0.22, h * 0.38, 0.09, 0.92);
    // Soft merged far center throw
    drawOvalBeam(w * 0.5, h * 0.42, w * 0.28, h * 0.34, 0, 0.42);
    // Tiny warm bumper apron glow right ahead of twin lenses (still well inside y < h!)
    drawOvalBeam(w * 0.41, h * 0.8, w * 0.09, h * 0.12, 0, 0.72);
    drawOvalBeam(w * 0.59, h * 0.8, w * 0.09, h * 0.12, 0, 0.72);

    ctx.globalCompositeOperation = 'source-over';
  });
}

/** Ornate Indian truck cab door mural: SHUBH LABH, lotus medallion, scrollwork, GOODS CARRIER. */
export function getDoorMuralTexture(paintHex: string, accentHex: string): THREE.CanvasTexture {
  return makeTexture(`door_mural_${paintHex}_${accentHex}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = paintHex;
    ctx.fillRect(0, 0, w, h);

    // Subtle brushed highlight gradient
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.12)');
    g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Double ornamental border frame
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    // Center lotus medallion
    const cx = w / 2;
    const cy = h / 2 - 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#f97316';
      ctx.beginPath();
      ctx.ellipse(0, -30, 10, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Decorative scrollwork lines
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(32, 62);
    ctx.quadraticCurveTo(w / 2, 34, w - 32, 62);
    ctx.moveTo(32, h - 62);
    ctx.quadraticCurveTo(w / 2, h - 34, w - 32, h - 62);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 26px "Rajdhani", sans-serif';
    ctx.fillText('SHUBH  •  LABH', cx, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px "Rajdhani", sans-serif';
    ctx.fillText('GOODS CARRIER', cx, h - 42);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 14px "Inter", sans-serif';
    ctx.fillText('ALL INDIA', cx, cy);
  });
}

/** Painted Indian Taj-arch crown fascia above lorry cabin. */
export function getCrownMuralTexture(accentHex: string): THREE.CanvasTexture {
  return makeTexture(`crown_mural_${accentHex}`, 512, 128, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#991b1b');
    grad.addColorStop(0.55, accentHex);
    grad.addColorStop(1, '#78350f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ornate marigold & green scalloped border
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(10, 10, w - 20, 14);
    ctx.fillRect(10, h - 24, w - 20, 14);

    // Corner stars
    for (const [sx, sy] of [[38, h / 2], [w - 38, h / 2]]) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(sx, sy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.fillText('ALL INDIA PERMIT', w / 2, h / 2 - 12);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.font = 'bold 24px "Rajdhani", sans-serif';
    ctx.strokeText('• NATIONAL HIGHWAY KING •', w / 2, h / 2 + 22);
    ctx.fillText('• NATIONAL HIGHWAY KING •', w / 2, h / 2 + 22);
  });
}

/** Teak wooden plank cargo body with vertical iron bolt ribs and hand-painted highway diamonds. */
export function getWoodSlatBodyTexture(accentHex: string): THREE.CanvasTexture {
  return makeTexture(`wood_slat_${accentHex}`, 512, 256, (ctx, w, h) => {
    const rand = seededRand(hashKey(`wood_${accentHex}`));
    ctx.fillStyle = '#7c3f1c';
    ctx.fillRect(0, 0, w, h);

    // Horizontal teak planks
    const plankH = 28;
    for (let y = 0; y < h; y += plankH) {
      const shade = Math.floor((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${132 + shade}, ${68 + Math.floor(shade * 0.5)}, ${28 + Math.floor(shade * 0.3)})`;
      ctx.fillRect(0, y + 1, w, plankH - 2);
      ctx.fillStyle = 'rgba(20,10,4,0.65)';
      ctx.fillRect(0, y, w, 2);
    }

    // Center painted tricolor / diamond belt
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 96, w, 34);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 130, w, 24);
    for (let x = 24; x < w; x += 64) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(x, 100);
      ctx.lineTo(x + 20, 113);
      ctx.lineTo(x, 126);
      ctx.lineTo(x - 20, 113);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x, 113, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vertical steel reinforcement ribs + bolt heads
    for (let x = 0; x <= w; x += 64) {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x - 3, 0, 6, h);
      for (let by = 16; by < h; by += 36) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(x, by, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

/** Rubber mudflap with yellow reflective warning chevron & KEEP DISTANCE text. */
export function getMudflapTexture(): THREE.CanvasTexture {
  return makeTexture('truck_mudflap', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    // Chevron stripe at bottom
    for (let x = -20; x < w + 20; x += 26) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(x, h - 32);
      ctx.lineTo(x + 12, h - 32);
      ctx.lineTo(x + 22, h - 8);
      ctx.lineTo(x + 10, h - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 20px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KEEP', w / 2, 34);
    ctx.fillText('DISTANCE', w / 2, 58);
  });
}

/** Red & black diamond hazardous material placard: FLAMMABLE 3 • UN 1203. */
export function getHazardPlacardTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_placard_flam3', 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-44, -44, 88, 88);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.strokeRect(-40, -40, 80, 80);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px "Inter", sans-serif';
    ctx.fillText('FLAMMABLE', w / 2, 50, 62);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.fillText('UN 1203', w / 2, 68, 56);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "Rajdhani", sans-serif';
    ctx.fillText('3', w / 2, 91);
  });
}

/** Brushed stainless tanker barrel stripe decal with crisp non-clipped lettering. */
export function getTankerSideTexture(): THREE.CanvasTexture {
  return makeTexture('tanker_side_band_v2', 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(0, 10, w, 18);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, h - 28, w, 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BHARAT PETROLEUM EXPRESS', w / 2, h / 2 - 8);
    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 17px "Inter", sans-serif';
    ctx.fillText('HIGHLY FLAMMABLE LIQUID', w / 2, h / 2 + 18);
  });
}

/** Corrugated shipping container side panel with BHARAT LOGISTICS markings. */
export function getContainerSideTexture(): THREE.CanvasTexture {
  return makeTexture('container_side_bharat', 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    // Vertical steel corrugation ribs
    for (let x = 0; x < w; x += 14) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 0, 5, h);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 6, 0, 4, h);
    }
    // High-contrast gold banner strip
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 96, w, 62);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 40px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BHARAT LOGISTICS', w / 2, 121);
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 16px "Inter", sans-serif';
    ctx.fillText('ALL INDIA CONTAINER FREIGHT • 5530 SERIES', w / 2, 146);
    // Bottom white-red safety conspicuity tape
    for (let x = 0; x < w; x += 36) {
      ctx.fillStyle = x % 72 === 0 ? '#dc2626' : '#f8fafc';
      ctx.fillRect(x, h - 14, 36, 10);
    }
  });
}

/** Blue woven HDPE tarpaulin texture with crisscrossing yellow nylon lashing ropes. */
export function getTarpaulinTexture(): THREE.CanvasTexture {
  return makeTexture('cargo_tarpaulin_blue', 256, 256, (ctx, w, h) => {
    const rand = seededRand(618033);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, w, h);
    // Subtle HDPE weave
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(i, 0, 2, h);
      ctx.fillRect(0, i, w, 2);
    }
    // Soft fabric folds
    for (let f = 0; f < 10; f++) {
      const fx = rand() * w;
      const g = ctx.createLinearGradient(fx - 20, 0, fx + 20, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 20, 0, 40, h);
    }
    // Crisscrossing yellow lashing ropes
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    for (let i = -w; i < w * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.moveTo(i, h);
      ctx.lineTo(i + h, 0);
      ctx.stroke();
    }
  });
}

/** Painted Indian commercial wheel hub cap face with 8 steel lug nuts & star ring. */
export function getWheelHubTexture(): THREE.CanvasTexture {
  return makeTexture('truck_wheel_hub', 128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, w, h);

    // Outer recessed rim dish
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();

    // Painted saffron star ring
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();

    // 8 steel lug nuts
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center axle grease cap
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

function drawAnalogGauge(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  maxVal: number,
  step: number,
  redlineStart: number,
  label: string,
  unit: string
) {
  const cx = w / 2;
  const cy = h / 2;
  const r = w * 0.44;
  ctx.fillStyle = '#090e1a';
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.49, 0, Math.PI * 2);
  ctx.fill();

  // Outer chrome bezel ring
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
  ctx.stroke();

  // Scale spans 140° -> 400° clockwise (matches needle 130° -> -130°!)
  const startRad = (140 * Math.PI) / 180;
  const sweepRad = (260 * Math.PI) / 180;

  // Background amber/sky arc
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, startRad, startRad + sweepRad);
  ctx.stroke();

  // Redline warning arc
  const redFrac = redlineStart / maxVal;
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, startRad + sweepRad * redFrac, startRad + sweepRad);
  ctx.stroke();

  // Tick marks & numerals
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= maxVal; v += step / 2) {
    const frac = v / maxVal;
    const a = startRad + frac * sweepRad;
    const isMajor = v % step === 0;
    const r0 = r - (isMajor ? 18 : 12);
    const r1 = r - 2;
    ctx.strokeStyle = v >= redlineStart ? '#f87171' : isMajor ? '#fef08a' : '#94a3b8';
    ctx.lineWidth = isMajor ? 3 : 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = v >= redlineStart ? '#fca5a5' : '#f8fafc';
      ctx.font = 'bold 20px "JetBrains Mono", monospace';
      const tx = cx + Math.cos(a) * (r - 36);
      const ty = cy + Math.sin(a) * (r - 36);
      ctx.fillText(String(v), tx, ty);
    }
  }

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 18px "Rajdhani", sans-serif';
  ctx.fillText(label, cx, cy + 36);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px "JetBrains Mono", monospace';
  ctx.fillText(unit, cx, cy + 56);
}

/** Analog cockpit Speedometer dial texture (0–120 KM/H, arc 140°→400°). */
export function getSpeedGaugeTexture(): THREE.CanvasTexture {
  return makeTexture('cabin_gauge_speed', 256, 256, (ctx, w, h) => {
    drawAnalogGauge(ctx, w, h, 120, 20, 80, 'SPEED', 'KM/H');
  });
}

/** Analog cockpit Tachometer dial texture (0–35 ×100 RPM, arc 140°→400°). */
export function getRpmGaugeTexture(): THREE.CanvasTexture {
  return makeTexture('cabin_gauge_rpm', 256, 256, (ctx, w, h) => {
    drawAnalogGauge(ctx, w, h, 35, 5, 28, 'TACH', '×100 RPM');
  });
}

// ======================= SPRINT 3: STOPS & BIOME BUILDINGS =======================

/** IndianOil / BPCL-inspired royal-blue & saffron petrol pump canopy fascia. */
export function getFuelFasciaTexture(label: string): THREE.CanvasTexture {
  return makeTexture(`fuel_fascia_v2_${label}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f3d91';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff6b00';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 34, w, 10);
    ctx.fillStyle = '#ff6b00';
    ctx.fillRect(0, h - 10, w, 10);

    // Emblem badge
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(62, 76, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff6b00';
    ctx.beginPath();
    ctx.arc(62, 76, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f3d91';
    ctx.font = 'bold 14px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BO', 62, 77);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Inter", sans-serif';
    ctx.fillText('BHARAT OIL • 24×7 HIGHWAY DIESEL & REST BAY', w / 2 + 12, 17);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 38px "Rajdhani", sans-serif';
    ctx.fillText(label.toUpperCase(), w / 2 + 30, 79);
  });
}

/** Illuminated LED highway fuel price totem board. */
export function getFuelPriceBoardTexture(): THREE.CanvasTexture {
  return makeTexture('fuel_price_totem', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0c1f4a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ff6b00';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#ff6b00';
    ctx.fillRect(10, 10, w - 20, 88);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Rajdhani", sans-serif';
    ctx.fillText('BHARAT OIL', w / 2, 42);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px "Inter", sans-serif';
    ctx.fillText('OPEN 24 HOURS', w / 2, 74);

    const rows: Array<[string, string, string]> = [
      ['DIESEL', '₹94.60', '#38bdf8'],
      ['PETROL', '₹104.20', '#4ade80'],
      ['CNG', '₹76.50', '#facc15'],
    ];
    rows.forEach(([fuel, price, col], idx) => {
      const y = 148 + idx * 102;
      ctx.fillStyle = '#090f1d';
      ctx.fillRect(22, y - 34, w - 44, 72);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, y - 34, w - 44, 72);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px "Rajdhani", sans-serif';
      ctx.fillText(fuel, 34, y + 2);

      ctx.textAlign = 'right';
      ctx.fillStyle = col;
      ctx.font = 'bold 30px "JetBrains Mono", monospace';
      ctx.fillText(price, w - 32, y + 3);
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 18px "Inter", sans-serif';
    ctx.fillText('AIR • WATER • RESTROOM', w / 2, 460);
  });
}

/** Soft warm canopy ground glow pool decal (additive, zero dynamic PointLights!). */
export function getFuelGlowPoolTexture(): THREE.CanvasTexture {
  return makeTexture('fuel_glow_pool', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w * 0.48);
    g.addColorStop(0.0, 'rgba(255, 240, 190, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 224, 150, 0.35)');
    g.addColorStop(0.8, 'rgba(245, 190, 95, 0.08)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Painted colorful Indian roadside dhaba front facade with menu arch & windows. */
export function getDhabaFacadeTexture(label: string): THREE.CanvasTexture {
  return makeTexture(`dhaba_facade_${label}`, 512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(0, 0, w, h);
    // Lower terracotta dado band
    ctx.fillStyle = '#b45309';
    ctx.fillRect(0, h - 78, w, 78);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, h - 86, w, 8);
    // Arched entrance & windows
    [90, w / 2, w - 90].forEach((ax, i) => {
      ctx.fillStyle = i === 1 ? '#451a03' : '#1e293b';
      ctx.fillRect(ax - 44, 118, 88, i === 1 ? 138 : 68);
      ctx.beginPath();
      ctx.arc(ax, 118, 44, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 5;
      ctx.strokeRect(ax - 44, 118, 88, i === 1 ? 138 : 68);
    });
    // Top painted signboard band
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(16, 12, w - 32, 62);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 14, w - 36, 58);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 30px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), w / 2, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Inter", sans-serif';
    ctx.fillText('HOT CHAI • TANDOORI PARATHA • DAL MAKHANI • CHARPAI REST', w / 2, 58);
  });
}

/** Corrugated logistics warehouse siding with illuminated dock bay doors for Point A / B depots. */
export function getWarehouseFacadeTexture(isDest: boolean): THREE.CanvasTexture {
  return makeTexture(`warehouse_facade_${isDest}`, 512, 256, (ctx, w, h) => {
    ctx.fillStyle = isDest ? '#1e293b' : '#334155';
    ctx.fillRect(0, 0, w, h);
    // Vertical corrugated siding ribs
    for (let x = 0; x < w; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 8, h);
    }
    // Top fascia accent strip
    ctx.fillStyle = isDest ? '#059669' : '#d97706';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isDest ? 'BHARAT LOGISTICS • RECEIVING & UNLOADING DOCK' : 'BHARAT FREIGHT • DISPATCH WAREHOUSE',
      w / 2,
      17
    );
    // 4 roll-up dock bay doors
    for (let b = 0; b < 4; b++) {
      const bx = 34 + b * 118;
      ctx.fillStyle = b % 2 === 0 ? '#475569' : '#64748b';
      ctx.fillRect(bx, 118, 92, 138);
      for (let ry = 132; ry < 252; ry += 14) {
        ctx.fillStyle = 'rgba(15,23,42,0.45)';
        ctx.fillRect(bx, ry, 92, 3);
      }
      // Yellow/black bumper bollards + warm dock light
      ctx.fillStyle = '#facc15';
      ctx.fillRect(bx - 4, 210, 8, 46);
      ctx.fillRect(bx + 88, 210, 8, 46);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(bx + 30, 102, 32, 8);
    }
  });
}

function drawHouseFacade(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  wallHex: string,
  trimHex: string,
  winHex: string,
  seed: number,
  cols = 3,
  rows = 2
) {
  const rand = seededRand(seed);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);
  // Weathering plaster mottling
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * w, rand() * h, 4 + rand() * 14, 4 + rand() * 12);
  }
  ctx.fillStyle = trimHex;
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 22, w, 22);

  const cellW = w / cols;
  const cellH = (h - 52) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * cellW + cellW * 0.25;
      const wy = 24 + r * cellH + cellH * 0.16;
      const ww = cellW * 0.5;
      const wh = cellH * 0.56;
      ctx.fillStyle = winHex;
      ctx.fillRect(wx, wy, ww, wh);
      ctx.strokeStyle = trimHex;
      ctx.lineWidth = 4;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(wx + ww * 0.48, wy, 3, wh);
    }
  }
}

export function getBrickHouseTexture(): THREE.CanvasTexture {
  return makeTexture('biome_brick_house', 256, 256, (ctx, w, h) => {
    const rand = seededRand(30121);
    ctx.fillStyle = '#9a432a';
    ctx.fillRect(0, 0, w, h);
    // Brick masonry rows
    for (let y = 0; y < h; y += 16) {
      const off = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = -16; x < w; x += 32) {
        const s = Math.floor((rand() - 0.5) * 32);
        ctx.fillStyle = `rgb(${156 + s},${72 + Math.floor(s * 0.4)},${46 + Math.floor(s * 0.3)})`;
        ctx.fillRect(x + off + 1, y + 1, 30, 14);
      }
    }
    drawHouseFacade(ctx, w, h, 'rgba(154,67,42,0.2)', '#e5e7eb', '#1e293b', 30122, 2, 1);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(w * 0.36, h - 102, w * 0.28, 102);
  });
}

export function getWhitewashHouseTexture(): THREE.CanvasTexture {
  return makeTexture('biome_whitewash_house', 256, 256, (ctx, w, h) => {
    drawHouseFacade(ctx, w, h, '#e7e2d3', '#0ea5e9', '#1e293b', 30123, 2, 2);
  });
}

export function getLateriteHouseTexture(): THREE.CanvasTexture {
  return makeTexture('biome_laterite_house', 256, 256, (ctx, w, h) => {
    drawHouseFacade(ctx, w, h, '#8a4c3a', '#f1e4c9', '#1f2937', 30124, 2, 2);
  });
}

export function getHaveliFacadeTexture(): THREE.CanvasTexture {
  return makeTexture('biome_jaipur_haveli', 256, 256, (ctx, w, h) => {
    // Iconic Jaipur pink sandstone facade with cream jharokha arches
    ctx.fillStyle = '#d4746b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const ax = 42 + c * 86;
        const ay = 78 + r * 114;
        ctx.fillStyle = '#3b1d1e';
        ctx.fillRect(ax - 24, ay - 22, 48, 56);
        ctx.beginPath();
        ctx.arc(ax, ay - 22, 24, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 3;
        ctx.strokeRect(ax - 26, ay - 24, 52, 60);
      }
    }
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 12, w, 8);
    ctx.fillRect(0, 126, w, 6);
  });
}

export function getApartmentFacadeTexture(): THREE.CanvasTexture {
  return makeTexture('biome_ncr_apartment', 256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 9;
    const cw = w / cols;
    const ch = h / rows;
    const rand = seededRand(8812);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rand() > 0.65;
        ctx.fillStyle = lit ? '#fef08a' : '#1e3a5f';
        ctx.fillRect(c * cw + 8, r * ch + 10, cw - 16, ch - 18);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(c * cw + 6, r * ch + ch - 10, cw - 12, 4);
      }
    }
  });
}

export function getLadakhiHouseTexture(): THREE.CanvasTexture {
  return makeTexture('biome_ladakhi_house', 256, 256, (ctx, w, h) => {
    // Whitewashed mud-brick wall with dark maroon parapet band & tapered black window frames
    ctx.fillStyle = '#edeae1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#3f2e21';
    ctx.fillRect(0, 28, w, 8);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const wx = 42 + c * 86;
        const wy = 92 + r * 92;
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.moveTo(wx - 24, wy + 24);
        ctx.lineTo(wx + 24, wy + 24);
        ctx.lineTo(wx + 18, wy - 20);
        ctx.lineTo(wx - 18, wy - 20);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(wx - 12, wy - 10, 24, 26);
      }
    }
  });
}

/** Vertically tiling cascading Sahyadri monsoon waterfall texture (scroll `tex.offset.y`!). */
export function getWaterfallTexture(): THREE.CanvasTexture {
  return makeTexture(
    'biome_waterfall',
    128,
    256,
    (ctx, w, h) => {
      const rand = seededRand(90991);
      ctx.fillStyle = '#60a5fa';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 65; i++) {
        const x = rand() * w;
        const sw = 4 + rand() * 14;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(240,249,255,0.72)' : 'rgba(186,230,253,0.45)';
        ctx.fillRect(x, 0, sw, h);
      }
      for (let f = 0; f < 160; f++) {
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(rand() * w, rand() * h, 4 + rand() * 10, 10 + rand() * 24);
      }
    },
    { repeatX: 1, repeatY: 2 }
  );
}

/** 5-color Tibetan prayer flag string with transparent gaps between pennants. */
export function getPrayerFlagTexture(): THREE.CanvasTexture {
  return makeTexture('biome_prayer_flags', 512, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(w, 6);
    ctx.stroke();

    const cols = ['#2563eb', '#f8fafc', '#dc2626', '#16a34a', '#facc15'];
    for (let i = 0; i < 10; i++) {
      const x = 8 + i * 50;
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(x, 8, 38, h - 14);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      for (let ly = 18; ly < h - 12; ly += 8) {
        ctx.beginPath();
        ctx.moveTo(x + 5, ly);
        ctx.lineTo(x + 33, ly);
        ctx.stroke();
      }
    }
  });
}

/** Iconic yellow curved Border Roads Organisation (BRO) Himalayan highway slogan board. */
export function getBroBoardTexture(quote: string): THREE.CanvasTexture {
  return makeTexture(`bro_board_${quote}`, 512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(16, 16, w - 32, 34);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px "Inter", sans-serif';
    ctx.fillText('BRO • HIMANK • NH-3', w / 2, 34);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px "Rajdhani", sans-serif';
    ctx.fillText(quote.toUpperCase(), w / 2, 102, w - 44);
  });
}

const BILLBOARD_ADS: Array<{ bg: string; accent: string; title: string; sub: string }> = [
  { bg: '#7f1d1d', accent: '#facc15', title: 'CHAI SULTAN', sub: 'KADAK MASALA • 24×7 STOP' },
  { bg: '#1e3a8a', accent: '#38bdf8', title: 'SHAKTI TYRES', sub: 'BUILT FOR INDIAN POTHOLES' },
  { bg: '#065f46', accent: '#fde047', title: 'DESI TADKA DHABA', sub: 'GARAM PARATHA • 1 KM AHEAD' },
  { bg: '#9a3412', accent: '#fed7aa', title: 'BHARAT CEMENT', sub: 'STRONG ROADS • STRONG NATION' },
  { bg: '#4c1d95', accent: '#facc15', title: 'FASTag EXPRESS', sub: 'ZERO QUEUE • SMART TOLL' },
  { bg: '#0f172a', accent: '#f97316', title: 'GURU KRIPA MOTORS', sub: 'HEAVY TRUCK SERVICE & ALIGNMENT' },
];

/** 6 readable parody Indian highway billboards for Delhi–Jaipur NH-48. */
export function getBillboardTexture(variant: number): THREE.CanvasTexture {
  const ad = BILLBOARD_ADS[((variant % BILLBOARD_ADS.length) + BILLBOARD_ADS.length) % BILLBOARD_ADS.length];
  return makeTexture(`billboard_${variant % BILLBOARD_ADS.length}`, 512, 192, (ctx, w, h) => {
    ctx.fillStyle = ad.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ad.accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ad.accent;
    ctx.font = 'bold 52px "Rajdhani", sans-serif';
    ctx.fillText(ad.title, w / 2, 76);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Inter", sans-serif';
    ctx.fillText(ad.sub, w / 2, 134);
  });
}

export function getTempleShikharaTexture(): THREE.CanvasTexture {
  return makeTexture('biome_temple_shikhara', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? '#fef3c7' : '#dc2626';
      ctx.fillRect(0, y, w, 10);
    }
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
  });
}

export function getShopShutterTexture(): THREE.CanvasTexture {
  return makeTexture('biome_shop_shutter', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, w, 64);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 28px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KIRANA & CHAI STALL', w / 2, 34);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 64, w, h - 64);
    for (let y = 74; y < h; y += 14) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, y, w - 20, 4);
    }
  });
}

// ======================= SPRINT 4: KONKAN COAST & GHATS =======================

/** Crisp red-and-white horizontal striped coastal lighthouse tower wrap texture. */
export function getLighthouseTexture(): THREE.CanvasTexture {
  return makeTexture('konkan_lighthouse', 256, 256, (ctx, w, h) => {
    const bands = 6;
    const bh = h / bands;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
      ctx.fillRect(0, i * bh, w, bh + 1);
    }
    // Dark recessed slit windows spaced vertically
    ctx.fillStyle = '#0f172a';
    for (let y = 32; y < h - 32; y += 64) {
      ctx.fillRect(w * 0.22, y, 16, 26);
      ctx.fillRect(w * 0.72, y + 18, 16, 26);
    }
  });
}

/** Indian yellow diamond FALLING ROCKS ghat cliff hazard warning sign. */
export function getRockfallSignTexture(): THREE.CanvasTexture {
  return makeTexture('ghat_rockfall_sign', 256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-84, -84, 168, 168);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.strokeRect(-76, -76, 152, 152);
    ctx.restore();

    // Stylized cliff slope silhouette on right + falling rocks
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(w * 0.56, h * 0.28);
    ctx.lineTo(w * 0.74, h * 0.66);
    ctx.lineTo(w * 0.5, h * 0.66);
    ctx.closePath();
    ctx.fill();
    [
      [w * 0.44, h * 0.44, 9],
      [w * 0.38, h * 0.54, 7],
      [w * 0.46, h * 0.58, 10],
    ].forEach(([rx, ry, rr]) => {
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 18px "Rajdhani", sans-serif';
    ctx.fillText('FALLING', w / 2, h * 0.76);
    ctx.fillText('ROCKS', w / 2, h * 0.85);
  });
}
