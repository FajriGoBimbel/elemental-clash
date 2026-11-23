// Data game: elemen, karakter, jurus, arena, tingkat bot, mode cerita.
export type L = [string, string]; // [Indonesia, English]
export type Elem = 'air' | 'api' | 'batu' | 'angin' | 'petir' | 'tumbuhan' | 'netral' | 'bayangan' | 'racun';

export const ELEM_ORDER: Elem[] = ['air', 'api', 'batu', 'angin', 'petir', 'tumbuhan'];

export const ELEMS: Record<Elem, { name: L; col: number; acc: number; strong: Elem[]; weak: Elem[] }> = {
  air: { name: ['Air', 'Water'], col: 0x1fc7c1, acc: 0xeaffff, strong: ['api', 'batu'], weak: ['petir', 'tumbuhan'] },
  api: { name: ['Api', 'Fire'], col: 0xff5a1f, acc: 0xffd23a, strong: ['tumbuhan', 'batu'], weak: ['air', 'angin'] },
  batu: { name: ['Batu', 'Stone'], col: 0xb07a4c, acc: 0xe0b955, strong: ['petir', 'angin'], weak: ['air', 'api'] },
  angin: { name: ['Angin', 'Wind'], col: 0x6fe3b8, acc: 0xeef9f6, strong: ['api', 'tumbuhan'], weak: ['batu', 'petir'] },
  petir: { name: ['Petir', 'Lightning'], col: 0x7a6bff, acc: 0xffe83a, strong: ['air', 'angin'], weak: ['batu', 'tumbuhan'] },
  tumbuhan: { name: ['Tumbuhan', 'Plant'], col: 0x1fae5e, acc: 0xff8fc0, strong: ['air', 'petir'], weak: ['api', 'angin'] },
  // bela diri murni: tidak unggul dan tidak kalah dari elemen mana pun (damage selalu ×1)
  netral: { name: ['Bela Diri', 'Martial'], col: 0xc9ced6, acc: 0xff4d4d, strong: [], weak: [] },
  // Bayangan (CR-003): seperti Bela Diri, ×1 terhadap semua elemen; keunggulannya lewat teleport & Tikam Belakang.
  // col = warna UI yang tetap terbaca di latar gelap (ungu tinta #3b2d5e dipakai di mantel model)
  bayangan: { name: ['Bayangan', 'Shadow'], col: 0x9a5ce0, acc: 0xd9a8ff, strong: [], weak: [] },
  // Racun (CR-004): ×1 terhadap semua elemen; keunggulannya lewat racun bertingkat
  racun: { name: ['Racun', 'Poison'], col: 0xa8d335, acc: 0x8e44ff, strong: [], weak: [] },
};

export const ADV = 1.25, DIS = 0.8, ARENA_BONUS = 1.1;
/** Pengali damage elemen penyerang terhadap elemen bertahan. */
export function elemMul(a: Elem, d: Elem): number {
  return ELEMS[a].strong.includes(d) ? ADV : ELEMS[a].weak.includes(d) ? DIS : 1;
}
export const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** bleed = berdarah (detik): damage kecil berkala, tidak menumpuk, tidak bisa mengalahkan lawan */
/** poison = tambah tingkat racun (maks. 3; tiap tingkat damage berkala, durasi 4 dtk diperbarui) */
/** mark = tanda pisau (detik): serangan berikutnya ke lawan bertanda +15% lalu tanda hilang */
export interface StatusFx { burn?: number; shock?: number; slow?: number; root?: number; bleed?: number; poison?: number; mark?: number }
export interface Move {
  id: string; name?: L; desc?: L; anim: string;
  su: number; ac: number; re: number; dmg: number;
  box?: [number, number, number, number]; // x0, x1 (ke depan), y0, y1 relatif terhadap kaki
  /** `grab` = tangkapan/bantingan: menembus tangkisan & armor, tapi luput bila lawan di udara atau terbaring.
   *  `pin` = pukulan ke lawan terbaring yang menahannya tetap di lantai (ground & pound). `sub` = pamungkas kuncian (lihat Match.submission). */
  grab?: boolean; pin?: boolean; sub?: boolean;
  /** bantingan: lawan dipegang & diangkat selama sekian detik sebelum dilempar (suplex) */
  throw?: number;
  kb?: [number, number]; stun?: number; launch?: boolean; strong?: boolean; otg?: boolean; // otg: bisa mengenai lawan yang terbaring & melontarkannya
  lunge?: number; armor?: boolean; inv?: boolean; multi?: number;
  /** bagian damage yang kembali sebagai HP penyerang bila kena (bukan ditangkis) */
  drain?: number;
  /** efek visual khas gerakan (lihat FightView), mis. 'fireFist' */
  vis?: string;
  /** `pass` = menembus lawan (tidak saling dorong) selama menerjang; `hop` = penyerang melompat (vy) saat pukulan aktif */
  pass?: boolean; hop?: number;
  fx?: StatusFx; spawn?: string; cd?: number; ult?: boolean; air?: boolean;
  /** kombo: gerakan berikutnya bila tombol Light (atk) / Heavy (hvy) ditekan; `heavy` = lanjutannya menunggu separuh recovery */
  branch?: { atk?: string; hvy?: string }; heavy?: boolean;
  ai?: [number, number];
  /** penutup kombo: [gerakan versi hold, tombol yang ditahan]; `crush` = menembus tangkisan */
  hold?: [string, 'atk' | 'hvy']; crush?: boolean;
  /** slide = hurtbox turun selama gerakan (lolos di bawah proyektil); bounce = penyerang memantul ke udara bila kena; halfBlock = ditangkis tetap separuh damage */
  slide?: boolean; bounce?: number; halfBlock?: boolean;
  /** recoil = penyerang terhentak mundur (m/dtk) bila kena atau ditangkis (Tembakan Dekat Ulrak) */
  recoil?: number;
  /** unblock = tidak bisa ditangkis; flurry = pamungkas Seratus Pukulan (lihat Match.flurry) bila terjangannya kena */
  unblock?: boolean; flurry?: boolean;
}
export interface Look {
  h: number; bulk: number; sh: number; skin: number; c1: number; c2: number; hair: number;
  /** glb = model dari file GLB (lihat gfx/glbrig.ts), bukan bentuk prosedural */
  style: 'flow' | 'flame' | 'rock' | 'swoosh' | 'bolt' | 'leaf' | 'crown' | 'afro' | 'sifu' | 'glb';
  /** bentuk prosedural cadangan bila model GLB gagal dimuat (bawaan 'swoosh') */
  base?: Exclude<Look['style'], 'glb'>;
}
export interface CharDef {
  id: string; name: string; elem: Elem; role: L; style: L;
  hp: number; spd: number; atk: number; def: number; jump: number; tempo: number; regen?: number;
  stats: [number, number, number, number]; // kekuatan, kecepatan, pertahanan, jangkauan (1–5)
  look: Look; moves: Record<string, Move>; price: number; boss?: boolean;
  /** pasif Tahan Banting: bangun lebih cepat, bantingan yang kena memulihkan 1 stamina */
  tough?: boolean;
  /** pasif Tikam Belakang: serangan yang mengenai punggung lawan +20% damage (bukan pamungkas) */
  backstab?: boolean;
  /** ukuran tubuh relatif (tinggi hurtbox & lebar dorong); bawaan 1 */
  size?: number;
  /** jumlah serangan udara per lompatan; bawaan 1 */
  airAtk?: number;
  /** klip animasi bawaan model GLB untuk menang & emote (mis. 'Eating') */
  winClip?: string;
  /** Parkour (Raka): kecepatan lompat ganda; juga mengaktifkan pantulan dinding */
  airJump?: number;
  /** Naluri Pemburu (Ulrak): anak panahnya +25% damage bila kena dari jarak ≥ 5 m; bot menjaga jarak */
  archer?: boolean;
  /** Tangkis Lekat (Sifu Wing): tangkis yang ditekan tepat sebelum kena = tepisan tanpa damage, penyerang terhuyung */
  parry?: boolean;
}

/** Serangan dasar + kombo 3 gerakan (L = Light, H = Heavy):
 *  L-L-L jab→cross→hook · L-L-H jab→cross→uppercut · L-H-H jab→roundhouse→spinning back kick
 *  H-H-H teep→roundhouse→kick · H-L-L teep→superman punch→hook · H-H-L teep→roundhouse→elbow
 *  `hv` = ciri elemen untuk semua tendangan berat, `fin` = tambahan khusus kick penutup H-H-H. */
