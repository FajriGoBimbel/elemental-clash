// Model karakter 3D prosedural: satu rangka humanoid untuk semua karakter (animasi dibagi),
// material toon + outline, dan aksesori khas tiap elemen.
import * as THREE from 'three';
import { CharDef, ELEMS, Elem } from '../data';
import { GlbRig, hasModel } from './glbrig';

const D = Math.PI / 180;
const TH = .42, SH = .42, FOOT = .07, TORSO = .5, UA = .27, FA = .26;

let grad: THREE.DataTexture;
export function gradient() {
  if (!grad) {
    grad = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]), 4, 1, THREE.RGBAFormat);
    grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
  }
  return grad;
}
export const outlineMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: { w: { value: .014 }, col: { value: new THREE.Color(0x120d1c) } },
  vertexShader: 'uniform float w; void main(){ vec3 p = position + normalize(normal) * w; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  fragmentShader: 'uniform vec3 col; void main(){ gl_FragColor = vec4(col, 1.0); }',
});
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

// ---------- Pose ----------
export const PK = ['y', 'lean', 'twist', 'roll', 'pitch', 'sp', 'spT', 'hd', 'hdT', 'aLs', 'aLr', 'aLe', 'aRs', 'aRr', 'aRe', 'lLh', 'lLk', 'lLs', 'lRh', 'lRk', 'lRs', 'flip'] as const;
export type Pose = Float32Array;
export interface PoseSpec { y?: number; lean?: number; twist?: number; roll?: number; pitch?: number; sp?: number; spT?: number; hd?: number; hdT?: number; aL?: number[]; aR?: number[]; lL?: number[]; lR?: number[]; flip?: number }
const STANCE: PoseSpec = { lean: 7, twist: -20, hdT: 16, aL: [58, 12, 100], aR: [38, 16, 116], lL: [24, 30, 5], lR: [-20, 24, 6] };
export function P(o: PoseSpec = {}, base: PoseSpec = STANCE): Pose {
  const s = { ...base, ...o }, p = new Float32Array(22);
  p[0] = s.y || 0; p[1] = s.lean || 0; p[2] = s.twist || 0; p[3] = s.roll || 0; p[4] = s.pitch || 0; p[5] = s.sp || 0; p[6] = s.spT || 0; p[7] = s.hd || 0; p[8] = s.hdT || 0;
  const set = (i: number, a?: number[]) => { if (a) { p[i] = a[0] || 0; p[i + 1] = a[1] || 0; p[i + 2] = a[2] || 0; } };
  set(9, s.aL); set(12, s.aR); set(15, s.lL); set(18, s.lR); p[21] = s.flip || 0;
  return p;
}
const tmp = new Float32Array(22);
function seq(u: number, fr: [number, Pose][], out: Pose) {
  if (u <= fr[0][0]) { out.set(fr[0][1]); return; }
  for (let i = 1; i < fr.length; i++) if (u <= fr[i][0]) {
    let k = (u - fr[i - 1][0]) / (fr[i][0] - fr[i - 1][0]); k = k * k * (3 - 2 * k);
    const a = fr[i - 1][1], b = fr[i][1];
    for (let j = 0; j < 22; j++) out[j] = a[j] + (b[j] - a[j]) * k;
    return;
  }
  out.set(fr[fr.length - 1][1]);
}

const S0 = P();
// ground & pound: posisi menindih (GNP_K), tinju ditarik (GNP_C) dan dihujamkan ke bawah (GNP_X)
const GNP_K: PoseSpec = { y: -.05, lean: 48, lL: [12, 100, 28], lR: [12, 100, 28], twist: 0, hdT: 0, hd: 10 };
const GNP_C = [80, 25, 135], GNP_X = [62, 4, 6];
const atk = (wind: PoseSpec, hit: PoseSpec, tw = .75): [number, Pose][] => [[0, S0], [tw, P(wind)], [1.08, P(hit)], [2.05, P(hit)], [3, S0]];
/** Pose pukulan beruntun: 0 = siaga di garis tengah, 1 = tinju kanan lurus, 2 = tinju kiri lurus. */
const CH = (k: 0 | 1 | 2): PoseSpec => ({ twist: k === 1 ? 8 : k === 2 ? -8 : 0, lean: 10, y: -.07, hd: 4, hdT: 0, lL: [22, 40, 6], lR: [-18, 36, 6],
  aR: k === 1 ? [92, -2, 2] : [72, -14, 96], aL: k === 2 ? [92, -2, 2] : [72, -14, 96] });
