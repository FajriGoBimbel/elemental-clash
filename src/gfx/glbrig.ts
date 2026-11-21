// Karakter dari model GLB (CR-003, Umbra). Rangka prosedural CharModel tetap menjadi "penggerak" tak terlihat:
// tiap frame orientasi tulangnya disalin ke tulang GLB lewat pencocokan basis (arah tulang + arah depan), jadi semua
// pose & animasi yang ada otomatis berlaku tanpa animasi baru. Material diganti toon + outline seperti karakter lain.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const URLS: Record<string, string> = { umbra: 'models/umbra.glb' };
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

  constructor(id: string, private drv: Driver, private group: THREE.Object3D, h: number, grad: THREE.Texture, alt: boolean) {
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
      if (!m) {
        m = new THREE.MeshToonMaterial({ color: alt && name === 'umbra-cloth' ? 0xffb38a : 0xffffff, vertexColors: true, gradientMap: grad, side: name === 'umbra-cloth' ? THREE.DoubleSide : THREE.FrontSide });
        if (name === 'umbra-metal') m.emissive.setHex(0x1a0d2a);
        mats.set(name, m); this.toon.push(m);
      }
      return m;
    };
    const ol = outlineMat(), meshes: THREE.Mesh[] = [];
    this.root.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    for (const m of meshes) {
      m.material = toon((m.material as THREE.Material).name || 'umbra-cloth'); m.castShadow = true; m.frustumCulled = false;
      if (m.name === 'garment-hood') { m.visible = false; continue; } // diganti tudung terangkat (lihat accessories)
      const geo = smooth(m.geometry);
      let o: THREE.Mesh;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) { const sk = m as THREE.SkinnedMesh, so = new THREE.SkinnedMesh(geo, ol); so.bind(sk.skeleton, sk.bindMatrix); o = so; }
      else o = new THREE.Mesh(geo, ol);
      o.frustumCulled = false; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale);
      m.parent!.add(o); this.outlines.push(o);
    }
    this.accessories(bone, toon('umbra-cloth'), ol);
    // genggaman: bilah rapier & belati diluruskan searah lengan bawah (model dasar memegangnya tegak di pose T)
    for (const [att, blade, fore, hand] of [['attach-held-rapier', 'rapier-body', 'RightForeArm', 'RightHand'], ['attach-held-stiletto-dagger', 'stiletto', 'LeftForeArm', 'LeftHand']]) {
      const a = this.root.getObjectByName(att), bl = this.root.getObjectByName(blade); if (!a || !bl) continue;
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
  }

  /** Tudung terangkat, masker kain, dan syal panjang (gerak sekunder) yang menempel di tulang kepala & leher. */
  private accessories(bone: (n: string) => THREE.Bone, cloth: THREE.MeshToonMaterial, ol: THREE.Material) {
    const head = bone('Head'), neck = bone('Neck');
    const mk = (par: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.frustumCulled = false; par.add(m);
      const o = new THREE.Mesh(geo, outlineBasic); o.scale.setScalar(1.06); m.add(o); this.outlines.push(o); return m;
    };
    void ol;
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