const basic = (reach: number, pw = 1, hv: Partial<Move> = {}, fin: Partial<Move> = {}, over: Record<string, Partial<Move>> = {}): Record<string, Move> => {
  const el: Partial<Move> = { fx: hv.fx }; // ciri elemen untuk gerakan Heavy di kombo campuran
  const mv: Record<string, Move> = {
  a1: { id: 'a1', anim: 'jab', su: .10, ac: .08, re: .20, dmg: 38 * pw, box: [.1, reach, .8, 1.6], kb: [3, 0], stun: .32, lunge: 2.5, branch: { atk: 'a2', hvy: 'a2h' } },
  a2: { id: 'a2', anim: 'cross', su: .11, ac: .08, re: .24, dmg: 46 * pw, box: [.1, reach + .1, .8, 1.6], kb: [3.5, 0], stun: .36, lunge: 3, branch: { atk: 'a3', hvy: 'a3h' } },
  a3: { id: 'a3', anim: 'hook', su: .17, ac: .10, re: .36, dmg: 72 * pw, box: [.1, reach + .35, .8, 1.7], kb: [9, 6], stun: .4, launch: true, strong: true, lunge: 3 },
  // kombo udara L-L-L: lutut → tendangan samping → tendangan kapak (membanting ke lantai); H kapan saja = penutup hvAir.
  // Pukulan udara yang kena menahan penyerang sebentar di udara (lihat Match.melee) agar ketiganya muat dalam satu lompatan.
  air: { id: 'air', anim: 'knee', su: .06, ac: .16, re: .12, dmg: 40 * pw, box: [0, reach * .8, -.3, 1.0], kb: [1, 5], stun: .4, air: true, branch: { atk: 'air2', hvy: 'hvAir' } },
  air2: { id: 'air2', anim: 'airkick', su: .06, ac: .10, re: .14, dmg: 46 * pw, box: [0, reach + .2, -.4, 1.0], kb: [1, 5], stun: .4, air: true, branch: { atk: 'air3', hvy: 'hvAir' } },
  air3: { id: 'air3', anim: 'axekick', su: .12, ac: .10, re: .18, dmg: 64 * pw, box: [0, reach + .1, -.8, 1.2], kb: [3, -16], stun: .4, launch: true, strong: true, air: true },
  low: { id: 'low', anim: 'sweep', su: .14, ac: .10, re: .32, dmg: 50 * pw, box: [.1, reach + .4, 0, .6], kb: [4, 5], stun: .3, launch: true, otg: true, lunge: 2 },
  // kombo berat sengaja lebih lambat dari ringan (ancang-ancang 0,17 / 0,18 / 0,26 dtk, lanjutannya baru bisa setelah separuh recovery);
  // stun 0,75 dtk tetap menjamin kombo tersambung bila kena
  hv: { id: 'hv', anim: 'teep', su: .17, ac: .10, re: .45, dmg: 66 * pw, box: [.1, reach + .45, .6, 1.4], kb: [3, 0], stun: .75, strong: true, heavy: true, armor: true, branch: { hvy: 'hv2', atk: 'hl' }, ...hv }, // armor: tahan Light saat ancang-ancang
  hv2: { id: 'hv2', anim: 'roundhouse', su: .18, ac: .12, re: .48, dmg: 80 * pw, box: [.1, reach + .5, .8, 1.9], kb: [3, 0], stun: .75, strong: true, heavy: true, lunge: 2, branch: { hvy: 'hv3', atk: 'hhl' }, ...hv },
  hv3: { id: 'hv3', anim: 'kick', su: .26, ac: .10, re: .5, dmg: 100 * pw, box: [.1, reach + .35, .6, 1.7], kb: [10, 7], stun: .5, launch: true, strong: true, heavy: true, lunge: 2.5, ...hv, ...fin },
  // varian berat di udara dan sambil menunduk ikut membawa efek elemen serangan berat karakter
  hvAir: { id: 'hvAir', anim: 'airkick', su: .16, ac: .30, re: .10, dmg: 78 * pw, box: [0, reach + .3, -.6, 1.1], kb: [8, 4], stun: .45, launch: true, strong: true, heavy: true, air: true, fx: hv.fx },
  hvLow: { id: 'hvLow', anim: 'uppercut', su: .17, ac: .14, re: .48, dmg: 84 * pw, box: [0, reach + .1, .3, 2.6], kb: [4, 10], stun: .45, launch: true, otg: true, strong: true, heavy: true, lunge: 1.5, fx: hv.fx },
  // kombo campuran: Heavy di dalam rantai Light memakai ancang-ancang cepat (±0,16 dtk) agar pasti tersambung
  a3h: { id: 'a3h', anim: 'uppercut', su: .16, ac: .10, re: .45, dmg: 80 * pw, box: [.1, reach + .35, .6, 2.3], kb: [3, 11], stun: .45, launch: true, strong: true, heavy: true, lunge: 2.5, ...el },
  a2h: { id: 'a2h', anim: 'roundhouse', su: .16, ac: .12, re: .44, dmg: 70 * pw, box: [.1, reach + .5, .8, 1.9], kb: [3, 0], stun: .75, strong: true, heavy: true, lunge: 2, branch: { hvy: 'a3hh' }, ...el },
  a3hh: { id: 'a3hh', anim: 'spinkick', su: .2, ac: .12, re: .5, dmg: 95 * pw, box: [.1, reach + .55, .7, 1.6], kb: [12, 6], stun: .5, launch: true, strong: true, heavy: true, ...el },
  // Light di dalam rantai Heavy: cepat; superman punch melompat maju menutup jarak setelah teep
  hl: { id: 'hl', anim: 'superman', su: .14, ac: .10, re: .3, dmg: 52 * pw, box: [.1, reach + .2, .9, 1.7], kb: [2, 0], stun: .42, lunge: 9, branch: { atk: 'a3' } },
  hhl: { id: 'hhl', anim: 'elbow', su: .12, ac: .10, re: .38, dmg: 75 * pw, box: [.1, reach + .2, .9, 1.8], kb: [8, 6], stun: .4, lunge: 5, launch: true, strong: true },
  };
  // gerakan khas karakter (dipasang sebelum varian hold agar versi hold ikut mewarisinya)
  for (const k in over) mv[k] = { ...mv[k], ...over[k] };
  // hold di penutup kombo: tahan Light = rentetan pukulan yang menahan lawan; tahan Heavy = pukulan charged yang menembus tangkisan
  // penutup kombo Light = ujung rantai L dari a1 (a3 biasanya; a2 / a4 untuk karakter dengan kombo 2 / 4 pukulan)
  let lEnd = 'a1'; while (mv[lEnd].branch?.atk) lEnd = mv[lEnd].branch!.atk!;
  for (const [id, key] of [[lEnd, 'atk'], ['hhl', 'atk'], ['a3h', 'hvy'], ['a3hh', 'hvy'], ['hv3', 'hvy']] as const) {
    const f = mv[id]; if (key === 'atk' && !f.box) continue; // rentetan pukulan butuh hitbox jarak dekat (lemparan tidak)
    f.hold = [id + 'C', key];
    mv[id + 'C'] = key === 'atk'
      ? { ...f, id: id + 'C', hold: undefined, ac: f.ac + .2, multi: .09, dmg: f.dmg * .4, kb: [1.5, 0], launch: false, stun: .5, lunge: (f.lunge || 0) * .6 }
      : { ...f, id: id + 'C', hold: undefined, dmg: f.dmg * 1.5, kb: [f.kb![0] * 1.4, Math.max(f.kb![1], 8)], launch: true, strong: true, crush: true };
  }
  return mv;
};

/** Kiting Man (MMA): striking di Light, clinch & bantingan di Heavy, ground & pound setelah takedown. */
function kitingMoves(): Record<string, Move> {
  const mv = basic(1.15, 1, { name: ['Clinch & Bantingan', 'Clinch & Takedown'] }, {}, {
    a3: { name: ['Tendangan Betis', 'Calf Kick'], desc: ['Penutup L-L-L: tendangan rendah ke betis yang membuat kaki lawan goyah dan melambat. Tahan Light: Overhand yang menjatuhkan lawan.', "L-L-L finisher: a low kick to the calf that buckles the foe's leg and slows them. Hold Light: an Overhand that drops the foe."],
      anim: 'lowkick', su: .14, ac: .1, re: .34, dmg: 58, box: [.1, 1.6, 0, .8], kb: [2, 0], stun: .6, launch: false, strong: true, lunge: 2, fx: { slow: 2.5 } },
    a3h: { name: ['Lutut Terbang', 'Flying Knee'], desc: ['L-L-H: melompat maju dan menghantamkan lutut ke dagu lawan hingga terlempar.', "L-L-H: leaps forward and drives a knee into the foe's chin, launching them."],
      anim: 'flyknee', su: .16, ac: .14, re: .42, dmg: 88, box: [.1, 1.5, .6, 2.2], kb: [6, 9], hop: 6, lunge: 6, launch: true, strong: true },
    hv: { name: ['Lutut Clinch', 'Clinch Knees'], desc: ['Pembuka Heavy: memegang kepala lawan lalu menghantamkan lutut dua kali.', "Heavy opener: grabs the foe's head and drives two knees in."],
      anim: 'gknee', ac: .22, multi: .11, dmg: 38, kb: [1.5, 0], stun: .7, lunge: 3 },
    hv2: { name: ['Sikut Turun', 'Downward Elbow'], anim: 'elbowdown', dmg: 78, kb: [2.5, 0], stun: .8 },
    hv3: { name: ['Takedown', 'Takedown'], desc: ['Penutup H-H-H: menyeruduk pinggang lawan dan membantingnya. Tidak bisa ditangkis, tapi luput bila lawan melompat. Tekan Light setelahnya untuk Ground & Pound.', "H-H-H finisher: shoots for the foe's waist and slams them down. Can't be blocked, but misses a jumping foe. Press Light afterwards for Ground & Pound."],
      anim: 'takedown', su: .22, ac: .14, re: .5, dmg: 80, box: [.1, 1.5, 0, 1.4], kb: [2, 5], stun: .5, launch: true, lunge: 9, grab: true, branch: { atk: 'gnp' } },
    hhl: { name: ['Tinju Belakang Putar', 'Spinning Backfist'], anim: 'spinfist' },
    hl: { name: ['Superman Punch', 'Superman Punch'] },
  });
  // tahan Light di penutup L-L-L: Overhand (bukan rentetan pukulan seperti karakter lain)
  mv.a3C = { ...mv.a3C, name: ['Overhand', 'Overhand'], anim: 'overhand', multi: undefined, ac: .1, dmg: 92, box: [.1, 1.5, .7, 1.9], kb: [5, 7], stun: .5, launch: true, strong: true, fx: undefined, lunge: 3 };
  mv.gnp = { id: 'gnp', name: ['Ground & Pound', 'Ground & Pound'], desc: ['H-H-H-L: menindih lawan yang terbanting lalu memukulinya bertubi-tubi; lawan tertahan di lantai selama dipukul.', 'H-H-H-L: mounts the slammed foe and rains down punches, pinning them to the floor while it lasts.'],
    anim: 'gnp', su: .12, ac: .6, re: .4, dmg: 20, multi: .12, box: [-.8, 1.4, -.2, .9], kb: [0, 0], stun: .3, otg: true, pin: true, lunge: .9 };
  mv.s1 = { id: 's1', name: ['Bantingan Suplex', 'Suplex'], desc: ['Menangkap lawan di jarak sangat dekat lalu membantingnya ke belakang. Tidak bisa ditangkis; hindari dengan dash, lompat, atau menyerang lebih dulu.', "Grabs a foe at very close range and suplexes them behind. Can't be blocked; avoid it by dashing, jumping, or striking first."],
    anim: 'suplex', su: .14, ac: .12, re: .55, dmg: 115, box: [.1, 1.2, 0, 1.7], kb: [-7, 10], stun: .5, launch: true, strong: true, grab: true, throw: .35, lunge: 2, cd: 5, ai: [0, 1.3] };
  mv.ult = { id: 'ult', name: ['Kunci Maut', 'Death Lock'], desc: ['Menerjang dan menangkap lawan, menindihnya dengan pukulan beruntun, lalu menutup dengan kuncian lengan. Tidak bisa ditangkis.', "Rushes in and grabs the foe, mounts them with a flurry of punches, then finishes with an armbar. Can't be blocked."],
    anim: 'takedown', su: .3, ac: .42, re: .5, dmg: 30, box: [.1, 1.5, 0, 1.6], kb: [1, 3], stun: .5, launch: true, lunge: 8, grab: true, sub: true, ult: true, inv: true, ai: [0, 3.5] };
  // fase pamungkas setelah tangkapan kena (dijalankan oleh Match.submission, tanpa hitbox sendiri)
  mv.ultGnp = { id: 'ultGnp', anim: 'gnp', su: .01, ac: 1.2, re: .05, dmg: 0, inv: true };
  mv.ultArm = { id: 'ultArm', anim: 'armbar', su: .25, ac: .6, re: .45, dmg: 0, inv: true };
  return mv;
}