const SBK = P({ lean: 78, hd: -42, hdT: -60, aL: [64, 8, 138], aR: [56, 8, 140], lL: [6, 26, 0], lR: [-138, 0, 0], y: -.04 });
const ATK: Record<string, [number, Pose][]> = {
  jab: atk({ aR: [18, 20, 128], twist: -34, lean: 4 }, { aR: [90, 4, 4], twist: 16, lean: 15, y: -.03, hd: 6, lL: [32, 30, 5], lR: [-30, 16, 6] }),
  cross: atk({ aL: [22, 16, 128], twist: 10, lean: 2, y: -.02 }, { aL: [92, 2, 4], aR: [28, 22, 124], twist: -60, lean: 18, y: -.05, hd: 6, lL: [34, 34, 5], lR: [-30, 12, 6] }),
  hook: atk({ aR: [-6, 84, 100], twist: -48, lean: 6, y: -.04, roll: 6 }, { aR: [4, 94, 62], twist: 64, lean: 18, y: -.06, roll: -8, hdT: -10, lL: [36, 34, 5], lR: [-34, 14, 6] }),
  teep: atk({ lR: [100, 128, 4], lL: [6, 18, 0], lean: 6, twist: -10, y: -.03, aL: [72, 14, 112], aR: [56, 14, 122] }, { lR: [98, 0, 4], lL: [-8, 12, 0], lean: -20, twist: 14, y: .04, aL: [74, 14, 110], aR: [58, 14, 120], hd: 10 }, .8),
  roundhouse: atk({ lL: [30, 110, 50], lR: [-10, 14, 0], twist: 24, lean: 6, y: -.03, aL: [50, 30, 90], aR: [30, 40, 90] }, { lL: [8, 8, 88], lR: [-4, 10, 0], twist: -64, lean: -14, roll: 24, y: .03, aL: [-10, 50, 30], aR: [20, 60, 40] }, .8),
  // uppercut: badan merendah dengan tinju di pinggang, lalu tinju naik vertikal ke dagu
  uppercut: atk({ aR: [8, 14, 128], aL: [70, 14, 112], lean: 22, twist: -26, y: -.1, lL: [44, 78, 6], lR: [-6, 66, 6] }, { aR: [128, 8, 96], aL: [62, 18, 112], lean: -10, twist: 30, hd: -12, y: .04, lL: [26, 24, 5], lR: [-26, 12, 6] }),
  // superman punch: kaki belakang ditarik, lalu lompat kecil sambil memukul lurus dengan badan condong maju
  superman: atk({ lR: [-36, 70, 6], lL: [30, 40, 5], lean: 14, twist: -24, aR: [24, 20, 124] }, { y: .28, lean: 24, twist: 18, aR: [94, 4, 4], aL: [30, 30, 96], lL: [40, 50, 5], lR: [-56, 24, 6] }),
  // elbow: lengan kanan ditekuk penuh, siku menyapu mendatar setinggi kepala dengan putaran pinggul penuh
  elbow: atk({ aR: [4, 92, 152], twist: -44, lean: 8, y: -.04, roll: 6 }, { aR: [6, 100, 156], twist: 68, lean: 16, y: -.06, roll: -10, hdT: -8, lL: [32, 30, 5], lR: [-30, 16, 6] }),
  // spinning back kick (mengikuti tutorial 3 tahap): 1) kepala & bahu menoleh lebih dulu sambil pivot di kaki depan,
  // 2) lutut ditarik tinggi ke dada dengan badan masih tegak, 3) badan menekuk jauh dan kaki dihentak lurus tinggi ke belakang.
  // Tangan tetap rapat menjaga muka; putaran badan diatur terpisah di poseFor (SPIN_TW)
  spinkick: [[0, P()],
    [.5, P({ lean: 6, y: -.03, hdT: -60, aL: [70, 8, 140], aR: [62, 8, 142], lL: [26, 36, 4], lR: [-14, 36, 4] })],
    [.9, P({ lean: 14, y: -.02, hd: -6, hdT: -65, aL: [68, 8, 140], aR: [60, 8, 142], lL: [12, 26, 2], lR: [104, 136, 0] })],
    [1.08, SBK], [2.05, SBK],
    [2.5, P({ lean: 34, y: -.03, hd: -18, hdT: -40, aL: [66, 8, 138], aR: [58, 8, 140], lL: [14, 30, 4], lR: [40, 118, 0] })],
    [3, P()]],
  kick: atk({ lR: [-30, 50, 8], lL: [14, 22, 0], lean: 14, twist: -14, aL: [70, 30, 90], aR: [20, 30, 90] }, { lR: [134, 0, 10], lL: [-6, 6, 0], lean: -34, twist: 22, hd: 14, y: .04, aL: [-30, 42, 20], aR: [-42, 38, 20] }, .8),
  // lutut udara: paha kanan diangkat tinggi, lutut terlipat menghantam ke depan
  knee: [[0, P({ lL: [50, 90, 5], lR: [30, 80, 5] })], [.9, P({ lR: [118, 130, 5], lL: [-14, 70, 5], lean: 8, aL: [70, 30, 100], aR: [40, 30, 110], twist: -10 })], [3, P({ lR: [118, 130, 5], lL: [-14, 70, 5], lean: 8, aL: [70, 30, 100], aR: [40, 30, 110], twist: -10 })]],
  // tendangan kapak: kaki lurus diangkat setinggi mungkin lalu dihantamkan ke bawah
  axekick: [[0, P({ lL: [40, 80, 5], lR: [30, 70, 5] })], [.85, P({ lR: [150, 4, 5], lL: [-10, 60, 5], lean: -16, aL: [40, 40, 60], aR: [40, 40, 60] })],
    [1.15, P({ lR: [30, 4, 5], lL: [-10, 60, 5], lean: 22, aL: [-20, 40, 40], aR: [-20, 40, 40] })], [3, P({ lR: [20, 30, 5], lL: [10, 60, 5], lean: 14 })]],
  airkick: [[0, P({ lL: [50, 90, 5], lR: [30, 80, 5] })], [.9, P({ lR: [80, 6, 5], lL: [-28, 98, 5], lean: -12, aL: [70, 28, 70], aR: [-24, 38, 50], twist: 10 })], [3, P({ lR: [80, 6, 5], lL: [-28, 98, 5], lean: -12, aL: [70, 28, 70], aR: [-24, 38, 50], twist: 10 })]],
  sweep: atk({ lL: [78, 128, 10], lR: [50, 118, 10], lean: 22, twist: -16 }, { lL: [76, 132, 10], lR: [84, 6, 2], lean: 10, twist: 44, roll: -10, aL: [20, 40, 40], aR: [-20, 50, 30] }),
  cast: atk({ aR: [-38, 26, 72], aL: [62, 10, 60], twist: -38 }, { aR: [90, 0, 4], aL: [82, -4, 12], twist: 18, lean: 15, lL: [34, 34, 5], lR: [-30, 14, 6] }),
  cast2: atk({ aR: [-55, 22, 30], aL: [-55, 22, 30], lean: 24, lL: [50, 80, 8], lR: [10, 70, 8] }, { aR: [128, 22, 8], aL: [128, 22, 8], lean: -6, sp: -10, hd: -10, lL: [30, 28, 8], lR: [-26, 12, 8], twist: 0 }),
  raise: atk({ aL: [62, -22, 124], aR: [62, -22, 124], lean: 14, lL: [36, 60, 6], lR: [0, 56, 6], twist: 0 }, { aL: [168, 36, 10], aR: [168, 36, 10], sp: -14, hd: -18, y: .28, lean: -4, twist: 0, lL: [14, 26, 6], lR: [-6, 40, 6] }),
  lunge: atk({ aR: [-42, 22, 95], lean: 22, lL: [44, 56, 5], lR: [-30, 34, 6], twist: -30 }, { aR: [94, 0, 0], aL: [-42, 22, 60], lean: 38, twist: 24, lL: [58, 46, 5], lR: [-48, 8, 6] }),
  upper: atk({ lL: [62, 104, 8], lR: [42, 104, 8], aR: [16, 12, 132], lean: 18, twist: -30 }, { aR: [174, 4, 12], aL: [10, 28, 80], y: .55, lean: -10, twist: 30, lL: [8, 14, 4], lR: [34, 74, 6], hd: -14 }),
  slam: atk({ aL: [176, 10, 22], aR: [176, 10, 22], lean: -14, y: .18, twist: 0, sp: -8 }, { aL: [46, 6, 8], aR: [46, 6, 8], lean: 46, twist: 0, lL: [72, 108, 14], lR: [56, 112, 14], hd: 16 }),
  whip: atk({ aR: [152, 22, 62], twist: -42, lean: -4 }, { aR: [70, -10, 4], aL: [-20, 30, 50], twist: 36, lean: 20, lL: [36, 36, 5], lR: [-32, 12, 6] }),
  charge: atk({ lean: 22, twist: -30, aL: [34, 6, 130], lL: [40, 56, 5], lR: [-20, 40, 6] }, { lean: 42, twist: -58, aL: [30, 4, 134], aR: [-34, 16, 62], lL: [56, 50, 5], lR: [-46, 10, 6], hd: -14 }),
  // lutut bara: melangkah maju, kedua tangan menarik kepala lawan, lutut kanan dihantam naik ke perut
  gknee: atk({ lR: [-20, 60, 6], lL: [30, 40, 5], lean: 10, twist: -20, aL: [96, 20, 60], aR: [96, 20, 60] }, { lR: [112, 128, 5], lL: [-14, 16, 4], lean: 22, twist: 6, y: .06, aL: [70, 10, 110], aR: [70, 10, 110], hd: 8 }),
  // tinju putar: berputar membelakangi lawan, punggung tangan kanan menyabet mendatar (putaran di SPIN_FIST)
  spinfist: [[0, P()], [.75, P({ aR: [60, 20, 140], aL: [70, 14, 110], lean: 8, y: -.04, hdT: 50, lL: [30, 40, 5], lR: [-16, 30, 6] })],
    [1.08, P({ aR: [92, 70, 6], aL: [60, 20, 120], lean: 12, y: -.03, hdT: 0, roll: 8, lL: [34, 36, 5], lR: [-30, 16, 6] })],
    [2.05, P({ aR: [88, 78, 10], aL: [60, 20, 120], lean: 12, y: -.03, roll: 8, lL: [34, 36, 5], lR: [-30, 16, 6] })], [3, P()]],
  // dorongan telapak ganda: kedua tangan ditarik ke pinggang dengan kuda-kuda rendah, lalu didorong lurus ke depan
  palms: atk({ aL: [-34, 14, 110], aR: [-34, 14, 110], lean: -4, twist: -6, y: -.1, lL: [52, 84, 8], lR: [-12, 70, 8] }, { aL: [86, 6, 6], aR: [86, -6, 6], lean: 22, twist: 0, y: -.08, hd: 4, lL: [56, 60, 6], lR: [-40, 10, 6] }),
  // tendangan kipas (crescent): kaki lurus diayun tinggi dari luar ke dalam seperti kipas dibuka
  crescent: atk({ lR: [70, 10, -40], lL: [6, 20, 0], twist: -30, lean: 0, y: -.02, aL: [60, 50, 60], aR: [40, 60, 60] }, { lR: [128, 4, 34], lL: [-6, 12, 0], twist: 46, lean: -16, roll: -12, y: .04, aL: [20, 70, 30], aR: [-10, 70, 30], hd: 8 }, .8),
  // salto mekar: jongkok, lalu salto ke belakang sambil kaki kanan menendang ke atas (putaran di FLIP_P)
  flipkick: [[0, P()], [.75, P({ lL: [70, 110, 6], lR: [50, 110, 6], lean: 20, y: -.08, aL: [-30, 20, 40], aR: [-30, 20, 40] })],
    [1.08, P({ lR: [150, 0, 4], lL: [60, 110, 4], lean: -10, y: .8, aL: [160, 30, 10], aR: [160, 30, 10], hd: -14 })],
    [2.05, P({ lR: [100, 110, 4], lL: [100, 120, 4], lean: 10, y: .75, aL: [60, 40, 90], aR: [60, 40, 90] })],
    [2.6, P({ lL: [40, 70, 6], lR: [20, 60, 6], lean: 18, y: -.06 })], [3, P()]],
  // ---- Kiting Man (MMA) ----
  // tendangan betis: kaki belakang menyapu rendah dari samping ke betis lawan
  lowkick: atk({ lR: [-10, 50, 10], lL: [20, 28, 4], twist: -35, lean: 6, y: -.02 }, { lR: [40, 8, 35], lL: [8, 20, 0], twist: 55, lean: -6, roll: -12, y: -.02, aR: [10, 40, 60], aL: [62, 14, 104] }, .75),
  // overhand: tinju belakang melengkung dari atas dengan badan ikut jatuh ke depan
  overhand: atk({ aR: [120, 70, 120], twist: -40, lean: -4, y: .02 }, { aR: [95, 10, 20], aL: [40, 30, 110], twist: 55, lean: 30, y: -.1, hd: 10, roll: -6, lL: [44, 50, 5], lR: [-30, 20, 6] }),
  // lutut terbang: jongkok sesaat lalu melompat dengan lutut kanan naik, kedua tangan menarik ke bawah
  flyknee: [[0, P()], [.85, P({ y: -.08, lL: [50, 80, 5], lR: [10, 60, 5], lean: 12, aL: [20, 30, 90], aR: [10, 30, 90] })],
    [1.08, P({ lR: [120, 140, 4], lL: [-30, 70, 4], lean: -6, y: .15, aL: [-20, 40, 60], aR: [-30, 40, 50], hd: 8 })],
    [2.05, P({ lR: [110, 130, 4], lL: [-20, 60, 4], lean: -2, y: .1, aL: [-10, 40, 60], aR: [-20, 40, 50] })], [3, P()]],
  // sikut turun: siku diangkat setinggi mungkin lalu dihujamkan ke bawah
  elbowdown: atk({ aR: [175, 10, 150], twist: -20, lean: -8, y: .04 }, { aR: [70, 25, 155], aL: [50, 20, 110], lean: 32, twist: 30, y: -.1, hd: 12, lL: [48, 60, 5], lR: [-26, 30, 6] }),
  // takedown: turun level (pinggul tetap di atas lantai), lalu menyeruduk pinggang lawan dengan kedua lengan memeluk
  takedown: atk({ lean: 35, lL: [70, 100, 6], lR: [-10, 70, 6], aL: [60, 20, 80], aR: [60, 20, 80], twist: 0, hd: -20, hdT: 0 },
    { lean: 58, lL: [80, 90, 6], lR: [-50, 30, 6], aL: [95, 30, 70], aR: [95, 30, 70], twist: 0, hd: -30, hdT: 0 }),
  // ground & pound: menindih (lutut mengangkang) lalu tinju kiri-kanan bergantian ke bawah
  gnp: [[0, P()], [.8, P({ ...GNP_K, aR: GNP_C, aL: GNP_C })],
    ...[1, 1.2, 1.4, 1.6, 1.8, 2].map((u, i): [number, Pose] => [u, P({ ...GNP_K, aR: i % 2 ? GNP_C : GNP_X, aL: i % 2 ? GNP_X : GNP_C, twist: i % 2 ? -14 : 14 })]),
    [2.6, P({ ...GNP_K, aR: GNP_C, aL: GNP_C })], [3, P()]],
  // suplex: meraih, memeluk pinggang, mengangkat, lalu melengkungkan punggung ke belakang melempar lawan (kaki tetap menapak)
  suplex: [[0, P()], [.8, P({ lean: 24, y: -.06, aL: [85, 35, 40], aR: [85, 35, 40], lL: [50, 70, 6], lR: [-10, 60, 6], twist: 0, hdT: 0 })],
    [1.08, P({ lean: 14, aL: [80, 40, 115], aR: [80, 40, 115], lL: [40, 60, 6], lR: [-6, 50, 6], twist: 0, hdT: 0 })],
    [2.05, P({ lean: -6, y: .04, aL: [110, 30, 100], aR: [110, 30, 100], lL: [24, 30, 6], lR: [-10, 24, 6], twist: 0, hdT: 0, hd: -10 })],
    [2.45, P({ lean: -62, sp: -20, aL: [165, 20, 40], aR: [165, 20, 40], lL: [40, 70, 6], lR: [10, 60, 6], twist: 0, hdT: 0, hd: -40 })],
    [2.85, P({ lean: 10, lL: [50, 80, 6], lR: [0, 70, 6] })], [3, P()]],
  // armbar: duduk lalu rebah di sisi kepala lawan, kedua kaki lurus menyilang di atas dadanya, tangan menarik lengannya ke dada
  armbar: [[0, P({ ...GNP_K, aR: GNP_C, aL: GNP_C })], [.6, P({ lL: [95, 120, 8], lR: [85, 120, 8], lean: 14, aL: [70, 25, 90], aR: [70, 25, 90], twist: 0, hdT: 0 })], // lompat dengan lutut terlipat
    [.95, P({ pitch: -45, lL: [50, 40, 10], lR: [40, 40, 10], aL: [70, 15, 100], aR: [70, 15, 100], twist: 0, hdT: 0 })],
    [1.08, P({ pitch: -85, lL: [15, 10, 10], lR: [25, 20, -10], aL: [60, 15, 100], aR: [60, 15, 100], twist: 0, hdT: 0, hd: 20 })],
    [2.6, P({ pitch: -85, lL: [18, 6, 12], lR: [28, 14, -12], aL: [55, 15, 110], aR: [55, 15, 110], lean: -6, twist: 0, hdT: 0, hd: 24 })], [3, P()]],
  // ---- Umbra (rapier di tangan kanan, belati di tangan kiri) ----
  // tusukan: rapier ditarik ke bahu, lalu lunge anggar: kaki depan menekuk, kaki belakang lurus, lengan belakang terentang
  thrust: atk({ aR: [34, 22, 112], aL: [40, 30, 90], twist: -40, lean: 2, y: -.03, lL: [30, 40, 5], lR: [-20, 30, 6] },
    { aR: [92, 4, 2], aL: [-24, 44, 24], twist: 30, lean: 22, y: -.1, hd: 4, lL: [54, 44, 5], lR: [-46, 6, 6] }),
  thrust2: atk({ aR: [62, 12, 84], aL: [-10, 40, 40], twist: -18, lean: 12, y: -.06, lL: [44, 44, 5], lR: [-36, 16, 6] },
    { aR: [98, 0, 0], aL: [-30, 46, 20], twist: 36, lean: 26, y: -.12, lL: [60, 50, 5], lR: [-50, 4, 6] }),
  // tikaman naik: merendah, rapier dari pinggang ditusukkan ke atas
  upthrust: atk({ aR: [6, 16, 120], aL: [30, 30, 90], lean: 24, twist: -24, y: -.12, lL: [50, 80, 6], lR: [-6, 66, 6] },
    { aR: [150, 6, 4], aL: [-20, 40, 30], lean: -10, twist: 26, hd: -14, y: .06, lL: [24, 22, 5], lR: [-24, 12, 6] }),
  // sayatan belati: tangan kiri menyilang ke depan dada lalu menyabet mendatar ke luar
  slash: atk({ aL: [84, -52, 70], aR: [40, 26, 100], twist: 34, lean: 6, y: -.04 }, { aL: [86, 64, 8], aR: [30, 30, 96], twist: -44, lean: 16, y: -.06, lL: [36, 34, 5], lR: [-30, 14, 6] }),
  // sayatan putar: berputar satu putaran dengan belati terentang (putaran di SPIN_FIST)
  spinslash: [[0, P()], [.75, P({ aL: [70, -30, 110], aR: [50, 20, 110], lean: 8, y: -.04, lL: [30, 40, 5], lR: [-16, 30, 6] })],
    [1.08, P({ aL: [90, 80, 4], aR: [40, 30, 90], lean: 12, y: -.05, roll: -8, lL: [34, 36, 5], lR: [-30, 16, 6] })],
    [2.05, P({ aL: [88, 84, 8], aR: [40, 30, 90], lean: 12, y: -.05, roll: -8, lL: [34, 36, 5], lR: [-30, 16, 6] })], [3, P()]],
  // silang maut: kedua senjata diangkat menyilang di atas kepala lalu disabetkan turun menyilang
  xslash: atk({ aL: [158, -34, 40], aR: [158, -34, 40], lean: -8, y: .03, twist: 0, hd: -10, lL: [26, 30, 5], lR: [-20, 24, 6] },
    { aL: [44, 62, 6], aR: [44, 62, 6], lean: 28, y: -.1, twist: 0, hd: 10, lL: [56, 56, 5], lR: [-34, 20, 6] }),
  // hujaman belati: badan menukik, belati ke depan-bawah, lutut ditekuk
  dive: [[0, P({ lL: [50, 90, 5], lR: [30, 80, 5] })], [.9, P({ lean: 46, aL: [110, 10, 6], aR: [-30, 40, 40], lL: [60, 96, 5], lR: [24, 90, 5], twist: 10, hd: -20 })],
    [3, P({ lean: 46, aL: [110, 10, 6], aR: [-30, 40, 40], lL: [60, 96, 5], lR: [24, 90, 5], twist: 10, hd: -20 })]],
  // lenyap: merunduk membungkus diri dengan mantel, lalu muncul sambil menebas lebar
  vanish: atk({ lean: 34, y: -.14, aL: [70, -10, 130], aR: [70, -10, 130], lL: [64, 96, 6], lR: [16, 86, 6], twist: 0, hd: 14 },
    { aR: [80, 76, 10], aL: [-20, 40, 40], twist: -56, lean: 18, y: -.06, lL: [44, 46, 5], lR: [-34, 16, 6] }),
  // ---- Ulrak (busur di tangan kiri, anak panah di tangan kanan) ----
  // menembak: badan menyamping ke lawan (dada menghadap kamera), lengan busur direntang lurus ke arah lawan, tangan kanan
  // menarik tali sampai depan dagu, lalu dilepas ke belakang
  shoot: atk({ aL: [4, 86, 2], aR: [40, 70, 140], twist: -50, lean: 2, hdT: 50, lL: [26, 30, 5], lR: [-22, 20, 6] },
    { aL: [4, 88, 2], aR: [-6, 100, 100], twist: -50, lean: -2, hdT: 50, lL: [24, 26, 5], lR: [-24, 16, 6] }),
  // tembakan mundur: kaki terlipat seperti melompat ke belakang, busur tetap mengarah ke depan
  backshot: atk({ aL: [4, 86, 2], aR: [40, 70, 140], twist: -50, lean: -8, hdT: 50, lL: [50, 90, 5], lR: [30, 80, 5] },
    { aL: [4, 88, 2], aR: [-6, 100, 100], twist: -50, lean: -12, hdT: 50, lL: [40, 70, 5], lR: [20, 60, 5] }),
  // tembakan udara: membidik miring ke bawah
  airshoot: atk({ aL: [0, 48, 2], aR: [0, 60, 150], twist: -50, lean: 14, hd: 20, hdT: 50, lL: [50, 90, 5], lR: [30, 80, 5] },
    { aL: [0, 46, 2], aR: [-6, 76, 100], twist: -50, lean: 16, hd: 22, hdT: 50, lL: [40, 80, 5], lR: [24, 70, 5] }),
  // tembakan ke langit (Hujan Panah)
  skyshoot: atk({ aL: [40, 140, 2], aR: [20, 120, 150], twist: -50, lean: -14, hd: -30, hdT: 40, lL: [30, 40, 5], lR: [-20, 30, 6] },
    { aL: [40, 144, 2], aR: [10, 130, 100], twist: -50, lean: -18, hd: -34, hdT: 40, lL: [26, 30, 5], lR: [-22, 24, 6] }),
  // ---- Grikk ----
  // seruduk kepala: badan ditarik ke belakang lalu kepala menghantam ke depan
  headbutt: atk({ lean: -14, hd: -20, y: -.02, aL: [20, 30, 60], aR: [20, 30, 60], lL: [30, 40, 5], lR: [-20, 30, 6] },
    { lean: 40, hd: 30, y: -.08, twist: 0, aL: [-30, 40, 30], aR: [-30, 40, 30], lL: [50, 50, 5], lR: [-40, 10, 6] }),
  // lompatan tikam: jongkok, melompat dengan belati diangkat tinggi, lalu menikam ke bawah
  stabdive: [[0, P()], [.75, P({ lL: [70, 110, 6], lR: [50, 110, 6], lean: 20, y: -.1, aR: [150, 10, 60] })],
    [1.08, P({ lL: [60, 100, 5], lR: [30, 90, 5], lean: 34, aR: [70, 6, 4], aL: [-30, 40, 40], hd: 10 })],
    [2.05, P({ lL: [60, 100, 5], lR: [30, 90, 5], lean: 30, aR: [60, 6, 4], aL: [-30, 40, 40] })], [3, P()]],
  // gigitan: menerkam dengan kedua tangan terentang lalu kepala menyambar
  bite: atk({ lean: 10, y: -.12, aL: [60, 30, 90], aR: [60, 30, 90], lL: [60, 90, 6], lR: [10, 80, 6], twist: 0 },
    { lean: 46, hd: 26, y: -.04, aL: [95, 20, 40], aR: [95, 20, 40], twist: 0, lL: [56, 46, 5], lR: [-44, 8, 6] }),
  // ---- Sifu Wing (Wing Chun) ----
  // pukulan beruntun: kuda-kuda tegak, kepalan vertikal kiri-kanan bergantian lurus di garis tengah
  chain: [[0, P()], [.8, P(CH(0))], ...[1, 1.12, 1.25, 1.37, 1.5, 1.62, 1.75, 1.87, 2].map((u, i): [number, Pose] => [u, P(CH(i % 2 ? 1 : 2))]), [2.5, P(CH(0))], [3, P()]],
  // pukulan satu inci: kepalan sudah dekat dada lawan, lalu hentakan pinggul pendek meluruskan lengan
  inch: atk({ aR: [78, 4, 52], aL: [70, -16, 104], twist: -18, lean: 2, y: -.06, hdT: 0, lL: [30, 40, 6], lR: [-22, 34, 6] },
    { aR: [90, 0, 0], aL: [64, -20, 110], twist: 14, lean: 16, y: -.09, hd: 6, hdT: 0, lL: [40, 46, 6], lR: [-34, 20, 6] }, .85),
  spin: atk({ lR: [40, 90, 8], aL: [20, 50, 60], aR: [20, 50, 60], twist: -60 }, { lR: [88, 5, 12], lL: [-4, 10, 0], aL: [10, 82, 16], aR: [10, 82, 16], lean: -8, twist: 0 }),
};
const POSES = {
  jumpUp: P({ lL: [54, 98, 5], lR: [22, 84, 5], aL: [64, 42, 60], aR: [44, 42, 70], lean: 4 }),
  jumpDn: P({ lL: [28, 30, 6], lR: [-12, 42, 6], aL: [104, 44, 30], aR: [96, 46, 34], lean: 2 }),
  crouch: P({ lL: [80, 128, 10], lR: [56, 122, 10], lean: 24, hd: -14 }),
  block: P({ aL: [78, -20, 118], aR: [72, -18, 122], lean: -5, hd: 10, lL: [28, 44, 6], lR: [-22, 36, 8], twist: -8 }),
  // kebal di tempat: berdiri tegak, lengan menyilang di depan dada
  immune: P({ aL: [78, -20, 118], aR: [72, -18, 122], lean: 0, hd: 6, lL: [16, 22, 7], lR: [-12, 20, 7], twist: 0 }),
  dash: P({ lean: 32, aL: [-52, 16, 30], aR: [-52, 16, 30], lL: [54, 44, 5], lR: [-44, 30, 6], twist: 0, hd: -18 }),
  hitA: P({ lean: -24, sp: -10, hd: -26, aL: [8, 32, 40], aR: [-4, 38, 50], twist: 18, lL: [10, 24, 6], lR: [-26, 20, 8] }),
  hitB: P({ lean: 18, sp: 10, hd: 20, aL: [30, 30, 70], aR: [24, 34, 80], twist: -30, lL: [20, 40, 6], lR: [-16, 34, 8] }),
  fly: P({ pitch: -62, aL: [62, 52, 30], aR: [40, 62, 30], lL: [44, 44, 8], lR: [8, 54, 10], twist: 0, hd: 10 }),
  lie: P({ pitch: -90, aL: [4, 72, 12], aR: [8, 64, 16], lL: [6, 12, 12], lR: [-4, 18, 14], twist: 0, hdT: 0, lean: 0 }),
  win: P({ aR: [172, 14, 24], aL: [8, 38, 84], lL: [6, 6, 9], lR: [-4, 6, 9], twist: 0, lean: -4, hdT: 0, hd: -8 }),
  lose: P({ lean: 30, hd: 30, aL: [10, 8, 10], aR: [10, 8, 10], lL: [10, 14, 6], lR: [-4, 12, 6], twist: 0, hdT: 0 }),
  lifted: P({ lean: 38, hd: 24, twist: 0, hdT: 0, aL: [30, 40, 40], aR: [20, 45, 50], lL: [16, 34, 6], lR: [-4, 40, 8] }),
  fall: P({ pitch: 24, aL: [150, 40, 30], aR: [130, 50, 20], lL: [40, 60, 12], lR: [-20, 50, 12] }),
  show: P({ twist: 0, hdT: 0, lean: 2, aL: [10, 12, 22], aR: [14, 16, 60], lL: [6, 8, 7], lR: [-5, 8, 7] }),
};

