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

/** Authentic Indian highway yellow-and-black weathered speed breaker stripes. */
export function getSpeedBreakerTexture(): THREE.CanvasTexture {
  return makeTexture('hazard_speed_breaker', 256, 128, (ctx, w, h) => {
    const rand = seededRand(99217);
    ctx.fillStyle = '#202328';
    ctx.fillRect(0, 0, w, h);

    // Alternating diagonal yellow / white / dark chevron bars
    const stripeW = 32;
    for (let x = -h; x < w + h; x += stripeW * 2) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW + h * 0.35, h);
      ctx.lineTo(x + h * 0.35, h);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle vertical crown shading so bump pops even under flat light
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, 'rgba(0,0,0,0.45)');
    shade.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    shade.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    // Tire scuffing / paint wear
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.35 ? 'rgba(30,30,34,0.28)' : 'rgba(255,255,255,0.1)';
      ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2);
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

/** Additive twin-fan headlight light pool projected onto the asphalt ahead of the truck. */
export function getHeadlightPoolTexture(): THREE.CanvasTexture {
  return makeTexture('fx_headlight_pool', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    const drawFan = (originX: number) => {
      const grad = ctx.createRadialGradient(originX, h * 0.96, 4, originX, h * 0.45, h * 0.62);
      grad.addColorStop(0, 'rgba(255, 248, 204, 0.9)');
      grad.addColorStop(0.32, 'rgba(254, 240, 155, 0.42)');
      grad.addColorStop(0.7, 'rgba(250, 224, 120, 0.12)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(originX - 10, h * 0.98);
      ctx.lineTo(originX - 88, 0);
      ctx.lineTo(originX + 88, 0);
      ctx.lineTo(originX + 10, h * 0.98);
      ctx.closePath();
      ctx.fill();
    };

    drawFan(w * 0.34);
    drawFan(w * 0.66);

    ctx.globalCompositeOperation = 'source-over';
  });
}