/** Umbra (Bayangan): rapier di tangan kanan untuk Light, belati di tangan kiri untuk Heavy, teleport ke belakang lawan. */
function umbraMoves(): Record<string, Move> {
  const mv = basic(1.55, 1, { name: ['Sayatan Belati', 'Dagger Slashes'], box: [.1, 1.35, .7, 1.7] }, {}, {
    a1: { name: ['Tusukan Rapier', 'Rapier Thrust'], anim: 'thrust', su: .09, dmg: 36, lunge: 3 },
    a2: { name: ['Tusukan Ganda', 'Double Thrust'], anim: 'thrust2', dmg: 44, lunge: 3.5 },
    a3: { name: ['Tebasan Bayangan', 'Shadow Cut'], desc: ['Penutup L-L-L: Umbra lenyap dalam asap dan muncul di belakang lawan sambil menebas; lawan terhuyung membelakanginya (kena Tikam Belakang). Gagal berpindah bila lawan menempel di tepi arena.', 'L-L-L finisher: Umbra vanishes in smoke and reappears behind the foe with a slash; the foe staggers with their back turned (Backstab applies). Stays in place if the foe is pinned at the arena edge.'],
      anim: 'vanish', su: .14, ac: .1, re: .34, dmg: 62, box: [-.3, 1.3, .6, 1.8], kb: [2, 0], stun: .62, launch: false, strong: true, lunge: 0, spawn: 'blink', vis: 'shadowCut' },
    a3h: { name: ['Tikaman Naik', 'Rising Stab'], desc: ['L-L-H: tusukan rapier ke atas yang melontarkan lawan untuk kombo udara.', 'L-L-H: an upward rapier thrust that launches the foe for an air combo.'], anim: 'upthrust' },
    hv: { name: ['Sayatan Belati', 'Dagger Slash'], anim: 'slash', armor: true },
    hv2: { name: ['Sayatan Putar', 'Spinning Slash'], anim: 'spinslash' },
    hv3: { name: ['Silang Maut', 'Deadly Cross'], desc: ['Penutup H-H-H: sayatan silang kedua senjata yang membuat lawan berdarah 3 detik (damage kecil berkala, tidak bisa mengalahkan lawan).', 'H-H-H finisher: a cross slash with both blades that makes the foe bleed for 3 seconds (small damage over time, cannot KO).'],
      anim: 'xslash', box: [.1, 1.45, .6, 1.8], fx: { bleed: 3 }, vis: 'xslash' },
    hl: { name: ['Tusukan Kilat', 'Flash Thrust'], desc: ['H-L: menerjang lurus ±3 m dengan rapier, menembus lawan dan mendarat di belakangnya.', 'H-L: lunges ~3 m with the rapier, piercing through the foe and landing behind them.'],
      anim: 'thrust', ac: .14, box: [-.3, 1.6, .7, 1.7], lunge: 14, pass: true, vis: 'flashThrust' },
    hhl: { anim: 'thrust2' },
    a2h: { anim: 'spinslash' }, a3hh: { anim: 'xslash', fx: { bleed: 2 } },
    hvAir: { name: ['Hujaman Belati', 'Dagger Dive'], desc: ['Di udara + Heavy: menukik diagonal ke bawah dengan belati.', 'Air + Heavy: dives diagonally downward with the dagger.'], anim: 'dive', box: [0, 1.3, -.6, 1.2], hop: -9, lunge: 7 },
  });
  mv.s1 = { id: 's1', name: ['Langkah Bayangan', 'Shadow Step'], desc: ['Teleport ke belakang lawan (maks. ±5 m) dengan kebal sesaat; serangan pertama dalam 1 detik dihitung Tikam Belakang. Gagal bila lawan menempel di tepi arena.', 'Teleports behind the foe (up to ~5 m) with brief invulnerability; the first hit within 1 second counts as a Backstab. Fails if the foe is pinned at the arena edge.'],
    anim: 'vanish', su: .12, ac: .06, re: .16, dmg: 0, spawn: 'shadowStep', inv: true, cd: 4, ai: [1.6, 5] };
  mv.ult = { id: 'ult', name: ['Seribu Bayangan', 'Thousand Shadows'], desc: ['Umbra lenyap lalu menebas 6 kali dari sisi bergantian dan menutup dengan tusukan rapier yang melontarkan. Tidak bisa ditangkis; luput bila lawan lebih dari ±5 m di depan.', "Umbra vanishes, slashes 6 times from alternating sides, then finishes with a launching rapier thrust. Can't be blocked; misses if the foe is more than ~5 m ahead."],
    anim: 'vanish', su: .35, ac: 1.35, re: .45, dmg: 0, spawn: 'thousand', ult: true, inv: true, ai: [0, 4.5] };
  return mv;
}

/** Grikk (Racun): belati beracun di tangan kanan, tusukan cepat 4 pukulan, bom racun, gerombolan goblin. */
function grikkMoves(): Record<string, Move> {
  const P1 = { poison: 1 };
  const mv = basic(1.35, .92, { name: ['Tendangan Goblin', 'Goblin Kicks'] }, {}, {
    a1: { name: ['Tusuk', 'Stab'], anim: 'thrust', su: .08, dmg: 30, lunge: 3 },
    a2: { name: ['Tusuk', 'Stab'], anim: 'thrust2', su: .08, dmg: 32, lunge: 3 },
    a3: { name: ['Tusuk', 'Stab'], anim: 'thrust', su: .09, ac: .08, re: .22, dmg: 34, kb: [2.5, 0], stun: .38, launch: false, strong: false, lunge: 3, branch: { atk: 'a4', hvy: 'a3h' } },
    a3h: { name: ['Sabetan Racun', 'Poison Slash'], desc: ['L-L-H: sabetan belati ke atas yang melontarkan lawan dan menambah 1 tingkat racun.', 'L-L-H: an upward dagger slash that launches the foe and adds 1 poison level.'], anim: 'upthrust', fx: P1, vis: 'poisonSlash' },
    hv: { name: ['Seruduk Kepala', 'Headbutt'], anim: 'headbutt', box: [.1, 1.5, .5, 1.3], lunge: 4 },
    hv2: { name: ['Tendangan Kaki Telanjang', 'Barefoot Kick'], anim: 'roundhouse' },
    hv3: { name: ['Lompatan Tikam', 'Leaping Stab'], desc: ['Penutup H-H-H: melompat tinggi lalu menikam ke bawah, menambah 1 tingkat racun.', 'H-H-H finisher: leaps high and stabs downward, adding 1 poison level.'],
      anim: 'stabdive', box: [.1, 1.6, -.2, 1.6], hop: 7, lunge: 4, kb: [5, 7], fx: P1, vis: 'poisonSlash' },
    hl: { name: ['Gigitan Goblin', 'Goblin Bite'], desc: ['H-L: menerkam dan menggigit; memulihkan HP Grikk sebesar separuh damage. Tangkapan: tidak bisa ditangkis, luput bila lawan di udara.', "H-L: pounces and bites, restoring half the damage as Grikk's HP. A grab: can't be blocked, misses airborne foes."],
      anim: 'bite', su: .14, ac: .12, re: .34, dmg: 62, box: [.1, 1.5, 0, 1.4], kb: [3, 0], stun: .5, lunge: 7, grab: true, drain: .5 },
    hhl: { anim: 'thrust2' }, a2h: { anim: 'roundhouse' }, a3hh: { anim: 'stabdive', fx: P1 },
    air: { name: ['Tikam Udara', 'Air Stab'], desc: ['Di udara: Grikk bisa menyerang 2 kali dalam satu lompatan (karakter lain 1 kali).', 'In the air: Grikk can attack twice per jump (others once).'] },
    hvAir: { anim: 'dive', fx: P1 },
    // penutup L-L-L-L: cakaran ke wajah yang membuat lawan terhuyung lebih lama (harus ada sebelum varian hold dibuat)
    a4: { id: 'a4', name: ['Cakar Licik', 'Sly Claw'], desc: ['Penutup L-L-L-L: cakaran ke wajah yang membuat lawan terhuyung lebih lama.', "L-L-L-L finisher: a claw to the face that leaves the foe staggered longer."],
    anim: 'hook', su: .13, ac: .1, re: .34, dmg: 50, box: [.1, 1.55, .6, 1.6], kb: [4, 0], stun: .75, strong: true, lunge: 3 },
  });
  mv.s1 = { id: 's1', name: ['Bom Racun', 'Poison Bomb'], desc: ['Melempar botol melengkung ±4 m; pecah menjadi awan racun 2,5 detik yang menambah 1 tingkat racun tiap detik.', 'Lobs a flask ~4 m; it bursts into a 2.5 s poison cloud that adds 1 poison level per second.'],
    anim: 'cast', su: .16, ac: .08, re: .26, dmg: 0, spawn: 'poisonBomb', cd: 4, ai: [2.2, 6] };
  mv.ult = { id: 'ult', name: ['Gerombolan Goblin', 'Goblin Horde'], desc: ['Bersiul memanggil 5 goblin kecil yang berlari menyeberangi arena dan menikam lawan yang dilewati; tiap goblin menambah 1 tingkat racun. Bisa ditangkis tapi menguras stamina; lompat untuk menghindari sebagian.', 'Whistles for 5 small goblins that rush across the arena stabbing the foe; each adds 1 poison level. Blockable but drains stamina; jump to dodge some.'],
    anim: 'raise', su: .3, ac: .25, re: .4, dmg: 0, spawn: 'horde', ult: true, inv: true, ai: [0, 9] };
  return mv;
}