/** Putaran badan spinning back kick (u → derajat): -20 = kuda-kuda, 180 = membelakangi lawan, 340 = kembali menghadap. */
const SPIN_TW: [number, number][] = [[0, -20], [.3, -10], [1.08, 192], [2.05, 214], [3, 340]];
/** Tinju putar: berputar ke arah sebaliknya hampir satu putaran penuh; -380 ≡ kuda-kuda (-20). */
const SPIN_FIST: [number, number][] = [[0, -20], [.75, -150], [1.08, -320], [2.05, -350], [3, -380]];
/** Salto mekar (derajat pinggul): 0 = tegak, -360 = satu putaran ke belakang. */
const FLIP_P: [number, number][] = [[0, 0], [.75, 8], [1.08, -110], [2.05, -300], [2.6, -360], [3, -360]];
function lerpPts(u: number, pts: [number, number][]) {
  if (u <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [u0, v0] = pts[i - 1], [u1, v1] = pts[i]; return v0 + (v1 - v0) * (u - u0) / (u1 - u0); }
  return pts[pts.length - 1][1];
}
export interface AnimCtx { state: string; anim?: string; u: number; st: number; t: number; vy: number; walkPh: number; back: boolean; landed: boolean; alt: boolean; emo?: number; /** tinggi badan saat dipegang suplex (undefined = tidak dipegang) */ held?: number; thrown?: boolean }
/** Pose emote ejekan (nomor = indeks EMOTES + 1); st = detik sejak emote mulai. */
function emotePose(id: number, st: number, out: Pose) {
  out.set(POSES.show);
  switch (id) {
    case 2: { // "ayo sini": tangan kanan menjulur dan jari melambai memanggil, tangan kiri di pinggang
      const k = Math.max(0, Math.sin(st * 9));
      out[0] = k * .01; out[3] = 3; out[7] = -6; out[8] = -8; out[1] = -4;
      out[9] = -12; out[10] = 42; out[11] = 100; out[12] = 55; out[13] = 55; out[14] = 15 + k * 85;
      out[17] = 10; out[20] = 10; return;
    }
    case 3: { // pamer otot: double biceps berdenyut, dada membusung, badan menoleh kiri-kanan
      const k = Math.max(0, Math.sin(st * 6)), side = Math.sin(st * 2.6);
      out[0] = k * .012; out[1] = -2; out[5] = -6; out[6] = side * 14; out[7] = -4;
      out[9] = 90; out[10] = 88; out[11] = 100 + k * 25; out[12] = 90; out[13] = 88; out[14] = 100 + k * 25;
      out[17] = 14; out[20] = 14; out[16] = 14; out[19] = 14; return;
    }
    case 4: { // ketawa ngejek: kedua tangan di pinggang, kepala mendongak, badan terguncang tertawa
      const k = Math.sin(st * 22);
      out[0] = Math.abs(k) * .015; out[1] = -14 + k * 2; out[5] = k * 3; out[7] = -22 + k * 3; out[3] = Math.sin(st * 3) * 8;
      out[9] = -12; out[10] = 42 + k * 3; out[11] = 100; out[12] = -12; out[13] = 42 - k * 3; out[14] = 100;
      out[16] = 12; out[19] = 12; return;
    }
    default: { // joget gemoy (referensi video): fase 1 lengan terentang melambai bergantian, fase 2 kepalan dipompa di depan dada
      const ph = st * 7, w = Math.sin(ph), v = Math.cos(ph * 2), up = Math.max(0, w), dn = Math.max(0, -w);
      out[0] = Math.abs(v) * .03; out[3] = w * 6; out[8] = -w * 10; out[17] = 12; out[20] = 12;
      if (st < 1.8) {
        out[1] = -3; out[6] = w * 8; out[7] = -6;
        out[9] = 25; out[10] = 80 + w * 28; out[11] = 30 + dn * 25; out[12] = 25; out[13] = 80 - w * 28; out[14] = 30 + up * 25;
        out[15] = 10 + up * 8; out[16] = 14 + up * 14; out[18] = -8 + dn * 8; out[19] = 14 + dn * 14;
      } else {
        out[1] = 10; out[6] = w * 18; out[7] = -2 + v * 5;
        out[9] = 20 + up * 32; out[10] = 50 - up * 10; out[11] = 80 + up * 40; out[12] = 20 + dn * 32; out[13] = 50 - dn * 10; out[14] = 80 + dn * 40;
        out[15] = 22 + up * 10; out[16] = 34 + up * 16; out[18] = -4 + dn * 10; out[19] = 34 + dn * 16;
      }
    }
  }
}
/** Menghitung pose target untuk state petarung. */
export function poseFor(c: AnimCtx, out: Pose) {
  const t = c.t;
  switch (c.state) {
    case 'attack': {
      const fr = ATK[c.anim!] || ATK.jab; seq(c.u, fr, out);
      if (c.anim === 'spin' && c.u > .75 && c.u < 2.3) out[2] = -(c.u - .75) / 1.55 * 720;
      if (c.anim === 'spinkick') out[2] = lerpPts(c.u, SPIN_TW);
      if (c.anim === 'spinfist' || c.anim === 'spinslash') out[2] = lerpPts(c.u, SPIN_FIST);
      if (c.anim === 'flipkick') out[21] = lerpPts(c.u, FLIP_P);
      return;
    }
    case 'walk': {
      out.set(S0); const ph = c.walkPh * (c.back ? -1 : 1), s = Math.sin(ph), k = Math.cos(ph);
      out[15] = 10 + 28 * s; out[16] = 26 + 26 * Math.max(0, k); out[18] = -6 - 28 * s; out[19] = 24 + 26 * Math.max(0, -k);
      out[0] = Math.abs(k) * .015; return;
    }
    case 'jump': seq(c.vy, [[-6, POSES.jumpDn], [4, POSES.jumpUp]], out); return;
    case 'crouch': out.set(POSES.crouch); return;
    case 'block': out.set(POSES.block); return;
    case 'dash': out.set(POSES.dash); return;
    case 'immune': out.set(POSES.immune); out[0] = Math.sin(t * 9) * .02; return;
    case 'hit': out.set(c.alt ? POSES.hitB : POSES.hitA); return;
    case 'down': case 'ko':
      // diangkat suplex: badan tegak lunglai tersampir ke bahu penyerang, kaki menjuntai
      if (c.thrown && !c.landed) {
        // lanjut berputar ke depan; begitu kepala mendekati lantai pinggul menekuk (kaki melipat ke atas kepala), lalu mendarat telentang
        const pit = 120 + Math.min(150, c.st * 700), k = Math.min(1, Math.max(0, (pit - 170) / 80));
        out.set(POSES.lifted); out[4] = pit; out[15] = out[18] = 16 + 94 * k; out[16] = out[19] = 34 + 30 * k; out[1] = 38 + 12 * k; return;
      } // lanjut berputar ke depan, mendarat telentang (≡ pose lie)
      if (c.held !== undefined && !c.landed) { out.set(POSES.lifted); out[4] = Math.max(0, c.held - .35) * 110; return; } // makin tinggi terangkat makin terbalik, kepala lebih dulu melewati bahu penyerang
      out.set(c.landed ? POSES.lie : POSES.fly); if (!c.landed) out[4] = -40 - Math.min(50, c.st * 160); return;
    case 'getup': seq(c.st, [[0, POSES.lie], [.3, POSES.crouch]], out); return;
    case 'win': out.set(POSES.win); out[0] = Math.abs(Math.sin(t * 5)) * .06; out[12] = 172 + Math.sin(t * 10) * 6; return;
    case 'lose': out.set(POSES.lose); return;
    case 'emote': emotePose(c.emo || 1, c.st, out); return;
    case 'fall': out.set(POSES.fall); out[9] = 150 + Math.sin(t * 22) * 30; out[12] = 130 - Math.sin(t * 22) * 30; return;
    case 'show': out.set(POSES.show); out[0] = Math.sin(t * 2) * .008; out[5] = Math.sin(t * 2) * 1.5; out[11] = 22 + Math.sin(t * 2) * 3; return;
    default: {
      out.set(S0); const b = Math.sin(t * 3.2);
      out[0] = b * .012; out[5] = b * 2; out[11] = 100 + b * 4; out[14] = 116 - b * 4; out[16] = 30 + b * 2; out[19] = 24 + b * 2;
    }
  }
}

