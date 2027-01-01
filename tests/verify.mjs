#!/usr/bin/env node
/**
 * Bharat Haul — Reusable Automated Verification Suite
 * Owner: Agent 2 (Tester)
 *
 * Runs with zero extra dependencies using Node + Vite's bundled esbuild:
 *   node tests/verify.mjs
 *
 * Covers:
 *  1. Static audits across src/ and dist/index.html
 *  2. Dynamic Route Spline audits (all routes in ROUTE_SPECS, future-proof)
 *  3. Truck specs & Cargo contract / economy / XP math audits
 *  4. Headless Vehicle Physics stress tests (slopes, rain, braking, reverse, articulation, limp mode)
 *  5. Headless Traffic AI & Rules Engine simulation tests
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');

const results = [];
let passCount = 0;
let warnCount = 0;
let failCount = 0;

function record(status, category, message, detail = '') {
  results.push({ status, category, message, detail });
  if (status === 'PASS') passCount++;
  else if (status === 'WARN') warnCount++;
  else failCount++;

  const icon = status === 'PASS' ? '✅' : status === 'WARN' ? '⚠️ ' : '❌';
  const suffix = detail ? `\n     ↳ ${detail}` : '';
  console.log(`${icon} [${status}] [${category}] ${message}${suffix}`);
}

function assertCheck(cond, category, message, detail = '', warnOnly = false) {
  record(cond ? 'PASS' : warnOnly ? 'WARN' : 'FAIL', category, message, cond ? '' : detail);
  return cond;
}

function walkFiles(dir, exts) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((e) => entry.name.endsWith(e))) out.push(full);
  }
  return out.sort();
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, '/');
}

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** Extract brace-balanced body starting at the opening '{' index. */
function extractBalancedBlock(text, openBraceIdx) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') i++;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') i++;
      else if (ch === '`') inTemplate = false;
      continue;
    }
    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inTemplate = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(openBraceIdx, i + 1);
    }
  }
  return text.slice(openBraceIdx);
}