/** Raka (Bela Diri): belati di tangan kanan, tendangan parkour, pisau lempar, serangan dari atap. */
function rakaMoves(): Record<string, Move> {
  const mv = basic(1.45, 1, { name: ['Tendangan Parkour', 'Parkour Kicks'] }, {}, {
    a1: { name: ['Tusuk', 'Stab'], anim: 'thrust', dmg: 36 },
    a2: { name: ['Sabet', 'Slash'], anim: 'hook', dmg: 42, launch: false, kb: [3.5, 0], strong: false, branch: { atk: 'a3', hvy: 'a3h' } },
    a3: { name: ['Tikam Putar', 'Spinning Stab'], desc: ['Penutup L-L-L: berputar sambil menikam, mendorong lawan jauh.', 'L-L-L finisher: spins and stabs, pushing the foe far away.'], anim: 'spinfist', kb: [11, 2], launch: false, stun: .45 },
    a3h: { name: ['Sikut Lompat', 'Leaping Elbow'], desc: ['L-L-H: melompat kecil dan menghantamkan siku; langsung bisa disambung lompat ganda.', 'L-L-H: a small leap into an elbow strike; chain straight into a double jump.'], anim: 'elbow', hop: 7, kb: [3, 9] },
    hv: { name: ['Tendangan Depan', 'Front Kick'] }, hv2: { name: ['Tendangan Samping', 'Side Kick'] },
    hv3: { name: ['Tendangan Gunting', 'Scissor Kick'], desc: ['Penutup H-H-H: salto gunting yang melontarkan lawan ke atas.', 'H-H-H finisher: a scissor flip kick that launches the foe upward.'], anim: 'flipkick', kb: [3, 12] },
    hl: { name: ['Selip Rendah', 'Low Slide'], desc: ['H-L: meluncur rendah di lantai, lolos di bawah proyektil setinggi dada, dan menyapu kaki lawan.', 'H-L: slides low along the floor, under chest-high projectiles, sweeping the foe\'s legs.'],
      anim: 'sweep', su: .1, ac: .22, re: .3, dmg: 48, box: [-.2, 1.55, 0, .6], kb: [3, 8], stun: .4, launch: true, lunge: 12, pass: true, slide: true },
    hvAir: { name: ['Injak Tikam', 'Stomp Stab'], desc: ['Di udara + Heavy: menukik menginjak lawan sambil menikam; memantul kembali ke udara bila kena.', 'Air + Heavy: dives to stomp and stab the foe; bounces back into the air on hit.'], anim: 'dive', bounce: 11 },
  });
  mv.s1 = { id: 's1', name: ['Pisau Lempar', 'Throwing Knife'], desc: ['Pisau lurus yang sangat cepat, damage kecil, menandai lawan 3 detik: serangan berikutnya +15%. Bisa dilempar di udara.', 'A very fast straight knife, low damage, marks the foe for 3 s: the next hit deals +15%. Can be thrown in the air.'],
    anim: 'cast', su: .1, ac: .06, re: .2, dmg: 0, spawn: 'knife', cd: 2.5, air: true, ai: [2.5, 9] };
  mv.ult = { id: 'ult', name: ['Serangan Atap', 'Rooftop Strike'], desc: ['Melompat keluar layar; titik jatuhnya ditandai di bawah lawan 0,8 detik, lalu menukik dengan injakan dan tikaman besar. Dash keluar tanda untuk menghindar; ditangkis tetap separuh damage.', 'Leaps off screen; the landing spot is marked under the foe for 0.8 s, then dives with a huge stomp and stab. Dash out of the mark to dodge; blocking still takes half damage.'],
    anim: 'upper', su: .2, ac: 1.1, re: .35, dmg: 0, spawn: 'rooftop', ult: true, inv: true, ai: [0, 9] };
  return mv;
}

/** Ulrak (Angin): orc pemanah. Busur di tangan kiri, anak panah di tangan kanan; menjaga jarak dengan anak panah. */
function ulrakMoves(): Record<string, Move> {
  const mv = basic(1.3, 1, { name: ['Serangan Orc', 'Orc Strikes'] }, {}, {
    a1: { name: ['Hantam Busur', 'Bow Bash'], anim: 'cross' },
    a2: { name: ['Sikut Orc', 'Orc Elbow'], anim: 'elbow', box: [.1, 1.4, .8, 1.8] },
    a3: { name: ['Tembakan Dekat', 'Point-Blank Shot'], desc: ['Penutup L-L-L: menembakkan panah tepat di depan lawan; lawan terdorong jauh dan Ulrak terhentak mundur membuka jarak.', 'L-L-L finisher: fires an arrow right into the foe; they are knocked far back and Ulrak recoils, opening space.'],
      anim: 'shoot', su: .16, box: [.1, 1.9, .9, 1.7], kb: [13, 3], launch: false, stun: .5, lunge: 1, recoil: 7, vis: 'pointBlank' },
    hv: { name: ['Dorong Bahu', 'Shoulder Ram'], anim: 'headbutt', box: [.1, 1.5, .5, 1.6], lunge: 4 },
    hv2: { name: ['Ayun Busur', 'Bow Swing'], anim: 'slash' },
    hv3: { name: ['Hentak Bumi', 'Earth Stomp'], desc: ['Penutup H-H-H: menghentak tanah dengan kedua tinju; lawan di depan terlontar ke atas.', 'H-H-H finisher: pounds the ground with both fists; the foe in front is launched upward.'],
      anim: 'slam', box: [.1, 1.9, 0, 1.4], kb: [4, 12], lunge: 1 },
    hl: { name: ['Lompat Mundur Tembak', 'Retreat Shot'], desc: ['H-L: melompat ke belakang sambil menembakkan anak panah ke depan.', 'H-L: leaps backward while firing an arrow forward.'],
      anim: 'backshot', su: .1, ac: .08, re: .32, dmg: 0, box: undefined, spawn: 'arrow', hop: 7, lunge: -6, branch: undefined },
    hvAir: { name: ['Panah Tukik', 'Dive Arrow'], desc: ['Di udara + Heavy: menembakkan anak panah miring ke bawah.', 'Air + Heavy: fires an arrow diagonally downward.'],
      anim: 'airshoot', su: .12, ac: .08, re: .2, dmg: 0, box: undefined, spawn: 'diveArrow' },
  });
  mv.s1 = { id: 's1', name: ['Panah Berburu', 'Hunting Arrow'], desc: ['Menarik busur lalu melepas anak panah lurus yang cepat. Pasif Naluri Pemburu: +25% damage bila kena dari jarak 5 m atau lebih. Tidak bisa di udara; lawan yang menunduk lolos di bawahnya.', 'Draws the bow and looses a fast straight arrow. Passive Hunter\'s Instinct: +25% damage when it hits from 5 m or more. Not usable in the air; crouching foes slip under it.'],
    anim: 'shoot', su: .2, ac: .06, re: .26, dmg: 0, spawn: 'arrow', cd: 1.6, ai: [3, 12] };
  mv.ult = { id: 'ult', name: ['Hujan Panah', 'Arrow Rain'], desc: ['Menembak ke langit; area di posisi lawan ditandai 0,75 detik, lalu dihujani panah yang melambatkan dan ditutup panah besar yang melontarkan. Keluar dari tanda untuk menghindar; tangkisan cepat jebol.', 'Shoots into the sky; the area around the foe is marked for 0.75 s, then rained on by slowing arrows and a final launching volley. Leave the mark to dodge; blocking breaks quickly.'],
    anim: 'skyshoot', su: .25, ac: .2, re: .45, dmg: 0, spawn: 'arrowRain', ult: true, inv: true, ai: [0, 12] };
  return mv;
}

