'use client';
import Three3D from './Three3D';
import { TREE_STYLES } from '../catalog';
import anchorsJson from './anchors.json';
import { asset } from '../../lib/asset';

// Procedural potted mai / đào. Two growth forms modelled on reference photos:
//  bonsai (mai): short gnarled trunk with surface roots, long near-horizontal limbs, a wide dome; flowers and green buds on long stalks.
//  tree (đào): tall stout trunk forking into a few limbs, a wide domed crown with a soft peak; flowers sit tight on the twigs.
// Wood is tapered tubes merged into one mesh; flowers, buds and leaves are instanced. World framing is Three3D's:
// the 3:4 box spans y -0.075..1.175 and x ±0.47.
const FLOOR = -0.065;
const CROWN_TOP = 1.12;
const CROWN_R = 0.45;
const MAX_ANCHORS = 160;

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soft round shadow lying on the floor at height y, size wide.
function contactShadow(THREE, size, y) {
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const sg = sc.getContext('2d');
  const grad = sg.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = y;
  return shadow;
}


const POTS = {
  // Each tree style has its own pot (TREE_STYLES in catalog). Textured by stoneTexture; prof is the lathe outline [r, y] as fractions of r and h; motifs (public/pots) fill the panels.
  da: { // cast-stone urn: low foot, full belly, rolled lip; dark panels with gold dragon and phoenix
    stone: 'urn', h: 0.24, r: 0.2, bg: '#94968f', ink: '#d2a94e', rim: '#3b3631', motifs: ['dragon', 'phoenix'],
    prof: [[0.001, 0], [0.6, 0], [0.62, 0.03], [0.58, 0.06], [0.56, 0.09], [0.62, 0.12], [0.72, 0.2], [0.84, 0.32], [0.92, 0.46], [0.95, 0.6], [0.96, 0.72], [0.99, 0.78], [1.05, 0.84], [1.08, 0.91], [1.05, 0.98], [0.97, 1], [0.9, 0.99], [0.88, 0.94]],
  },
  luc: { // granite hexagon flaring to a thick slab rim, a sunk gold panel on every face, short feet
    stone: 'hex', shape: 'hex', h: 0.26, r: 0.22, bg: '#7f817c', ink: '#c9a54a', rim: '#6f716c', motifs: ['bamboo'],
    prof: [[0.001, 0], [0.7, 0], [0.7, 0.09], [0.66, 0.1], [0.68, 0.13], [0.66, 0.16], [0.64, 0.18], [0.7, 0.3], [0.8, 0.55], [0.86, 0.72], [0.88, 0.75], [0.9, 0.8], [0.92, 0.84], [1.0, 0.86], [1.03, 0.9], [1.03, 0.97], [1.0, 1], [0.88, 1], [0.85, 0.95]],
  },
};

const FORMS = {
  bonsai: { levels: 5, trunk: { len: 0.3, r: 0.045, gnarl: 0.85, top: 0.75 }, limbs: 6, limbAt: 0.45, limbY: 1.05, limbLen: 1.3, leader: 1.05, kids: [2, 3], spread: 0.7, lenRatio: 0.76, tropism: 0.2, flat: 0.12, flowerFrom: 2, node: 0.016, twig: 0.0022, flare: 0.8, roots: 8 },
  // tree: a tall thick trunk forking high into a few stout limbs, then a wide dome that rises to a soft point (upper limbs shorter and steeper, a leader on top).
  // smooth carries each bend into the next segment, so branches sweep in soft arcs instead of zigzagging.
  tree: { levels: 6, trunk: { len: 0.34, r: 0.05, gnarl: 0.25, top: 0.7 }, limbs: 5, limbAt: 0.7, limbY: 1.0, rise: 1.2, taper: 0.25, limbLen: 1.05, leader: 0.85, smooth: 0.75, kids: [2, 3], spread: 0.6, lenRatio: 0.72, tropism: 0.04, flat: 0, flowerFrom: 3, node: 0.013, twig: 0.0016, flare: 0.8, roots: 6 },
};

// rings: [petal count, size, cup] per whorl, outermost first. stalk / budStalk in flower radii. cluster: items per node [min, max].
export const BLOSSOM_STYLES = [
  {
    id: 'mai', seed: 50, form: 'bonsai', trunk: 0.72, // trunk radius x the form's: slimmer than mai trắng
    petal: ['#ffc400', '#fff03a'], rings: [[5, 1, 0.22]], shape: 'long', center: '#e07a12', stamens: [10, 0.34], anther: '#9a3f0c',
    calyx: '#6f8f2e', stalk: '#7d9b3a', stalkLen: 1.3, bud: ['#5f8f2a', '#9cc44a'], budShape: [0.3, 0.3, 0.62], budStalk: 1.8,
    leaf: ['#7a3f1c', '#a88a3a'], cluster: [2, 4], budShare: 0.3, leafShare: 0.07, size: 0.017, density: 1,
    bark: ['#6e5c4b', '#3a3029'], lichen: '#7f8757',
  },
  {
    id: 'mai-trang', seed: 120, form: 'bonsai',
    petal: ['#e6eed2', '#ffffff'], rings: [[7, 1, 0.2]], shape: 'long', center: '#c9d23a', stamens: [10, 0.3], anther: '#c49a1a',
    calyx: '#7a9a3a', stalk: '#8fae4a', stalkLen: 1.2, bud: ['#7aa83a', '#b8d870'], budShape: [0.3, 0.3, 0.6], budStalk: 1.7,
    leaf: ['#6f9a3a', '#a8c45a'], cluster: [2, 4], budShare: 0.36, leafShare: 0.05, size: 0.017, density: 0.9,
    bark: ['#5e5048', '#2f2824'], lichen: '#77805a',
  },
  {
    id: 'dao-phai', seed: 1, form: 'tree',
    petal: ['#e04a7a', '#ffd5e2'], rings: [[5, 1, 0.3]], shape: 'round', center: '#9e0f3e', stamens: [16, 0.42], anther: '#ffd27a',
    calyx: '#7a1a2a', stalk: '#5a2a24', stalkLen: 0.12, bud: ['#c8245c', '#ff7aa3'], budShape: [0.42, 0.42, 0.58], budStalk: 0.15,
    leaf: ['#4f8f34', '#9cc85a'], cluster: [1, 2], budShare: 0.1, leafShare: 0.1, size: 0.02, density: 1.2,
    bark: ['#5a3a30', '#2e1d18'], lichen: '#6a5a48',
  },
  {
    id: 'dao-bich', seed: 83, form: 'tree',
    petal: ['#c40c4c', '#ff6f9e'], rings: [[5, 1, 0.22], [5, 0.78, 0.42], [5, 0.52, 0.6]], shape: 'round', center: '#7a0a2c', stamens: [12, 0.3], anther: '#ffd27a',
    calyx: '#6a1424', stalk: '#5a2a24', stalkLen: 0.12, bud: ['#a8083f', '#f0457e'], budShape: [0.45, 0.45, 0.6], budStalk: 0.15,
    leaf: ['#4f8f34', '#9cc85a'], cluster: [1, 2], budShare: 0.1, leafShare: 0.08, size: 0.021, density: 1.45,
    bark: ['#4f3029', '#2a1a16'], lichen: '#5e4a40',
  },
];