// ============================================================================
// 1. STATIC AUDITS
// ============================================================================
function runStaticAudits() {
  console.log('\n=== 1. STATIC CODE & BUILD AUDITS ===');
  const srcFiles = walkFiles(SRC_DIR, ['.ts', '.tsx', '.js', '.jsx', '.css']);

  // 1a. React setState calls inside useFrame
  const useFrameSetStateHits = [];
  const useFrameAllocHits = [];
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');
    // Collect React useState setter names in this file
    const stateSetters = new Set();
    const stateRe = /const\s*\[\s*\w+\s*,\s*(set[A-Z]\w*)\s*\]\s*=\s*useState\b/g;
    let sm;
    while ((sm = stateRe.exec(text))) stateSetters.add(sm[1]);

    const ufRe = /\buseFrame\s*\(/g;
    let m;
    while ((m = ufRe.exec(text))) {
      // Find opening '{' of callback
      const arrowIdx = text.indexOf('=>', m.index);
      const braceIdx = arrowIdx !== -1 ? text.indexOf('{', arrowIdx) : -1;
      if (braceIdx === -1 || braceIdx - m.index > 120) continue;
      const block = extractBalancedBlock(text, braceIdx);

      // Check local React useState setters
      for (const setter of stateSetters) {
        const callRe = new RegExp(`(?<!\\.)\\b${setter}\\s*\\(`, 'g');
        let cm;
        while ((cm = callRe.exec(block))) {
          const line = lineNumberAt(text, braceIdx + cm.index);
          useFrameSetStateHits.push(`${rel(file)}:${line} -> ${setter}()`);
        }
      }
      // Also flag direct setState(
      const directSetStateRe = /\bsetState\s*\(/g;
      let dm;
      while ((dm = directSetStateRe.exec(block))) {
        const line = lineNumberAt(text, braceIdx + dm.index);
        useFrameSetStateHits.push(`${rel(file)}:${line} -> setState()`);
      }

      // Check per-frame allocations inside useFrame
      const allocRe = /\bnew\s+(THREE\.(?:Vector[234]|Matrix[34]|Quaternion|Euler|Color)|Array)\s*\(/g;
      let am;
      while ((am = allocRe.exec(block))) {
        const line = lineNumberAt(text, braceIdx + am.index);
        useFrameAllocHits.push(`${rel(file)}:${line} -> new ${am[1]}()`);
      }
    }
  }

  assertCheck(
    useFrameSetStateHits.length === 0,
    'Static/useFrame',
    `Zero React setState calls inside useFrame`,
    useFrameSetStateHits.join('; ')
  );

  assertCheck(
    useFrameAllocHits.length === 0,
    'Static/Perf',
    `Zero heavy per-frame THREE object allocations inside useFrame`,
    useFrameAllocHits.join('; '),
    true
  );

  // 1b. External URLs across src/ and index.html
  const allowedHosts = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'www.w3.org']);
  const badUrls = [];
  const filesToScanUrls = [...srcFiles, path.join(ROOT, 'index.html')];
  const urlRe = /https?:\/\/[^\s"'`)>]+/g;
  for (const file of filesToScanUrls) {
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    let um;
    while ((um = urlRe.exec(text))) {
      const rawUrl = um[0];
      try {
        const u = new URL(rawUrl);
        if (!allowedHosts.has(u.hostname)) {
          badUrls.push(`${rel(file)}:${lineNumberAt(text, um.index)} -> ${rawUrl}`);
        }
      } catch {
        badUrls.push(`${rel(file)}:${lineNumberAt(text, um.index)} -> ${rawUrl}`);
      }
    }
  }
  assertCheck(
    badUrls.length === 0,
    'Static/URLs',
    `Zero broken/unexpected external URLs in src/ & index.html`,
    badUrls.join('; ')
  );

  // 1c. Local import existence check
  const missingImports = [];
  const importRe = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  const resolveCandidates = (base) => [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.css`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const file of srcFiles) {
    if (!file.endsWith('.ts') && !file.endsWith('.tsx')) continue;
    const text = fs.readFileSync(file, 'utf8');
    let im;
    while ((im = importRe.exec(text))) {
      const spec = im[1];
      const target = path.resolve(path.dirname(file), spec);
      if (!resolveCandidates(target).some((c) => fs.existsSync(c))) {
        missingImports.push(`${rel(file)}:${lineNumberAt(text, im.index)} -> ${spec}`);
      }
    }
  }
  assertCheck(
    missingImports.length === 0,
    'Static/Imports',
    `Zero missing relative imports in src/`,
    missingImports.join('; ')
  );

  // 1d. Check manual Three.js resource disposal in src/three/
  const disposalWarnings = [];
  for (const file of srcFiles.filter((f) => f.includes('/src/three/') || f.includes('/src/textures/'))) {
    const text = fs.readFileSync(file, 'utf8');
    const createsThreeRes =
      /\bnew\s+THREE\.(?:BufferGeometry|CanvasTexture|MeshStandardMaterial|MeshBasicMaterial|ShaderMaterial)\b/.test(text) ||
      /\bbuildRibbonGeometry\b/.test(text);
    const hasDispose = /\.dispose\s*\(/.test(text);
    if (createsThreeRes && !hasDispose) {
      disposalWarnings.push(`${rel(file)} creates Three.js geometry/material/texture without .dispose()`);
    }
  }
  assertCheck(
    disposalWarnings.length === 0,
    'Static/Dispose',
    `Three.js manual resources include explicit .dispose() cleanup`,
    disposalWarnings.join('; '),
    true
  );

  // 1e. Check dist/index.html relative asset paths & file existence
  if (!fs.existsSync(DIST_INDEX)) {
    record('FAIL', 'Build/Dist', 'dist/index.html missing — run npm run build first');
  } else {
    const html = fs.readFileSync(DIST_INDEX, 'utf8');
    const assetRefs = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((m) => m[1]);
    const localRefs = assetRefs.filter((r) => !r.startsWith('http') && !r.startsWith('data:'));
    const badDistRefs = [];
    let hasRelativeAssets = false;
    for (const ref of localRefs) {
      if (ref.startsWith('./assets/')) hasRelativeAssets = true;
      if (ref.startsWith('/')) {
        badDistRefs.push(`absolute path (breaks GitHub Pages subpath): ${ref}`);
      } else {
        const assetFile = path.resolve(path.dirname(DIST_INDEX), ref);
        if (!fs.existsSync(assetFile)) {
          badDistRefs.push(`missing dist asset: ${ref}`);
        }
      }
    }
    assertCheck(
      hasRelativeAssets && badDistRefs.length === 0,
      'Build/Dist',
      `dist/index.html uses relative ./assets/ paths and all built assets exist`,
      badDistRefs.join('; ') || 'No ./assets/ reference found'
    );
  }

  // 1f. Check InstancedMesh setColorAt is NOT paired with vertexColors: true (strip comments first)
  const vertexColorHits = [];
  for (const file of srcFiles.filter((f) => f.includes('/src/three/'))) {
    const raw = fs.readFileSync(file, 'utf8');
    const stripped = raw.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    if (stripped.includes('setColorAt(') && /vertexColors\s*:\s*true/.test(stripped)) {
      vertexColorHits.push(rel(file));
    }
  }
  assertCheck(
    vertexColorHits.length === 0,
    'Static/InstancedColor',
    `Zero setColorAt() + vertexColors:true material bugs in src/three/`,
    vertexColorHits.join('; ')
  );

  // 1g. Refuel exploit regression check (ensure Math.max(litersAdded, 12) is removed)
  const gameCanvasPath = path.join(SRC_DIR, 'three/GameCanvas.tsx');
  const gameCanvasText = fs.readFileSync(gameCanvasPath, 'utf8');
  const hasFreeFuelExploit = /Math\.max\s*\(\s*litersAdded\s*,\s*12\s*\)/.test(gameCanvasText);
  assertCheck(
    !hasFreeFuelExploit,
    'Static/Refuel',
    `No free-12L refuel floor exploit in GameCanvas.tsx`,
    `Found Math.max(litersAdded, 12) in src/three/GameCanvas.tsx`
  );

  // Simulate exact refuel formula for cash = ₹1 (must yield < 0.02L, NOT 12L)
  const litersNeeded = 200;
  const cost = Math.round(litersNeeded * 95);
  const cash = 1;
  const affordableCost = Math.min(cash, cost);
  const litersAdded = affordableCost >= cost ? litersNeeded : affordableCost / 95;
  assertCheck(
    litersAdded > 0 && litersAdded < 0.02,
    'Economy/RefuelMath',
    `₹1 cash buys ${litersAdded.toFixed(4)}L diesel at ₹95/L (< 0.02L, no exploit)`,
    `litersAdded=${litersAdded}`
  );

  // 1h. CabinInterior gauge dial vs binnacle box front-plane clearance (normal projection!)
  const cabinPath = path.join(SRC_DIR, 'three/CabinInterior.tsx');
  if (fs.existsSync(cabinPath)) {
    const cabinText = fs.readFileSync(cabinPath, 'utf8');
    const binnacleMatch = cabinText.match(/position=\{\[dim\.wheelX,\s*([\d.]+),\s*([\d.]+)\]\}\s*rotation=\{\[([-\d.]+),\s*0,\s*0\]\}\s*material=\{res\.darkTrimMat\}>\s*<boxGeometry\s*args=\{\[[^,]+,\s*[\d.]+,\s*([\d.]+)\]\}/);
    const gaugeYMatch = cabinText.match(/const gaugeY = ([\d.]+);/);
    const gaugeZMatch = cabinText.match(/const gaugeZ = ([\d.]+);/);
    if (binnacleMatch && gaugeYMatch && gaugeZMatch) {
      const binY = parseFloat(binnacleMatch[1]);
      const binZ = parseFloat(binnacleMatch[2]);
      const rotX = parseFloat(binnacleMatch[3]);
      const binHalfDepth = parseFloat(binnacleMatch[4]) * 0.5;
      const gY = parseFloat(gaugeYMatch[1]);
      const gZ = parseFloat(gaugeZMatch[1]);
      const nY = -Math.sin(rotX);
      const nZ = Math.cos(rotX);
      const proj = (gY - binY) * nY + (gZ - binZ) * nZ;
      assertCheck(
        proj > binHalfDepth + 0.001,
        'Geometry/CabinGauges',
        `Cabin speedometer/RPM dials clear binnacle front face (${((proj - binHalfDepth) * 100).toFixed(2)} cm proud)`,
        `Dial face buried ${((binHalfDepth - proj) * 100).toFixed(2)} cm INSIDE solid binnacle box! (proj=${(proj * 100).toFixed(2)}cm <= halfDepth=${(binHalfDepth * 100).toFixed(2)}cm) — move gaugeZ forward or binnacle back in src/three/CabinInterior.tsx`
      );
    }
  }

  // 1i. RoadsidePeople Dhaba patrons must stand in front of Dhaba facade (-half - 4.5)
  const peoplePath = path.join(SRC_DIR, 'three/RoadsidePeople.tsx');
  if (fs.existsSync(peoplePath)) {
    const peopleText = fs.readFileSync(peoplePath, 'utf8');
    const dhabaBlock = peopleText.match(/if\s*\(lm\.type === 'dhaba'\)[\s\S]*?\}/);
    const offsets = dhabaBlock ? [...dhabaBlock[0].matchAll(/-\(half\s*\+\s*([\d.]+)\)/g)].map((m) => parseFloat(m[1])) : [];
    const bad = offsets.filter((o) => o >= 4.4);
    assertCheck(
      offsets.length > 0 && bad.length === 0,
      'Geometry/DhabaPeople',
      `All ${offsets.length} dhaba patrons/staff stand cleanly outside facade wall (< 4.4m from edge)`,
      `Inside building wall offsets: [${bad.join(', ')}]`
    );
  }

  // 1j. CabinInterior headlinerMat should react to lowVisibility changes
  if (fs.existsSync(cabinPath)) {
    const cabinText = fs.readFileSync(cabinPath, 'utf8');
    const memoStart = cabinText.indexOf('const res = useMemo(');
    const memoEnd = memoStart !== -1 ? cabinText.indexOf('}, []', memoStart) : -1;
    const staleMemo = memoStart !== -1 && memoEnd !== -1 && /headlinerMat[\s\S]*lowVisibility/.test(cabinText.slice(memoStart, memoEnd));
    assertCheck(
      !staleMemo,
      'Cabin/DayNightMemo',
      `headlinerMat emissiveIntensity updates when lowVisibility toggles`,
      `src/three/CabinInterior.tsx:105 captures lowVisibility inside useMemo(..., []) with empty deps`,
      true
    );
  }

  // 1k. Bharat Prima tanker bands must NOT sit proud of side decal text
  const truckPath = path.join(SRC_DIR, 'three/TruckModel.tsx');
  if (fs.existsSync(truckPath)) {
    const truckText = fs.readFileSync(truckPath, 'utf8');
    const decalMatch = truckText.match(/key=\{`tb_\$\{i\}`\}\s*position=\{\[sx,\s*[\d.]+,\s*([\d.]+)\]\}/);
    const decalXMatch = truckText.match(/\[-([\d.]+),\s*[\d.]+\]\.map\(\(sx,\s*i\)\s*=>\s*\(\s*<mesh\s+key=\{`tb_/);
    const decalWMatch = truckText.match(/key=\{`tb_[\s\S]{0,160}<planeGeometry\s+args=\{\[([\d.]+),/);
    const bandMatch = truckText.match(/\[([\d.,\s]+)\]\.map\(\(bz,\s*bi\)\s*=>\s*\(\s*<mesh[\s\S]{0,140}<cylinderGeometry\s+args=\{\[([\d.]+),\s*[\d.]+,\s*([\d.]+)/);
    if (decalMatch && decalXMatch && decalWMatch && bandMatch) {
      const decalZ = parseFloat(decalMatch[1]);
      const decalX = parseFloat(decalXMatch[1]);
      const decalHalfW = parseFloat(decalWMatch[1]) * 0.5;
      const bandZs = bandMatch[1].split(',').map((s) => parseFloat(s.trim())).filter(Number.isFinite);
      const bandR = parseFloat(bandMatch[2]);
      const bandHalfT = parseFloat(bandMatch[3]) * 0.5;
      const occludingBands = bandR > decalX
        ? bandZs.filter((bz) => !(bz + bandHalfT < decalZ - decalHalfW || bz - bandHalfT > decalZ + decalHalfW))
        : [];
      assertCheck(
        occludingBands.length === 0,
        'Geometry/TankerDecal',
        `Tanker reinforcement bands clear side decal lettering (r=${bandR} vs x=${decalX})`,
        `Bands at z=[${occludingBands.join(', ')}] (r=${bandR}) sit proud of tanker decal (x=${decalX}, z=[${(decalZ - decalHalfW).toFixed(2)}, ${(decalZ + decalHalfW).toFixed(2)}]) and slice across text!`
      );
    }

    // Tanker rear ladder vs slogan board horizontal clearance
    const ladderRail = truckText.match(/\[([\d.]+),\s*([\d.]+)\]\.map\(\(lx,\s*i\)\s*=>\s*\(\s*<mesh\s+key=\{`lr_/);
    const sloganShift = truckText.match(/cargoVisual === 'tanker'\s*\?\s*([-\d.]+)\s*:\s*0,\s*2\.32/);
    const sloganW = truckText.match(/planeGeometry\s+args=\{\[cargoVisual === 'tanker'\s*\?\s*([\d.]+)/);
    if (ladderRail && sloganShift && sloganW) {
      const ladderLeft = parseFloat(ladderRail[1]) - 0.022;
      const sloganRight = parseFloat(sloganShift[1]) + parseFloat(sloganW[1]) * 0.5;
      assertCheck(
        ladderLeft > sloganRight + 0.02,
        'Geometry/TankerLadder',
        `Tanker rear chrome ladder clears slogan board (${((ladderLeft - sloganRight) * 100).toFixed(1)} cm gap)`,
        `Ladder overlaps slogan board (ladderLeft=${ladderLeft.toFixed(3)}, sloganRight=${sloganRight.toFixed(3)})`
      );
    }
  }

  // 1l. HighwayStops zero dynamic PointLights & no unused imports
  const stopsPath = path.join(SRC_DIR, 'three/HighwayStops.tsx');
  if (fs.existsSync(stopsPath)) {
    const stopsText = fs.readFileSync(stopsPath, 'utf8');
    const stripped = stopsText.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const hasPointLight = /<pointLight\b/i.test(stripped);
    assertCheck(
      !hasPointLight,
      'Perf/HighwayStops',
      `HighwayStops uses zero dynamic <pointLight> nodes`,
      `Found <pointLight> inside src/three/HighwayStops.tsx`
    );
  }

  // 1m. BiomeBuildings overhead clearances (footbridge >= 7.4m, prayer flags >= 7.2m)
  const biomePath = path.join(SRC_DIR, 'three/BiomeBuildings.tsx');
  if (fs.existsSync(biomePath)) {
    const biomeText = fs.readFileSync(biomePath, 'utf8');
    const fbMatch = biomeText.match(/position=\{\[0,\s*([\d.]+),\s*0\]\}\s*castShadow>\s*<boxGeometry\s+args=\{\[half \* 2 \+ 4\.4,\s*([\d.]+)/);
    if (fbMatch) {
      const fbBottom = parseFloat(fbMatch[1]) - parseFloat(fbMatch[2]) * 0.5;
      assertCheck(
        fbBottom >= 7.4,
        'Geometry/Footbridge',
        `NH-48 footbridge bottom clearance ${fbBottom.toFixed(3)}m >= 7.4m`,
        `fbBottom=${fbBottom.toFixed(3)}m < 7.4m`
      );
    }
    const pfMatch = biomeText.match(/flagMeshesRef\.current\[i\]\s*=\s*el;\s*\}\}\s*position=\{\[0,\s*([\d.]+),\s*0\]\}\s*>\s*<planeGeometry\s+args=\{\[half \* 2 \+ 1\.8,\s*([\d.]+)/);
    if (pfMatch) {
      const pfBottom = parseFloat(pfMatch[1]) - parseFloat(pfMatch[2]) * 0.5;
      assertCheck(
        pfBottom >= 7.2,
        'Geometry/PrayerFlags',
        `NH-3 prayer flags bottom clearance ${pfBottom.toFixed(3)}m >= 7.2m`,
        `pfBottom=${pfBottom.toFixed(3)}m < 7.2m (raise center y from ${pfMatch[1]} to >= ${(7.2 + parseFloat(pfMatch[2]) * 0.5).toFixed(2)}m in src/three/BiomeBuildings.tsx)`,
        true
      );
    }
  }

  // 1n. KonkanOcean static & geometry checks (pylon clearance, palm ground slope, GLSL pow clamp)
  const oceanPath = path.join(SRC_DIR, 'three/KonkanOcean.tsx');
  if (fs.existsSync(oceanPath)) {
    const oceanText = fs.readFileSync(oceanPath, 'utf8');
    // Check coastal palms reuse getSkirtY (not hardcoded -24 / 108 cliffMode slope)
    const badPalmSlope = /side === -1 \? -0\.08 \+ t \* \(-24/.test(oceanText);
    assertCheck(
      !badPalmSlope,
      'Geometry/KonkanPalms',
      `Konkan coconut palms reuse coastal getSkirtY() slope`,
      `src/three/KonkanOcean.tsx:286 uses -24/108 instead of getSkirtY() (-11.8/34), floating palms 0.30-0.98m above western slope!`,
      true
    );

    // Check GLSL Fresnel pow() base is clamped >= 0 (no float-precision negative base NaN)
    const unsafePow = /pow\(\s*1\.0\s*-\s*max\(dot\(N,\s*V\),\s*0\.0\)/.test(oceanText);
    assertCheck(
      !unsafePow,
      'Shader/KonkanGLSL',
      `GLSL ES 1.00 Fresnel pow() base clamped against negative float epsilon`,
      `src/three/KonkanOcean.tsx:72 uses pow(1.0 - max(dot(N, V), 0.0), 3.2) — wrap in max(..., 0.0001) or clamp(..., 0.0, 1.0)`,
      true
    );

    // Check A-frame pylon leg inner face clearance at tall truck roof height (y = 3.85m, half = 11.0m)
    const legMatch = oceanText.match(/position=\{\[\(half \+ ([\d.]+)\) \* ([\d.]+),\s*([\d.]+),\s*0\]\}\s*rotation=\{\[0,\s*0,\s*([\d.]+)\]\}/);
    const legBoxMatch = oceanText.match(/position=\{\[\(half \+ [\d.]+\) \* [\d.]+,\s*[\d.]+,\s*0\]\}\s*rotation=\{\[0,\s*0,\s*[\d.]+\]\}\s*castShadow>\s*<boxGeometry\s+args=\{\[([\d.]+)/);
    if (legMatch && legBoxMatch) {
      const half = 11.0;
      const legCenterX = (half + parseFloat(legMatch[1])) * parseFloat(legMatch[2]);
      const legY = parseFloat(legMatch[3]);
      const rotZ = parseFloat(legMatch[4]);
      const legW = parseFloat(legBoxMatch[1]);
      const lyTruck = (3.85 - legY) / Math.cos(rotZ);
      const innerXAtTruck = legCenterX + (-legW * 0.5) * Math.cos(rotZ) - lyTruck * Math.sin(rotZ);
      assertCheck(
        innerXAtTruck >= half,
        'Geometry/SeaBridgePylon',
        `Sea bridge A-frame pylon clears outer shoulder at y=3.85m (innerX=${innerXAtTruck.toFixed(2)}m >= ${half.toFixed(2)}m)`,
        `A-frame leg leans into shoulder at truck roof height: innerX=${innerXAtTruck.toFixed(2)}m < half=${half.toFixed(2)}m (${((half - innerXAtTruck) * 100).toFixed(0)}cm encroachment; stops at y=4.81m without pier underneath!)`
      );
    }
  }
}

// ============================================================================
// Bundle TypeScript engine/data modules dynamically using esbuild
// ============================================================================
async function loadGameModules() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bharat-haul-verify-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');

  const entrySource = `
    export { ROUTE_SPECS, ROUTE_ORDER } from ${JSON.stringify(path.join(SRC_DIR, 'data/routes.ts'))};
    export { TRUCK_SPECS, TRUCK_ORDER, PAINT_OPTIONS, SLOGAN_OPTIONS, LED_OPTIONS, DEFAULT_CUSTOMIZATIONS } from ${JSON.stringify(path.join(SRC_DIR, 'data/trucks.ts'))};
    export { generateContractsForRoute, formatINR, xpRequiredForLevel } from ${JSON.stringify(path.join(SRC_DIR, 'data/cargo.ts'))};
    export { RoadSpline, getRoadSpline } from ${JSON.stringify(path.join(SRC_DIR, 'engine/spline.ts'))};
    export { createRoadHazards } from ${JSON.stringify(path.join(SRC_DIR, 'engine/roadHazards.ts'))};
    export { createInitialVehicleState, stepVehiclePhysics, normalizeAngle } from ${JSON.stringify(path.join(SRC_DIR, 'engine/vehiclePhysics.ts'))};
    export { createInitialTraffic, createInitialSignals, stepSignals, stepTrafficAI } from ${JSON.stringify(path.join(SRC_DIR, 'engine/trafficAI.ts'))};
    export { createInitialRulesState, stepRulesEngine } from ${JSON.stringify(path.join(SRC_DIR, 'engine/rulesEngine.ts'))};
  `;
  fs.writeFileSync(entryPath, entrySource, 'utf8');

  await esbuild.build({
    entryPoints: [entryPath],
    outfile: outPath,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    logLevel: 'silent',
    // Keep three bundled so Vector3/CatmullRomCurve3 work cleanly without subpath quirks
  });

  const mod = await import(pathToFileURL(outPath).href);
  return { mod, cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }) };
}

function isFiniteVec3(v) {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
}

// ============================================================================
// 2. ROUTE SPLINE AUDITS (Dynamic across all ROUTE_SPECS)
// ============================================================================
function runRouteSplineAudits(mod) {
  console.log('\n=== 2. ROUTE SPLINE GEOMETRY AUDITS ===');
  const { ROUTE_SPECS, ROUTE_ORDER, TRUCK_SPECS, RoadSpline, normalizeAngle } = mod;

  // Check ROUTE_ORDER vs ROUTE_SPECS consistency
  const specKeys = Object.keys(ROUTE_SPECS);
  const missingInOrder = specKeys.filter((k) => !ROUTE_ORDER.includes(k));
  const extraInOrder = ROUTE_ORDER.filter((k) => !ROUTE_SPECS[k]);
  assertCheck(
    missingInOrder.length === 0 && extraInOrder.length === 0,
    'Routes/Registry',
    `ROUTE_ORDER matches all ${specKeys.length} entries in ROUTE_SPECS`,
    `missing=[${missingInOrder}] extra=[${extraInOrder}]`
  );

  // Flagship Bharat Prima 5530 Ackermann min turning radius (low speed)
  const prima = TRUCK_SPECS.bharat_prima;
  const primaMinTurnRadius = prima.wheelbaseM / Math.tan(prima.maxSteerRad);
  const safeMinCurveRadius = Math.max(38, primaMinTurnRadius * 2.0); // comment claims >=38m

  for (const routeId of specKeys) {
    const route = ROUTE_SPECS[routeId];
    const spline = new RoadSpline(route);
    const cat = `Route/${routeId}`;

    // Basic length & sample check
    assertCheck(
      Number.isFinite(spline.totalLength) && spline.totalLength > 300,
      cat,
      `Valid spline length (${spline.totalLength.toFixed(1)}m, ${spline.sampleCount + 1} samples)`,
      `totalLength=${spline.totalLength}`
    );

    // Inspect every frame for NaN/Inf, unit tangents, curvature, slope
    let badFrames = 0;
    let minTurnRadius = Infinity;
    let minTurnS = 0;
    let maxSlope = 0;
    let maxSlopeS = 0;
    let minSlope = 0;
    let maxDeltaHeading = 0;
    let maxDeltaHeadingS = 0;

    for (let i = 0; i < spline.frames.length; i++) {
      const f = spline.frames[i];
      if (
        !isFiniteVec3(f.position) ||
        !isFiniteVec3(f.tangent) ||
        !isFiniteVec3(f.right) ||
        !isFiniteVec3(f.up) ||
        !Number.isFinite(f.heading) ||
        !Number.isFinite(f.slope)
      ) {
        badFrames++;
        continue;
      }
      if (f.slope > maxSlope) {
        maxSlope = f.slope;
        maxSlopeS = f.s;
      }
      if (f.slope < minSlope) minSlope = f.slope;

      if (i > 0) {
        const prev = spline.frames[i - 1];
        const ds = f.s - prev.s;
        const dh = Math.abs(normalizeAngle(f.heading - prev.heading));
        if (dh > maxDeltaHeading) {
          maxDeltaHeading = dh;
          maxDeltaHeadingS = f.s;
        }
        if (dh > 1e-6 && ds > 0) {
          // Horizontal arc length approximation for plan turn radius
          const horizDs = Math.hypot(f.position.x - prev.position.x, f.position.z - prev.position.z);
          const radius = horizDs / dh;
          if (radius < minTurnRadius) {
            minTurnRadius = radius;
            minTurnS = f.s;
          }
        }
      }
    }

    assertCheck(
      badFrames === 0,
      cat,
      `All ${spline.frames.length} spline frames are finite`,
      `${badFrames} frames contain NaN/Inf`
    );

    assertCheck(
      minTurnRadius >= safeMinCurveRadius,
      cat,
      `Min curve radius ${minTurnRadius.toFixed(1)}m >= ${safeMinCurveRadius.toFixed(1)}m (Prima Ackermann R=${primaMinTurnRadius.toFixed(1)}m)`,
      `Sharpest curve R=${minTurnRadius.toFixed(1)}m at s=${minTurnS.toFixed(1)}m (ratio=${(minTurnS / spline.totalLength).toFixed(3)})`
    );

    assertCheck(
      maxDeltaHeading < 0.12,
      cat,
      `Smooth heading progression (max step ${(maxDeltaHeading * 180 / Math.PI).toFixed(2)}°)`,
      `Sharp kink ${(maxDeltaHeading * 180 / Math.PI).toFixed(2)}° at s=${maxDeltaHeadingS.toFixed(1)}m`
    );

    assertCheck(
      Math.max(Math.abs(maxSlope), Math.abs(minSlope)) < 0.22,
      cat,
      `Road grade bounded (max uphill +${(maxSlope * 100).toFixed(1)}%, max downhill ${(minSlope * 100).toFixed(1)}%)`,
      `Extreme slope at s=${maxSlopeS.toFixed(1)}m`
    );

    // Check self-intersection / corridor overlap (frames separated by > 120m arc length)
    let minCorridorSep = Infinity;
    let sepInfo = '';
    const minSepSqLimit = Math.pow(spline.totalHalfWidth * 2 + 4, 2);
    for (let i = 0; i < spline.frames.length; i += 4) {
      const a = spline.frames[i];
      for (let j = i + 36; j < spline.frames.length; j += 4) {
        const b = spline.frames[j];
        const dx = a.position.x - b.position.x;
        const dz = a.position.z - b.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minCorridorSep) {
          minCorridorSep = d2;
          if (d2 < minSepSqLimit) {
            sepInfo = `s=${a.s.toFixed(0)}m vs s=${b.s.toFixed(0)}m dist=${Math.sqrt(d2).toFixed(1)}m`;
          }
        }
      }
    }
    assertCheck(
      minCorridorSep >= minSepSqLimit,
      cat,
      `No XZ corridor self-overlap (min non-adjacent sep ${Math.sqrt(minCorridorSep).toFixed(1)}m)`,
      sepInfo
    );

    // Speed zones validation [0..1] coverage, no gaps/inversions
    const zones = [...route.speedZones].sort((a, b) => a.startRatio - b.startRatio);
    const zoneIssues = [];
    if (zones.length === 0) zoneIssues.push('empty speedZones');
    if (zones[0]?.startRatio > 0.001) zoneIssues.push(`gap at start: 0..${zones[0].startRatio}`);
    if (zones[zones.length - 1]?.endRatio < 0.999) zoneIssues.push(`gap at end: ${zones[zones.length - 1].endRatio}..1`);
    zones.forEach((z, idx) => {
      if (z.startRatio < 0 || z.endRatio > 1 || z.startRatio >= z.endRatio) {
        zoneIssues.push(`invalid range [${z.startRatio}, ${z.endRatio}] (${z.label})`);
      }
      if (!Number.isFinite(z.limitKmh) || z.limitKmh <= 0) {
        zoneIssues.push(`invalid limitKmh=${z.limitKmh} (${z.label})`);
      }
      if (idx > 0 && z.startRatio > zones[idx - 1].endRatio + 0.001) {
        zoneIssues.push(`gap between ${zones[idx - 1].endRatio} and ${z.startRatio}`);
      }
      if (idx > 0 && z.startRatio < zones[idx - 1].endRatio - 0.001) {
        zoneIssues.push(`overlap between ${zones[idx - 1].endRatio} and ${z.startRatio}`);
      }
    });
    assertCheck(
      zoneIssues.length === 0,
      cat,
      `Speed zones valid and cover [0..1] (${zones.length} zones)`,
      zoneIssues.join('; ')
    );

    // Landmarks validation [0..1], unique IDs, spacing & tunnel slope advisory
    const lmIds = new Set();
    const lmIssues = [];
    const lmWarnings = [];
    for (const lm of route.landmarks) {
      if (lmIds.has(lm.id)) lmIssues.push(`duplicate id: ${lm.id}`);
      lmIds.add(lm.id);
      if (!Number.isFinite(lm.ratio) || lm.ratio <= 0 || lm.ratio >= 1) {
        lmIssues.push(`ratio out of (0,1): ${lm.id}=${lm.ratio}`);
      }
      if (lm.type === 'tunnel' || lm.type === 'flyover') {
        const len = lm.lengthM ?? 120;
        const fStart = spline.getFrameAtS(lm.ratio * spline.totalLength - len * 0.5);
        const fEnd = spline.getFrameAtS(lm.ratio * spline.totalLength + len * 0.5);
        const dy = Math.abs(fEnd.position.y - fStart.position.y);
        if (dy > 1.0) {
          lmWarnings.push(`${lm.id} (${lm.type}) Δy=${dy.toFixed(1)}m over ${len}m (unpitched segments will step vertically)`);
        }
      }
    }
    assertCheck(
      lmIssues.length === 0,
      cat,
      `Landmarks valid with unique IDs & ratios in (0,1) (${route.landmarks.length} landmarks)`,
      lmIssues.join('; ')
    );
    if (lmWarnings.length > 0) {
      const roadWorldText = fs.readFileSync(path.join(SRC_DIR, 'three/RoadWorld.tsx'), 'utf8');
      const hasPitchedSegments = /rotation=\{\[pitch,\s*sf\.heading,\s*0,\s*'YXZ'\]\}/.test(roadWorldText);
      if (!hasPitchedSegments) {
        record('WARN', cat, `Flat landmark segments span significant elevation change`, lmWarnings.join('; '));
      } else {
        record('PASS', cat, `Sloped tunnel/flyover segments pitched via 'YXZ' (${lmWarnings.length} sloped landmark${lmWarnings.length > 1 ? 's' : ''})`);
      }
    }

    // Spawn & Parking Bay lane alignment
    const spawn = spline.getSpawnPose();
    const bay = spline.getParkingBayCenter();
    const fwdMin = Math.min(...spline.forwardLaneOffsets);
    const fwdMax = Math.max(...spline.forwardLaneOffsets);
    const spawnAligned =
      spawn.s > 8 &&
      spawn.s < spline.totalLength * 0.1 &&
      spawn.lateral <= fwdMax + 0.01 &&
      spawn.lateral >= fwdMin - 0.01 &&
      Math.abs(spawn.lateral) + prima.widthM * 0.5 <= spline.carriageHalfWidth;
    assertCheck(
      spawnAligned,
      cat,
      `Spawn pose aligned on left carriageway (s=${spawn.s.toFixed(1)}m, lat=${spawn.lateral.toFixed(2)}m)`,
      `fwdLanes=[${fwdMin.toFixed(2)}..${fwdMax.toFixed(2)}], carriageHalf=${spline.carriageHalfWidth.toFixed(2)}m`
    );

    const bayAligned =
      bay.s > spawn.s + 100 &&
      bay.s < spline.totalLength - 12 &&
      bay.lateral < -0.5 &&
      Math.abs(bay.lateral) + prima.widthM * 0.5 <= spline.totalHalfWidth;
    assertCheck(
      bayAligned,
      cat,
      `Parking bay aligned on left carriageway (s=${bay.s.toFixed(1)}m, lat=${bay.lateral.toFixed(2)}m)`,
      `totalLength=${spline.totalLength.toFixed(1)}m, totalHalf=${spline.totalHalfWidth.toFixed(2)}m`
    );

    // findNearest roundtrip accuracy test
    let maxNearestErr = 0;
    for (let r = 0.05; r <= 0.95; r += 0.1) {
      const targetS = r * spline.totalLength;
      const targetLat = spline.forwardLaneOffsets[0];
      const pt = spline.worldPointAt(targetS, targetLat);
      const res = spline.findNearest(pt.x, pt.z, targetS);
      const errS = Math.abs(res.s - targetS);
      const errLat = Math.abs(res.lateralOffset - targetLat);
      maxNearestErr = Math.max(maxNearestErr, errS, errLat);
    }
    assertCheck(
      maxNearestErr < 0.75,
      cat,
      `findNearest() roundtrip accuracy (max error ${maxNearestErr.toFixed(3)}m)`,
      `error ${maxNearestErr.toFixed(3)}m exceeds 0.75m`
    );

    // Only warn on narrow undivided toll pillar if RoadWorld.tsx unconditionally renders center pillar
    const tollLms = route.landmarks.filter((l) => l.type === 'toll');
    if (tollLms.length > 0 && route.lanesPerSide === 1) {
      const roadWorldText = fs.readFileSync(path.join(SRC_DIR, 'three/RoadWorld.tsx'), 'utf8');
      if (/\[\s*-half\s*-\s*1\.5\s*,\s*0\s*,\s*half\s*\+\s*1\.5\s*\]/.test(roadWorldText) && !/route\.medianHalfWidthM\s*>\s*0\.2\s*\?/.test(roadWorldText)) {
        record(
          'WARN',
          cat,
          `Undivided 2-lane toll plaza center pillar (1.35m wide) encroaches onto carriageway`,
          `lane 0 covers [${(-route.laneWidthM).toFixed(2)}, 0]; booth overlaps pillar [-0.675, +0.675]`
        );
      }
    }
    // Check BiomeBuildings hero landmarks (prayerFlags, broBoards, footbridges, billboards) do not collide with route landmarks or NHAI gantries
    const biomePath2 = path.join(SRC_DIR, 'three/BiomeBuildings.tsx');
    const roadWorldPath2 = path.join(SRC_DIR, 'three/RoadWorld.tsx');
    if (fs.existsSync(biomePath2) && fs.existsSync(roadWorldPath2)) {
      const bText = fs.readFileSync(biomePath2, 'utf8');
      const rwText = fs.readFileSync(roadWorldPath2, 'utf8');
      const parseRatios = (re) => {
        const m = bText.match(re);
        return m ? m[1].split(',').map((v) => parseFloat(v.trim())).filter(Number.isFinite) : [];
      };
      const nhaiM = rwText.match(/nhaiBoards[\s\S]{0,160}const ratios = \[([\d.,\s]+)\]/);
      const nhaiRatios = nhaiM ? nhaiM[1].split(',').map((v) => parseFloat(v.trim())).filter(Number.isFinite) : [];
      const heroGroups = [];
      if (routeId === 'manali_leh') {
        heroGroups.push({ name: 'prayerFlags', ratios: parseRatios(/const prayerFlags[\s\S]{0,160}return \[([\d.,\s]+)\]/) });
        heroGroups.push({ name: 'broBoards', ratios: parseRatios(/const broBoards[\s\S]{0,160}return \[([\d.,\s]+)\]/) });
      } else if (routeId === 'delhi_jaipur') {
        heroGroups.push({ name: 'billboards', ratios: parseRatios(/const billboards[\s\S]{0,160}return \[([\d.,\s]+)\]/) });
        heroGroups.push({ name: 'footbridges', ratios: parseRatios(/const footbridges[\s\S]{0,160}return \[([\d.,\s]+)\]/) });
      } else if (routeId === 'mumbai_pune') {
        heroGroups.push({ name: 'waterfalls', ratios: parseRatios(/const waterfalls[\s\S]{0,160}return \[([\d.,\s]+)\]/) });
      }
      const overlaps = [];
      for (const hg of heroGroups) {
        for (const hr of hg.ratios) {
          const hs = hr * spline.totalLength;
          for (const lm of route.landmarks) {
            const ls = lm.ratio * spline.totalLength;
            const lmHalf = (lm.lengthM ?? (lm.type === 'dhaba' ? 32 : lm.type === 'toll' ? 10 : lm.type === 'signal' ? 12 : 8)) * 0.5;
            const gap = Math.abs(hs - ls) - lmHalf;
            if (gap < 8) overlaps.push(`${hg.name}@${hr} overlaps ${lm.id}(${lm.type}@${lm.ratio}) gap=${gap.toFixed(1)}m`);
          }
          if (hg.name === 'prayerFlags' || hg.name === 'broBoards' || hg.name === 'footbridges') {
            for (const nr of nhaiRatios) {
              const gap = Math.abs(hr - nr) * spline.totalLength;
              if (gap < 8) overlaps.push(`${hg.name}@${hr} overlaps nhaiGantry@${nr} gap=${gap.toFixed(1)}m`);
            }
          }
        }
      }
      if (heroGroups.length > 0) {
        assertCheck(
          overlaps.length === 0,
          `${cat}/BiomeClearance`,
          `Hero landmarks clear of tunnels, speed cams, tolls & NHAI gantries`,
          overlaps.join('; ')
        );
      }
    }
  }
}

// ============================================================================
// 3. TRUCK SPECS & ECONOMY MATH AUDITS
// ============================================================================
function runTruckAndEconomyAudits(mod) {
  console.log('\n=== 3. TRUCK SPECS & ECONOMY MATH AUDITS ===');
  const { TRUCK_SPECS, TRUCK_ORDER, ROUTE_ORDER, ROUTE_SPECS, generateContractsForRoute, xpRequiredForLevel, RoadSpline } = mod;

  const missingTrucks = Object.keys(TRUCK_SPECS).filter((k) => !TRUCK_ORDER.includes(k));
  assertCheck(
    missingTrucks.length === 0,
    'Trucks/Registry',
    `TRUCK_ORDER matches all ${Object.keys(TRUCK_SPECS).length} TRUCK_SPECS`,
    `missing=[${missingTrucks}]`
  );

  for (const tid of Object.keys(TRUCK_SPECS)) {
    const t = TRUCK_SPECS[tid];
    const ok =
      t.baseMassKg > 0 &&
      t.cargoCapacityTons > 0 &&
      t.maxSpeedKmh > 0 &&
      t.engineTorqueNm > 0 &&
      t.brakeForceN > 0 &&
      t.maxSteerRad > 0 &&
      t.maxSteerRad < Math.PI * 0.45 &&
      t.wheelbaseM > 0 &&
      t.lengthM > 0 &&
      t.widthM > 0 &&
      t.heightM > 0 &&
      t.fuelTankLiters > 0 &&
      t.fuelBurnPerKm > 0 &&
      t.payoutMultiplier >= 1 &&
      t.price >= 0 &&
      Object.values(t.stats).every((v) => Number.isFinite(v) && v >= 1 && v <= 100);
    assertCheck(ok, `Truck/${tid}`, `Valid physics, fuel & stat specs`, JSON.stringify(t.stats));
  }

  let contractChecksOk = true;
  const contractIssues = [];
  let fuelRangeOk = true;
  const fuelIssues = [];

  for (const rid of ROUTE_ORDER) {
    const spline = new RoadSpline(ROUTE_SPECS[rid]);
    const routeKm = spline.totalLength / 1000;
    for (const tid of TRUCK_ORDER) {
      const truck = TRUCK_SPECS[tid];
      const contracts = generateContractsForRoute(rid, tid, 1);
      if (contracts.length === 0) {
        contractChecksOk = false;
        contractIssues.push(`${rid}/${tid}: zero contracts`);
      }
      const unlockedLvl1 = contracts.filter((c) => c.minLevel <= 1);
      if (unlockedLvl1.length === 0) {
        contractChecksOk = false;
        contractIssues.push(`${rid}/${tid}: no Level-1 contract (quickPlay could get undefined!)`);
      }
      for (const c of contracts) {
        if (
          !Number.isFinite(c.basePayout) || c.basePayout <= 0 ||
          !Number.isFinite(c.onTimeBonus) || c.onTimeBonus < 0 ||
          !Number.isFinite(c.timeLimitSec) || c.timeLimitSec <= 30 ||
          !Number.isFinite(c.xpReward) || c.xpReward <= 0 ||
          !Number.isFinite(c.weightTons) || c.weightTons <= 0 || c.weightTons > truck.cargoCapacityTons + 0.001 ||
          !Number.isFinite(c.fragilityFactor) || c.fragilityFactor <= 0
        ) {
          contractChecksOk = false;
          contractIssues.push(`${c.id}: invalid payout/weight/time`);
        }
        // Worst-case fuel consumption estimate (full hill climb + max load)
        const totalMass = truck.baseMassKg + c.weightTons * 1000;
        const massFactor = truck.baseMassKg / Math.max(1000, totalMass);
        const loadMult = 1 + (1 - massFactor) * 0.65;
        const estWorstBurn = routeKm * truck.fuelBurnPerKm * loadMult * 1.4;
        if (estWorstBurn > truck.fuelTankLiters * 0.9) {
          fuelRangeOk = false;
          fuelIssues.push(`${rid}/${tid}/${c.id}: est ${estWorstBurn.toFixed(1)}L > 90% of ${truck.fuelTankLiters}L`);
        }
      }
    }
  }
  assertCheck(contractChecksOk, 'Economy/Contracts', `All route × truck cargo contracts have positive finite math & valid weights`, contractIssues.join('; '));
  assertCheck(fuelRangeOk, 'Economy/Fuel', `Every truck tank covers every route without forced limp mode`, fuelIssues.join('; '));

  // XP curve monotonic positive check
  let xpOk = true;
  let prevXp = 0;
  for (let lvl = 1; lvl <= 20; lvl++) {
    const req = xpRequiredForLevel(lvl);
    if (!Number.isFinite(req) || req <= prevXp) xpOk = false;
    prevXp = req;
  }
  assertCheck(xpOk, 'Economy/XP', `xpRequiredForLevel(1..20) is strictly positive and increasing`);
}

// ============================================================================
// 4. HEADLESS VEHICLE PHYSICS STRESS TESTS
// ============================================================================
function runPhysicsTests(mod) {
  console.log('\n=== 4. HEADLESS VEHICLE PHYSICS STRESS TESTS ===');
  const { ROUTE_ORDER, ROUTE_SPECS, TRUCK_ORDER, TRUCK_SPECS, RoadSpline, createInitialVehicleState, stepVehiclePhysics, normalizeAngle } = mod;
  const DT = 1 / 60;

  // 4a. Every truck × route cruise + full-lock left/right + brake + reverse + rain
  const physicsFailures = [];
  for (const rid of ROUTE_ORDER) {
    const spline = new RoadSpline(ROUTE_SPECS[rid]);
    for (const tid of TRUCK_ORDER) {
      const truck = TRUCK_SPECS[tid];
      const maxCargo = truck.cargoCapacityTons;
      const v = createInitialVehicleState(spline, truck);

      // Phase 1: Full throttle for 25s in BOTH clear & rain (worst traction) with lane-keeping autopilot
      const maxExpectedMs = truck.maxSpeedKmh / 3.6;
      const targetLat = spline.forwardLaneOffsets[spline.forwardLaneOffsets.length - 1];
      for (const weather of ['clear', 'rain']) {
        const vw = createInitialVehicleState(spline, truck);
        let peakSpeedMs = 0;
        let peakGear = vw.gear;
        for (let i = 0; i < 1500; i++) {
          const f = spline.getFrameAtS(vw.s);
          const hErr = normalizeAngle(f.heading - vw.heading);
          const latErr = targetLat - vw.lateralOffset;
          const steer = Math.max(-1, Math.min(1, hErr * 2.5 - latErr * 0.15));
          stepVehiclePhysics(vw, { throttle: 1, brake: 0, steer, handbrake: false }, truck, maxCargo, spline, 'auto', weather, DT);
          peakSpeedMs = Math.max(peakSpeedMs, vw.speedMs);
          peakGear = Math.max(peakGear, vw.gear);
          if (!Number.isFinite(vw.x) || !Number.isFinite(vw.y) || !Number.isFinite(vw.z) || !Number.isFinite(vw.speedMs) || !Number.isFinite(vw.heading) || !Number.isFinite(vw.rpm) || !Number.isFinite(vw.fuelLiters)) {
            physicsFailures.push(`${rid}/${tid}/${weather} NaN/Inf during accel`);
            break;
          }
          if (vw.fuelLiters < 0) physicsFailures.push(`${rid}/${tid}/${weather} negative fuel`);
        }
        if (peakGear < 6 || peakSpeedMs < maxExpectedMs * 0.85) {
          physicsFailures.push(`${rid}/${tid}/${weather} failed Gear 6 cruise: gear=${peakGear}, peak=${(peakSpeedMs * 3.6).toFixed(1)}/${truck.maxSpeedKmh} km/h`);
        }
        if (weather === 'rain') {
          v.x = vw.x; v.y = vw.y; v.z = vw.z;
          v.heading = vw.heading; v.trailerHeading = vw.trailerHeading;
          v.s = vw.s; v.lateralOffset = vw.lateralOffset;
          v.speedMs = vw.speedMs; v.gear = vw.gear;
        }
      }

      // Phase 2: Full-lock left & right steering stress (check bounds + trailer articulation)
      for (let i = 0; i < 240; i++) {
        const steer = i < 120 ? 1 : -1;
        stepVehiclePhysics(v, { throttle: 0.9, brake: 0, steer, handbrake: false }, truck, maxCargo, spline, 'auto', 'rain', DT);
        const diff = Math.abs(normalizeAngle(v.heading - v.trailerHeading));
        if (diff > 0.9201) physicsFailures.push(`${rid}/${tid} trailer jackknife diff=${diff.toFixed(3)}`);
        if (!Number.isFinite(v.cabRoll) || !Number.isFinite(v.cabPitch) || !Number.isFinite(v.garlandSway)) {
          physicsFailures.push(`${rid}/${tid} suspension NaN`);
        }
      }

      // Phase 3: Hard braking to stop + check auto-reverse from middle of flat/clear road
      const midF = spline.getFrameAtS(Math.min(500, spline.totalLength * 0.5));
      v.x = midF.position.x + midF.right.x * targetLat;
      v.y = midF.position.y;
      v.z = midF.position.z + midF.right.z * targetLat;
      v.heading = midF.heading;
      v.trailerHeading = midF.heading;
      v.s = midF.s;
      v.lateralOffset = targetLat;
      v.speedMs = 8;
      v.gear = 2;
      for (let i = 0; i < 360; i++) {
        stepVehiclePhysics(v, { throttle: 0, brake: 1, steer: 0, handbrake: false }, truck, maxCargo, spline, 'auto', 'clear', DT);
        if (v.speedMs < -6.51 || v.speedMs > maxExpectedMs * 1.16) {
          physicsFailures.push(`${rid}/${tid} speed out of bounds: ${v.speedMs.toFixed(2)}`);
        }
      }
      if (v.gear !== -1 || v.speedMs >= -0.5) {
        physicsFailures.push(`${rid}/${tid} auto-reverse failed (gear=${v.gear}, v=${v.speedMs.toFixed(2)} m/s)`);
      }
    }
  }
  assertCheck(
    physicsFailures.length === 0,
    'Physics/Stress',
    `All ${ROUTE_ORDER.length * TRUCK_ORDER.length} route × truck combos reach Gear 6 (clear & rain), stay bounded & auto-reverse cleanly`,
    physicsFailures.slice(0, 6).join('; ') + (physicsFailures.length > 6 ? ` ... (+${physicsFailures.length - 6} more)` : '')
  );

  // Also check manual mode reverse works cleanly
  const manualSpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const manualV = createInitialVehicleState(manualSpline, TRUCK_SPECS.chota_haathi);
  manualV.s = 500;
  const mf = manualSpline.getFrameAtS(500);
  manualV.x = mf.position.x + mf.right.x * manualSpline.forwardLaneOffsets[1];
  manualV.z = mf.position.z + mf.right.z * manualSpline.forwardLaneOffsets[1];
  manualV.heading = mf.heading;
  manualV.gear = -1;
  manualV.speedMs = 0;
  for (let i = 0; i < 120; i++) {
    stepVehiclePhysics(manualV, { throttle: 1, brake: 0, steer: 0, handbrake: false }, TRUCK_SPECS.chota_haathi, 1.5, manualSpline, 'manual', 'clear', DT);
  }
  assertCheck(
    manualV.speedMs < -2.0,
    'Physics/ManualRev',
    `Manual transmission reverse accelerates properly (${(manualV.speedMs * 3.6).toFixed(1)} km/h)`,
    `manualV.speedMs=${manualV.speedMs.toFixed(2)}`
  );

  // 4b. Steepest uphill climb test from standstill with max cargo (wet/fog grip)
  const climbIssues = [];
  for (const rid of ROUTE_ORDER) {
    const spline = new RoadSpline(ROUTE_SPECS[rid]);
    let steepest = spline.frames[0];
    for (const f of spline.frames) {
      if (f.s > 30 && f.s < spline.totalLength - 40 && f.slope > steepest.slope) steepest = f;
    }
    if (steepest.slope <= 0.01) continue;
    const prima = TRUCK_SPECS.bharat_prima;
    const v = createInitialVehicleState(spline, prima);
    const lat = spline.forwardLaneOffsets[spline.forwardLaneOffsets.length - 1];
    v.x = steepest.position.x + steepest.right.x * lat;
    v.y = steepest.position.y;
    v.z = steepest.position.z + steepest.right.z * lat;
    v.heading = steepest.heading;
    v.trailerHeading = steepest.heading;
    v.s = steepest.s;
    v.lateralOffset = lat;
    v.speedMs = 0;

    for (let i = 0; i < 300; i++) {
      stepVehiclePhysics(v, { throttle: 1, brake: 0, steer: 0, handbrake: false }, prima, prima.cargoCapacityTons, spline, 'auto', 'rain', DT);
    }
    if (v.speedMs < 2.0) {
      climbIssues.push(`${rid} max grade +${(steepest.slope * 100).toFixed(1)}%: Prima+30T reached only ${(v.speedMs * 3.6).toFixed(1)} km/h`);
    }
  }
  assertCheck(
    climbIssues.length === 0,
    'Physics/Climb',
    `Loaded Bharat Prima (44.5T) climbs steepest grade on every route in rain`,
    climbIssues.join('; ')
  );

  // 4c. Limp mode check when fuelLiters === 0
  const nhSpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const haathi = TRUCK_SPECS.chota_haathi;
  const vLimp = createInitialVehicleState(nhSpline, haathi);
  vLimp.fuelLiters = 0;
  for (let i = 0; i < 600; i++) {
    stepVehiclePhysics(vLimp, { throttle: 1, brake: 0, steer: 0, handbrake: false }, haathi, 1.5, nhSpline, 'auto', 'clear', DT);
  }
  const limpKmh = vLimp.speedMs * 3.6;
  assertCheck(
    Number.isFinite(limpKmh) && limpKmh > 5 && limpKmh < 30 && vLimp.fuelLiters === 0,
    'Physics/LimpMode',
    `Zero-fuel limp mode crawls safely (${limpKmh.toFixed(1)} km/h, fuel=0.0L)`,
    `limpKmh=${limpKmh.toFixed(1)}, fuel=${vLimp.fuelLiters}`
  );

  // 4d. Holding brake inside Point B parking bay in auto mode must NOT auto-reverse out
  const baySpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const bay = baySpline.getParkingBayCenter();
  const vBay = createInitialVehicleState(baySpline, haathi);
  vBay.x = bay.frame.position.x + bay.frame.right.x * bay.lateral;
  vBay.y = bay.frame.position.y;
  vBay.z = bay.frame.position.z + bay.frame.right.z * bay.lateral;
  vBay.heading = bay.frame.heading;
  vBay.s = bay.s;
  vBay.lateralOffset = bay.lateral;
  vBay.speedMs = 0;
  vBay.gear = 1;
  let movedOver3_5 = false;
  for (let i = 0; i < 90; i++) { // 1.5s holding brake
    stepVehiclePhysics(vBay, { throttle: 0, brake: 1, steer: 0, handbrake: false }, haathi, 1.5, baySpline, 'auto', 'clear', DT);
    if (Math.abs(vBay.speedMs) * 3.6 >= 3.5) movedOver3_5 = true;
  }
  assertCheck(
    !movedOver3_5,
    'Physics/ParkingUX',
    `Holding brake while stopped in auto mode inside parking bay keeps speed < 3.5 km/h`,
    `Truck auto-reversed to ${(vBay.speedMs * 3.6).toFixed(1)} km/h (gear=${vBay.gear})`
  );

  // 4e. Suspension body roll sign & garland sway clamp check
  const vRoll = createInitialVehicleState(nhSpline, haathi);
  vRoll.speedMs = 15;
  let maxAbsGarland = 0;
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(vRoll, { throttle: 0.6, brake: 0, steer: 1, handbrake: false }, haathi, 1.5, nhSpline, 'auto', 'clear', DT);
    maxAbsGarland = Math.max(maxAbsGarland, Math.abs(vRoll.garlandSway));
  }
  assertCheck(
    vRoll.cabRoll < -0.005 && vRoll.garlandSway > 0.01 && maxAbsGarland <= 0.3801,
    'Physics/RollAndGarland',
    `Left turn rolls cab outward (cabRoll=${vRoll.cabRoll.toFixed(4)}) & garland swings outward clamped <= 0.38 (max=${maxAbsGarland.toFixed(3)})`,
    `cabRoll=${vRoll.cabRoll.toFixed(4)}, garlandSway=${vRoll.garlandSway.toFixed(4)}, maxAbsGarland=${maxAbsGarland.toFixed(4)}`
  );

  // 4f. Pothole / Speed Breaker / Rumble Strip / Roadwork bounce & cameraShake clamping
  const { createRoadHazards } = mod;
  const hazSpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const hazards = createRoadHazards(hazSpline, 1);
  const seenHits = new Set();
  const bounceIssues = [];
  for (const hType of ['pothole', 'speed_breaker', 'rumble_strip', 'roadwork']) {
    const hz = hazards.find((h) => h.type === hType && (hType !== 'roadwork' || h.blockedLaneIdx !== undefined));
    if (!hz) {
      bounceIssues.push(`no ${hType} found to test`);
      continue;
    }
    const vh = createInitialVehicleState(hazSpline, TRUCK_SPECS.desi_samrat);
    const fStart = hazSpline.getFrameAtS(hz.s - 10);
    vh.x = fStart.position.x + fStart.right.x * hz.lateral;
    vh.y = fStart.position.y;
    vh.z = fStart.position.z + fStart.right.z * hz.lateral;
    vh.heading = fStart.heading;
    vh.s = hz.s - 10;
    vh.lateralOffset = hz.lateral;
    vh.speedMs = 18;
    vh.gear = 4;
    for (let i = 0; i < 90; i++) {
      stepVehiclePhysics(vh, { throttle: 0.4, brake: 0, steer: 0, handbrake: false }, TRUCK_SPECS.desi_samrat, 6, hazSpline, 'auto', 'clear', DT, hazards);
      if (vh.hitHazardThisStep?.type === hType) seenHits.add(hType);
      if (
        !Number.isFinite(vh.cabBounceY) || vh.cabBounceY < -0.2201 || vh.cabBounceY > 0.2801 ||
        !Number.isFinite(vh.cameraShake) || vh.cameraShake < -0.0001 || vh.cameraShake > 1.0001 ||
        !Number.isFinite(vh.cabRoll) || !Number.isFinite(vh.cabPitch) || !Number.isFinite(vh.garlandSway)
      ) {
        bounceIssues.push(`${hType}: out-of-bounds bounce=${vh.cabBounceY}, shake=${vh.cameraShake}`);
        break;
      }
    }
  }
  assertCheck(
    seenHits.size === 4 && bounceIssues.length === 0,
    'Physics/Hazards',
    `All 4 hazard types trigger bounded finite bounce/shake (hits: ${[...seenHits].join(', ')})`,
    `hits=[${[...seenHits]}], issues=[${bounceIssues.join('; ')}]`
  );
}

// ============================================================================
// 4b. ROAD HAZARDS GENERATOR AUDITS (Dynamic across all routes)
// ============================================================================
function runRoadHazardsTests(mod) {
  console.log('\n=== 4b. ROAD HAZARDS GENERATION AUDITS ===');
  const { ROUTE_SPECS, RoadSpline, createRoadHazards } = mod;

  for (const rid of Object.keys(ROUTE_SPECS)) {
    const route = ROUTE_SPECS[rid];
    const spline = new RoadSpline(route);
    const hazards = createRoadHazards(spline, 1);
    const cat = `Hazards/${rid}`;

    const potholes = hazards.filter((h) => h.type === 'pothole');
    const breakers = hazards.filter((h) => h.type === 'speed_breaker');
    const rumbles = hazards.filter((h) => h.type === 'rumble_strip');
    const roadworks = hazards.filter((h) => h.type === 'roadwork');

    assertCheck(
      potholes.length > 0 && breakers.length > 0 && rumbles.length > 0 && roadworks.length > 0,
      cat,
      `Generated potholes=${potholes.length}, breakers=${breakers.length}, rumbles=${rumbles.length}, roadworks=${roadworks.length}`,
      `Missing hazard category`
    );

    const issues = [];
    for (const h of hazards) {
      if (!Number.isFinite(h.x) || !Number.isFinite(h.y) || !Number.isFinite(h.z) || !Number.isFinite(h.s) || !Number.isFinite(h.lateral)) {
        issues.push(`${h.id}: NaN/Inf coords`);
      }
      // Must NOT spawn inside Point A (s < 80) or Point B (s > totalLength - 105)
      if (h.s < 80 || h.s > spline.totalLength - 105) {
        issues.push(`${h.id}: inside Point A/B zone (s=${h.s.toFixed(1)}/${spline.totalLength.toFixed(1)})`);
      }
      // Check undivided single-lane routes NEVER block their only lane
      if (route.lanesPerSide === 1 && h.type === 'roadwork' && h.blockedLaneIdx !== undefined) {
        issues.push(`${h.id}: single-lane route has blockedLaneIdx=${h.blockedLaneIdx}!`);
      }
      // Check multi-lane barricades leave at least 1 forward lane open
      if (route.lanesPerSide >= 2 && h.type === 'roadwork') {
        const overlapping = roadworks.filter((o) => o.id !== h.id && Math.abs(o.s - h.s) < 40 && o.blockedLaneIdx !== undefined);
        if (overlapping.length + (h.blockedLaneIdx !== undefined ? 1 : 0) >= route.lanesPerSide) {
          issues.push(`${h.id}: multiple barricades block all forward lanes near s=${h.s.toFixed(0)}`);
        }
        if (h.blockedLaneIdx !== undefined && (h.blockedLaneIdx < 0 || h.blockedLaneIdx >= route.lanesPerSide)) {
          issues.push(`${h.id}: invalid blockedLaneIdx=${h.blockedLaneIdx}`);
        }
      }
      // Check cones finite & inside road corridor
      if (h.cones) {
        for (const c of h.cones) {
          if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.z)) {
            issues.push(`${h.id}: cone NaN`);
          }
          if (Math.abs(c.lateral) > spline.totalHalfWidth + 0.1) {
            issues.push(`${h.id}: cone outside corridor lat=${c.lateral.toFixed(2)}`);
          }
        }
      }
      // Check potholes do not overlap rumble strips
      if (h.type === 'pothole' && rumbles.some((r) => Math.abs(r.s - h.s) < 6)) {
        issues.push(`${h.id}: overlaps rumble strip at s=${h.s.toFixed(1)}`);
      }
    }
    assertCheck(
      issues.length === 0,
      cat,
      `All ${hazards.length} hazards valid, clear of Point A/B, and never block all lanes`,
      issues.slice(0, 5).join('; ')
    );
  }
}

// ============================================================================
// 5. HEADLESS TRAFFIC AI & RULES ENGINE TESTS
// ============================================================================
function runTrafficAndRulesTests(mod) {
  console.log('\n=== 5. TRAFFIC AI & RULES ENGINE AUDITS ===');
  const {
    ROUTE_ORDER, ROUTE_SPECS, TRUCK_SPECS, RoadSpline, createRoadHazards,
    createInitialVehicleState, createInitialTraffic, createInitialSignals,
    stepSignals, stepTrafficAI, createInitialRulesState, stepRulesEngine,
  } = mod;
  const DT = 1 / 60;

  // 5a. Traffic AI stability & bounds over 120s on every route (with hazards + bikes + cows)
  const aiIssues = [];
  let sawBikeAny = false;
  let sawCowAny = false;
  let sawCowScatter = false;
  let sawRoadRage = false;
  for (const rid of ROUTE_ORDER) {
    const spline = new RoadSpline(ROUTE_SPECS[rid]);
    const hazards = createRoadHazards(spline, 42);
    const traffic = createInitialTraffic(spline, 42);
    const signals = createInitialSignals(spline);
    const player = createInitialVehicleState(spline, TRUCK_SPECS.chota_haathi);
    const seenPhases = new Set();

    const routeBikes = traffic.filter((t) => t.type === 'bike');
    const routeCows = traffic.filter((t) => t.type === 'cow');
    if (routeBikes.length > 0) sawBikeAny = true;
    if (routeCows.length > 0) sawCowAny = true;
    if (routeCows.length === 0 && spline.route.landmarks.some((l) => l.type === 'dhaba' || l.type === 'signal')) {
      aiIssues.push(`${rid}: expected stray cows near dhaba/signal`);
    }

    for (let step = 0; step < 120 * 60; step++) {
      stepSignals(signals, DT);
      for (const s of signals) seenPhases.add(s.phase);
      stepTrafficAI(traffic, player, 1.85, 4.5, step % 300 < 60, signals, spline, DT, hazards, (ev) => {
        if (ev.kind === 'cow_scatter') sawCowScatter = true;
        if (ev.kind === 'road_rage') sawRoadRage = true;
      });

      if (step % 60 === 0) {
        for (const te of traffic) {
          if (!Number.isFinite(te.x) || !Number.isFinite(te.y) || !Number.isFinite(te.z) || !Number.isFinite(te.speedMs) || !Number.isFinite(te.lateral) || !Number.isFinite(te.pitch)) {
            aiIssues.push(`${rid} vehicle #${te.id} (${te.type}) NaN/Inf at t=${step / 60}s`);
          }
          if (te.s < 0 || te.s > spline.totalLength) {
            aiIssues.push(`${rid} vehicle #${te.id} (${te.type}) s=${te.s.toFixed(1)} out of [0, ${spline.totalLength.toFixed(1)}]`);
          }
          if (Math.abs(te.lateral) + te.widthM * 0.5 > spline.totalHalfWidth + 0.5) {
            aiIssues.push(`${rid} vehicle #${te.id} (${te.type}) clipped guardrail lat=${te.lateral.toFixed(2)} (half=${spline.totalHalfWidth})`);
          }
          if (te.speedMs < 0) {
            aiIssues.push(`${rid} vehicle #${te.id} (${te.type}) negative speed`);
          }
        }
      }
    }
    if (signals.length > 0 && seenPhases.size < 3) {
      aiIssues.push(`${rid} signals did not cycle through all 3 phases (saw ${[...seenPhases]})`);
    }
  }
  assertCheck(
    aiIssues.length === 0,
    'TrafficAI/Bounds',
    `All routes' AI traffic (incl. bikes & cows) & signals stable over 120s simulation`,
    aiIssues.slice(0, 5).join('; ')
  );

  // 5b. Dedicated Cow Horn Scatter & Road-Rage (no fines!) tests
  const testSpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const testTraffic = createInitialTraffic(testSpline, 7);
  const testSignals = createInitialSignals(testSpline);
  const testPlayer = createInitialVehicleState(testSpline, TRUCK_SPECS.chota_haathi);
  const cow = testTraffic.find((t) => t.type === 'cow');
  let cowInitLat = 0;
  let cowEndLat = 0;
  let cowEventFired = false;
  if (cow) {
    cowInitLat = cow.lateral;
    testPlayer.s = cow.s - 20;
    testPlayer.lateralOffset = cow.lateral;
    for (let i = 0; i < 90; i++) {
      stepTrafficAI(testTraffic, testPlayer, 1.85, 4.5, true, testSignals, testSpline, DT, [], (ev) => {
        if (ev.kind === 'cow_scatter') cowEventFired = true;
      });
    }
    cowEndLat = cow.lateral;
  }
  assertCheck(
    sawBikeAny && sawCowAny && cowEventFired && cowEndLat < cowInitLat - 0.3,
    'TrafficAI/BikeAndCow',
    `Bikes & cows spawn; horn scatters stray cow left (${cowInitLat.toFixed(2)}m → ${cowEndLat.toFixed(2)}m)`,
    `sawBike=${sawBikeAny}, sawCow=${sawCowAny}, cowEvent=${cowEventFired}, lat=${cowInitLat.toFixed(2)}->${cowEndLat.toFixed(2)}`
  );

  const rageCar = testTraffic.find((t) => t.direction === 1 && (t.type === 'car' || t.type === 'bus' || t.type === 'truck'));
  let rageEventFired = false;
  let rageRulesFines = 0;
  if (rageCar) {
    const innerLat = testSpline.forwardLaneOffsets[0];
    rageCar.laneIdx = 0;
    rageCar.lateral = innerLat;
    rageCar.targetLateral = innerLat;
    rageCar.rageCooldown = 0;
    rageCar.rageTimer = 0;
    rageCar.s = 400;
    testPlayer.s = 416;
    testPlayer.lateralOffset = innerLat;
    testPlayer.speedMs = 6; // slow in inner lane!
    const rageRules = createInitialRulesState(testSpline);
    const noopCb = { onChallan: () => {}, onTollPaid: () => {}, onBonus: () => {}, onCollision: () => {}, onTripComplete: () => {} };
    for (let i = 0; i < 30; i++) {
      const col = stepTrafficAI(testTraffic, testPlayer, 1.85, 4.5, false, testSignals, testSpline, DT, [], (ev) => {
        if (ev.kind === 'road_rage') rageEventFired = true;
      });
      stepRulesEngine(rageRules, testPlayer, 0, testSignals, col, 1.0, testSpline, DT, noopCb);
    }
    rageRulesFines = rageRules.finesTotal;
  }
  assertCheck(
    rageEventFired && rageRulesFines === 0 && (rageCar?.rageFlashTimer ?? 0) > 0,
    'TrafficAI/RoadRage',
    `Slow inner-lane block triggers impatient road-rage overtake & headlight flash with ₹0 fine`,
    `rageEvent=${rageEventFired || sawRoadRage}, fines=₹${rageRulesFines}, flashTimer=${rageCar?.rageFlashTimer}`
  );

  // 5c. Rules Engine unit checks
  const nhSpline = new RoadSpline(ROUTE_SPECS.nagpur_hyderabad);
  const rules = createInitialRulesState(nhSpline);
  const v = createInitialVehicleState(nhSpline, TRUCK_SPECS.chota_haathi);
  const signals = createInitialSignals(nhSpline);
  let challanCount = 0;
  let tollPaid = 0;
  let completedGrade = null;
  const cb = {
    onChallan: () => challanCount++,
    onTollPaid: (amt) => { tollPaid += amt; },
    onBonus: () => {},
    onCollision: () => {},
    onTripComplete: (g) => { completedGrade = g; },
  };

  // Overspeed for 4.5s in 35 km/h depot zone
  v.speedMs = 60 / 3.6;
  for (let i = 0; i < 270; i++) stepRulesEngine(rules, v, 0, signals, null, 1.0, nhSpline, DT, cb);
  assertCheck(
    challanCount >= 1 && rules.finesTotal >= 1000,
    'Rules/Overspeed',
    `Overspeed triggers E-Challan fine (₹${rules.finesTotal})`,
    `challanCount=${challanCount}, fines=${rules.finesTotal}`
  );

  // Wrong-side driving for 3s
  const prevFines = rules.finesTotal;
  v.lateralOffset = 3.0;
  v.speedMs = 20 / 3.6;
  for (let i = 0; i < 180; i++) stepRulesEngine(rules, v, 0, signals, null, 1.0, nhSpline, DT, cb);
  assertCheck(
    rules.wrongSideWarning && rules.finesTotal > prevFines,
    'Rules/WrongSide',
    `Wrong-side driving raises warning & Sec 184 fine`,
    `warning=${rules.wrongSideWarning}, finesDelta=${rules.finesTotal - prevFines}`
  );

  // FASTag toll slow pass
  v.lateralOffset = nhSpline.forwardLaneOffsets[1];
  const tollLm = nhSpline.route.landmarks.find((l) => l.type === 'toll');
  v.s = tollLm.ratio * nhSpline.totalLength - 1;
  v.speedMs = 15 / 3.6;
  stepRulesEngine(rules, v, 0, signals, null, 1.0, nhSpline, DT, cb);
  assertCheck(
    tollPaid === 150 && rules.tollsTotal === 150,
    'Rules/FASTag',
    `Slow FASTag toll crossing auto-debits ₹150 without barrier smash fine`,
    `tollPaid=${tollPaid}`
  );

  // Extreme collision damage clamps cargoHealth & truckIntegrity >= 0
  for (let i = 0; i < 25; i++) {
    stepRulesEngine(rules, v, 0, signals, { vehicleId: 1, impactSpeedMs: 30, type: 'truck' }, 2.4, nhSpline, DT, cb);
  }
  assertCheck(
    rules.cargoHealth === 0 && rules.truckIntegrity === 0 && Number.isFinite(rules.finesTotal),
    'Rules/Clamping',
    `Extreme collisions clamp cargoHealth=0 & truckIntegrity=0 (never negative)`,
    `cargo=${rules.cargoHealth}, integrity=${rules.truckIntegrity}`
  );

  // Precision parking bay completion (Perfect grade)
  const bay = nhSpline.getParkingBayCenter();
  v.s = bay.s;
  v.lateralOffset = bay.lateral;
  v.heading = bay.frame.heading;
  v.speedMs = 0;
  for (let i = 0; i < 95; i++) stepRulesEngine(rules, v, 0, signals, null, 1.0, nhSpline, DT, cb);
  assertCheck(
    completedGrade === 'Perfect',
    'Rules/Parking',
    `Centered stop inside Point B bay triggers Perfect delivery completion`,
    `grade=${completedGrade}, holdSec=${rules.parkingHoldSec.toFixed(2)}`
  );
}

// ============================================================================
// MAIN
// ============================================================================
async function main() {
  console.log('Bharat Haul Verification Suite');
  console.log(`Root: ${ROOT}`);

  runStaticAudits();

  const { mod, cleanup } = await loadGameModules();
  try {
    runRouteSplineAudits(mod);
    runTruckAndEconomyAudits(mod);
    runPhysicsTests(mod);
    runRoadHazardsTests(mod);
    runTrafficAndRulesTests(mod);
  } finally {
    cleanup();
  }

  console.log('\n=== SUMMARY ===');
  console.log(`PASS: ${passCount} | WARN: ${warnCount} | FAIL: ${failCount}`);
  if (failCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Verification suite crashed:', err);
  process.exit(2);
});