/** Sifu Wing (Bela Diri): guru Wing Chun. Pukulan lurus beruntun, tendangan rendah, Pukulan Satu Inci, Tangkis Lekat. */
function sifuMoves(): Record<string, Move> {
  const mv = basic(1.2, 1, { name: ['Tendangan Wing Chun', 'Wing Chun Kicks'] }, {}, {
    a1: { name: ['Pukulan Lurus', 'Straight Punch'], anim: 'jab', su: .08, dmg: 34 },
    a2: { name: ['Tepis & Pukul', 'Slap & Strike'], anim: 'cross', su: .09, dmg: 40 },
    a3: { name: ['Pukulan Beruntun', 'Chain Punches'], desc: ['Penutup L-L-L: rentetan ±6 pukulan lurus bergantian ke tengah badan. Tahan Light: rentetan lebih panjang.', 'L-L-L finisher: a burst of ~6 alternating straight punches to the centerline. Hold Light: a longer burst.'],
      anim: 'chain', su: .1, ac: .36, re: .3, dmg: 15, multi: .065, box: [.1, 1.4, .8, 1.7], kb: [1.2, 0], stun: .45, launch: false, strong: false, lunge: 2.2 },
    a3h: { name: ['Sikut Naik', 'Rising Elbow'], anim: 'elbow' },
    hv: { name: ['Tendangan Rendah', 'Low Kick'], anim: 'teep', box: [.1, 1.6, .1, 1.0] },
    hv2: { name: ['Tendangan Samping', 'Side Kick'], anim: 'kick', kb: [3, 0], launch: false },
    hv3: { name: ['Dorongan Telapak Ganda', 'Double Palm Strike'], desc: ['Penutup H-H-H: dorongan dua telapak ke dada yang melempar lawan.', 'H-H-H finisher: a two-palm strike to the chest that sends the foe flying.'], anim: 'palms', kb: [12, 6] },
    hl: { name: ['Terjang Lurus', 'Straight Rush'] },
  });
  // tahan Light di penutup L-L-L: rentetan lebih panjang (bukan versi dari pukulan tunggal seperti karakter lain)
  mv.a3C = { ...mv.a3C, name: ['Pukulan Beruntun Panjang', 'Long Chain Punches'], ac: .75, multi: .065, dmg: 13, kb: [1.2, 0], stun: .5, lunge: 1.6 };
  mv.s1 = { id: 's1', name: ['Pukulan Satu Inci', 'One-Inch Punch'], desc: ['Pukulan dari jarak sangat dekat (±1 m) yang melempar lawan sangat jauh dan menjebol tangkisan.', 'A punch from very close range (~1 m) that sends the foe flying far and breaks guard.'],
    anim: 'inch', su: .2, ac: .08, re: .4, dmg: 92, box: [.1, 1.15, .7, 1.7], kb: [17, 5], stun: .5, launch: true, strong: true, crush: true, vis: 'inch', cd: 5, ai: [0, 1.2] };
  mv.ult = { id: 'ult', name: ['Seratus Pukulan', 'Hundred Fists'], desc: ['Menerjang; bila kena, lawan dikunci 8 pukulan beruntun lalu ditutup Pukulan Satu Inci yang melempar. Tidak bisa ditangkis; luput bila terjangan dihindari.', "Rushes in; on hit, locks the foe with 8 chain punches, then finishes with a launching One-Inch Punch. Can't be blocked; misses if the rush is avoided."],
    anim: 'chain', su: .25, ac: .35, re: .4, dmg: 30, box: [.1, 1.5, .3, 1.8], kb: [.5, 0], stun: .5, lunge: 10, unblock: true, flurry: true, ult: true, inv: true, ai: [0, 3.5] };
  return mv;
}

