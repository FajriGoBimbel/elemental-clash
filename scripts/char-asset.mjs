// Enhance model dasar GLB menjadi aset karakter (CR-003 Umbra, CR-004 Grikk, CR-005 Raka, CR-006 Ulrak): palet warna verteks per mesh, penyesuaian
// bentuk (sepatu bot, bilah, skala senjata), mesh di-index, material diberi nama `<id>-skin/cloth/metal`, lalu dikompres
// (kuantisasi + meshopt). Posisi tetap float karena outline mendorong verteks sepanjang normal dalam satuan meter.
// Pakai: node scripts/char-asset.mjs [id ...]   (tanpa argumen = semua) → public/models/<id>.glb
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, quantize, reorder, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { statSync } from 'node:fs';

const lin = h => [h >> 16, h >> 8 & 255, h & 255].map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const key = v => v.map(x => Math.round(x * 255)).join(',');
/** Warna "menyala" (dipakai mata & cairan racun): GlbRig memberi emissive pada verteks berwarna ini. Harus sama dengan GLOW di glbrig.ts. */
const GLOW = 0xd8ff3a;

/** Skala titik di sekitar sumbu tegak (x/z) titik tengah verteks yang memenuhi `sel`. */
function slim(pos, sel, k) {
  const q = []; let cx = 0, cz = 0, n = 0;
  for (let i = 0; i < pos.getCount(); i++) if (sel(i)) { pos.getElement(i, q); cx += q[0]; cz += q[2]; n++; }
  if (!n) return; cx /= n; cz /= n;
  for (let i = 0; i < pos.getCount(); i++) if (sel(i)) { pos.getElement(i, q); pos.setElement(i, [cx + (q[0] - cx) * k, q[1], cz + (q[2] - cz) * k]); }
}
/** Ubah tiap verteks: fn(x, y, z) → [x, y, z] (bentuk) */
const each = (pos, fn) => { const q = []; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); pos.setElement(i, fn(q[0], q[1], q[2])); } };
/** Warnai verteks menurut posisi: fn(x, y, z) → warna sRGB atau null (tetap) */
const paint = (pos, col, fn) => { const q = []; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); const c = fn(q[0], q[1], q[2]); if (c != null) col.setElement(i, lin(c)); } };
/** Hapus segitiga (mesh belum di-index: tiap 3 verteks berurutan) yang memenuhi fn(cx, cy, cz) dengan meruntuhkannya ke satu titik. */
const cull = (pos, fn) => { const a = [], b = [], c = []; for (let i = 0; i + 2 < pos.getCount(); i += 3) { pos.getElement(i, a); pos.getElement(i + 1, b); pos.getElement(i + 2, c); if (fn((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3)) { pos.setElement(i + 1, a); pos.setElement(i + 2, a); } } };
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump = (c, r, x) => 1 - smoothstep(0, 1, Math.abs(x - c) / r);
const scale = (pos, k) => { const q = []; for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); pos.setElement(i, q.map(x => x * k)); } };

