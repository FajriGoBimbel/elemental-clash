// Karakter dari model GLB (CR-003 Umbra, CR-004 Grikk). Rangka prosedural CharModel tetap menjadi "penggerak" tak terlihat:
// tiap frame orientasi tulangnya disalin ke tulang GLB lewat pencocokan basis (arah tulang + arah depan), jadi semua
// pose & animasi yang ada otomatis berlaku tanpa animasi baru. Material diganti toon + outline seperti karakter lain.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const URLS: Record<string, string> = { umbra: 'models/umbra.glb', grikk: 'models/grikk.glb', raka: 'models/raka.glb', ulrak: 'models/ulrak.glb' };
const cache = new Map<string, GLTF>();
/** Memuat semua model GLB karakter sekali (dipanggil sebelum potret dibuat). Gagal = karakter tetap tampil prosedural. */
export async function loadModels() {
  const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(Object.entries(URLS).map(async ([id, u]) => {
    try { cache.set(id, await ld.loadAsync(import.meta.env.BASE_URL + u)); } catch (e) { console.warn('model', id, e); }
  }));
}
export const hasModel = (id: string) => cache.has(id);

/** Simpul rangka penggerak (CharModel) yang ditiru. */
export interface Driver { pelvis: THREE.Object3D; spine: THREE.Object3D; head: THREE.Object3D; arms: THREE.Object3D[][]; legs: THREE.Object3D[][] }