export const CHARS: CharDef[] = [
  {
    id: 'aqualis', name: 'Aqualis', elem: 'air', price: 0,
    role: ['Penyeimbang', 'All-rounder'], style: ['Jarak menengah, serangan mengalir, bisa memulihkan sedikit HP', 'Mid-range, flowing strikes, can restore a little HP'],
    hp: 1020, spd: 4.3, atk: 1.06, def: 1.02, jump: 11, tempo: 1, stats: [3, 3, 3, 4],
    look: { h: 1, bulk: 1, sh: 1, skin: 0xf2c9a8, c1: 0x157f96, c2: 0xe8fbff, hair: 0x39d5d0, style: 'glb', base: 'flow' },
    moves: {
      // ciri Air: kontrol jarak menengah + pulih HP. L-L-L ditutup cambuk yang menarik lawan mendekat & menyerap HP,
      // H-H-H ditutup semburan geyser di depan (kena walau lawan agak jauh) yang melontarkan ke atas.
      ...basic(1.3, 1, { name: ['Tendangan Ombak', 'Tidal Kicks'] }, {}, {
        a3: { name: ['Cambuk Arus', 'Current Lash'], desc: ['Penutup L-L-L: cambuk air panjang yang menarik lawan mendekat dan memulihkan HP.', 'L-L-L finisher: a long water lash that pulls the foe in and restores HP.'],
          anim: 'whip', su: .18, box: [.2, 2.6, .6, 1.7], kb: [-8, 0], stun: .55, launch: false, lunge: 1, drain: .3 },
        hv3: { name: ['Semburan Geyser', 'Geyser Burst'], desc: ['Penutup H-H-H: geyser menyembur di depan dan melontarkan lawan tinggi ke atas.', 'H-H-H finisher: a geyser erupts ahead and launches the foe high.'],
          anim: 'slam', box: undefined, spawn: 'geyser', kb: [2, 13], lunge: 0 },
      }),
      s1: { id: 's1', name: ['Peluru Air', 'Water Bolt'], desc: ['Bola air melesat lurus ke depan.', 'A water orb that flies straight ahead.'], anim: 'cast', su: .22, ac: .1, re: .3, dmg: 0, spawn: 'bolt', cd: 2.5, ai: [2.5, 9] },
      ult: { id: 'ult', name: ['Tsunami Kuil', 'Temple Tsunami'], desc: ['Gelombang besar menyapu arena dan mendorong lawan.', 'A huge wave sweeps the arena and shoves the foe.'], anim: 'cast2', su: .4, ac: .3, re: .5, dmg: 0, spawn: 'tsunami', ult: true, inv: true, ai: [0, 8] },
    },
  },
  {
    id: 'pyrra', name: 'Pyrra', elem: 'api', price: 0, winClip: 'Dance',
    role: ['Penyerang', 'Attacker'], style: ['Agresif jarak dekat, efek terbakar dari waktu ke waktu', 'Aggressive up close, burns over time'],
    hp: 950, spd: 4.6, atk: 1.1, def: .95, jump: 11.5, tempo: .95, stats: [4, 4, 2, 2],
    look: { h: .98, bulk: .95, sh: .95, skin: 0xe8a878, c1: 0xb3261e, c2: 0x2a1a1a, hair: 0xff7a1a, style: 'glb', base: 'flame' },
    moves: {
      // ciri Api: agresif jarak dekat. Kombo Light jadi 4 pukulan (sikutan cepat di urutan ke-3) ditutup tinju yang meledak,
      // H-H-H ditutup ledakan api jarak dekat; keduanya membakar lebih lama dari serangan biasa.
      ...basic(1.25, 1, { name: ['Hantaman Bara', 'Ember Strikes'], fx: { burn: 1.5 } }, {}, {
        // H-H-H khas Pyrra: lutut maju → tinju putar → dorongan telapak ganda yang memicu Ledakan Bara
        hv: { anim: 'gknee', lunge: 4 },
        hv2: { anim: 'spinfist' },
        a3: { anim: 'elbow', su: .12, ac: .08, re: .24, dmg: 48, kb: [3, 0], stun: .4, launch: false, strong: false, lunge: 3, branch: { atk: 'a4', hvy: 'a3h' } },
        a4: { id: 'a4', name: ['Tinju Bara', 'Ember Fist'], desc: ['Kombo Light Pyrra 4 pukulan (L-L-L-L): sikutan lalu tinju yang meledak dan membakar lawan.', "Pyrra's Light combo has 4 hits (L-L-L-L): an elbow, then a fist that explodes and burns the foe."],
          anim: 'hook', su: .16, ac: .1, re: .36, dmg: 70, box: [.1, 1.6, .8, 1.7], kb: [9, 6], stun: .4, launch: true, strong: true, lunge: 3, fx: { burn: 3 }, vis: 'fireFist' },
        hv3: { name: ['Ledakan Bara', 'Ember Blast'], desc: ['Penutup H-H-H: dorongan telapak yang menyemburkan api agak jauh ke depan, menghempas lawan dan membakarnya lama.', 'H-H-H finisher: a palm thrust that sprays fire a good distance ahead, hurling the foe away and burning them for long.'],
          anim: 'palms', box: undefined, spawn: 'blast', kb: [12, 6], fx: { burn: 3.5 } },
      }),
      s1: { id: 's1', name: ['Api Membubung', 'Rising Flame'], desc: ['Pukulan ke atas berapi; ampuh melawan lompatan.', 'A blazing uppercut; great against jump-ins.'], anim: 'upper', su: .1, ac: .22, re: .46, dmg: 95, box: [0, 1.3, .3, 2.9], kb: [4, 11], stun: .4, launch: true, strong: true, inv: true, fx: { burn: 3 }, cd: 6, ai: [0, 1.6] },
      ult: { id: 'ult', name: ['Letusan Phoenix', 'Phoenix Eruption'], desc: ['Ledakan api besar di sekeliling Pyrra.', 'A massive fire blast around Pyrra.'], anim: 'raise', su: .35, ac: .3, re: .5, dmg: 0, spawn: 'eruption', ult: true, inv: true, ai: [0, 3.2] },
    },
  },
  {
    id: 'terrok', name: 'Terrok', elem: 'batu', price: 0,
    role: ['Penahan', 'Tank'], style: ['Lambat tapi sangat kuat, pertahanan tinggi', 'Slow but very strong, high defense'],
    hp: 1220, spd: 3.4, atk: 1.14, def: 1.14, jump: 9.8, tempo: 1.28, stats: [5, 1, 5, 3],
    look: { h: .95, bulk: 1.5, sh: 1.35, skin: 0x9a7758, c1: 0x6b4a32, c2: 0xd9b24f, hair: 0x54402f, style: 'glb', base: 'rock' },
    moves: {
      // ciri Batu: lambat tapi berat & sulit dihentikan. Kombo Light hanya 2 pukulan, ditutup hantaman palu ber-armor;
      // semua Heavy ber-armor dan H-H-H ditutup duri batu yang mencuat dari tanah.
      ...basic(1.45, 1, { name: ['Tendangan Karang', 'Crag Kicks'], stun: .85 }, { armor: true }, {
        a1: { dmg: 50, su: .12, stun: .4 },
        a2: { name: ['Palu Karang', 'Crag Hammer'], desc: ['Kombo Light Terrok hanya 2 pukulan (L-L): ditutup hantaman palu ber-armor yang membanting lawan.', "Terrok's Light combo is only 2 hits (L-L): it ends in an armored hammer blow that slams the foe."],
          anim: 'slam', su: .22, ac: .1, re: .42, dmg: 95, box: [.1, 1.9, 0, 1.9], kb: [6, 7], stun: .45, launch: true, strong: true, armor: true, lunge: 2, branch: undefined, vis: 'rockSmash' },
        // aturan Terrok: pukulan Light di dalam kombo langsung jadi penutup (L-L, L-H, H-L); hanya H-H-H / H-H-L yang 3 pukulan
        a2h: { branch: undefined, kb: [9, 5], stun: .45, launch: true },
        hl: { branch: undefined, kb: [8, 5], stun: .45, launch: true, strong: true },
        hv2: { armor: true },
        hhl: { name: ['Lempar Batu', 'Rock Toss'], desc: ['Penutup H-H-L: Terrok melempar bongkahan batu yang melambung dan menjatuhkan lawan di kejauhan.', 'H-H-L finisher: Terrok hurls a boulder in an arc that knocks down a distant foe.'],
          anim: 'cast2', su: .2, ac: .1, re: .4, box: undefined, spawn: 'rockToss', dmg: 85, kb: [7, 5], stun: .45, launch: true, strong: true, lunge: 0 },
        hv3: { name: ['Duri Karang', 'Crag Spikes'], desc: ['Penutup H-H-H: duri batu mencuat dari tanah di depan Terrok dan melontarkan lawan.', 'H-H-H finisher: stone spikes burst from the ground ahead of Terrok and launch the foe.'],
          anim: 'raise', box: undefined, spawn: 'crag', kb: [3, 11], lunge: 0 },
      }),
      s1: { id: 's1', name: ['Serudukan Karang', 'Crag Charge'], desc: ['Menyeruduk tanpa bisa dihentikan serangan biasa.', 'A charge that ordinary hits cannot stop.'], anim: 'charge', su: .2, ac: .35, re: .4, dmg: 115, box: [0, 1.4, .3, 1.7], lunge: 10, armor: true, kb: [10, 6], stun: .4, launch: true, strong: true, cd: 6, ai: [1.5, 5] },
      ult: { id: 'ult', name: ['Gempa Titan', 'Titan Quake'], desc: ['Hantaman lantai mengguncang lawan yang menapak tanah.', 'A floor slam that staggers any grounded foe.'], anim: 'slam', su: .45, ac: .2, re: .6, dmg: 0, spawn: 'quake', ult: true, inv: true, ai: [0, 9] },
    },
  },
  {
    id: 'zephyr', name: 'Zephyr', elem: 'angin', price: 500,
    role: ['Kecepatan', 'Speedster'], style: ['Gesit, menghindar, dorongan jarak jauh', 'Nimble, evasive, long-range pushes'],
    hp: 880, spd: 5.4, atk: .92, def: .9, jump: 12.5, tempo: .85, stats: [2, 5, 2, 4],
    look: { h: .96, bulk: .85, sh: .9, skin: 0xf0cfb0, c1: 0x2f9f84, c2: 0xf4fbf9, hair: 0xe9f3f0, style: 'glb', base: 'swoosh' },
    moves: {
      // ciri Angin: gesit & bermain di udara. L-L-L ditutup terjangan yang menembus lawan dan mendarat di belakangnya,
      // H-H-H ditutup tendangan putar yang ikut melompat bersama lawan agar langsung bisa disambung kombo udara.
      ...basic(1.25, 1, { name: ['Tendangan Topan', 'Gale Kicks'], su: .15, re: .38 }, {}, {
        a3: { name: ['Langkah Topan', 'Gale Step'], desc: ['Penutup L-L-L: Zephyr menerjang menembus lawan dan mendarat di belakangnya; lawan terhuyung sehingga kombo bisa dilanjutkan dari belakang.', 'L-L-L finisher: Zephyr dashes through the foe and lands behind them; the foe staggers so the combo can continue from behind.'],
          anim: 'lunge', su: .12, ac: .18, re: .3, dmg: 60, box: [-.4, 1.2, .5, 1.7], kb: [1, 0], stun: .6, launch: false, strong: true, lunge: 16, pass: true, vis: 'galeStep' },
        hv3: { name: ['Tendangan Badai', 'Storm Kick'], desc: ['Penutup H-H-H: tendangan putar yang melontarkan lawan sambil ikut melompat; lanjutkan dengan kombo udara (L-L-L di udara).', 'H-H-H finisher: a spinning kick that launches the foe as Zephyr leaps with them; follow up with an air combo (L-L-L in the air).'],
          anim: 'spinkick', kb: [0.5, 11], hop: 10.5, lunge: 3, vis: 'storm', branch: { atk: 'air', hvy: 'hvAir' } },
      }),
      s1: { id: 's1', name: ['Hembusan', 'Gale'], desc: ['Angin kencang yang mendorong lawan jauh.', 'A gust that shoves the foe far away.'], anim: 'cast', su: .16, ac: .1, re: .25, dmg: 0, spawn: 'gust', cd: 3, ai: [2, 9] },
      ult: { id: 'ult', name: ['Siklon', 'Cyclone'], desc: ['Pusaran menarik lawan lalu melemparnya.', 'A vortex pulls the foe in, then flings them.'], anim: 'spin', su: .35, ac: .3, re: .5, dmg: 0, spawn: 'cyclone', ult: true, inv: true, ai: [0, 6] },
    },
  },
  {
    id: 'voltrix', name: 'Voltrix', elem: 'petir', price: 500,
    role: ['Ledakan damage', 'Burst'], style: ['Serangan cepat, kombo pendek, peluang menyetrum', 'Fast strikes, short combos, chance to shock'],
    hp: 880, spd: 4.9, atk: 1.14, def: .88, jump: 11.5, tempo: .85, stats: [5, 4, 1, 3],
    look: { h: 1, bulk: .92, sh: 1, skin: 0xd9b08c, c1: 0x3a2f8f, c2: 0x1a1830, hair: 0xffe83a, style: 'glb', base: 'bolt' },
    moves: {
      // ciri Petir: setruman yang mengunci lawan. L-L-L ditutup hook yang melumpuhkan (lawan membeku ±0,9 dtk, bebas dilanjut),
      // H-H-H ditutup medan listrik di sekitar Voltrix yang menyetrum beberapa kali lalu meledak.
      ...basic(1.2, 1, { name: ['Tendangan Kilat', 'Volt Kicks'], lunge: 6, fx: { shock: .2 } }, {}, {
        a3: { name: ['Kilat Kejut', 'Stun Bolt'], desc: ['Penutup L-L-L: hook bermuatan petir yang melumpuhkan lawan hampir 1 detik; sambaran petir menghantam dari langit.', 'L-L-L finisher: a charged hook that paralyzes the foe for almost a second as lightning strikes from the sky.'],
          kb: [2, 0], stun: .4, launch: false, fx: { shock: .5 }, vis: 'thunder' },
        hv3: { name: ['Ledakan Statis', 'Static Burst'], desc: ['Penutup H-H-H: medan listrik di sekitar Voltrix menyetrum lawan beberapa kali lalu meledak melontarkannya.', 'H-H-H finisher: an electric field around Voltrix zaps the foe several times, then bursts and launches them.'],
          anim: 'spin', box: undefined, spawn: 'static', kb: [9, 8], lunge: 0 },
      }),
      s1: { id: 's1', name: ['Kilat Sergap', 'Spark Dash'], desc: ['Melesat secepat kilat dan menyetrum lawan.', 'Dashes like lightning and shocks the foe.'], anim: 'lunge', su: .1, ac: .16, re: .3, dmg: 78, box: [0, 1.4, .5, 1.6], lunge: 22, kb: [5, 2], stun: .35, fx: { shock: .45 }, cd: 3.5, ai: [2, 6] },
      ult: { id: 'ult', name: ['Murka Badai', 'Storm Wrath'], desc: ['Lima sambaran beruntun mengejar lawan.', 'Five successive bolts chase the foe.'], anim: 'raise', su: .35, ac: .4, re: .5, dmg: 0, spawn: 'storm', ult: true, inv: true, ai: [0, 9] },
    },
  },
  {
    id: 'sylva', name: 'Sylva', elem: 'tumbuhan', price: 500,
    role: ['Pengendali', 'Controller'], style: ['Jebakan akar, memperlambat lawan, regenerasi pelan', 'Root traps, slows the foe, slow regeneration'],
    hp: 1020, spd: 4.1, atk: 1.05, def: 1.04, jump: 11, tempo: 1, regen: .004, stats: [3, 2, 4, 5],
    look: { h: .97, bulk: .95, sh: .95, skin: 0xe9c9a2, c1: 0x1f7a45, c2: 0x7b4f2c, hair: 0x2fc46c, style: 'glb', base: 'leaf' },
    moves: {
      // ciri Tumbuhan: kontrol & bertahan lama. L-L-L ditutup sulur yang mencuat di jarak menengah dan mengakar lawan,
      // H-H-H ditutup tendangan yang memekarkan bunga berduri: memulihkan banyak HP Sylva dan memperlambat lawan.
      ...basic(1.3, 1, { name: ['Tendangan Sulur', 'Vine Kicks'], fx: { slow: 1.5 } }, {}, {
        // H-H-H khas Sylva: sapuan rendah → tendangan kipas → salto yang memekarkan bunga berduri
        hv: { anim: 'sweep', box: [.1, 1.8, 0, .9] },
        hv2: { anim: 'crescent' },
        a3: { name: ['Jerat Sulur', 'Vine Snare'], desc: ['Penutup L-L-L: sulur mencuat dari tanah di depan Sylva (sampai jarak menengah) dan mengakar lawan sehingga tidak bisa bergerak sesaat.', 'L-L-L finisher: vines burst from the ground ahead of Sylva (up to mid range) and root the foe in place for a moment.'],
          anim: 'cast', box: undefined, spawn: 'snare', kb: [1, 0], stun: .45, launch: false, strong: true, lunge: 0, fx: { root: 1.4, slow: 2.5 } },
        hv3: { name: ['Mekar Berduri', 'Thorn Bloom'], desc: ['Penutup H-H-H: salto ke belakang sambil menendang lawan ke atas dan memekarkan bunga berduri, memulihkan HP Sylva sebesar separuh damage-nya dan memperlambat lawan.', "H-H-H finisher: a backflip kick that launches the foe upward and blooms a thorn flower, restoring half its damage as Sylva's HP and slowing the foe."],
          anim: 'flipkick', box: [.1, 1.6, .3, 2.4], kb: [3, 11], drain: .5, fx: { slow: 3 }, vis: 'bloom' },
      }),
      s1: { id: 's1', name: ['Cambuk Duri', 'Thorn Lash'], desc: ['Cambuk jarak jauh yang memperlambat lawan.', 'A long-range lash that slows the foe.'], anim: 'whip', su: .2, ac: .12, re: .36, dmg: 82, box: [.2, 3.3, .5, 1.5], kb: [4, 0], stun: .38, fx: { slow: 2.5 }, cd: 3.5, ai: [1.8, 3.4] },
      ult: { id: 'ult', name: ['Golem Hutan', 'Forest Golem'], desc: ['Memanggil golem hutan selama 5 detik yang mengejar lawan dan menghantam tanah, memperlambat lawan. Golem bisa diserang lawan dan hancur.', 'Summons a forest golem for 5 seconds that chases the foe and pounds the ground, slowing them. The foe can attack and destroy it.'], anim: 'slam', su: .4, ac: .2, re: .55, dmg: 0, spawn: 'golem', ult: true, inv: true, ai: [0, 9] },
    },
  },
  {
    id: 'kiting', name: 'Kiting Man', elem: 'netral', price: 700, tough: true,
    role: ['Petarung MMA', 'MMA Fighter'], style: ['Jarak sangat dekat: bantingan menembus tangkisan, lalu memukuli lawan yang terjatuh. Pasif Tahan Banting: bangun lebih cepat, bantingan memulihkan stamina.', 'Very close range: throws break through guard, then pounds the downed foe. Passive Tough: gets up faster, throws restore stamina.'],
    hp: 1060, spd: 4.5, atk: 1.08, def: 1.02, jump: 11, tempo: .95, stats: [4, 4, 3, 1],
    look: { h: 1.02, bulk: 1.12, sh: 1.12, skin: 0x8d5a3b, c1: 0x2a2a36, c2: 0xd3202e, hair: 0x1a120c, style: 'afro' },
    moves: kitingMoves(),
  },
  {
    id: 'umbra', name: 'Umbra', elem: 'bayangan', price: 700, backstab: true,
    role: ['Pembunuh', 'Assassin'], style: ['Tercepat tapi rapuh: menusuk dengan rapier dari jarak menengah, lalu teleport ke belakang lawan. Pasif Tikam Belakang: serangan ke punggung lawan +20% damage.', 'Fastest but fragile: rapier thrusts from mid range, then teleports behind the foe. Passive Backstab: hits to the foe\'s back deal +20% damage.'],
    hp: 880, spd: 5.6, atk: 1.12, def: .85, jump: 12.5, tempo: .82, stats: [4, 5, 1, 3],
    look: { h: 1, bulk: .9, sh: .95, skin: 0xe9c6a8, c1: 0x3b2d5e, c2: 0xc86bff, hair: 0xd6d9ec, style: 'glb' },
    moves: umbraMoves(),
  },
  {
    id: 'grikk', name: 'Grikk', elem: 'racun', price: 600, size: .74, airAtk: 2, winClip: 'Eating',
    role: ['Pengganggu', 'Trickster'], style: ['Kecil, cepat, dan sulit dikenai: menempelkan racun lalu melompat menjauh. Pasif Racun Menumpuk: racun bertingkat 1–3 (tingkat 3 memperlambat pemulihan stamina lawan); dash lawan menurunkannya 1 tingkat.', 'Small, quick and hard to hit: applies poison, then hops away. Passive Stacking Poison: poison levels 1–3 (level 3 slows the foe\'s stamina recovery); a directional dash removes 1 level.'],
    hp: 940, spd: 5.2, atk: 1.15, def: .9, jump: 13.5, tempo: .78, stats: [2, 4, 2, 2],
    look: { h: .6, bulk: .7, sh: .9, skin: 0x7cc04a, c1: 0x4a5a2e, c2: 0x6b3fa0, hair: 0x1a1a14, style: 'glb' },
    moves: grikkMoves(),
  },
  {
    id: 'raka', name: 'Raka', elem: 'netral', price: 650, airJump: 9,
    role: ['Penyerbu Lincah', 'Parkour Assassin'], style: ['Serba bisa: belati di jarak dekat, pisau lempar di jarak jauh, menyerang dari udara. Pasif Parkour: lompat ganda (tekan lompat lagi di udara) dan memantul dari dinding arena.', 'All-rounder: dagger up close, throwing knives at range, attacks from the air. Passive Parkour: double jump (press jump again mid-air) and wall bounce off the arena walls.'],
    hp: 1040, spd: 5, atk: 1.18, def: 1, jump: 12, tempo: .88, stats: [3, 4, 3, 3],
    look: { h: 1, bulk: .95, sh: 1, skin: 0xd09a74, c1: 0x23232b, c2: 0x9e1b2f, hair: 0x1c1612, style: 'glb' },
    moves: rakaMoves(),
  },
  {
    id: 'ulrak', name: 'Ulrak', elem: 'angin', price: 750, size: 1.1, archer: true, winClip: 'Eating',
    role: ['Penembak Jitu', 'Marksman'], style: ['Jarak jauh: menahan lawan dengan anak panah, lalu melompat mundur saat didekati. Pasif Naluri Pemburu: anak panah +25% damage dari jarak 5 m atau lebih. Badan besar: lambat dan mudah dikenai.', "Long range: holds foes off with arrows, then leaps back when rushed. Passive Hunter's Instinct: arrows deal +25% from 5 m or more. Big body: slow and easy to hit."],
    hp: 1200, spd: 3.9, atk: 1.12, def: 1.05, jump: 10.5, tempo: 1.05, stats: [3, 2, 4, 5],
    look: { h: 1.12, bulk: 1.2, sh: 1.15, skin: 0x6e9a4e, c1: 0x2f5f52, c2: 0xc4c6c9, hair: 0x111111, style: 'glb' },
    moves: ulrakMoves(),
  },
  {
    id: 'sifu', name: 'Sifu Wing', elem: 'netral', price: 700, parry: true,
    role: ['Ahli Kung Fu', 'Counter Master'], style: ['Jarak sangat dekat: pukulan lurus beruntun dan Pukulan Satu Inci yang menjebol tangkisan. Pasif Tangkis Lekat: tekan tangkis tepat sebelum kena untuk menepis tanpa damage, lalu balas selagi lawan terhuyung.', 'Very close range: chain punches and a guard-breaking One-Inch Punch. Passive Sticky Hands: tap block right before a hit to parry it for no damage, then counter while the foe staggers.'],
    hp: 1000, spd: 4.7, atk: 1.04, def: 1, jump: 10.5, tempo: .84, stats: [3, 5, 4, 1],
    look: { h: 1, bulk: .95, sh: 1, skin: 0xe2b48c, c1: 0x4a4b57, c2: 0xece6d6, hair: 0x18161a, style: 'glb', base: 'sifu' },
    moves: sifuMoves(),
  },
];