// warna asli (linear ×255, lihat COLOR_0) → warna baru (sRGB). Yang tidak disebut tetap.
const CHARS = {
  umbra: {
    src: 'elf-assassin-base.glb',
    pal: {
      'garment-coat': { '12,17,34': 0x3b2d5e, '3,4,8': 0x1d1530, '18,25,48': 0x6a4fa3, '5,7,14': 0x2a1f44 },
      'garment-hood': { '12,17,34': 0x3b2d5e, '3,4,8': 0x1d1530 },
      'garment-trousers': { '4,6,10': 0x1f1a2b },
      'garment-belt': { '34,22,13': 0x2b2236, '17,11,7': 0x17121f, '82,80,80': 0xc86bff },
      'garment-pouches': { '55,36,27': 0x3a2f48, '82,80,80': 0xb9b0d6 },
      'garment-bracers': { '55,36,27': 0x2b2340, '17,11,7': 0xc86bff }, // pita gelap → rune magenta
      'garment-boots': { '38,23,13': 0x2a2233, '12,8,5': 0x17121f, '8,5,4': 0x120e18 },
      'garment-hair': { '10,11,13': 0xd6d9ec }, // perak: wajah terbaca di arena gelap
      'rapier-body': { '14,18,22': 0xdcd6f5, '80,24,4': 0x4a3a78, '96,50,9': 0xc86bff, '24,37,57': 0x8e6ad8 },
      stiletto: { '8,10,12': 0xdcd6f5, '108,99,81': 0x3a2f48, '202,194,181': 0xc86bff },
    },
    shape: {
      'garment-boots': (pos) => { for (const s of [1, -1]) { const q = []; slim(pos, i => Math.sign(pos.getElement(i, q)[0]) === s, .82); } }, // sepatu bot dirampingkan 18%
      // bilah rapier (warna baja, di atas pelindung tangan) dipertebal ±2× agar terbaca di layar HP
      'rapier-body': (pos, col) => { const v = [], q = [], b = key(lin(0xdcd6f5)); slim(pos, i => key(col.getElement(i, v)) === b && pos.getElement(i, q)[1] > .25, 2.1); },
      stiletto: pos => scale(pos, 1.3),
    },
  },
  grikk: {
    src: 'goblin-assassin-base.glb',
    pal: {
      // kulit hijau goblin lebih cerah, bayangan kebiruan; mata menyala
      body: { '78,82,41': 0x7cc04a, '45,48,19': 0x4a8a52, '255,226,50': GLOW, '97,73,49': 0x5a3a2a },
      // tudung & mantel hijau lumut gelap, jahitan kuning asam
      'garment-hood': { '92,93,99': 0x4a5a2e, '71,72,78': 0x3a4824, '56,57,62': 0x2c381c, '95,95,97': 0xa8d335 },
      'garment-mantle': { '92,93,99': 0x4a5a2e, '71,72,78': 0x3a4824, '56,57,62': 0x2c381c, '41,42,46': 0x232d16, '95,95,97': 0xa8d335 },
      // tunik & cawat: tambalan ungu racun
      'garment-tunic': { '65,66,29': 0x5b4a30, '69,37,29': 0x6b3fa0, '51,29,22': 0x4a2a78, '119,92,57': 0xa8d335, '78,82,41': 0x7cc04a },
      'garment-loincloth': { '76,41,27': 0x5b2f86, '57,31,20': 0x40205e, '58,61,26': 0x3e4a2a, '156,118,74': 0xa8d335 },
      'garment-shorts': { '30,28,14': 0x2a2a1e },
      // belati: bilah kehijauan dengan cairan racun menyala di pangkal
      stiletto: { '8,10,12': 0xcfe8b0, '108,99,81': 0x40205e, '202,194,181': GLOW },
    },
    shape: { stiletto: pos => scale(pos, 1.6) },
  },
  // Raka: model dasar perempuan berkorset → pria berjaket hoodie (pengganti pahat ulang artist, lihat CR-005 Bagian 6)
  raka: {
    src: 'human-assassin-base.glb',
    drop: ['garment-harness', 'garment-capelet', 'garment-back-panel', 'garment-pauldrons'], // korset, harness, capelet dibuang
    pal: {
      body: { '194,144,112': 0xd09a74, '128,87,63': 0xb98463, '4,3,2': 0x8a5a40 }, // kulit sawo matang; bibir & garis mata (kesan riasan) disamakan dengan kulit
      'garment-hood': { '38,39,45': 0x23232b, '8,6,6': 0x15151a, '95,22,34': 0x9e1b2f }, // tudung hoodie: luar arang, dalam merah tua
      'garment-collar': { '46,47,51': 0x23232b, '25,25,27': 0x9e1b2f }, // leher hoodie + tali tudung merah
      'garment-mask': { '25,25,27': 0x2a2a32 },
      'garment-trousers': { '27,28,34': 0x3a3a44 }, // jogger abu gelap
      'garment-knee-pads': { '41,42,48': 0x4f4f5c },
      'garment-gloves': { '51,38,34': 0x2a2a30, '26,19,17': 0x151518 }, // sarung tangan tanpa jari hitam
      'garment-hair': { '9,9,11': 0x1c1612 },
      stiletto: { '8,10,12': 0xd8dbe2, '108,99,81': 0x9e1b2f, '202,194,181': 0xd8dbe2 }, // pegangan berlilit merah
    },
    shape: {
      // rompi berkorset → jaket hoodie: dada diratakan, pinggang diluruskan, badan sedikit longgar
      'garment-jerkin': (pos, col) => {
        each(pos, (x, y, z) => {
          if (y > 1.12 && y < 1.33 && z > .085) z = .085 + (z - .085) * .3; // dada rata
          const ax = Math.abs(x), inner = 1 - smoothstep(.22, .3, ax);
          x *= 1 + .3 * bump(1.05, .13, y) * inner; // pinggang tidak lagi ramping
          const k = 1 + .08 * inner * smoothstep(.88, .95, y); x *= k; z = .01 + (z - .01) * k; // longgar
          return [x, y, z];
        });
        paint(pos, col, (x, y, z) => {
          const ax = Math.abs(x);
          if (y < .97) return 0x2e2e38; // ujung jaket rajut
          if (z > .04 && ax < .004 && y < 1.36) return 0x4a4a56; // ritsleting (tipis, gelap: segitiga besar memudarkannya)
          if (z > .05 && ax < .12 && y > .98 && y < 1.08) return 0x1a1a21; // kantong kanguru
          if (ax > .42) return 0x2e2e38; // manset
          if (ax > .3 && ax < .32 && y > 1.27) return 0x9e1b2f; // garis lengan
          return 0x23232b;
        });
      },
      'garment-bracers': (pos, col) => paint(pos, col, (x) => Math.abs(x) > .565 && Math.abs(x) < .59 ? 0xd8dce6 : 0x2e2e38), // manset + garis reflektif
      // pinggul dirampingkan & bokong diratakan, kaki jogger lebih longgar
      'garment-trousers': pos => each(pos, (x, y, z) => [x * (y > .82 ? .9 : 1.06), y, y > .76 && y < .98 && z < -.085 ? -.085 + (z + .085) * .35 : z]),
      'garment-hair': pos => cull(pos, (x, y) => y < 1.53), // rambut panjang → pendek (sisanya tertutup tudung)
      body: pos => each(pos, (x, y, z) => [Math.abs(x) < .1 && y > 1.45 && y < 1.53 ? x * 1.12 : x, y, z]), // rahang lebih lebar
      // sepatu bot → sneakers tinggi: sol putih, aksen merah
      'garment-boots': (pos, col) => paint(pos, col, (x, y) => y < .035 ? 0xf2f2f2 : null),
      stiletto: pos => scale(pos, 1.5),
    },
    palAfter: { 'garment-boots': { '27,22,22': 0x23232b, '20,22,26': 0x9e1b2f, '4,4,6': 0x111114 } },
  },
  // Ulrak: orc pemburu. Kulit lebih cerah agar terbaca di arena gelap, bulu serigala abu-perak, aksen mint (Angin) di busur & panah
  ulrak: {
    src: 'orc-hunter-base.glb',
    pal: {
      body: { '39,46,41': 0x6e9a4e, '27,32,29': 0x5c8343, '24,29,25': 0x557a3c, '22,27,23': 0x4a6c35 },
      'garment-tunic': { '25,41,20': 0x2f5f52, '12,19,10': 0x1f4038, '39,46,41': 0x6e9a4e },
      'garment-trousers': { '26,22,10': 0x5a4630 },
      'garment-pelt': { '96,88,79': 0xc4c6c9, '70,64,56': 0x9ea2a8, '26,23,20': 0x5a5e66 },
      'garment-boots': { '96,88,79': 0xc4c6c9, '70,64,56': 0x9ea2a8, '26,23,20': 0x5a5e66 },
      'bow-body': { '14,18,22': 0xe6f2ec, '80,24,4': 0x6fe3b8 }, // tali busur terang, lilitan pegangan mint
      'arrow-body': { '32,59,11': 0x6fe3b8, '70,9,9': 0xeef9f6, '67,58,47': 0xb8c0c8 }, // bulu panah mint & putih, mata panah baja
    },
    shape: {},
  },
};

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CHARS)) {
  const cfg = CHARS[id], doc = await io.read(cfg.src), root = doc.getRoot(), mats = {};
  const mat = kind => mats[kind] ??= doc.createMaterial(`${id}-${kind}`).setRoughnessFactor(kind === 'metal' ? .35 : .85).setMetallicFactor(kind === 'metal' ? .4 : 0).setDoubleSided(kind === 'cloth');
  for (const n of root.listNodes()) {
    const mesh = n.getMesh(); if (!mesh) continue; const name = n.getName();
    if (cfg.drop?.includes(name)) { n.setMesh(null); continue; }
    mesh.setName(name);
    for (const p of mesh.listPrimitives()) {
      p.setMaterial(mat(name === 'body' ? 'skin' : name === 'stiletto' || name === 'rapier-body' ? 'metal' : 'cloth'));
      const col = p.getAttribute('COLOR_0'), pos = p.getAttribute('POSITION');
      const map = Object.fromEntries(Object.entries(cfg.pal[name] || {}).map(([k, v]) => [k, lin(v)])), v = [];
      const after = Object.fromEntries(Object.entries(cfg.palAfter?.[name] || {}).map(([k, v]) => [k, lin(v)]));
      for (let i = 0; i < col.getCount(); i++) { const k = key(col.getElement(i, v)); if (map[k]) col.setElement(i, map[k]); }
      cfg.shape[name]?.(pos, col);
      for (let i = 0; i < col.getCount(); i++) { const k = key(col.getElement(i, v)); if (after[k]) col.setElement(i, after[k]); }
    }
  }
  for (const m of root.listMaterials()) if (!Object.values(mats).includes(m)) m.dispose();
  await doc.transform(dedup(), weld(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0|JOINTS_0|WEIGHTS_0)$/ }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const out = `public/models/${id}.glb`; await io.write(out, doc);
  let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  console.log(`${out}: ${(statSync(out).size / 1024).toFixed(0)} KB, ${Math.round(tris)} segitiga, ${root.listMeshes().length} mesh, material ${root.listMaterials().map(m => m.getName()).join(', ')}, animasi ${root.listAnimations().map(a => a.getName()).join('/')}`);
}