const OUT_W = .011;
/** Warna verteks "menyala" (mata, cairan racun) dari scripts/char-asset.mjs (#d8ff3a, linear ±0,69/1,0/0,04). */
function glowShader(m: THREE.Material) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef USE_COLOR
        totalEmissiveRadiance += vColor.rgb * step(.9, vColor.g) * step(.5, vColor.r) * step(vColor.b, .15) * .9;
      #endif`);
  };
}
/** Material toon bersama untuk satu karakter (dipakai model utama & minion). */
function toonFor(kind: string, grad: THREE.Texture, alt: boolean, id = '') {
  const cloth = kind.endsWith('-cloth'), metal = kind.endsWith('-metal');
  const m = new THREE.MeshToonMaterial({ color: alt && cloth ? 0xffb38a : 0xffffff, vertexColors: true, gradientMap: grad, side: cloth ? THREE.DoubleSide : THREE.FrontSide });
  if (metal) m.emissive.setHex(0x1a0d2a);
  if (alt && cloth && id === 'raka') m.color.setRGB(2.6, 2.6, 2.9); // hoodie hitam: palet pemain 2 = hoodie abu terang
  glowShader(m); m.customProgramCacheKey = () => 'glbglow';
  return m;
}
/** Minion pamungkas (Gerombolan Goblin): salinan model berlari dengan klip Run bawaan, tanpa outline. */
export function makeMinion(id: string, grad: THREE.Texture, h: number) {
  const g = cache.get(id); if (!g) return null;
  const root = cloneSkinned(g.scene), mats = new Map<string, THREE.MeshToonMaterial>();
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const k = (m.material as THREE.Material).name || `${id}-cloth`; if (!mats.has(k)) mats.set(k, toonFor(k, grad, false)); m.material = mats.get(k)!; m.frustumCulled = false; });
  root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root); root.scale.setScalar(h / Math.max(.1, box.max.y - box.min.y));
  const mixer = new THREE.AnimationMixer(root), run = g.animations.find(a => a.name === 'Run');
  if (run) mixer.clipAction(run).setDuration(.55).play();
  return { obj: root, update: (dt: number) => mixer.update(dt), dispose: () => mats.forEach(m => m.dispose()) };
}
function outlineMat() {
  const m = new THREE.MeshBasicMaterial({ color: 0x120d1c, side: THREE.BackSide });
  // dorong verteks sepanjang normal SEBELUM skinning agar garis tepi ikut bergerak dengan tulang
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position) + normalize(normal) * ${OUT_W.toFixed(4)};`); };
  return m;
}
/** Geometri outline: verteks kembar (flat shading) digabung lalu normal dihaluskan agar garis tidak retak di sudut. */
function smooth(g: THREE.BufferGeometry) {
  const c = g.clone(); c.deleteAttribute('normal'); for (const k of Object.keys(c.attributes)) if (k === 'color' || k.startsWith('uv')) c.deleteAttribute(k);
  const m = mergeVertices(c, 1e-4); m.computeVertexNormals(); return m;
}

const FLIP_Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI); // basis tungkai penggerak: primer -Y
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _inv = new THREE.Matrix4();
function basis(primary: THREE.Vector3, fwd: THREE.Vector3) {
  const y = primary.clone().normalize(), x = new THREE.Vector3().crossVectors(y, fwd).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

interface Map1 { bone: THREE.Bone; drv: THREE.Object3D | null; limb: boolean; fix: THREE.Quaternion; w: THREE.Quaternion; rest: THREE.Quaternion }

export class GlbRig {
  root: THREE.Object3D; toon: THREE.MeshToonMaterial[] = []; outlines: THREE.Object3D[] = [];
  private maps: Map1[] = []; private hips: THREE.Bone; private hipsParentInv = new THREE.Matrix4(); private hipsParentQ = new THREE.Quaternion();
  private sway: { o: THREE.Object3D; a: number; s: number; base: THREE.Euler }[] = [];
  private spine: THREE.Bone[] = [];
  private mixer: THREE.AnimationMixer; private clips: THREE.AnimationClip[]; private clipOn: string | null = null; private lastT = -1;

  constructor(private id: string, private drv: Driver, private group: THREE.Object3D, h: number, grad: THREE.Texture, alt: boolean) {
    const g = cache.get(id)!;
    this.root = cloneSkinned(g.scene);
    const bone = (n: string) => this.root.getObjectByName(n) as THREE.Bone;
    this.hips = bone('Hips');
    // tinggi pinggul GLB disamakan dengan rangka prosedural (paha + betis + telapak = 0,91 × tinggi karakter)
    this.root.updateMatrixWorld(true);
    const hy = this.hips.getWorldPosition(new THREE.Vector3()).y;
    this.root.scale.setScalar(.91 * h / hy);
    group.add(this.root); group.updateMatrixWorld(true);

    // material toon (warna dari verteks) + outline; alt = palet pemain 2 (mantel lebih hangat)
    const mats = new Map<string, THREE.MeshToonMaterial>();
    const toon = (name: string) => {
      let m = mats.get(name);
      if (!m) { m = toonFor(name, grad, alt, id); mats.set(name, m); this.toon.push(m); }
      return m;
    };
    const ol = outlineMat(), meshes: THREE.Mesh[] = [];
    this.root.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    for (const m of meshes) {
      m.material = toon((m.material as THREE.Material).name || `${id}-cloth`); m.castShadow = true; m.frustumCulled = false;
      if (id === 'umbra' && m.name === 'garment-hood') { m.visible = false; continue; } // diganti tudung terangkat (lihat accessories)
      const geo = smooth(m.geometry); if (m.name === 'garment-hood') geo.userData.hoodOl = true;
      let o: THREE.Mesh;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) { const sk = m as THREE.SkinnedMesh, so = new THREE.SkinnedMesh(geo, ol); so.bind(sk.skeleton, sk.bindMatrix); o = so; }
      else o = new THREE.Mesh(geo, ol);
      o.frustumCulled = false; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale);
      m.parent!.add(o); this.outlines.push(o);
    }
    if (id === 'umbra') this.accessories(bone, toon(`${id}-cloth`));
    if (id === 'grikk') this.bottles(bone);
    if (id === 'raka') this.hoodie(bone);
    if (id === 'ulrak') this.quiver(bone);
    // genggaman: bilah senjata diluruskan searah lengan bawah (model dasar memegangnya tegak di pose T)
    const atts: THREE.Object3D[] = []; this.root.traverse(o => { if (o.name.startsWith('attach-held-')) atts.push(o); });
    for (const a of atts) {
      const bl = a.getObjectByProperty('isMesh', true), handB = a.parent!, hand = handB.name, fore = handB.parent!.name; if (!bl) continue;
      if (/bow|arrow/.test(a.name)) { this.holdRanged(a, bl, bone(hand), bone(fore)); continue; }
      const bq = bl.getWorldQuaternion(new THREE.Quaternion()), bdir = new THREE.Vector3(0, -1, 0).applyQuaternion(bq).normalize(); // ujung bilah = -Y lokal
      const fdir = bone(hand).getWorldPosition(new THREE.Vector3()).sub(bone(fore).getWorldPosition(new THREE.Vector3())).normalize();
      // diputar dengan poros di pergelangan agar gagang tetap di kepalan
      const turn = new THREE.Quaternion().setFromUnitVectors(bdir, fdir), piv = bone(hand).getWorldPosition(new THREE.Vector3());
      const wm = new THREE.Matrix4().makeTranslation(piv.x, piv.y, piv.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(-piv.x, -piv.y, -piv.z)).multiply(a.matrixWorld);
      wm.premultiply(new THREE.Matrix4().copy(a.parent!.matrixWorld).invert()).decompose(a.position, a.quaternion, a.scale);
      a.updateMatrixWorld(true);
    }

    // pemetaan tulang → simpul penggerak; tulang lain mengikuti pose istirahatnya relatif ke induk
    const [aL, aR] = drv.arms, [lL, lR] = drv.legs;
    const M: [string, THREE.Object3D | null, boolean][] = [
      ['Hips', drv.pelvis, false], ['Spine', null, false], ['Spine1', null, false], ['Spine2', drv.spine, false], ['Head', drv.head, false],
      ['LeftArm', aL[0], true], ['LeftForeArm', aL[1], true], ['RightArm', aR[0], true], ['RightForeArm', aR[1], true],
      ['LeftUpLeg', lL[0], true], ['LeftLeg', lL[1], true], ['RightUpLeg', lR[0], true], ['RightLeg', lR[1], true],
    ];
    const rq = new Map<THREE.Object3D, THREE.Quaternion>();
    const relQ = (o: THREE.Object3D) => { _inv.copy(group.matrixWorld).invert(); _m.multiplyMatrices(_inv, o.matrixWorld); const q = new THREE.Quaternion(); _m.decompose(_v, q, new THREE.Vector3()); return q; };
    const relP = (o: THREE.Object3D) => { _inv.copy(group.matrixWorld).invert(); return o.getWorldPosition(new THREE.Vector3()).applyMatrix4(_inv); };
    for (const [n, d, limb] of M) {
      const b = bone(n); if (!b) continue;
      const w = relQ(b); rq.set(b, w);
      // basis istirahat tulang GLB: primer = arah ke tulang anak (tungkai) atau ke atas (badan), sekunder = depan (+Z)
      const child = b.children.find(c => (c as THREE.Bone).isBone);
      const prim = limb && child ? relP(child).sub(relP(b)) : new THREE.Vector3(0, 1, 0);
      const fRest = basis(prim, new THREE.Vector3(0, 0, 1));
      // tulang GLB (dunia) = qPenggerak × basisPenggerak × basisIstirahat⁻¹ × qIstirahat
      const fix = (limb ? FLIP_Z.clone() : new THREE.Quaternion()).multiply(fRest.clone().invert()).multiply(w);
      this.maps.push({ bone: b, drv: d, limb, fix, w: new THREE.Quaternion(), rest: b.quaternion.clone() });
    }
    this.spine = ['Spine', 'Spine1'].map(bone);
    const hp = this.hips.parent!; this.hipsParentInv.copy(_inv.copy(group.matrixWorld).invert().multiply(hp.matrixWorld)).invert();
    this.hipsParentQ.copy(relQ(hp));
    this.mixer = new THREE.AnimationMixer(this.root); this.clips = g.animations;
    this.root.traverse(o => { if ((o as THREE.Bone).isBone) this.restAll.push([o, o.position.clone(), o.quaternion.clone()]); });
  }
  private restAll: [THREE.Object3D, THREE.Vector3, THREE.Quaternion][] = [];
  /** Ulrak: busur & anak panah diarahkan ulang tiap frame (lihat aim). Putaran lengan rangka penggerak berbeda di tiap
   *  pose, jadi orientasi tetap di titik kait tidak bisa membuat busur selalu tegak. */
  private ranged: { a: THREE.Object3D; L: THREE.Matrix4; s: THREE.Vector3; grip: THREE.Vector3; bow: boolean; hand: THREE.Object3D; fore: THREE.Object3D }[] = [];
  private holdRanged(a: THREE.Object3D, bl: THREE.Object3D, hand: THREE.Object3D, fore: THREE.Object3D) {
    const bow = a.name.includes('bow'), s = new THREE.Vector3(); bl.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), s);
    const L = new THREE.Matrix4().copy(a.matrixWorld).invert().multiply(bl.matrixWorld).invert(); // titik kait relatif terhadap mesh
    this.ranged.push({ a, L, s, bow, hand, fore, grip: bow ? new THREE.Vector3(-.06, .727, 0) : new THREE.Vector3(0, .034, -.33) });
  }
  /** Garis bidik = dari kepalan kanan (pangkal panah) ke kepalan kiri (busur). Busur: perut (-X lokal) searah garis bidik,
   *  ujung (+Y lokal) setegak mungkin. Anak panah: mata (+Z lokal) searah garis bidik, pangkal di kepalan kanan. */
  private aim() {
    if (!this.ranged.length) return;
    this.root.updateMatrixWorld(true);
    const fist = (h: THREE.Object3D, f: THREE.Object3D, k: number) => { const p = h.getWorldPosition(new THREE.Vector3()); return p.addScaledVector(p.clone().sub(f.getWorldPosition(new THREE.Vector3())).normalize(), k); };
    const bowR = this.ranged.find(r => r.bow), arrR = this.ranged.find(r => !r.bow); if (!bowR || !arrR) return;
    const lh = fist(bowR.hand, bowR.fore, .09), rh = fist(arrR.hand, arrR.fore, .05), d = lh.clone().sub(rh).normalize();
    const fwd = this.group.getWorldDirection(new THREE.Vector3()), up = Math.abs(d.y) < .85 ? new THREE.Vector3(0, 1, 0) : fwd.negate();
    const Y = up.clone().addScaledVector(d, -up.dot(d)).normalize();
    for (const r of this.ranged) {
      let X: THREE.Vector3, Yb: THREE.Vector3, Z: THREE.Vector3;
      if (r.bow) { X = d.clone().negate(); Yb = Y; Z = new THREE.Vector3().crossVectors(X, Yb); }
      else { Z = d.clone(); Yb = Y; X = new THREE.Vector3().crossVectors(Yb, Z); }
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Yb, Z));
      const t = (r.bow ? lh : rh).clone().sub(r.grip.clone().multiply(r.s).applyQuaternion(q));
      const m = new THREE.Matrix4().compose(t, q, r.s).multiply(r.L);
      m.premultiply(_inv.copy(r.a.parent!.matrixWorld).invert()).decompose(r.a.position, r.a.quaternion, r.a.scale);
    }
  }
  hasClip(n: string) { return this.clips.some(c => c.name === n); }
  /** Memutar klip bawaan GLB (mis. 'Eating') menggantikan pose prosedural; null = kembali ke pose prosedural. */
  play(n: string | null) {
    if (n === this.clipOn) return;
    this.mixer.stopAllAction(); this.clipOn = n;
    if (!n) for (const [o, p, q] of this.restAll) { o.position.copy(p); o.quaternion.copy(q); } // tulang yang diubah klip kembali ke pose istirahat
    const c = n ? this.clips.find(x => x.name === n) : null; if (c) this.mixer.clipAction(c).reset().fadeIn(.15).play();
  }

  /** Raka: alis tebal (wajah lebih maskulin) dan tali tudung merah yang berayun. Titik dalam satuan model dasar. */
  private hoodie(bone: (n: string) => THREE.Bone) {
    const at = (b: THREE.Object3D, x: number, y: number, z: number) => b.worldToLocal(this.root.localToWorld(new THREE.Vector3(x, y, z)));
    const gm = (this.toon[0] as THREE.MeshToonMaterial).gradientMap, hair = new THREE.MeshToonMaterial({ color: 0x1c1612, gradientMap: gm }), cord = new THREE.MeshToonMaterial({ color: 0x9e1b2f, gradientMap: gm }), tip = new THREE.MeshToonMaterial({ color: 0xc9ced6, gradientMap: gm });
    this.toon.push(hair, cord, tip);
    const head = bone('Head'), inv = 1 / this.root.scale.x;
    for (const s of [1, -1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(.05, .014, .014), hair); b.position.copy(at(head, s * .036, 1.581, .117)); b.rotation.z = s * -.12; b.scale.setScalar(inv); b.frustumCulled = false; head.add(b);
    }
    const sp = bone('Spine2');
    for (const s of [1, -1]) {
      const g = new THREE.Group(); g.position.copy(at(sp, s * .032, 1.37, .1)); g.scale.setScalar(inv); sp.add(g);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .14, 5), cord); c.position.y = -.07; g.add(c);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .025, 6), tip); t.position.y = -.15; g.add(t);
      for (const m of [c, t]) m.frustumCulled = false;
      this.sway.push({ o: g, a: .22, s: 4 + s * .6, base: new THREE.Euler(.15, 0, 0) });
    }
    this.hood = this.root.getObjectByName('garment-hood') ?? null;
  }
  private hood: THREE.Object3D | null = null;
  /** Ulrak: tempat anak panah kulit di punggung (miring, di luar jubah bulu) berisi 5 anak panah berbulu mint, sedikit berayun. */
  private quiver(bone: (n: string) => THREE.Bone) {
    const at = (b: THREE.Object3D, x: number, y: number, z: number) => b.worldToLocal(this.root.localToWorld(new THREE.Vector3(x, y, z)));
    const gm = (this.toon[0] as THREE.MeshToonMaterial).gradientMap, T = (c: number) => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: gm }); this.toon.push(m); return m; };
    const leather = T(0x5a3a22), band = T(0x6fe3b8), wood = T(0x8a5a2b), fl = T(0x6fe3b8);
    const sp = bone('Spine2'), g = new THREE.Group(); g.position.copy(at(sp, .1, 1.42, -.42)); g.scale.setScalar(1 / this.root.scale.x); sp.add(g);
    const tilt = new THREE.Group(); tilt.rotation.set(-.15, 0, -.5); g.add(tilt);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, ol = true) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.frustumCulled = false; m.castShadow = true; tilt.add(m); if (ol) { const o = new THREE.Mesh(geo, outlineBasic); o.scale.setScalar(1.08); m.add(o); this.outlines.push(o); } return m; };
    add(new THREE.CylinderGeometry(.075, .06, .5, 10), leather, 0);
    add(new THREE.CylinderGeometry(.079, .079, .04, 10), band, .2, false);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2, x = Math.cos(a) * .035, z = Math.sin(a) * .035;
      const s = add(new THREE.CylinderGeometry(.008, .008, .2, 4), wood, .33, false); s.position.x = x; s.position.z = z;
      const f = add(new THREE.BoxGeometry(.004, .09, .04), fl, .41, false); f.position.x = x; f.position.z = z; f.rotation.y = a;
    }
    this.sway.push({ o: tilt, a: .04, s: 3.2, base: tilt.rotation.clone() });
  }
  /** Emote Tudung: tudung diturunkan (disembunyikan) lalu dinaikkan lagi. */
  hoodDown(down: boolean) { if (this.hood && this.hood.visible === down) { this.hood.visible = !down; this.hood.parent?.children.forEach(o => { if (o !== this.hood && (o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.Mesh).geometry.userData.hoodOl) o.visible = !down; }); } }

  /** Botol racun bercahaya di pinggang & punggung (penanda Bom Racun). */
  private bottles(bone: (n: string) => THREE.Bone) {
    const hips = bone('Hips'), glass = new THREE.MeshToonMaterial({ color: 0xd8ff3a, emissive: 0x5a7a10, gradientMap: (this.toon[0] as THREE.MeshToonMaterial).gradientMap, transparent: true, opacity: .9 });
    const cork = new THREE.MeshToonMaterial({ color: 0x6b4a2a, gradientMap: glass.gradientMap }); this.toon.push(cork);
    for (const [x, y, z, r] of [[.11, .02, .05, .35], [-.11, .02, .05, -.35], [.05, .05, -.1, .2]]) {
      const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.z = r; hips.add(b);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), glass); body.scale.set(1, 1.2, 1); b.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, .04, 8), glass); neck.position.y = .05; b.add(neck);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .02, 8), cork); c.position.y = .078; b.add(c);
      for (const m of [body, neck, c]) { m.frustumCulled = false; const o = new THREE.Mesh(m.geometry, outlineBasic); o.scale.setScalar(1.12); m.add(o); this.outlines.push(o); }
    }
  }

  /** Tudung terangkat, masker kain, dan syal panjang (gerak sekunder) yang menempel di tulang kepala & leher. */
  private accessories(bone: (n: string) => THREE.Bone, cloth: THREE.MeshToonMaterial) {
    const head = bone('Head'), neck = bone('Neck');
    const mk = (par: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.frustumCulled = false; par.add(m);
      const o = new THREE.Mesh(geo, outlineBasic); o.scale.setScalar(1.06); m.add(o); this.outlines.push(o); return m;
    };
    const ink = new THREE.MeshToonMaterial({ color: 0x3b2d5e, gradientMap: cloth.gradientMap }), dark = new THREE.MeshToonMaterial({ color: 0x1d1530, gradientMap: cloth.gradientMap });
    const acc = new THREE.MeshBasicMaterial({ color: 0xc86bff });
    this.toon.push(ink, dark);
    const hg = new THREE.Group(); head.add(hg);
    // tudung: setengah bola terbuka di depan, sedikit runcing ke belakang
    const hood = mk(hg, new THREE.SphereGeometry(.135, 16, 12, Math.PI * .22, Math.PI * 1.56, 0, Math.PI * .62), ink, 0, .1, -.015);
    hood.rotation.set(-.25, 0, 0); hood.scale.set(1.08, 1.12, 1.15);
    mk(hg, new THREE.ConeGeometry(.07, .16, 10), ink, 0, .14, -.13).rotation.x = -2.1; // ujung tudung
    // masker: pita kain menutup hidung–dagu + garis aksen
    const mask = mk(hg, new THREE.CylinderGeometry(.093, .086, .085, 18, 1, true, -Math.PI * .55, Math.PI * 1.1), dark, 0, .035, .005);
    mask.material = dark; (mask.material as THREE.Material).side = THREE.DoubleSide;
    const band = new THREE.Mesh(new THREE.TorusGeometry(.094, .005, 4, 24, Math.PI * 1.1), acc); band.rotation.set(Math.PI / 2, 0, Math.PI * .45 - Math.PI); band.position.set(0, .075, .005); hg.add(band);
    // syal: dua ruas panjang di belakang leher, berayun
    const sg = new THREE.Group(); neck.add(sg);
    let par: THREE.Object3D = sg, y = .02, z = -.07;
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Group(); s.position.set(i ? 0 : .04, y, z); par.add(s);
      mk(s, new THREE.BoxGeometry(.1 - i * .015, .2, .02), i === 2 ? dark : ink, 0, -.1, 0);
      s.rotation.x = i ? .15 : .35; this.sway.push({ o: s, a: .18 + i * .06, s: 3 + i * .7, base: s.rotation.clone() });
      par = s; y = -.2; z = 0;
    }
  }

  /** Menyalin pose rangka penggerak ke tulang GLB (panggil setelah penggerak diperbarui). */
  sync(time: number) {
    const dt = this.lastT < 0 ? 0 : Math.max(0, Math.min(.1, time - this.lastT)); this.lastT = time;
    if (this.clipOn) { this.mixer.update(dt); return; } // klip bawaan GLB sedang diputar
    const g = this.group; g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    let parentW = this.hipsParentQ;
    const W = new Map<THREE.Object3D, THREE.Quaternion>();
    for (const mp of this.maps) {
      const b = mp.bone, pW = b === this.hips ? parentW : W.get(b.parent!) ?? this.chainW(b.parent!, W);
      if (mp.drv) {
        _m.multiplyMatrices(_inv, mp.drv.matrixWorld); _m.decompose(_v, _q, new THREE.Vector3());
        mp.w.copy(_q).multiply(mp.fix);
      } else mp.w.copy(pW).multiply(mp.rest);
      W.set(b, mp.w);
      b.quaternion.copy(_q2.copy(pW).invert().multiply(mp.w));
    }
    // tulang belakang: lengkungan dibagi ke Spine & Spine1 agar tidak patah di dada
    const s2 = this.maps.find(m => m.bone.name === 'Spine2');
    if (s2) {
      const hipsW = W.get(this.hips)!;
      let pw = hipsW;
      this.spine.forEach((b, i) => {
        const mp = this.maps.find(m => m.bone === b)!, restW = pw.clone().multiply(mp.rest);
        const w = restW.clone().slerp(s2.w.clone().multiply(this.restLocalTo(b, s2.bone).invert()), i ? .66 : .33);
        b.quaternion.copy(pw.clone().invert().multiply(w)); W.set(b, w); pw = w;
      });
      s2.bone.quaternion.copy(pw.clone().invert().multiply(s2.w));
    }
    // posisi pinggul mengikuti panggul penggerak
    _m.multiplyMatrices(_inv, this.drv.pelvis.matrixWorld); _v.setFromMatrixPosition(_m).applyMatrix4(this.hipsParentInv);
    this.hips.position.copy(_v);
    for (const w of this.sway) w.o.rotation.x = w.base.x + Math.sin(time * w.s + w.s) * w.a;
    this.aim();
  }
  /** rotasi istirahat gabungan dari tulang `a` (eksklusif) sampai `b` (inklusif) */
  private restLocalTo(a: THREE.Object3D, b: THREE.Object3D) {
    const q = new THREE.Quaternion(); let o: THREE.Object3D | null = b; const chain: THREE.Object3D[] = [];
    while (o && o !== a) { chain.unshift(o); o = o.parent; }
    for (const c of chain) q.multiply(this.maps.find(m => m.bone === c)?.rest ?? c.quaternion);
    return q;
  }
  private chainW(o: THREE.Object3D, W: Map<THREE.Object3D, THREE.Quaternion>): THREE.Quaternion {
    const p = W.get(o.parent!) ?? (o.parent === this.hips.parent ? this.hipsParentQ : this.chainW(o.parent!, W));
    const q = p.clone().multiply(o.quaternion); W.set(o, q); return q;
  }
}
const outlineBasic = new THREE.MeshBasicMaterial({ color: 0x120d1c, side: THREE.BackSide });