// Bos Mode Cerita: berganti elemen secara berurutan (pola yang bisa dipelajari).
export const BOSS: CharDef = {
  id: 'omnis', name: 'Omnis', elem: 'api', price: 0, boss: true,
  role: ['Bos', 'Boss'], style: ['Penguasa semua elemen; berganti elemen tiap 10 detik', 'Master of all elements; shifts element every 10 seconds'],
  hp: 1250, spd: 4.3, atk: 1, def: 1.05, jump: 11, tempo: 1, stats: [5, 3, 4, 4],
  look: { h: 1.14, bulk: 1.2, sh: 1.2, skin: 0x8f86a8, c1: 0x231a3a, c2: 0xd8d2ee, hair: 0xffffff, style: 'crown' },
  moves: {
    ...basic(1.4, 1, { name: ['Tendangan Purba', 'Primal Kicks'] }),
    // bos punya spesial kedua (bawah + Spesial); hanya dipakai bot
    s2: { id: 's2', name: ['Bola Purba', 'Primal Orb'], anim: 'cast', su: .24, ac: .1, re: .3, dmg: 0, spawn: 'orb', cd: 3, ai: [2.5, 9] },
    s1: { id: 's1', name: ['Terjangan Purba', 'Primal Rush'], anim: 'lunge', su: .2, ac: .2, re: .5, dmg: 95, box: [.1, 1.5, .5, 1.6], lunge: 13, kb: [8, 5], stun: .4, strong: true, launch: true, cd: 4.5, ai: [1.5, 5] },
    ult: { id: 'ult', name: ['Kiamat Elemen', 'Elemental Doom'], anim: 'raise', su: .5, ac: .3, re: .6, dmg: 0, spawn: 'eruption', ult: true, inv: true, ai: [0, 3.2] },
  },
};
export const BOSS_CYCLE: Elem[] = ['api', 'air', 'tumbuhan', 'petir', 'batu', 'angin'];
export const charById = (id: string) => (id === 'omnis' ? BOSS : CHARS.find(c => c.id === id)!);