// ---------- Model ----------
export class CharModel {
  group = new THREE.Group(); private tilt = new THREE.Group(); private pelvis = new THREE.Group(); private spine = new THREE.Group(); private head = new THREE.Group();
  private arms: THREE.Group[][] = []; private legs: THREE.Group[][] = [];
  handL = new THREE.Object3D(); handR = new THREE.Object3D(); chest = new THREE.Object3D();
  pose = P(); private toon: THREE.MeshToonMaterial[] = []; private glow: THREE.MeshBasicMaterial[] = []; private glowAcc: THREE.MeshBasicMaterial[] = [];
  private sway: { o: THREE.Object3D; a: number; s: number; base: number }[] = []; private outlines: THREE.Object3D[] = [];
  /** karakter dari model GLB: rangka di atas menjadi penggerak tak terlihat */
  private glb: GlbRig | null = null;
  scale: number;

  /** alt = palet warna kedua, dipakai pemain 2 bila kedua pemain memilih karakter yang sama. */
  constructor(public def: CharDef, elem: Elem = def.elem, alt = false) {
    // palet ke-2: kostum utama putih (atau hitam untuk kostum terang), warna asli jadi aksen, rambut digelapkan
    const light = new THREE.Color(def.look.c1).getHSL({ h: 0, s: 0, l: 0 }).l > .45;
    const glb = def.look.style === 'glb' && hasModel(def.id);
    const lk0 = def.look.style === 'glb' && !glb ? { ...def.look, style: def.look.base ?? 'swoosh' as const } : def.look; // model gagal dimuat: tampil prosedural
    const lk = alt ? { ...lk0, c1: light ? 0x24262f : 0xe6e7ee, c2: lk0.c1, hair: shade(lk0.hair, .5) } : lk0, b = lk.bulk, E = ELEMS[elem];
    this.scale = lk.h;
    const body = new THREE.Group(); body.scale.setScalar(lk.h); this.group.add(body); body.add(this.tilt); this.tilt.add(this.pelvis);
    const T = (c: number) => { const m = new THREE.MeshToonMaterial({ color: c, gradientMap: gradient() }); this.toon.push(m); return m; };
    const Gm = (acc = false) => { const m = new THREE.MeshBasicMaterial({ color: acc ? E.acc : E.col }); (acc ? this.glowAcc : this.glow).push(m); return m; };
    const skin = T(lk.skin), c1 = T(lk.c1), c2 = T(lk.c2), pants = T(shade(lk.c1, .55)), hair = T(lk.hair), dark = T(0x1b1626), gCol = Gm(), gAcc = Gm(true);
    const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, ol = true) => {
      if (glb) { const o = new THREE.Mesh(); o.visible = false; o.position.set(x, y, z); parent.add(o); geo.dispose(); return o; } // penggerak tanpa bentuk
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m);
      if (ol) { const o = new THREE.Mesh(geo, outlineMat); m.add(o); this.outlines.push(o); }
      return m;
    };
    const cap = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(.01, len - r), 4, 10);
    const sph = (r: number) => new THREE.SphereGeometry(r, 14, 10);
    const rock = (r: number) => new THREE.DodecahedronGeometry(r, 0);
    const cone = (r: number, h: number) => new THREE.ConeGeometry(r, h, 8);

    // panggul + kaki
    add(this.pelvis, sph(.15), pants).scale.set(1.15 * b, .78, .95 * b);
    for (const s of [1, -1]) {
      const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(s * .1 * Math.sqrt(b), -.02, 0); knee.position.y = -TH;
      this.pelvis.add(hip); hip.add(knee); this.legs.push([hip, knee]);
      add(hip, cap(.088 * b, TH), pants, 0, -TH / 2, 0);
      add(knee, cap(.07 * b, SH - .1), pants, 0, -SH / 2 + .06, 0);
      add(knee, cap(.082 * b, .2), c2, 0, -SH + .13, 0);
      add(knee, new THREE.BoxGeometry(.13 * b, .09, .26), c2, 0, -SH + .01, .05);
    }
    // badan
    this.spine.position.y = .05; this.pelvis.add(this.spine);
    const torso = add(this.spine, new THREE.CylinderGeometry(.2 * lk.sh, .135 * b, TORSO, 12), c1, 0, TORSO / 2, 0); torso.scale.z = .72;
    add(this.spine, new THREE.CylinderGeometry(.15 * b, .15 * b, .07, 12), gAcc, 0, .03, 0).scale.z = .8;
    const gem = add(this.spine, sph(.07), gCol, 0, TORSO * .62, .125 * lk.sh, false); // permata elemen di dada
    this.chest.position.set(0, TORSO * .6, 0); this.spine.add(this.chest);
    for (const s of [1, -1]) {
      const sh = new THREE.Group(), el = new THREE.Group(); sh.position.set(s * .225 * lk.sh, TORSO - .06, 0); el.position.y = -UA;
      this.spine.add(sh); sh.add(el); this.arms.push([sh, el]);
      add(sh, sph(.09 * b), c2, 0, 0, 0);
      add(sh, cap(.066 * b, UA), skin, 0, -UA / 2, 0);
      add(el, cap(.058 * b, FA), skin, 0, -FA / 2, 0);
      add(el, new THREE.CylinderGeometry(.07 * b, .064 * b, .13, 10), c2, 0, -FA * .55, 0);
      add(el, sph(.075 * b), skin, 0, -FA - .02, 0);
      const h = s > 0 ? this.handL : this.handR; h.position.set(0, -FA - .02, 0); el.add(h);
      if (glb) continue;
      const orb = new THREE.Mesh(sph(.11), new THREE.MeshBasicMaterial({ color: E.col, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.glow.push(orb.material as THREE.MeshBasicMaterial); h.add(orb);
    }
    // kepala
    this.head.position.y = TORSO + .03; this.spine.add(this.head);
    add(this.head, new THREE.CylinderGeometry(.05 * b, .06 * b, .08, 8), skin, 0, .02, 0, false);
    const hy = .2;
    add(this.head, sph(.19), skin, 0, hy, 0).scale.set(1, 1.06, 1);
    for (const s of [1, -1]) {
      add(this.head, sph(.03), dark, s * .075, hy + .015, .168, false).scale.set(1, 1.25, .5);
      add(this.head, sph(.009), new THREE.MeshBasicMaterial({ color: 0xffffff }), s * .068, hy + .03, .188, false);
      const br = add(this.head, new THREE.BoxGeometry(.07, .016, .02), lk.style === 'rock' ? dark : hair, s * .075, hy + .075, .175, false); br.rotation.z = -s * .28;
    }
    const capGeo = new THREE.SphereGeometry(.205, 16, 10, 0, Math.PI * 2, 0, Math.PI * .5);
    const hairCap = (m: THREE.Material) => { const c = add(this.head, capGeo, m, 0, hy + .01, -.012); c.rotation.x = -.62; return c; };
    const swayOf = (o: THREE.Object3D, a: number, s: number) => this.sway.push({ o, a, s, base: o.rotation.x });
    const tab = (z: number, col: THREE.Material, len = .34) => { const g = new THREE.Group(); g.position.set(0, -.04, z); this.pelvis.add(g); add(g, new THREE.BoxGeometry(.2 * b, len, .025), col, 0, -len / 2, 0); g.rotation.x = z > 0 ? -.12 : .2; swayOf(g, .12, 3); return g; };

    switch (lk.style) {
      case 'flow': {
        hairCap(hair);
        let par: THREE.Object3D = this.head, y = hy + .05, z = -.17;
        for (let i = 0; i < 4; i++) { // kuncir panjang mengalir
          const g = new THREE.Group(); g.position.set(0, y, z); par.add(g);
          add(g, cap(.075 - i * .012, .2), i > 1 ? T(mix(lk.hair, 0xffffff, .45)) : hair, 0, -.1, 0);
          g.rotation.x = i ? -.22 : 1.0; swayOf(g, .14, 2.6 + i * .3); par = g; y = -.2; z = 0;
        }
        tab(.11, c2); tab(-.11, c2, .42);
        for (const a of this.arms) add(a[1], new THREE.TorusGeometry(.085, .014, 6, 14), gCol, 0, -FA * .3, 0, false).rotation.x = Math.PI / 2;
        add(this.head, new THREE.TorusGeometry(.197, .011, 6, 24), gAcc, 0, hy + .1, -.005, false).rotation.x = Math.PI / 2 - .42;
        break;
      }
      case 'flame': {
        hairCap(T(shade(lk.hair, .8)));
        const fl = [[0, .36, -.04, .1, .34, -.3], [.09, .31, -.06, .075, .26, -.2], [-.09, .31, -.06, .075, .26, -.2], [0, .29, -.15, .085, .3, -.9], [.07, .2, -.19, .06, .24, -1.3], [-.07, .2, -.19, .06, .24, -1.3]];
        fl.forEach((f, i) => { const m = add(this.head, cone(f[3], f[4]), i === 0 || i === 3 ? gAcc : gCol, f[0], hy + f[1] - .1, f[2], false); m.rotation.x = f[5]; m.rotation.z = -f[0] * 3; swayOf(m, .14, 7 + i); });
        tab(-.11, c1, .3);
        for (const a of this.arms) add(a[1], new THREE.CylinderGeometry(.078 * b, .07 * b, .07, 10), gAcc, 0, -FA * .78, 0, false);
        break;
      }
      case 'rock': {
        add(this.head, rock(.13), c1, 0, hy + .15, -.03).scale.set(1.35, .8, 1.3);
        add(this.head, new THREE.BoxGeometry(.3, .05, .06), c1, 0, hy + .085, .15);
        add(this.head, new THREE.BoxGeometry(.2, .07, .1), c1, 0, hy - .14, .1);
        for (const a of this.arms) { add(a[0], rock(.17), c1, 0, .05, 0).rotation.set(.4, .7, .2); add(a[1], rock(.13), c1, 0, -FA * .6, 0).scale.set(1, 1.4, 1); add(a[1], rock(.05), gAcc, 0, -FA * .6, .11, false); }
        add(this.spine, rock(.16), c1, 0, TORSO * .75, -.15).rotation.set(.5, .2, 0);
        add(this.spine, rock(.11), gAcc, .1, TORSO * .45, -.14, false);
        break;
      }
      case 'swoosh': {
        hairCap(hair);
        [[0, .3, -.1, -1.2, .32], [.08, .26, -.1, -1.35, .26], [-.08, .26, -.1, -1.35, .26], [0, .2, -.15, -1.7, .26]].forEach(f => { const m = add(this.head, cone(.07, f[4]), hair, f[0], hy + f[1] - .1, f[2] - .08); m.rotation.x = f[3]; });
        add(this.spine, new THREE.TorusGeometry(.12, .045, 8, 16), c2, 0, TORSO + .02, 0).rotation.x = Math.PI / 2;
        for (const s of [1, -1]) { const g = new THREE.Group(); g.position.set(s * .06, TORSO, -.12); this.spine.add(g); add(g, new THREE.BoxGeometry(.09, .5, .02), c2, 0, -.25, 0); g.rotation.x = .75 + s * .12; swayOf(g, .25, 5 + s); }
        tab(.1, c2, .26);
        break;
      }
      case 'bolt': {
        hairCap(dark);
        for (let i = 0; i < 5; i++) { const m = add(this.head, cone(.045, .2 + (i % 2) * .08), gAcc, (i % 2 ? .02 : -.02), hy + .27 - i * .028, .1 - i * .07, false); m.rotation.x = -.25 - i * .32; }
        add(this.head, new THREE.BoxGeometry(.3, .045, .06), gAcc, 0, hy + .02, .16, false);
        for (const a of this.arms) { add(a[0], cone(.07, .2), c1, 0, .1, 0).rotation.z = 0; add(a[1], new THREE.TorusGeometry(.078, .013, 6, 12), gAcc, 0, -FA * .4, 0, false).rotation.x = Math.PI / 2; }
        tab(-.11, c2, .36);
        break;
      }
      case 'leaf': {
        hairCap(hair);
        for (let i = 0; i < 7; i++) { const a = (i - 3) * .42, m = add(this.head, sph(.11), i % 2 ? T(shade(lk.hair, .8)) : hair, Math.sin(a) * .17, hy + .1 - Math.abs(i - 3) * .03, -.1 - Math.cos(a) * .1); m.scale.set(.55, .2, 1.25); m.rotation.set(-.75, a, 0); }
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(this.head, sph(.035), gAcc, .15 + Math.cos(a) * .04, hy + .13 + Math.sin(a) * .04, .09, false); }
        add(this.head, sph(.03), new THREE.MeshBasicMaterial({ color: 0xffe066 }), .15, hy + .13, .115, false);
        for (const a of this.arms) for (let i = 0; i < 2; i++) add(a[1], new THREE.TorusGeometry(.07, .013, 6, 12), hair, 0, -FA * (.3 + i * .3), 0, false).rotation.set(Math.PI / 2, 0, .4);
        for (let i = 0; i < 5; i++) { const a = (i - 2) * .5, g = new THREE.Group(); g.position.set(Math.sin(a) * .14 * b, -.02, Math.cos(a) * .1 - .02); this.pelvis.add(g); const m = add(g, sph(.1), i % 2 ? c1 : hair, 0, -.13, 0); m.scale.set(.6, 1.5, .18); g.rotation.set(Math.cos(a) > .5 ? -.3 : .25, a, 0); swayOf(g, .1, 3 + i); }
        break;
      }
      case 'afro': { // Kiting Man: bertelanjang dada, rambut kribo, kacamata, handwrap putih ala Muay Thai di tangan & kaki, tato di lengan
        torso.material = skin; gem.visible = false;
        const meshes = (o: THREE.Object3D) => o.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).material !== outlineMat);
        const wrap = T(0xf3f1ea), ink = T(0x1d1a22);
        const ring = (par: THREE.Object3D, r: number, y: number, mat: THREE.Material, t = .014) => add(par, new THREE.TorusGeometry(r, t, 6, 16), mat, 0, y, 0, false).rotation.x = Math.PI / 2;
        for (const [sh, el] of this.arms) {
          for (const m of meshes(sh)) m.material = skin; // bahu telanjang
          for (const m of meshes(el)) if (m.geometry.type === 'SphereGeometry' || m.geometry.type === 'CylinderGeometry') { m.material = wrap; if (m.geometry.type === 'SphereGeometry') m.scale.setScalar(1.12); } // kepalan & pergelangan dibalut
          for (const y of [-FA * .7, -FA * .84]) ring(el, .062 * b, y, wrap, .016); // lilitan handwrap
          // tato: dua gelang tribal di lengan atas + mata panah di bawahnya
          ring(sh, .07 * b, -UA * .3, ink, .01); ring(sh, .068 * b, -UA * .42, ink, .007);
          for (let i = 0; i < 3; i++) { const a = (i - 1) * .9, m = add(sh, cone(.022, .07), ink, Math.sin(a) * .066 * b, -UA * .56, Math.cos(a) * .066 * b, false); m.rotation.x = Math.PI; }
        }
        for (const [, knee] of this.legs) {
          for (const m of meshes(knee)) m.material = m.geometry.type === 'CapsuleGeometry' && m.position.y < -SH + .2 ? wrap : skin; // betis & telapak telanjang, pergelangan kaki dibalut
          for (const y of [-SH + .2, -SH + .07]) ring(knee, .074 * b, y, wrap, .015); // lilitan di pergelangan & punggung kaki
        }
        // rambut kribo: bola besar di belakang garis dahi + benjolan ikal di permukaannya
        const curl = T(shade(lk.hair, 1.5));
        add(this.head, sph(.25), hair, 0, hy + .16, -.1).scale.set(1.08, .92, 1);
        for (let i = 0; i < 16; i++) {
          const a = i * 2.4, e = .25 + (i % 4) * .3, r = .245;
          const x = Math.cos(a) * Math.cos(e) * r * 1.08, y = Math.sin(e) * r * .92, z = Math.sin(a) * Math.cos(e) * r;
          if (z > .08 && y < .12) continue; // jangan menutupi wajah
          add(this.head, sph(.075), i % 3 ? hair : curl, x, hy + .16 + y, -.1 + z, false);
        }
        // kacamata: dua bingkai bulat, lensa tipis kebiruan, jembatan, dan gagang ke telinga
        const frame = T(0x141414), lens = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: .35, depthWrite: false });
        for (const s of [1, -1]) {
          add(this.head, new THREE.TorusGeometry(.05, .011, 6, 18), frame, s * .075, hy + .02, .19, false);
          add(this.head, new THREE.CircleGeometry(.045, 16), lens, s * .075, hy + .02, .188, false);
          add(this.head, new THREE.BoxGeometry(.012, .012, .17), frame, s * .165, hy + .03, .1, false);
        }
        add(this.head, new THREE.BoxGeometry(.05, .012, .012), frame, 0, hy + .03, .195, false);
        break;
      }
      case 'sifu': { // Sifu Wing: jubah changshan sampai betis, kerah tegak, kancing simpul, manset putih, rambut pendek rapi
        gem.visible = false;
        const meshes = (o: THREE.Object3D) => o.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).material !== outlineMat);
        const trim = c2, shoe = T(0x15151a), trousers = T(0x1d1d24);
        for (const [sh, el] of this.arms) {
          for (const m of meshes(sh)) m.material = c1; // lengan jubah
          for (const m of meshes(el)) if (m.geometry.type === 'CapsuleGeometry') m.material = c1; else if (m.geometry.type === 'CylinderGeometry') m.material = trim; // manset putih, tangan tetap kulit
        }
        for (const [hip, knee] of this.legs) {
          for (const m of [...meshes(hip), ...meshes(knee)]) m.material = trousers;
          for (const m of meshes(knee)) if (m.geometry.type === 'BoxGeometry' || m.position.y < -SH + .2) m.material = shoe; // sepatu kain hitam
          add(knee, new THREE.BoxGeometry(.135 * b, .022, .27), trim, 0, -SH - .035, .05, false); // sol putih
        }
        for (const m of meshes(this.pelvis)) m.material = c1;
        // kerah tegak dan lima kancing simpul menyilang dari leher ke ketiak kanan
        add(this.spine, new THREE.CylinderGeometry(.085, .095, .07, 14, 1, true), trim, 0, TORSO + .01, 0, false);
        [[0, .43], [.04, .38], [.09, .33], [.13, .26], [.15, .18]].forEach(([x, y]) => add(this.spine, new THREE.BoxGeometry(.045, .016, .02), trim, -x * lk.sh, TORSO * y / .5 * .98, .145 * lk.sh - x * .25, false));
        add(this.spine, new THREE.BoxGeometry(.012, .2, .012), trim, -.06 * lk.sh, TORSO * .62, .142 * lk.sh, false).rotation.z = -.55; // tepi lipatan dada
        // rok jubah: panel depan, belakang, dan samping sampai betis (ikut berayun)
        const skirt = (z: number, x: number, w: number, len: number, ry: number) => { const g = new THREE.Group(); g.position.set(x, -.02, z); g.rotation.y = ry; this.pelvis.add(g); add(g, new THREE.BoxGeometry(w * b, len, .03), c1, 0, -len / 2, 0); g.rotation.x = z > 0 ? -.1 : z < 0 ? .14 : 0; swayOf(g, .08, 2.4); return g; };
        skirt(.12, 0, .3, .66, 0); skirt(-.12, 0, .32, .7, 0);
        for (const sx of [1, -1]) { const g = skirt(0, sx * .16 * b, .2, .6, Math.PI / 2); g.rotation.z = -sx * .08; }
        // rambut pendek disisir ke belakang dengan sedikit uban di samping
        hairCap(hair);
        add(this.head, sph(.2), hair, 0, hy + .06, -.05, false).scale.set(1.02, .72, .95);
        for (const sx of [1, -1]) add(this.head, sph(.06), T(0x8d8a90), sx * .165, hy + .03, -.03, false).scale.set(.5, 1.2, 1.3);
        break;
      }
      case 'glb': {
        this.glb = new GlbRig(def.id, { pelvis: this.pelvis, spine: this.spine, head: this.head, arms: this.arms, legs: this.legs }, this.group, lk.h, gradient(), alt);
        this.toon.push(...this.glb.toon); this.outlines.push(...this.glb.outlines);
        break;
      }
      case 'crown': {
        hairCap(c2);
        for (const s of [1, -1]) { const h1 = add(this.head, cone(.055, .22), c2, s * .15, hy + .2, -.02); h1.rotation.z = -s * .7; const h2 = add(this.head, cone(.035, .2), c2, s * .25, hy + .34, -.02); h2.rotation.z = -s * .1; add(this.arms[s > 0 ? 0 : 1][0], cone(.09, .3), c2, s * .04, .14, 0).rotation.z = -s * .5; }
        add(this.head, new THREE.TorusGeometry(.15, .018, 6, 20), gAcc, 0, hy + .34, 0, false).rotation.x = Math.PI / 2;
        const g = new THREE.Group(); g.position.set(0, TORSO - .04, -.13); this.spine.add(g); add(g, new THREE.BoxGeometry(.5, .95, .02), T(0x3a1f5c), 0, -.47, 0); g.rotation.x = .22; swayOf(g, .12, 2.2);
        tab(.11, c2, .4);
        break;
      }
    }
  }

  setElem(e: Elem) { const E = ELEMS[e]; for (const m of this.glow) m.color.setHex(E.col); for (const m of this.glowAcc) m.color.setHex(E.acc); }
  flash(k: number) { for (const m of this.toon) m.emissive.setScalar(k); }
  setOutline(on: boolean) { for (const o of this.outlines) o.visible = on; }
  /** Klip animasi bawaan model GLB (mis. 'Eating'); null = pose prosedural. Tidak berpengaruh pada model prosedural. */
  clip(n: string | null) { if (this.glb && (!n || this.glb.hasClip(n))) this.glb.play(n); }
  /** Raka: tudung diturunkan selama emote Tudung. */
  hoodDown(d: boolean) { this.glb?.hoodDown(d); }
  /** Warna kulit kehijauan saat beracun (0–1). */
  tint(k: number) { if (k > 0) for (const m of this.toon) m.emissive.setRGB(.02 * k, .1 * k, 0); }

  /** Menghaluskan pose saat ini menuju target lalu menerapkannya ke rangka. */
  apply(target: Pose, dt: number, rate: number, time: number) {
    const k = dt <= 0 ? 1 : 1 - Math.exp(-rate * dt), p = this.pose;
    // twist (indeks 2) lewat jalur terpendek, agar putaran penuh (spin, spinkick) tidak "terurai" balik
    for (let i = 0; i < 22; i++) { const d = target[i] - p[i]; p[i] += (i === 2 || i === 4 || i === 21 ? ((d % 360) + 540) % 360 - 180 : d) * k; }
    p[21] = ((p[21] % 360) + 540) % 360 - 180; p[4] = ((p[4] % 360) + 540) % 360 - 180; // pitch juga: bantingan berputar >180° // salto: simpan di -180..180 agar kembali ke 0 lewat jalur terpendek
    const drop = (h: number, kn: number, s: number) => TH * Math.cos(h * D) * Math.cos(s * D) + SH * Math.cos((h - kn) * D);
    const lie = Math.min(1, Math.abs(p[4]) / 90);
    const py = Math.max(drop(p[15], p[16], p[17]), drop(p[18], p[19], p[20]), .25) + FOOT;
    this.pelvis.position.y = py + p[0];
    this.pelvis.rotation.set(p[21] * D, p[2] * D, p[3] * D); // flip berporos di pinggul (salto)
    this.tilt.rotation.x = p[4] * D; this.tilt.position.set(0, lie * .17, lie * .45);
    this.spine.rotation.set(p[1] * D + p[5] * D, p[6] * D, 0);
    this.head.rotation.set(p[7] * D, p[8] * D, 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, a = this.arms[i], l = this.legs[i], ai = 9 + i * 3, li = 15 + i * 3;
      a[0].rotation.set(-p[ai] * D, 0, s * p[ai + 1] * D); a[1].rotation.x = -p[ai + 2] * D;
      l[0].rotation.set(-p[li] * D, 0, s * p[li + 2] * D); l[1].rotation.x = p[li + 1] * D;
    }
    for (const w of this.sway) w.o.rotation.x = w.base + Math.sin(time * w.s + w.s) * w.a;
    this.glb?.sync(time);
  }
}