// Branch skeleton in tree-local units (trunk base at the origin). Radii are in world units (scaled at build time).
function growSkeleton(THREE, rand, F) {
  const up = new THREE.Vector3(0, 1, 0);
  const X = new THREE.Vector3(1, 0, 0);
  const jitter = () => new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5);
  const branches = [];
  // core: the leader limb and everything on it, which keeps rising so the centre of the crown stands tallest.
  const grow = (start, dir, len, r, level, core = false) => {
    const n = level === 0 ? 8 : 5;
    const d = dir.clone();
    const p = start.clone();
    const pts = [p.clone()];
    const gnarl = level === 0 ? F.trunk.gnarl : level === 1 ? 0.3 : 0.4;
    const bend = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      // The trunk's first third rises straight out of the pot, so the base stays put while the tree turns.
      d.addScaledVector(bend.lerp(jitter(), 1 - (F.smooth ?? 0)), level === 0 && i < n / 3 ? 0 : gnarl * (F.smooth ? 1.6 : 1));
      if (level > 0) {
        d.addScaledVector(up, F.tropism * (level / F.levels + 0.3));
        if (F.flat && !core) d.y = d.y * (1 - F.flat) + 0.12 * F.flat; // bonsai: keep side limbs spreading level
      }
      d.normalize();
      if (d.y < -0.2) d.y = -0.2;
      d.normalize();
      p.addScaledVector(d, len / n);
      pts.push(p.clone());
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const r1 = level === 0 ? r * F.trunk.top : Math.max(F.twig, r * (level === F.levels ? 0.3 : 0.6));
    branches.push({ curve, r0: r, r1, level });
    if (level === F.levels) return;

    if (level === 0) {
      // Main limbs fanned evenly round the trunk, the last one a leader going up.
      for (let k = 0; k < F.limbs; k++) {
        const t = F.limbAt + ((1 - F.limbAt) * (k + 1)) / F.limbs;
        const a = (k / F.limbs) * Math.PI * 2 + (rand() - 0.5) * 0.5;
        const h = k / (F.limbs - 1); // 0 = lowest limb
        const leader = k === F.limbs - 1;
        const cd = leader ? new THREE.Vector3((rand() - 0.5) * 0.4, 1, (rand() - 0.5) * 0.4) : new THREE.Vector3(Math.sin(a), F.limbY + (F.rise ?? 0) * h, Math.cos(a));
        const rAt = r + (r1 - r) * t;
        grow(curve.getPointAt(t), cd.normalize(), len * F.limbLen * (leader ? F.leader : (0.85 + 0.3 * rand()) * (1 - (F.taper ?? 0) * h)), rAt * 0.75, 1, leader);
      }
      return;
    }
    // Side shoots along the upper part, plus a leader carrying on from the tip. Each shoot turns ~137.5° (golden angle)
    // round the branch from the last, as on real trees, so shoots fan out on all sides instead of bunching.
    const kids = F.kids[0] + Math.floor(rand() * (F.kids[1] - F.kids[0] + 1));
    const phase = rand() * Math.PI * 2;
    for (let k = 0; k < kids; k++) {
      const leader = k === kids - 1;
      const t = leader ? 1 : 0.3 + (0.65 * (k + rand() * 0.6)) / kids;
      const tan = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tan, Math.abs(tan.y) > 0.9 ? X : up).normalize().applyAxisAngle(tan, phase + k * 2.4 + (rand() - 0.5) * 0.6);
      const axis = new THREE.Vector3().crossVectors(side, tan).normalize();
      const cd = tan.clone().applyAxisAngle(axis, (leader ? 0.2 : F.spread) * (0.6 + 0.7 * rand()));
      const rAt = r + (r1 - r) * t;
      grow(curve.getPointAt(t), cd, len * F.lenRatio * (0.8 + 0.4 * rand()), rAt * (leader ? 0.85 : 0.65), level + 1, core);
    }
  };
  grow(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), F.trunk.len, F.trunk.r, 0);

  // Fill bare sides: split the crown into 8 directions round its centre by twig tips; while one has under 45% of the
  // fullest, grow another main limb from the trunk into it (at most 4).
  const trunk = branches[0];
  for (let extra = 0; extra < 4; extra++) {
    const ends = branches.filter((b) => b.level === F.levels).map((b) => b.curve.points.at(-1));
    const mx = ends.reduce((a, p) => a + p.x, 0) / ends.length;
    const mz = ends.reduce((a, p) => a + p.z, 0) / ends.length;
    const count = new Array(8).fill(0);
    for (const p of ends) count[Math.floor(((Math.atan2(p.z - mz, p.x - mx) + Math.PI) / (Math.PI * 2)) * 8) % 8]++;
    const least = Math.min(...count);
    if (least >= Math.max(...count) * 0.45) break;
    const a = ((count.indexOf(least) + 0.5) / 8) * Math.PI * 2 - Math.PI;
    const t = F.limbAt + (1 - F.limbAt) * (0.2 + 0.5 * rand());
    const rAt = trunk.r0 + (trunk.r1 - trunk.r0) * t;
    grow(trunk.curve.getPointAt(t), new THREE.Vector3(Math.cos(a), F.limbY + (F.rise ?? 0) * 0.4, Math.sin(a)).normalize(), F.trunk.len * F.limbLen * (0.85 + 0.3 * rand()) * (1 - (F.taper ?? 0) * 0.4), rAt * 0.7, 1);
  }

  // Lean the crown back over the trunk base: shift every point by the twig-tip centroid, scaled by height so the base stays
  // where it is. The crown then sits on the turning axis and the tree looks balanced from every side.
  const tips = branches.filter((b) => b.level === F.levels).map((b) => b.curve.points.at(-1));
  const cx = tips.reduce((a, p) => a + p.x, 0) / tips.length;
  const cz = tips.reduce((a, p) => a + p.z, 0) / tips.length;
  const top = Math.max(...branches.flatMap((b) => b.curve.points.map((p) => p.y)));
  for (const b of branches) {
    for (const p of b.curve.points) {
      const f = Math.min(1, Math.max(0, p.y / top)) ** 1.5;
      p.x -= cx * f;
      p.z -= cz * f;
    }
  }

  // Round the crown out: measure how far it reaches in 16 directions and pull short sides out / long sides in (part of
  // the way, so it stays natural), more towards the top, so no side looks bare or lopsided as the tree turns.
  const N = 16;
  const sector = (p) => Math.floor(((Math.atan2(p.z, p.x) + Math.PI) / (Math.PI * 2)) * N) % N;
  const reach = new Array(N).fill(0);
  for (const b of branches) if (b.level >= 2) for (const p of b.curve.points) reach[sector(p)] = Math.max(reach[sector(p)], Math.hypot(p.x, p.z));
  const avg = reach.reduce((a, r) => a + r, 0) / N;
  const smooth = reach.map((r, i) => (reach[(i + N - 1) % N] + 2 * Math.max(r, avg * 0.3) + reach[(i + 1) % N]) / 4);
  const k = smooth.map((r) => Math.min(1.8, Math.max(0.65, (avg / r) ** 0.85)));
  for (const b of branches) {
    for (const p of b.curve.points) {
      const u = (((Math.atan2(p.z, p.x) + Math.PI) / (Math.PI * 2)) * N - 0.5 + N) % N;
      const i = Math.floor(u);
      const kk = k[i] + (k[(i + 1) % N] - k[i]) * (u - i);
      const f = Math.min(1, Math.max(0, p.y / top));
      p.x *= 1 + (kk - 1) * f;
      p.z *= 1 + (kk - 1) * f;
    }
    b.curve.needsUpdate = true; // drop cached arc lengths
  }

  // Fill holes in the crown: spread spots evenly over three domes, the last at its surface, and while one is further
  // than HOLE from any flowering wood, grow a bough to it from the wood nearest by.
  // Last, on its own rng and returned apart: the wood above places anchors.json, so it must stay exactly as it was.
  const HOLE = 0.2; // in crown half-widths
  const own = branches.length;
  rand = rng(own);
  const v = new THREE.Vector3();
  const flowering = (b) => b.level >= F.flowerFrom;
  const box = new THREE.Box3().setFromPoints(branches.filter(flowering).flatMap((b) => b.curve.points));
  const mid = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const spots = [0.5, 0.75, 0.97].flatMap((dome) => Array.from({ length: 120 }, (_, i) => {
    const y = 1 - (1.25 * (i + 0.5)) / 120; // 1 = straight up .. -0.25: the underside stays open
    const r = Math.sqrt(1 - y * y);
    return new THREE.Vector3(Math.sin(i * 2.4) * r, y, Math.cos(i * 2.4) * r).multiplyScalar(dome);
  }));
  const gap = spots.map(() => Infinity); // squared distance to the nearest flowering wood
  const cover = (b) => flowering(b) && b.curve.points.forEach((p) => {
    v.copy(p).sub(mid).divide(half);
    spots.forEach((spot, i) => { gap[i] = Math.min(gap[i], spot.distanceToSquared(v)); });
  });
  branches.forEach(cover);
  for (let worst; (worst = Math.max(...gap)) > HOLE ** 2;) {
    const at = gap.indexOf(worst);
    gap[at] = 0; // one try each
    const goal = spots[at].clone().multiply(half).add(mid);
    let best = { cost: Infinity };
    for (const b of branches) {
      if (b.level === 0 || b.level === F.levels) continue;
      b.curve.points.forEach((p, i, all) => {
        const d = v.copy(goal).sub(p).length();
        if (i === 0 || d < 0.3 * half.y) return;
        const turn = v.angleTo(new THREE.Vector3().subVectors(p, all[i - 1])); // a side shoot, not a hairpin
        const cost = d * (1 + turn);
        if (cost < best.cost) best = { cost, d, p, r: b.r0 + ((b.r1 - b.r0) * i) / (all.length - 1) };
      });
    }
    const from = branches.length;
    // Three generations of shoots, each about 3/4 of the last, reach 2.3 x the first one's length.
    grow(best.p.clone(), goal.clone().sub(best.p).normalize(), best.d / 2.3, Math.min(0.009, best.r * 0.75), F.levels - 2, spots[at].y > 0.2);
    branches.slice(from).forEach(cover);
  }
  return [branches.slice(0, own), branches.slice(own)];
}

