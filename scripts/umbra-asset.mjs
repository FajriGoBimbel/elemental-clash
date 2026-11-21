// Enhance model dasar elf-assassin-base.glb menjadi aset Umbra (CR-003 Bagian 6): palet Bayangan, rune menyala di
// pelindung lengan, sepatu bot dirampingkan, bilah rapier dipertebal, belati diperbesar, mesh di-index, material diberi
// nama, lalu dikompres (kuantisasi + meshopt). Pakai: node scripts/umbra-asset.mjs  → public/models/umbra.glb
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { weld, quantize, reorder, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const SRC = process.argv[2] || 'elf-assassin-base.glb', OUT = process.argv[3] || 'public/models/umbra.glb';
const lin = h => [h >> 16, h >> 8 & 255, h & 255].map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const key = v => v.map(x => Math.round(x * 255)).join(',');
// warna asli (linear ×255) → warna baru (sRGB). Yang tidak disebut tetap.
const PAL = {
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
};
const MAT = { body: 'umbra-skin', 'rapier-body': 'umbra-metal', stiletto: 'umbra-metal' };

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(SRC), root = doc.getRoot();
const mats = {};
const mat = name => mats[name] ??= doc.createMaterial(name).setRoughnessFactor(name === 'umbra-metal' ? .35 : .85).setMetallicFactor(name === 'umbra-metal' ? .4 : 0).setDoubleSided(name === 'umbra-cloth');

for (const n of root.listNodes()) {
  const mesh = n.getMesh(); if (!mesh) continue; const name = n.getName();
  mesh.setName(name);
  for (const p of mesh.listPrimitives()) {
    p.setMaterial(mat(MAT[name] || 'umbra-cloth'));
    const col = p.getAttribute('COLOR_0'), pos = p.getAttribute('POSITION'), pal = PAL[name] || {};
    const map = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, lin(v)]));
    const v = [], q = [];
    for (let i = 0; i < col.getCount(); i++) { const k = key(col.getElement(i, v)); if (map[k]) col.setElement(i, map[k]); }
    // proporsi: sepatu bot dirampingkan 18% di sekitar titik tengah tiap kaki
    if (name === 'garment-boots') {
      for (const s of [1, -1]) {
        let cx = 0, cz = 0, n0 = 0;
        for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); if (Math.sign(q[0]) === s) { cx += q[0]; cz += q[2]; n0++; } }
        cx /= n0; cz /= n0;
        for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); if (Math.sign(q[0]) === s) pos.setElement(i, [cx + (q[0] - cx) * .82, q[1], cz + (q[2] - cz) * .82]); }
      }
    }
    // bilah rapier (warna baja, di atas pelindung tangan) dipertebal ±2× agar terbaca di layar HP
    if (name === 'rapier-body') {
      const blade = i => key(col.getElement(i, v)) === key(lin(0xdcd6f5));
      let cx = 0, cz = 0, n0 = 0;
      for (let i = 0; i < pos.getCount(); i++) if (blade(i)) { pos.getElement(i, q); if (q[1] > .3) { cx += q[0]; cz += q[2]; n0++; } }
      cx /= n0; cz /= n0;
      for (let i = 0; i < pos.getCount(); i++) if (blade(i)) { pos.getElement(i, q); if (q[1] > .25) pos.setElement(i, [cx + (q[0] - cx) * 2.1, q[1], cz + (q[2] - cz) * 2.1]); }
    }
    if (name === 'stiletto') for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, q); pos.setElement(i, q.map(x => x * 1.3)); }
  }
}
for (const m of root.listMaterials()) if (!Object.values(mats).includes(m)) m.dispose();
// posisi tetap float (outline mendorong verteks sepanjang normal dalam satuan meter); normal/warna/bobot dikuantisasi
await doc.transform(dedup(), weld(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ pattern: /^(NORMAL|COLOR_0|JOINTS_0|WEIGHTS_0)$/ }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(OUT, doc);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
const { statSync } = await import('node:fs');
console.log(`${OUT}: ${(statSync(OUT).size / 1024).toFixed(0)} KB, ${Math.round(tris)} segitiga, ${root.listMeshes().length} mesh, material ${root.listMaterials().map(m => m.getName()).join(', ')}`);