export interface ArenaDef { id: string; name: L; elem: Elem | null; vibe: L; effect: L; price: number }
export const ARENAS: ArenaDef[] = [
  { id: 'kuil', name: ['Kuil Pasang Surut', 'Tidal Temple'], elem: 'air', price: 0, vibe: ['Kuil kuno di tepi laut, senja biru-toska', 'Ancient seaside temple at teal dusk'], effect: ['Ombak berkala mendorong petarung ke samping', 'Periodic waves push fighters sideways'] },
  { id: 'magma', name: ['Kawah Magma', 'Magma Crater'], elem: 'api', price: 0, vibe: ['Kawah vulkanik, langit merah-oranye', 'Volcanic crater under a red-orange sky'], effect: ['Semburan lava di tepi memberi efek terbakar', 'Lava bursts at the edges inflict burn'] },
  { id: 'gunung', name: ['Reruntuhan Gunung', 'Mountain Ruins'], elem: 'batu', price: 0, vibe: ['Pilar batu dan tebing berdebu', 'Stone pillars and dusty cliffs'], effect: ['Pilar bisa dihancurkan dan jadi pelindung sementara', 'Pillars give temporary cover and can be destroyed'] },
  { id: 'awan', name: ['Puncak Awan', 'Cloud Summit'], elem: 'angin', price: 250, vibe: ['Platform melayang di atas awan', 'A platform floating above the clouds'], effect: ['Angin kencang mengubah arah dorongan; jatuh dari tepi = ring-out', 'Strong wind bends knockback; falling off the edge = ring-out'] },
  { id: 'hutan', name: ['Hutan Kuno', 'Ancient Forest'], elem: 'tumbuhan', price: 250, vibe: ['Hutan berlumut, cahaya hijau berkabut', 'Mossy forest in misty green light'], effect: ['Akar muncul acak dan memperlambat gerak', 'Roots sprout at random and slow movement'] },
  { id: 'menara', name: ['Menara Badai', 'Storm Spire'], elem: 'petir', price: 250, vibe: ['Menara tinggi di tengah badai malam', 'A tall spire in a night storm'], effect: ['Sambaran petir acak pada titik yang ditandai lebih dulu', 'Random lightning strikes on pre-marked spots'] },
  { id: 'kota', name: ['Jalan Kota', 'City Street'], elem: null, price: 300, vibe: ['Jalan raya kota saat senja, ruko dan lampu neon', 'A city street at dusk, shophouses and neon lights'], effect: ['Motor ngebut melintas berkala; lompati atau tangkis', 'Speeding motorbikes cross periodically; jump over or block'] },
  { id: 'oktagon', name: ['Oktagon', 'The Octagon'], elem: null, price: 300, vibe: ['Kandang segi delapan di bawah lampu sorot dan sorak penonton', 'An eight-sided cage under spotlights and a roaring crowd'], effect: ['Lawan yang terlempar ke pagar kena damage tambahan dan memantul', 'Fighters launched into the fence take extra damage and bounce off'] },
  { id: 'dojo', name: ['Dojo', 'Dojo'], elem: null, price: 0, vibe: ['Arena latihan netral', 'Neutral training hall'], effect: ['Tanpa bonus dan tanpa efek', 'No bonus and no effects'] },
];
export const arenaById = (id: string) => ARENAS.find(a => a.id === id)!;

export interface BotLevel {
  id: string; name: L; goal: L; react: [number, number]; think: [number, number];
  aggr: number; block: number; dodge: number; punish: number; combo: number; skill: number; ult: number;
  elem: boolean; arena: boolean; read: boolean;
  /** hardcore: kombo selalu penuh, dash-cancel untuk menekan terus, kebal & gerakan tipuan. Damage/HP tetap sama. */
  hard?: boolean;
}
/** Emote ejekan; nomor emote = indeks + 1 (0 = tidak ada). Pose ada di gfx/character.ts. */
export const EMOTES: { icon: string; name: L; dur: number }[] = [
  { icon: '🕺', name: ['Joget Gemoy', 'Gemoy Dance'], dur: 4 },
  { icon: '🫴', name: ['Ayo Sini', 'Come On'], dur: 2.4 },
  { icon: '💪', name: ['Pamer Otot', 'Flex'], dur: 2.4 },
  { icon: '🤣', name: ['Ketawa Ngejek', 'Mock Laugh'], dur: 2.4 },
];

export const BOT_LEVELS: BotLevel[] = [
  { id: 'pemula', name: ['Pemula', 'Beginner'], goal: ['Belajar kontrol', 'Learn the controls'], react: [.6, .8], think: [.55, 1.0], aggr: .32, block: .06, dodge: 0, punish: 0, combo: 1, skill: .08, ult: .1, elem: false, arena: false, read: false },
  { id: 'normal', name: ['Normal', 'Normal'], goal: ['Pemain kasual', 'Casual players'], react: [.35, .5], think: [.35, .65], aggr: .5, block: .28, dodge: .04, punish: .2, combo: 2, skill: .3, ult: 1, elem: false, arena: false, read: false },
  { id: 'mahir', name: ['Mahir', 'Expert'], goal: ['Pemain menengah', 'Intermediate players'], react: [.2, .3], think: [.22, .45], aggr: .62, block: .52, dodge: .22, punish: .65, combo: 3, skill: .5, ult: 1, elem: true, arena: true, read: false },
  { id: 'master', name: ['Master', 'Master'], goal: ['Tantangan akhir', 'The final challenge'], react: [.12, .18], think: [.15, .32], aggr: .66, block: .78, dodge: .4, punish: .9, combo: 3, skill: .6, ult: 1, elem: true, arena: true, read: true },
  { id: 'hardcore', name: ['Hardcore', 'Hardcore'], goal: ['Kombo tanpa henti', 'Relentless combos'], react: [.08, .12], think: [.08, .2], aggr: .8, block: .8, dodge: .55, punish: .95, combo: 3, skill: .65, ult: 1, elem: true, arena: true, read: true, hard: true },
];

export interface Stage { opp: string | 'rival'; arena: string; level: number; text: L }
export const STORY: Stage[] = [
  { opp: 'terrok', arena: 'dojo', level: 0, text: ['Babak penyisihan. Terrok menguji dasar-dasarmu di Dojo.', 'Qualifiers. Terrok tests your basics in the Dojo.'] },
  { opp: 'sylva', arena: 'hutan', level: 0, text: ['Sylva menunggumu di antara akar Hutan Kuno.', 'Sylva waits among the roots of the Ancient Forest.'] },
  { opp: 'aqualis', arena: 'kuil', level: 1, text: ['Ombak naik di Kuil Pasang Surut. Aqualis tidak akan mengalah.', 'The tide rises at the Tidal Temple. Aqualis will not yield.'] },
  { opp: 'zephyr', arena: 'awan', level: 1, text: ['Di Puncak Awan, satu langkah salah berarti jatuh.', 'On the Cloud Summit, one wrong step means a fall.'] },
  { opp: 'pyrra', arena: 'magma', level: 1, text: ['Perempat final. Pyrra membakar semangat di Kawah Magma.', 'Quarterfinal. Pyrra burns bright in the Magma Crater.'] },
  { opp: 'voltrix', arena: 'menara', level: 2, text: ['Badai menyambut di puncak menara. Voltrix menyerang lebih dulu.', 'A storm greets you atop the spire. Voltrix strikes first.'] },
  { opp: 'umbra', arena: 'gunung', level: 2, text: ['Semifinal. Sosok bertudung muncul dari bayangan reruntuhan: Umbra, sang assassin.', 'Semifinal. A hooded figure steps out of the ruins\' shadows: Umbra, the assassin.'] },
  { opp: 'rival', arena: 'rival', level: 2, text: ['Final. Lawan yang elemennya menekan elemenmu.', 'The final. A foe whose element counters yours.'] },
  { opp: 'omnis', arena: 'magma', level: 2, text: ['Omnis, penguasa semua elemen, turun ke arena. Pelajari polanya.', 'Omnis, master of all elements, enters the arena. Learn the pattern.'] },
];
export const ELEM_ARENA: Record<Elem, string> = { air: 'kuil', api: 'magma', batu: 'gunung', angin: 'awan', petir: 'menara', tumbuhan: 'hutan', netral: 'dojo', bayangan: 'dojo', racun: 'dojo' };
/** Rival final: karakter yang elemennya kuat melawan elemen pemain. */
export function rivalOf(c: CharDef): CharDef {
  // elemen netral tidak punya penekan: rival final = Terrok, petarung jarak dekat yang paling kuat
  return CHARS.find(o => ELEMS[o.elem].strong.includes(c.elem) && o.id !== c.id) || charById('terrok');
}