// Tube with radius tapering r0 → r1 times k (TubeGeometry is constant-radius; its ring i is centred on getPointAt(i / segs)).
function taperedTube(THREE, b, rand, s, k, flare = 0) {
  const len = b.curve.getLength();
  const segs = Math.max(4, Math.round(len * 40));
  const radial = b.level === 0 ? 20 : b.level === 1 ? 10 : b.level < 4 ? 5 : 3;
  const ridges = b.level === 0 ? 9 : 5;
  const g = new THREE.TubeGeometry(b.curve, segs, 1, radial, false);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  // Bark tiles keep one size on thick and thin wood; a whole number of them goes round, so the seam matches.
  const around = Math.max(1, Math.round((b.r0 * Math.PI * 2) / BARK_TILE));
  const along = len / k / BARK_TILE;
  const col = new Float32Array(pos.count * 3);
  const bark = s.bark.map((c) => new THREE.Color(c));
  const lichen = new THREE.Color(s.lichen);
  const P = new THREE.Vector3();
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    b.curve.getPointAt(t, P);
    const r = (b.r0 + (b.r1 - b.r0) * t) * (1 + flare * (1 - t) ** 5) * k;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      // Old wood: fluted bark ridges that twist a little up the branch and swell into buttresses at the base.
      const groove = b.level < 2 ? Math.sin((j / radial) * Math.PI * 2 * ridges + t * 4) : 0;
      // and at the very foot a few root buttresses splay out, so the trunk grips the soil instead of standing like a post.
      const buttress = flare * 0.45 * (1 - t) ** 6 * Math.max(0, Math.sin((j / radial) * Math.PI * 2 * 5 + 1.3)) ** 2;
      const bump = b.level < 2 ? 1 + (0.07 + 0.16 * (1 - t) ** 4 * flare) * groove + buttress + 0.06 * (rand() - 0.5) : 1;
      v.fromBufferAttribute(pos, idx).sub(P).multiplyScalar(r * bump).add(P);
      pos.setXYZ(idx, v.x, v.y, v.z);
      c.copy(bark[0]).lerp(bark[1], 0.2 + 0.5 * rand()).multiplyScalar((1.5 + 0.4 * rand()) * (1 + 0.25 * groove)); // grooves darker; over 1 as the bark map darkens
      if (b.level < 2 && rand() < 0.14) c.lerp(lichen, 0.4);
      c.toArray(col, idx * 3);
      uv.setXY(idx, (j / radial) * around, t * along);
    }
    // The last vertex of a ring is the first one again: same spot and colour, or the seam opens up.
    const first = i * (radial + 1);
    pos.setXYZ(first + radial, pos.getX(first), pos.getY(first), pos.getZ(first));
    col.copyWithin((first + radial) * 3, first * 3, first * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const nor = g.attributes.normal;
  for (let first = 0; first < nor.count; first += radial + 1) {
    v.fromBufferAttribute(nor, first).add(P.fromBufferAttribute(nor, first + radial)).normalize();
    nor.setXYZ(first, v.x, v.y, v.z);
    nor.setXYZ(first + radial, v.x, v.y, v.z);
  }
  return g;
}

// Cracked bark in light greys, multiplied over the wood's own colour; also its bump map. Tiles in both directions.
const BARK_TILE = 0.1; // world units
function barkTexture(THREE, rand) {
  const N = 512;
  const c = Object.assign(document.createElement('canvas'), { width: N, height: N });
  const g = c.getContext('2d');
  g.fillStyle = '#cfcac3';
  g.fillRect(0, 0, N, N);
  g.lineCap = 'round';
  const tiled = (draw) => {
    for (const x of [-N, 0, N]) for (const y of [-N, 0, N]) {
      g.setTransform(1, 0, 0, 1, x, y);
      draw();
    }
  };
  for (let i = 0; i < 420; i++) {
    const [x, y, l, w, a, b] = [rand() * N, rand() * N, 20 + rand() * 110, 1 + rand() * 7, (rand() - 0.5) * 50, (rand() - 0.5) * 50];
    const crack = i > 160; // light plates first, dark cracks over them
    g.strokeStyle = crack ? `rgba(38,28,20,${0.15 + 0.45 * rand()})` : `rgba(255,250,240,${0.1 + 0.3 * rand()})`;
    g.lineWidth = crack ? w : w * 3;
    tiled(() => {
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo(x + a, y + l / 3, x + b, y + (l * 2) / 3, x + (a + b) / 3, y + l);
      g.stroke();
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// A petal or leaf: a small curved sheet from the origin to (0, 1) facing +z, each row a left edge, midrib and right edge,
// so light rolls over it instead of hitting one flat face. The right edge is a bezier with controls x1,y1 x2,y2 and end x3,1
// sampled at ts; tip is the midrib's own end, lift(x, y) the height.
function blade(THREE, ts, [x1, y1, x2, y2, x3], tip, lift) {
  const bez = (t, a, b, c) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3 * c;
  const pos = [0, 0, 0];
  const index = [];
  ts.forEach((t, i) => {
    const x = bez(t, x1, x2, x3);
    const y = bez(t, y1, y2, 1);
    for (const [px, py] of [[-x, y], [0, t === 1 ? tip : y], [x, y]]) pos.push(px, py, lift(px, py));
    const a = i * 3 + 1;
    if (i === 0) index.push(0, a + 1, a, 0, a + 2, a + 1);
    else for (const l of [a, a + 1]) index.push(l - 3, l - 2, l + 1, l - 3, l + 1, l);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// round = đào (wide, notched tip), long = mai.
function petalGeometry(THREE, shape, cup, ts) {
  const w = shape === 'round' ? 0.6 : 0.36;
  return blade(THREE, ts, [w * 0.7, 0.12, w * 1.15, 0.75, 0.14], shape === 'round' ? 0.92 : 1.05, (x, y) => cup * y * y + 0.7 * x * x);
}

const paint = (THREE, g, fn) => {
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) fn(v.fromBufferAttribute(pos, k)).toArray(col, k * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
};
const solid = (THREE, g, color) => {
  const c = new THREE.Color(color);
  g.deleteAttribute('uv'); // merged parts need the same attributes, and petals have none
  return paint(THREE, g, () => c);
};

// Stalk (and calyx) behind a head facing +z; the merged part is shifted so the stalk base is at the origin.
function onStalk(THREE, s, parts, len, merge) {
  parts.push(solid(THREE, new THREE.ConeGeometry(0.2, 0.26, 5, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.08), s.calyx));
  if (len > 0.05) parts.push(solid(THREE, new THREE.CylinderGeometry(0.035, 0.045, len, 3, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.2 - len / 2), s.stalk));
  return merge(parts).translate(0, 0, len + 0.2);
}

// tilt: how far the petals stand up from flat, in radians.
function flowerGeometry(THREE, s, rand, merge, tilt) {
  const parts = [];
  const base = new THREE.Color(s.petal[0]);
  const tip = new THREE.Color(s.petal[1]);
  const c = new THREE.Color();
  s.rings.forEach(([n, size, cup], ri) => {
    for (let i = 0; i < n; i++) {
      const g = petalGeometry(THREE, s.shape, cup, ri ? [0.5, 0.8, 1] : [0.35, 0.6, 0.82, 1]);
      paint(THREE, g, (v) => c.copy(base).lerp(tip, Math.min(1, Math.max(0, v.y) ** 0.6 * 1.1)).multiplyScalar(v.x ? 1 : 0.9)); // darker midrib
      g.rotateY((rand() - 0.5) * 0.5) // slight twist
        .rotateX(tilt + (rand() - 0.5) * 0.35)
        .translate(0, 0.05, ri * 0.05)
        .scale(size, size, size)
        .rotateZ((i / n) * Math.PI * 2 + (ri * Math.PI) / n + (rand() - 0.5) * 0.2);
      parts.push(g);
    }
  });
  parts.push(solid(THREE, new THREE.CircleGeometry(0.13, 6).translate(0, 0, 0.06 + s.rings.length * 0.04), s.center));
  // Stamens: thin triangles fanning out of the centre, each tipped with an anther.
  const [n, len] = s.stamens;
  const pos = [];
  const z0 = 0.06;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand() * 0.3;
    const tilt = 0.45 + rand() * 0.4;
    const L = len * (0.8 + 0.4 * rand());
    const tip3 = [Math.cos(a) * Math.sin(tilt) * L, Math.sin(a) * Math.sin(tilt) * L, z0 + Math.cos(tilt) * L];
    const sx = -Math.sin(a) * 0.016;
    const sy = Math.cos(a) * 0.016;
    pos.push(sx, sy, z0, -sx, -sy, z0, ...tip3);
    parts.push(solid(THREE, new THREE.PlaneGeometry(0.055, 0.055).translate(...tip3), s.anther));
  }
  const st = new THREE.BufferGeometry();
  st.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  st.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3));
  st.setIndex([...Array(pos.length / 3).keys()]);
  parts.push(solid(THREE, st, s.center));
  return onStalk(THREE, s, parts, s.stalkLen, merge);
}

function budGeometry(THREE, s, merge) {
  const [x, y, z] = s.budShape;
  const a = new THREE.Color(s.bud[0]);
  const b = new THREE.Color(s.bud[1]);
  const c = new THREE.Color();
  const head = new THREE.SphereGeometry(1, 7, 6).rotateX(Math.PI / 2);
  const pos = head.attributes.position;
  for (let k = 0; k < pos.count; k++) { // drawn out to a point at the front
    const thin = 1 - 0.55 * Math.max(0, pos.getZ(k));
    pos.setXY(k, pos.getX(k) * thin, pos.getY(k) * thin);
  }
  head.computeVertexNormals();
  head.scale(x, y, z).translate(0, 0, z * 0.85).deleteAttribute('uv');
  paint(THREE, head, (v) => c.copy(a).lerp(b, Math.max(0, v.z / (z * 1.7))));
  return onStalk(THREE, s, [head], s.budStalk, merge);
}

function leafGeometry(THREE, s) {
  const a = new THREE.Color(s.leaf[0]);
  const b = new THREE.Color(s.leaf[1]);
  const c = new THREE.Color();
  // Folded along the midrib, tip curling over.
  const g = blade(THREE, [0.25, 0.5, 0.75, 1], [0.22, 0.2, 0.2, 0.6, 0], 1, (x, y) => 0.5 * Math.abs(x) - 0.3 * y * y);
  return paint(THREE, g, (v) => c.copy(a).lerp(b, v.y).multiplyScalar(v.x ? 1 : 1.2)); // light midrib
}

// Petals and leaves are thin, so the sun also shines through them; three.js lights only the side facing it, which turned
// every flower facing away a muddy brown.
function thinMaterial(THREE) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    const lambert = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
      'saturate( dot( geometryNormal, directLight.direction ) )',
      'max( 0.75 * dot( geometryNormal, directLight.direction ) + 0.25, -0.7 * dot( geometryNormal, directLight.direction ) )',
    );
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>', lambert);
  };
  return mat;
}

// Soil with moss patches.
function soilTexture(THREE, rand) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a2a1e';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const moss = rand() < 0.55;
    g.fillStyle = moss ? `hsl(${85 + rand() * 25}, ${35 + rand() * 25}%, ${22 + rand() * 18}%)` : `hsl(25, 30%, ${12 + rand() * 14}%)`;
    g.beginPath();
    g.arc(rand() * 256, rand() * 256, 2 + rand() * (moss ? 9 : 4), 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Stone pot texture (canvas top = rim, bottom = foot; UV v is set from height in buildPot). Returns the colour map (also used as bump map:
// relief is drawn as light/dark edges) and a white-on-black mask of the gold parts for metalnessMap. Motif images
// (public/pots/<name>.webp) are drawn into P's panels when they load, taking turns, and lit up in the mask too.
// The hexagon also gets an alphaMap (white = stone) that cuts the gaps between its feet out of the wall.
function stoneTexture(THREE, P) {
  const W = 2048;
  const H = 512;
  const canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const c = canvas();
  const mc = canvas();
  const g = c.getContext('2d');
  const m = mc.getContext('2d');
  m.fillStyle = '#000';
  m.fillRect(0, 0, W, H);
  const yAt = (h) => (1 - h) * H;
  g.fillStyle = P.bg;
  g.fillRect(0, 0, W, H);
  // Stone: soft blotches, then fine grain (granite gets more dark specks).
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,250' : '40,40,36'},0.05)`;
    g.beginPath();
    g.ellipse(Math.random() * W, Math.random() * H, 20 + Math.random() * 60, 8 + Math.random() * 24, 0, 0, Math.PI * 2);
    g.fill();
  }
  const hex = P.stone === 'hex';
  const ac = hex && canvas();
  const a = ac && ac.getContext('2d');
  if (a) {
    a.fillStyle = '#fff';
    a.fillRect(0, 0, W, H);
  }
  for (let i = 0; i < (hex ? 16000 : 9000); i++) {
    const dark = Math.random() < (hex ? 0.6 : 0.5);
    g.fillStyle = `rgba(${dark ? '20,20,20' : '255,255,255'},${0.06 + Math.random() * (hex && dark ? 0.3 : 0.08)})`;
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  // Raised line: highlight above, shadow below.
  const ridge = (y, w = 6) => {
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, y - w, W, w / 2);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, y, W, w / 2);
  };
  // Carved stroke: a light edge and a dark edge offset from each other.
  const carve = (draw, width = 4) => {
    for (const [col, d] of [['rgba(255,255,255,0.32)', -2], ['rgba(0,0,0,0.32)', 2]]) {
      g.save();
      g.translate(d, d);
      g.strokeStyle = col;
      g.lineWidth = width;
      g.beginPath();
      draw();
      g.stroke();
      g.restore();
    }
  };
  const panels = [];
  if (hex) {
    const fw = W / 6;
    ridge(yAt(0.855));
    ridge(yAt(0.74));
    ridge(yAt(0.18));
    ridge(yAt(0.13));
    ridge(yAt(0.095));
    // Slab rim: lighter, with a shadow under its overhang.
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 0, W, yAt(0.86));
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, yAt(0.86), W, 8);
    for (let k = 0; k < 6; k++) {
      const x0 = k * fw;
      const cx = x0 + fw / 2;
      // Cloud scrolls under the rim, mirrored about the face centre.
      for (const sgn of [-1, 1]) {
        carve(() => {
          const y = (yAt(0.845) + yAt(0.755)) / 2;
          g.moveTo(cx + sgn * 8, y);
          g.bezierCurveTo(cx + sgn * 40, y - 22, cx + sgn * 80, y + 18, cx + sgn * 110, y - 4);
          g.arc(cx + sgn * 122, y - 4, 12, Math.PI, Math.PI * 2.7, sgn < 0);
          g.moveTo(cx + sgn * 60, y + 4);
          g.quadraticCurveTo(cx + sgn * 70, y + 18, cx + sgn * 88, y + 14);
        });
      }
      // Carved frame round a sunk gold panel.
      const fx = x0 + fw * 0.13;
      const fwid = fw * 0.74;
      const fy = yAt(0.715);
      const fh = yAt(0.215) - fy;
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.fillRect(fx, fy, fwid, 8);
      g.fillRect(fx, fy, 8, fh);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(fx, fy + fh - 8, fwid, 8);
      g.fillRect(fx + fwid - 8, fy, 8, fh);
      carve(() => g.rect(fx + 16, fy + 16, fwid - 32, fh - 32), 3);
      const px = fx + 26;
      const py = fy + 26;
      const pw = fwid - 52;
      const ph = fh - 52;
      const gold = g.createLinearGradient(px, py, px + pw, py + ph);
      gold.addColorStop(0, '#8f7030'); // antique bronze-gold ground, so the brighter gold relief stands out
      gold.addColorStop(1, '#5c4519');
      g.fillStyle = gold;
      g.fillRect(px, py, pw, ph);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(px, py, pw, 4);
      g.fillRect(px, py, 4, ph);
      m.fillStyle = '#fff';
      m.fillRect(px, py, pw, ph);
      panels.push([px + pw * 0.06, py + ph * 0.06, pw * 0.88, ph * 0.88]);
      // Carved band on the base moulding.
      for (let x = x0 + 10; x < x0 + fw - 20; x += 28) carve(() => g.rect(x, yAt(0.17), 18, yAt(0.14) - yAt(0.17)), 2);
      // Feet at the corners: the dark gap under the skirt between them, with an arched top.
      // The gap is cut out by the alphaMap; the dark fill stays as a shaded edge round the cut.
      for (const [ctx, col] of [[g, 'rgba(18,18,16,0.88)'], [a, '#000']]) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x0 + fw * 0.2, H);
        ctx.lineTo(x0 + fw * 0.2, yAt(0.04));
        ctx.quadraticCurveTo(cx, yAt(0.12), x0 + fw * 0.8, yAt(0.04));
        ctx.lineTo(x0 + fw * 0.8, H);
        ctx.fill();
      }
    }
  } else {
    ridge(yAt(0.8));
    ridge(yAt(0.76));
    ridge(yAt(0.38));
    ridge(yAt(0.12));
    // Rolled rim: shading across the roll.
    const rim = g.createLinearGradient(0, yAt(1), 0, yAt(0.8));
    rim.addColorStop(0, 'rgba(0,0,0,0.25)');
    rim.addColorStop(0.35, 'rgba(255,255,255,0.22)');
    rim.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = rim;
    g.fillRect(0, yAt(1), W, yAt(0.8) - yAt(1));
    // Key fret on the foot, cut into the stone.
    g.strokeStyle = 'rgba(30,30,28,0.55)';
    g.lineWidth = 4;
    const fy = yAt(0.1);
    for (let x = 0; x < W; x += 40) {
      g.beginPath();
      g.moveTo(x, fy + 30);
      g.lineTo(x, fy + 4);
      g.lineTo(x + 30, fy + 4);
      g.lineTo(x + 30, fy + 22);
      g.lineTo(x + 12, fy + 22);
      g.lineTo(x + 12, fy + 12);
      g.stroke();
    }
    // Lotus petals round the lower belly.
    for (let x = 0; x < W; x += 64) {
      carve(() => {
        g.moveTo(x, yAt(0.14));
        g.quadraticCurveTo(x + 4, yAt(0.32), x + 32, yAt(0.35));
        g.quadraticCurveTo(x + 60, yAt(0.32), x + 64, yAt(0.14));
      });
    }
    // Four dark panels with gold frames; a lion mask on each seam between panels.
    const pw = W / 4;
    const pnl = pw * 0.5;
    const top = yAt(0.745);
    const bot = yAt(0.4);
    const lion = (mx, my) => {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.beginPath();
        g.arc(mx + Math.cos(a) * 40, my + Math.sin(a) * 40, 13, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.beginPath();
        g.arc(mx + Math.cos(a) * 40 + 3, my + Math.sin(a) * 40 + 4, 9, 0, Math.PI * 2);
        g.fill();
      }
      const face = g.createRadialGradient(mx - 10, my - 10, 4, mx, my, 32);
      face.addColorStop(0, '#d6d8d3');
      face.addColorStop(1, '#7d807b');
      g.fillStyle = face;
      g.beginPath();
      g.arc(mx, my, 30, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(20,20,18,0.6)';
      for (const ex of [-11, 11]) {
        g.beginPath();
        g.ellipse(mx + ex, my - 6, 5, 3, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.beginPath();
      g.ellipse(mx, my + 12, 10, 5, 0, 0, Math.PI * 2);
      g.fill();
    };
    for (let i = 0; i < 4; i++) {
      const x0 = i * pw + (pw - pnl) / 2;
      g.fillStyle = P.rim;
      g.beginPath();
      g.roundRect(x0, top, pnl, bot - top, 22);
      g.fill();
      g.strokeStyle = P.ink;
      g.lineWidth = 6;
      g.stroke();
      m.strokeStyle = '#fff';
      m.lineWidth = 6;
      m.beginPath();
      m.roundRect(x0, top, pnl, bot - top, 22);
      m.stroke();
      panels.push([x0 + pnl * 0.06, top + (bot - top) * 0.07, pnl * 0.88, (bot - top) * 0.86]);
      lion(i * pw, (top + bot) / 2);
    }
    lion(W, (top + bot) / 2); // the seam at x = 0 wraps to x = W
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const metal = new THREE.CanvasTexture(mc);
  P.motifs.forEach((name, k) => {
    const img = new Image();
    img.onload = () => {
      // White silhouette of the motif for the metal mask.
      const sil = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const sg = sil.getContext('2d');
      sg.drawImage(img, 0, 0);
      sg.globalCompositeOperation = 'source-in';
      sg.fillStyle = '#fff';
      sg.fillRect(0, 0, img.width, img.height);
      for (let i = k; i < panels.length; i += P.motifs.length) {
        const [x, y, w, h] = panels[i];
        const sc = Math.min(w / img.width, h / img.height);
        const box = [x + (w - img.width * sc) / 2, y + (h - img.height * sc) / 2, img.width * sc, img.height * sc];
        g.drawImage(img, ...box);
        m.drawImage(sil, ...box);
      }
      map.needsUpdate = true;
      metal.needsUpdate = true;
    };
    img.src = asset(`/pots/${name}.webp`);
  });
  return { map, metal, alpha: ac && new THREE.CanvasTexture(ac) };
}

// Returns the soil height and inner radius.
function buildPot(THREE, group, P, env, rand) {
  const hex = P.shape === 'hex';
  const geo = new THREE.LatheGeometry(P.prof.map(([r, y]) => new THREE.Vector2(r * P.r, y * P.h)), hex ? 6 : 72, hex ? -Math.PI / 6 : 0);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let k = 0; k < pos.count; k++) uv.setY(k, pos.getY(k) / P.h);
  const { map, metal, alpha } = stoneTexture(THREE, P);
  const mat = new THREE.MeshStandardMaterial({
    map, bumpMap: map, bumpScale: 3, metalnessMap: metal, metalness: 1, roughness: 0.72, flatShading: hex, envMap: env, envMapIntensity: 0.6,
    ...(alpha && { alphaMap: alpha, alphaTest: 0.5 }),
  });
  const pot = new THREE.Mesh(geo, mat);
  pot.position.y = FLOOR;
  pot.castShadow = pot.receiveShadow = true;
  group.add(pot);
  const soilY = FLOOR + P.h * 0.92;
  const soilR = P.r * 0.86;
  const soil = new THREE.Mesh(new THREE.CircleGeometry(soilR, hex ? 6 : 48), new THREE.MeshStandardMaterial({ map: soilTexture(THREE, rand), roughness: 1 }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = soilY;
  soil.receiveShadow = true;
  group.add(soil);
  return { soilY, soilR };
}

const builds = {};
const buildFor = (s) =>
  (builds[s.id] ??= async (THREE, pivot, fixed, env) => {
    const t0 = performance.now();
    const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
    const rand = rng(s.seed);
    const F = s.trunk ? { ...FORMS[s.form], trunk: { ...FORMS[s.form].trunk, r: FORMS[s.form].trunk.r * s.trunk } } : FORMS[s.form];
    const P = POTS[TREE_STYLES.find((t) => t.id === s.id)?.pot ?? 'da'];
    const { soilY, soilR } = buildPot(THREE, pivot, P, env, rand);
    const [branches, filler] = growSkeleton(THREE, rand, F);

    // Fit the crown into the frame; the trunk base sits in the pot centre (growSkeleton centred the crown over it).
    const tips = branches.filter((b) => b.level === F.levels).map((b) => b.curve.points.at(-1));
    const cx = tips.reduce((a, p) => a + p.x, 0) / tips.length;
    const cz = tips.reduce((a, p) => a + p.z, 0) / tips.length;
    let maxY = 0;
    let maxR = 0;
    for (const b of branches) for (const p of b.curve.points) {
      maxY = Math.max(maxY, p.y);
      maxR = Math.max(maxR, Math.hypot(p.x - cx, p.z - cz));
    }
    const S = Math.min((CROWN_TOP - soilY) / maxY, CROWN_R / maxR);
    const tree = new THREE.Group();
    tree.scale.setScalar(S);
    tree.position.set(0, soilY - 0.01, 0);
    pivot.add(tree);

    const wood = branches.map((b) => taperedTube(THREE, b, rand, s, 1 / S, b.level === 0 ? F.flare : 0));

    // Surface roots: from low on the trunk, arching over the soil and diving in near the rim. Built in tree-local units.
    for (let i = 0; i < F.roots; i++) {
      const a = (i / F.roots) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const reach = (soilR * 0.92 * (0.6 + 0.35 * rand())) / S;
      const r0 = (F.trunk.r * 0.75) / S;
      const pts = [
        dir.clone().multiplyScalar(r0 * 0.3).setY(0.07 / S),
        dir.clone().multiplyScalar(r0 * 1.2).setY(0.035 / S),
        dir.clone().multiplyScalar(reach * 0.6).setY(0.012 / S).add(new THREE.Vector3(rand() - 0.5, 0, rand() - 0.5).multiplyScalar(0.02 / S)),
        dir.clone().multiplyScalar(reach).setY(-0.004 / S),
      ];
      wood.push(taperedTube(THREE, { curve: new THREE.CatmullRomCurve3(pts), r0: 0.016 + 0.008 * rand(), r1: 0.004, level: 1 }, rand, s, 1 / S));
    }
    // Bark and filler boughs take their own rng: rand's order places the flowers, and so anchors.json.
    const rand2 = rng(s.seed);
    for (const b of filler) wood.push(taperedTube(THREE, b, rand2, s, 1 / S));
    const barkMap = barkTexture(THREE, rand2);
    const woodMesh = new THREE.Mesh(mergeGeometries(wood), new THREE.MeshStandardMaterial({ vertexColors: true, map: barkMap, bumpMap: barkMap, bumpScale: 4, roughness: 0.9 }));
    woodMesh.castShadow = woodMesh.receiveShadow = true;
    tree.add(woodMesh);

    // Flowers, buds and leaves in clusters at nodes along the outer branches, facing out from the twig, the crown and up.
    const items = { flower: [], bud: [], leaf: [] };
    const up = new THREE.Vector3(0, 1, 0);
    const out = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const dress = (rand) => (b) => {
      if (b.level < F.flowerFrom) return;
      const nodes = Math.max(1, Math.round(((b.curve.getLength() * S) / F.node) * s.density));
      for (let i = 0; i < nodes; i++) {
        const t = Math.min(1, (i + 0.5 + (rand() - 0.5) * 0.6) / nodes);
        const p = b.curve.getPointAt(t);
        const tan = b.curve.getTangentAt(t);
        out.set(p.x - cx, 0, p.z - cz);
        if (out.lengthSq() > 1e-8) out.normalize();
        const k = s.cluster[0] + Math.floor(rand() * (s.cluster[1] - s.cluster[0] + 1));
        for (let j = 0; j < k; j++) {
          dir.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
          dir.addScaledVector(tan, -dir.dot(tan) * 0.8).addScaledVector(out, 0.55).addScaledVector(up, 0.55).normalize();
          const r = rand();
          const kind = r < s.leafShare ? 'leaf' : r < s.leafShare + s.budShare ? 'bud' : 'flower';
          items[kind].push({ p, n: dir.clone(), roll: rand() * Math.PI * 2, s: 0.8 + 0.4 * rand() });
        }
      }
    };
    branches.forEach(dress(rand));
    const world = (it) => it.p.clone().multiplyScalar(S).add(tree.position);
    const pts = items.flower.map(world); // before the filler's, so ornaments keep their spots
    filler.forEach(dress(rand2));
    const box = new THREE.Box3().setFromPoints(pts);
    const mid = box.getCenter(new THREE.Vector3());
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    // How far out in the crown a spot is: 0 = centre, about 1 = surface.
    const reach = (p) => Math.hypot((p.x - mid.x) / half.x, (p.y - mid.y) / half.y, (p.z - mid.z) / half.z);

    const zAxis = new THREE.Vector3(0, 0, 1);
    const q = new THREE.Quaternion();
    const roll = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const sc = new THREE.Vector3();
    const tint = new THREE.Color();
    const deep = new THREE.Color(s.petal[0]);
    const thin = thinMaterial(THREE);
    const instanced = (geo, list, size) => {
      const mesh = new THREE.InstancedMesh(geo, thin, list.length);
      list.forEach((it, i) => {
        q.setFromUnitVectors(zAxis, it.n).multiply(roll.setFromAxisAngle(zAxis, it.roll));
        mesh.setMatrixAt(i, m.compose(it.p, q, sc.setScalar((size * it.s) / S)));
        // Less light reaches the inside of the crown: darker there, and deeper in colour from bouncing between petals.
        const inside = 1 - THREE.MathUtils.smoothstep(reach(world(it)), 0.3, 0.95);
        mesh.setColorAt(i, tint.setScalar(1).lerp(deep, 0.35 * inside + 0.2 * rand() ** 2).multiplyScalar((0.9 + 0.1 * rand()) * (1 - 0.35 * inside)));
      });
      mesh.receiveShadow = true;
      tree.add(mesh);
      return mesh;
    };
    // Flowers at different stages: most open flat, one in five half open, one in five bent back.
    [0.75, -0.2, 0.05].forEach((tilt, k) => instanced(flowerGeometry(THREE, s, rand, mergeGeometries, tilt), items.flower.filter((_, i) => Math.min(i % 5, 2) === k), s.size));
    instanced(budGeometry(THREE, s, mergeGeometries), items.bud, s.size * 0.8);
    instanced(leafGeometry(THREE, s).rotateX(Math.PI / 2), items.leaf, s.size * 1.7);
    // Each flower casts its shadow as one plain disc, a few triangles instead of over a hundred. Layer 1: seen by the sun only (Three3D).
    const discs = instanced(new THREE.CircleGeometry(0.8, 5).translate(0, 0, s.stalkLen + 0.2), items.flower, s.size);
    discs.castShadow = true;
    discs.layers.set(1);

    // Hanging spots for wish ornaments (pivot space, world units): flowers on the outside of the crown, picked farthest-first
    // so any first N are spread over the whole crown.
    const outer = pts.filter((p) => reach(p) > 0.55);
    const near = new Float32Array(outer.length).fill(Infinity);
    let cur = outer.reduce((best, p, i) => (p.y > outer[best].y ? i : best), 0);
    const spots = [];
    while (spots.length < Math.min(MAX_ANCHORS, outer.length)) {
      const a = outer[cur];
      spots.push([a.x, a.y, a.z].map((v) => +v.toFixed(4)));
      let far = 0;
      outer.forEach((p, i) => {
        near[i] = Math.min(near[i], p.distanceToSquared(a));
        if (near[i] > near[far]) far = i;
      });
      cur = far;
    }
    ANCHORS[s.id] = spots;
    if (process.env.NODE_ENV !== 'production') {
      window.__anchors = ANCHORS; // to regenerate anchors.json: copy(JSON.stringify(__anchors)) after every style was shown
      if (JSON.stringify(spots) !== JSON.stringify(PRE[s.id])) console.warn(`[Blossom3D] anchors.json is stale for ${s.id}; regenerate it`);
    }

    fixed.add(contactShadow(THREE, 0.75, FLOOR - 0.002));

    // Petals: a few lying on the soil, more drifting down from the crown and recycled at the floor (in `fixed`, so dragging does not fling them).
    const petal = petalGeometry(THREE, s.shape, 0.3, [0.4, 0.75, 1]).translate(0, -0.5, 0);
    paint(THREE, petal, () => new THREE.Color(s.petal[1]).lerp(new THREE.Color(s.petal[0]), 0.45));
    const fallen = new THREE.InstancedMesh(petal, thin, 30);
    fallen.receiveShadow = true;
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2;
      const rr = soilR * Math.sqrt(rand()) * 0.92;
      q.setFromEuler(new THREE.Euler(-Math.PI / 2 + (rand() - 0.5) * 0.4, 0, rand() * 6.3));
      fallen.setMatrixAt(i, m.compose(new THREE.Vector3(Math.sin(a) * rr, soilY + 0.002, Math.cos(a) * rr), q, sc.setScalar(0.016)));
    }
    pivot.add(fallen);

    const FALL = 36;
    const falling = new THREE.InstancedMesh(petal, thin, FALL);
    const drift = Array.from({ length: FALL }, () => ({
      x: (rand() - 0.5) * 0.8, z: (rand() - 0.5) * 0.5, y: FLOOR + rand() * (CROWN_TOP - FLOOR),
      vy: 0.035 + 0.03 * rand(), sway: 0.02 + 0.03 * rand(), f: 0.8 + rand(), ph: rand() * 6.3, spin: 1 + 2 * rand(),
    }));
    fixed.add(falling);
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const size = new THREE.Vector3().setScalar(0.017);
    let last;
    const fall = (t) => {
      const dt = last === undefined ? 0 : Math.min(0.1, (t - last) / 1000);
      last = t;
      const sec = t / 1000;
      drift.forEach((d, i) => {
        d.y -= d.vy * dt;
        if (d.y < FLOOR) {
          d.y = CROWN_TOP - 0.1 * rand();
          d.x = (rand() - 0.5) * 0.8;
        }
        pos.set(d.x + Math.sin(sec * d.f + d.ph) * d.sway, d.y, d.z + Math.cos(sec * d.f * 0.7 + d.ph) * d.sway);
        q.setFromEuler(e.set(sec * d.spin + d.ph, sec * d.spin * 0.6, d.ph));
        falling.setMatrixAt(i, m.compose(pos, q, size));
      });
      falling.instanceMatrix.needsUpdate = true;
    };
    fall(0);
    if (process.env.NODE_ENV !== 'production') console.info(`[Blossom3D] ${s.id}: ${branches.length} + ${filler.length} branches, ${items.flower.length} flowers, ${items.bud.length} buds, ${items.leaf.length} leaves, built in ${Math.round(performance.now() - t0)} ms`);
    return fall;
  });

const ANCHORS = {};
// The same spots measured ahead of time (they depend only on the seeded growth), so the 2D view can place ornaments
// without building the model at all.
const PRE = anchorsJson;
// Without WebGL there is no model to measure: spread the spots over a dome where crowns usually are.
const DOME = Array.from({ length: MAX_ANCHORS }, (_, i) => {
  const y = 0.5 + ((0.5 + i * 0.7548776662) % 1) * 0.5;
  const a = ((0.5 + i * 0.569840291) % 1) * Math.PI * 2;
  const r = 0.38 * Math.sqrt(Math.max(0, 1 - ((y - 0.72) / 0.3) ** 2));
  return [Math.sin(a) * r, y, Math.cos(a) * r];
});
// [x, y, z] spots in the model's turning frame, filled once the model is built (after onReady).
// A model spot [x, y, z] (world units) to the tree box: top/left in %, z = depth -1 back .. 1 front. Three3D frames the 3:4
// box as world y 1.175 (top) .. -0.075 and x ±0.46875; turning by rot is three.js's rotation.y. reach = the widest spot.
export function toBox([x, y, z], rot, reach) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { top: ((1.175 - y) / 1.25) * 100, left: 50 + ((x * c + z * s) / 0.9375) * 100, z: (z * c - x * s) / reach };
}

export const anchorsFor = (style) => ANCHORS[style] ?? PRE[style] ?? DOME;

// Every tree stands in its own style's pot (TREE_STYLES in catalog), also older trees saved with another pot.
export default function Blossom3D({ style, rot, onReady }) {
  const s = BLOSSOM_STYLES.find((b) => b.id === style) ?? BLOSSOM_STYLES[0];
  return <Three3D rot={rot} build={buildFor(s)} onReady={onReady} />;
}
