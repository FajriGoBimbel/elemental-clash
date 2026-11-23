import { ArenaDef, CharDef, Elem, StatusFx, elemMul, ARENA_BONUS, BOSS_CYCLE } from '../data';
import { Fighter, Input, MAX_STAM, noInput } from './fighter';

export const W = 9;          // setengah lebar arena (dinding)
export const RING = 7.6;     // tepi platform Puncak Awan
export const ROUND_TIME = 60;
/** jarak minimum Naluri Pemburu (Ulrak) */
export const FAR = 5;

/** unblock = menembus tangkisan tanpa syarat (pamungkas Umbra) */
export interface HitSpec { halfBlock?: boolean; unblock?: boolean; grab?: boolean; pin?: boolean; dmg: number; kb?: [number, number]; stun?: number; launch?: boolean; strong?: boolean; fx?: StatusFx; ult?: boolean; soft?: boolean; otg?: boolean; heavy?: boolean; crush?: boolean; drain?: number }
export interface Ent extends HitSpec {
  id: number; kind: 'proj' | 'zone'; vis: string; owner: Fighter | null; elem: Elem | null;
  x: number; y: number; vx: number; vy: number; g?: number; w: number; h: number; // zone: y..y+h ; proj: pusat y, tinggi h
  t: number; delay: number; life: number; fired?: boolean; dead?: boolean; pierce?: boolean;
  tick?: number; pull?: number; final?: HitSpec; onlyGround?: boolean; trap?: boolean; pushOnly?: number;
  hitAt: number[]; dir: number;
  /** golem pemanggilan: `cd` jeda antar hantaman, `swing` sisa ancang-ancang, `sl` penghitung hantaman, `hurt` penghitung kena (untuk animasi), `gseq` seq serangan terakhir yang mengenainya */
  /** `then` = zona yang muncul saat proyektil berakhir (bom racun → awan); `edge` = hilang di tepi arena (minion) */
  then?: string; edge?: boolean;
  /** anak panah Ulrak: +25% damage bila kena dari jarak ≥ FAR m dari pemiliknya (Naluri Pemburu) */
  far?: boolean;
  golem?: boolean; cd?: number; swing?: number; sl?: number; hp?: number; hpMax?: number; hurt?: number; gseq?: number;
}
export interface Pillar { x: number; hp: number }
export type Ev = { t: string;[k: string]: any };
export interface MatchOpts { p1: CharDef; p2: CharDef; arena: ArenaDef; pure: boolean; training?: boolean; /** ronde yang harus dimenangkan (best of 3 = 2, best of 1 = 1) */ need?: number }

const NO = noInput();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Match {
  f: [Fighter, Fighter]; ents: Ent[] = []; events: Ev[] = []; pillars: Pillar[] = [];
  arena: ArenaDef; pure: boolean; training: boolean; need = 2;
  phase: 'intro' | 'fight' | 'ko' | 'over' = 'intro'; pt = 0; time = ROUND_TIME; round = 1; wins = [0, 0]; winner = -1;
  freeze = 0; hitstop = 0; slowmo = 0; wind = 0; windT = 0;
  private hazT = 5; private hazDir = 1; private sched: { t: number; fn: () => void }[] = []; private nid = 1;
  private bossT = 0; private lastHurt = [0, 0]; clock = 0;
  /** Jalan Kota: waktu (clock) motor berikutnya masuk arena; -1 = tidak ada. Dipakai bot untuk bersiap. */
  motorAt = -1;
  /** Oktagon: hitSeq terakhir yang sudah memicu Benturan Pagar per petarung (sekali per serangan) */
  private cageSeq = [-1, -1];

  constructor(o: MatchOpts) {
    this.f = [new Fighter(o.p1, 0), new Fighter(o.p2, 1)];
    this.arena = o.arena; this.pure = o.pure; this.training = !!o.training; this.need = o.need ?? 2;
    this.startRound();
  }
  get ringOut() { return this.arena.id === 'awan' && !this.pure; }
  /** batas gerak: dinding, atau tepi platform di Puncak Awan */
  get edge() { return this.ringOut ? RING : W; }
  ev(e: Ev) { this.events.push(e); }

  startRound() {
    this.f[0].reset(-2.6, 1); this.f[1].reset(2.6, -1);
    this.ents = []; this.sched = []; this.phase = 'intro'; this.pt = 0; this.time = ROUND_TIME; this.hazT = 5; this.wind = 0; this.motorAt = -1; this.cageSeq = [-1, -1];
    this.pillars = this.arena.id === 'gunung' && !this.pure ? [{ x: -4.2, hp: 160 }, { x: 4.2, hp: 160 }] : [];
    this.ev({ t: 'round', n: this.round });
  }

  step(dt: number, i0: Input, i1: Input) {
    if (this.phase === 'over') return;
    // selama jeda (freeze/hitstop) tombol tetap disimpan di buffer agar input kombo tidak hilang
    if (this.freeze > 0 || this.hitstop > 0) {
      if (this.phase === 'fight') { this.f[0].hold(i0); this.f[1].hold(i1); }
      if (this.freeze > 0) this.freeze -= dt; else this.hitstop -= dt;
      return;
    }
    this.pt += dt; this.clock += dt;
    for (const s of this.sched) s.t -= dt;
    const due = this.sched.filter(s => s.t <= 0); this.sched = this.sched.filter(s => s.t > 0);
    for (const s of due) s.fn();
    const [a, b] = this.f, fight = this.phase === 'fight';
    a.update(dt, fight ? i0 : NO, b, this); b.update(dt, fight ? i1 : NO, a, this);
    this.bounds();
    if (fight) {
      this.melee(a, b, dt); this.melee(b, a, dt);
      this.updateEnts(dt);
      if (!this.pure) this.updateArena(dt);
      for (const f of this.f) if (f.def.boss) {
        this.bossT += dt;
        if (this.bossT >= 10) { this.bossT = 0; f.elem = BOSS_CYCLE[(BOSS_CYCLE.indexOf(f.elem) + 1) % BOSS_CYCLE.length]; this.ev({ t: 'elemShift', f }); }
      }
      if (this.training) {
        for (const f of this.f) { if (this.clock - this.lastHurt[f.idx] > 2.5) f.hp = Math.min(f.def.hp, f.hp + f.def.hp * dt); }
        a.energy = Math.min(100, a.energy + 10 * dt);
      } else {
        this.time -= dt;
        if (this.time <= 0) {
          this.time = 0;
          const ra = a.hp / a.def.hp, rb = b.hp / b.def.hp;
          this.endRound(Math.abs(ra - rb) < 1e-4 ? -1 : ra > rb ? 0 : 1, 'time');
        }
      }
    } else if (this.phase === 'intro') {
      if (this.pt >= 1.7) { this.phase = 'fight'; this.ev({ t: 'fight' }); }
    } else if (this.phase === 'ko') {
      const w = this.winner >= 0 ? this.f[this.winner] : null;
      if (w && this.pt > .9 && w.state !== 'win' && (w.actionable || w.state === 'attack' && w.phase === 3)) { w.state = 'win'; w.st = 0; w.move = null; w.vx = 0; }
      if (this.pt >= 3.2) {
        if (this.winner >= 0 && this.wins[this.winner] >= this.need) { this.phase = 'over'; this.ev({ t: 'matchEnd', winner: this.winner }); }
        else { if (this.winner >= 0) this.round++; this.startRound(); }
      }
    }
  }

  private endRound(winner: number, reason: string) {
    if (this.phase !== 'fight') return;
    this.phase = 'ko'; this.pt = 0; this.winner = winner; this.ents = []; this.sched = []; this.wind = 0;
    if (winner >= 0) this.wins[winner]++;
    const final = winner >= 0 && this.wins[winner] >= this.need;
    if (final && reason === 'ko') this.slowmo = .9;
    this.ev({ t: 'roundEnd', winner, reason, final });
  }

  private bounds() {
    const [a, b] = this.f;
    // petarung yang terbaring tidak ikut terdorong (bisa dilewati)
    const thru = (f: Fighter) => f.state === 'attack' && !!f.move?.pass && f.mt < f.su + f.ac + f.re * .3;
    if (Math.abs(a.y - b.y) < 1.2 && a.alive && b.alive && a.state !== 'down' && b.state !== 'down' && !thru(a) && !thru(b)) {
      const dx = b.x - a.x, min = .425 * ((a.def.size ?? 1) * .5 + .5) + .425 * ((b.def.size ?? 1) * .5 + .5); // karakter kecil sedikit lebih ramping
      if (Math.abs(dx) < min) { const p = (min - Math.abs(dx)) / 2 * (dx >= 0 ? 1 : -1); a.x -= p; b.x += p; }
    }
    for (const f of this.f) {
      if (this.ringOut) {
        if (f.state === 'fall') { if (f.y < -7 && this.phase === 'fight') { f.hp = 0; this.ev({ t: 'ringout', f }); this.endRound(1 - f.idx, 'ring'); } }
        else if (Math.abs(f.x) > RING && f.y <= 0) {
          if (this.phase === 'fight' && !this.training) { f.state = 'fall'; f.move = null; f.vy = 0; f.vx = Math.sign(f.x) * 2; f.st = 0; this.ev({ t: 'fallStart', f }); }
          else f.x = Math.sign(f.x) * RING;
        }
      } else {
        const lim = W - .45, cage = this.arena.id === 'oktagon' && !this.pure && this.phase === 'fight';
        if (Math.abs(f.x) > lim) {
          const side = Math.sign(f.x); f.x = side * lim;
          if (cage && f.state === 'down' && !f.landed && f.vx * side >= 4 && this.cageSeq[f.idx] !== f.hitSeq) this.cageSlam(f, side);
          else if (f.vx * side > 0 && f.state === 'down') f.vx *= -.3;
        }
      }
    }
  }

  /** Benturan Pagar (Oktagon): terlempar ke pagar = +25 damage, memantul ke tengah, masih bisa dikejar. */
  private cageSlam(f: Fighter, side: number) {
    this.cageSeq[f.idx] = f.hitSeq;
    const dmg = 25 / f.def.def;
    f.hp = f.freeHp ? f.def.hp : Math.max(this.training ? 1 : 0, f.hp - dmg); this.lastHurt[f.idx] = this.clock;
    f.vx = -side * 3.5; f.vy = Math.max(f.vy, 6);
    this.hitstop = Math.max(this.hitstop, .08);
    this.ev({ t: 'cageSlam', f, side, dmg, x: side * W, y: f.y + 1 });
    if (f.hp <= 0) this.ko(f, -side);
  }

  private melee(att: Fighter, def: Fighter, dt: number) {
    const mv = att.move;
    if (att.phase !== 2 || !mv || !mv.box) return;
    if (att.hitDone) { if (!mv.multi) return; att.multiT -= dt; if (att.multiT > 0) return; }
    const x0 = att.x + att.face * mv.box[0], x1 = att.x + att.face * mv.box[1];
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1), y0 = att.y + mv.box[2], y1 = att.y + mv.box[3];
    for (const p of this.pillars) if (p.hp > 0 && hi > p.x - .5 && lo < p.x + .5 && y0 < 2.6 && (att as any)._pseq !== att.seq) {
      (att as any)._pseq = att.seq; this.hurtPillar(p, mv.dmg * att.def.atk);
    }
    // golem milik lawan ikut terkena (sekali per serangan), tanpa menghentikan pukulan ke petarung
    for (const g of this.ents) if (g.golem && !g.dead && g.owner === def && hi > g.x - .7 && lo < g.x + .7 && y0 < 2.6 && y1 > 0 && g.gseq !== att.seq) {
      g.gseq = att.seq; this.hurtGolem(g, mv.dmg * att.def.atk);
    }
    if (hi < def.x - .38 || lo > def.x + .38 || y1 < def.y || y0 > def.y + def.hurtH) return;
    att.hitDone = true; att.multiT = mv.multi || 0;
    // pukulan udara yang kena menahan penyerang sebentar di udara agar kombo udara tersambung
    if (this.applyHit(att, def, mv, att.x)) {
      if (mv.air) att.vy = Math.max(att.vy, 5);
      if (mv.bounce) { att.vy = mv.bounce; att.y = Math.max(att.y, .05); att.move = null; att.state = 'jump'; att.st = 0; att.airUsed = false; if (att.def.airJump) att.jumps = 1; } // Injak Tikam: memantul ke udara
      if (mv.recoil && !mv.multi && Math.abs(att.x - att.face) < this.edge - .5) att.push = -att.face * mv.recoil; // Tembakan Dekat: terhentak mundur (tidak sampai keluar ring)
      if (mv.sub) this.submission(att, def);
      if (mv.flurry) this.flurry(att, def);
      if (mv.throw) this.hurl(att, def, mv.throw);
    }
  }

  private hurtPillar(p: Pillar, dmg: number) {
    p.hp -= dmg; this.ev({ t: 'pillarHit', p });
    if (p.hp <= 0) this.ev({ t: 'pillarBreak', p });
  }

  /** Damage dari efek berkala (terbakar). */
  dot(f: Fighter, dmg: number, safe = false) {
    if (this.phase !== 'fight') return;
    f.hp = f.freeHp ? f.def.hp : Math.max(this.training || safe ? Math.min(1, f.hp) : 0, f.hp - dmg); this.lastHurt[f.idx] = this.clock; // safe (berdarah): sisakan 1 HP
    this.ev({ t: 'dot', f });
    if (f.hp <= 0) this.ko(f, 0);
  }
  private ko(f: Fighter, dir: number) {
    f.held = 0;
    f.setHit(0, dir * 8, 8, true); f.state = 'ko';
    this.hitstop = .14; this.ev({ t: 'ko', f }); this.endRound(1 - f.idx, 'ko');
  }

  applyHit(att: Fighter | null, def: Fighter, s: HitSpec, srcX: number): boolean {
    const otg = def.state === 'down' && def.landed; // lawan terbaring: hanya serangan bawah (otg) yang kena
    if (def.inv > 0 || !def.alive || def.state === 'getup' || def.state === 'win' || (otg && !s.otg)) return false;
    if (s.grab && (!def.grounded || def.state === 'down')) return false; // tangkapan tidak bisa meraih lawan di udara / terbaring
    if (this.phase !== 'fight') return false;
    const dir = Math.sign(def.x - srcX) || (att ? att.face : 1);
    let mul = 1 / def.def.def, adv = 0;
    if (att) {
      const e = elemMul(att.elem, def.elem); adv = e > 1 ? 1 : e < 1 ? -1 : 0;
      mul *= att.def.atk * e * (!this.pure && this.arena.elem === att.elem ? ARENA_BONUS : 1);
    }
    if (s.soft) { this.status(def, s.fx); this.ev({ t: 'soft', f: def, fx: s.fx }); return true; }
    const inCombo = def.state === 'hit' || def.state === 'down'; // otg ikut skala kombo agar tidak bisa loop tanpa batas
    def.comboN = inCombo ? def.comboN + 1 : 1;
    const scale = Math.max(.45, 1 - .08 * (def.comboN - 1));
    const blocking = !s.grab && !s.unblock && def.state === 'block' && (Math.abs(srcX - def.x) < .3 || Math.sign(srcX - def.x) === def.face);
    const kb = s.kb || [3, 0];
    let dmg = s.dmg * mul, kind = 'hit';
    // pasif Tikam Belakang: penyerang berada di sisi punggung lawan (atau baru teleport), bukan pamungkas
    const back = !!att?.def.backstab && !s.ult && def.state !== 'down' && ((att.x - def.x) * def.face < 0 || att.ambush > 0);
    if (back) { dmg *= 1.2; att!.ambush = 0; }
    // tanda pisau (Raka): serangan berikutnya +15% lalu tanda hilang (pisau yang menandai tidak memakai tandanya sendiri)
    const marked = !!att && def.mark > 0 && !s.fx?.mark;
    if (marked) { dmg *= 1.15; def.mark = 0; this.ev({ t: 'markHit', f: def, x: def.x, y: def.y + 1.1 }); }
    // Tangkis Lekat (Sifu Wing): tangkisan yang baru ditekan menepis tanpa damage; penyerang jarak dekat terhuyung
    if (blocking && def.def.parry && def.parryT > 0 && !s.ult) {
      def.parryT = 0; def.lock = 0; def.push = 0; def.comboN = 0; def.energy = Math.min(100, def.energy + 8);
      const melee = !!att && s === att.move && att.alive && Math.abs(att.x - def.x) < 3;
      if (melee) { att!.setHit(.55, -dir * 1.5, 0, false); att!.comboN = 0; }
      this.hitstop = Math.max(this.hitstop, .12);
      this.ev({ t: 'parry', f: def, att: melee ? att : null, x: def.x + def.face * .45, y: def.y + 1.25 });
      return true;
    }
    if (blocking) {
      const cost = s.ult || s.heavy ? 2 : 1; // Heavy menembus tangkisan: kuras 2 stamina
      def.stamWait = 1;
      if (s.halfBlock) { dmg *= .5; kind = 'block'; def.stam = Math.max(0, def.stam - cost); def.lock = .3; def.push = dir * 6; def.comboN = 0; } // Serangan Atap: ditangkis tetap separuh
      else if (def.stam < cost || s.crush) { // stamina habis atau pukulan charged: tangkisan jebol
        def.stam = 0; dmg *= .35; kind = 'break'; def.setHit(1.0, dir * 3, 0, false);
      } else {
        def.stam -= cost; dmg *= .15; kind = 'block'; def.lock = .2; def.push = dir * (4 + kb[0] * .3); def.comboN = 0;
      }
    } else if (def.state === 'attack' && def.move?.armor && def.phase <= 2 && !s.ult && !s.grab && !back) { // tikaman dari belakang menembus armor
      dmg *= .6; kind = 'armor';
    } else {
      dmg *= scale;
      this.status(def, s.fx);
      const stun = (s.stun ?? .3) + (s.fx?.shock || 0);
      if (otg && s.pin) { def.st = 0; def.hitSeq++; if (att?.move?.pin) this.mount(att, def); } // kunci maut mengatur posisinya sendiri // ground & pound: lawan tertahan di lantai selama dipukuli
      else if (otg) def.setHit(stun, dir * 1, 11, true); // knockup: terangkat tinggi, sedikit terdorong, bisa dikejar
      else def.setHit(stun, dir * kb[0], kb[1], !!s.launch || def.comboN >= 9);
      if (def.comboN >= 9) def.inv = 1.2;
    }
    def.hp = def.freeHp ? def.def.hp : Math.max(this.training ? 1 : 0, def.hp - dmg); this.lastHurt[def.idx] = this.clock;
    if (att && s.grab && kind === 'hit' && att.def.tough) att.stam = Math.min(MAX_STAM, att.stam + 1); // pasif Tahan Banting
    if (att && s.drain && kind === 'hit') { att.hp = Math.min(att.def.hp, att.hp + dmg * s.drain); this.ev({ t: 'heal', f: att }); }
    if (att && !s.ult) att.energy = Math.min(100, att.energy + dmg * (kind === 'block' ? .05 : .075));
    def.energy = Math.min(100, def.energy + dmg * .05);
    // penutup kombo (pukulan ke-3, Heavy charged, tendangan kapak): hitstop panjang + slow-mo singkat; selain itu hitstop naik tiap pukulan kombo
    const mv = att && s === att.move ? att.move : null, fin = !!mv && kind !== 'block' && !!((mv.hold && !mv.multi) || mv.crush || mv.id === 'air3'); // rentetan pukulan (multi) tidak memakai hitstop penutup tiap pukulannya
    this.hitstop = Math.max(this.hitstop, kind === 'block' ? .03 : s.ult ? .1 : fin ? .13 : (s.strong ? .085 : .045) + Math.min(5, def.comboN - 1) * .006);
    if (fin) this.slowmo = Math.max(this.slowmo, .18);
    if (back && kind !== 'block') this.ev({ t: 'backstab', f: att, x: def.x, y: def.y + 1.2 });
    this.ev({ t: 'hit', kind, x: def.x - dir * .25, y: def.y + (def.state === 'crouch' ? .7 : 1.15) * (def.def.size ?? 1), dir, strong: !!s.strong || !!s.ult, adv: kind === 'block' ? 0 : adv, elem: att ? att.elem : null, att, def, dmg, fx: s.fx, fin, n: def.comboN });
    if (def.hp <= 0) this.ko(def, dir);
    return true;
  }
  private status(f: Fighter, fx?: StatusFx) {
    if (!fx) return;
    if (fx.burn) { f.burn = Math.max(f.burn, fx.burn); }
    if (fx.slow) f.slow = Math.max(f.slow, fx.slow);
    if (fx.root) f.root = Math.max(f.root, fx.root);
    if (fx.mark) { f.mark = fx.mark; this.ev({ t: 'marked', f }); }
    if (fx.poison) { f.poison = Math.min(3, f.poison + fx.poison); f.poisonT = 4; if (f.poisonTick <= 0) f.poisonTick = .5; this.ev({ t: 'poison', f, n: f.poison }); } // durasi diperbarui tiap tingkat bertambah
    if (fx.bleed) { if (f.bleed <= 0) f.bleedTick = .5; f.bleed = Math.max(f.bleed, fx.bleed); } // tidak menumpuk
  }

  /** Umbra: pindah ke belakang lawan. Gagal (tetap di tempat) bila posisi tujuan terpotong tepi arena. */
  blink(f: Fighter, o: Fighter, gap = .95): boolean {
    const side = Math.sign(o.x - f.x) || f.face, lim = this.ringOut ? RING - .35 : W - .45;
    const tx = o.x + side * gap;
    if (Math.abs(tx) > lim) { this.ev({ t: 'blinkFail', f }); return false; }
    const fx0 = f.x; f.x = tx; f.y = Math.max(0, o.grounded ? 0 : Math.min(o.y, 2)); if (f.y > 0) f.vy = Math.max(f.vy, 0);
    f.face = -side; f.vx = 0;
    this.ev({ t: 'blink', f, from: fx0, to: tx });
    return true;
  }
  /** Seribu Bayangan: 6 tebasan dari sisi bergantian lalu tusukan penutup; lawan tertahan selama rangkaian. */
  private thousand(f: Fighter, o: Fighter) {
    const dx = o.x - f.x;
    if (Math.abs(dx) > 5 || Math.sign(dx) !== f.face || !o.alive || (o.state === 'down' && o.landed)) { this.ev({ t: 'blinkFail', f }); return; }
    o.held = 1.35; o.comboN = 0; f.cloak = 1.3; f.inv = Math.max(f.inv, 1.6);
    const cut = (i: number) => {
      if (!o.alive || this.phase !== 'fight') return;
      const side = i % 2 ? 1 : -1, lim = this.ringOut ? RING - .35 : W - .45;
      f.x = Math.max(-lim, Math.min(lim, o.x + side * .9)); f.face = -side; f.y = 0;
      o.held = Math.max(o.held, .3);
      this.applyHit(f, o, { dmg: 38, ult: true, unblock: true, stun: .5, kb: [.3, 0], strong: i === 5 }, f.x);
      this.ev({ t: 'shadowSlash', f, x: o.x, y: o.y + 1.1, i });
    };
    for (let i = 0; i < 6; i++) this.sched.push({ t: .08 + i * .17, fn: () => cut(i) });
    this.sched.push({ t: 1.2, fn: () => {
      if (!o.alive || this.phase !== 'fight') return;
      o.held = 0; o.comboN = 0; f.cloak = 0; f.x = Math.max(-(W - .45), Math.min(W - .45, o.x - f.face * 1.1));
      this.applyHit(f, o, { dmg: 130, ult: true, unblock: true, launch: true, strong: true, kb: [8, 9], stun: .5 }, f.x);
      this.ev({ t: 'shadowFinish', f, x: o.x, y: o.y + 1.1 });
    } });
  }

  /** Seratus Pukulan (Sifu Wing): lawan dikunci 8 pukulan beruntun, lalu Pukulan Satu Inci yang melempar. */
  private flurry(f: Fighter, o: Fighter) {
    if (!o.alive) return;
    o.held = 1.2; o.comboN = 0; f.inv = Math.max(f.inv, 1.5); f.vx = 0;
    f.ac = Math.max(f.ac, f.mt - f.su + 1.15); // tetap dalam pose memukul sampai penutup
    const lim = this.ringOut ? RING - .35 : W - .45;
    for (let i = 0; i < 8; i++) this.sched.push({ t: .1 + i * .11, fn: () => {
      if (!o.alive || this.phase !== 'fight') return;
      o.held = Math.max(o.held, .3); f.x = Math.max(-lim, Math.min(lim, o.x - f.face * 1)); f.vx = 0;
      this.applyHit(f, o, { dmg: 18, ult: true, unblock: true, stun: .5, kb: [.2, 0] }, f.x);
      this.ev({ t: 'chainPunch', f, x: o.x - f.face * .3, y: o.y + 1.2 + (i % 2 ? .1 : -.1), i });
    } });
    this.sched.push({ t: 1.08, fn: () => {
      if (!o.alive || this.phase !== 'fight') return;
      o.held = 0; o.comboN = 0;
      this.applyHit(f, o, { dmg: 130, ult: true, unblock: true, launch: true, strong: true, kb: [14, 7], stun: .5 }, f.x);
      this.ev({ t: 'inchFinish', f, x: o.x - f.face * .3, y: o.y + 1.2 });
    } });
  }

  private add(p: Partial<Ent> & { vis: string; kind: 'proj' | 'zone'; x: number; w: number; h: number }): Ent {
    const e: Ent = { id: this.nid++, owner: null, elem: null, y: 0, vx: 0, vy: 0, t: 0, delay: 0, life: .12, dmg: 0, hitAt: [-9, -9], dir: 1, ...p } as Ent;
    this.ents.push(e); this.ev({ t: 'ent', e }); return e;
  }

  spawn(key: string, f: Fighter, o: Fighter) {
    const dir = f.face, base = { owner: f, elem: f.elem, dir };
    const P = (p: any) => this.add({ kind: 'proj', ...base, ...p });
    const Z = (p: any) => this.add({ kind: 'zone', ...base, ...p });
    const MZ = (vis: string, dx: number, w: number, h: number, delay: number) => { const mv = f.move!; Z({ vis, x: f.x + dir * dx, w, h, delay, dmg: mv.dmg, kb: mv.kb, stun: mv.stun, fx: mv.fx, launch: !!mv.launch, strong: true, heavy: true, crush: mv.crush }); };
    switch (key) {
      case 'bolt': P({ vis: 'bolt', x: f.x + dir * .8, y: 1.15, vx: 12 * dir, w: .55, h: .55, dmg: 68, kb: [4, 0], stun: .34, life: 1.7 }); break;
      case 'orb': P({ vis: 'orb', x: f.x + dir * .8, y: 1.15, vx: 10.5 * dir, w: .7, h: .7, dmg: 80, kb: [5, 0], stun: .36, life: 2 }); break;
      case 'boulder': P({ vis: 'boulder', x: f.x + dir * .7, y: 1.7, vx: 9 * dir, vy: 5.5, g: 15, w: .85, h: .85, dmg: 105, kb: [8, 5], launch: true, strong: true, life: 3 }); break;
      case 'gust': P({ vis: 'gust', x: f.x + dir * .8, y: 1.0, vx: 16 * dir, w: .9, h: 1.3, dmg: 38, kb: [15, 2], stun: .32, life: 1.1 }); break;
      // memakai damage/knockback/efek gerakan pemanggilnya, jadi versi charged (crush, damage ×1,5) ikut lebih kuat
      case 'geyser': MZ('geyser', 2, 2.6, 3.4, .08); break;
      case 'blast': MZ('blast', 2, 3.4, 2.2, 0); break; // semburan api dari telapak: jangkauan .3–3.7 di depan Pyrra
      case 'crag': MZ('crag', 2.1, 3.4, 1.8, .1); break;
      case 'snare': MZ('snare', 2, 2.6, 1.4, .1); break;
      // medan listrik: setruman kecil tiap 0,12 dtk, lalu ledakan penutup (damage & knockback gerakan pemanggil)
      case 'static': { const mv = f.move!; Z({ vis: 'static', x: f.x + dir * .6, w: 3.6, h: 2.6, dmg: mv.dmg * .2, kb: [0, 0], stun: .35, fx: { shock: .1 }, tick: .12, life: .45, heavy: true, crush: mv.crush,
        final: { dmg: mv.dmg * .5, kb: mv.kb, stun: mv.stun, launch: true, strong: true, heavy: true, fx: mv.fx } }); break; }
      case 'rockToss': { const mv = f.move!; P({ vis: 'boulder', x: f.x + dir * .7, y: 1.9, vx: 11 * dir, vy: 3, g: 15, w: .75, h: .75, dmg: mv.dmg, kb: mv.kb, stun: mv.stun, launch: mv.launch, strong: true, crush: mv.crush, life: 3 }); break; }
      case 'tide':
        f.hp = Math.min(f.def.hp, f.hp + f.def.hp * .07); this.ev({ t: 'heal', f });
        Z({ vis: 'tide', x: f.x, w: 3.4, h: 2, dmg: 35, kb: [12, 3], stun: .3 }); break;
      case 'tsunami': P({ vis: 'tsunami', x: f.x + dir * .6, y: 1.6, vx: 10 * dir, w: 2.2, h: 3.2, dmg: 250, kb: [14, 8], launch: true, ult: true, pierce: true, life: 2.2 }); break;
      case 'eruption': Z({ vis: 'eruption', x: f.x, w: 7, h: 4, dmg: 290, kb: [10, 10], launch: true, ult: true, fx: { burn: 3 }, delay: .05, life: .25 }); break;
      case 'quake': Z({ vis: 'quake', x: 0, w: 2 * W + 2, h: .6, dmg: 270, kb: [0, 0], stun: 1.1, ult: true, onlyGround: true, delay: .05 }); break;
      case 'cyclone': Z({ vis: 'cyclone', x: f.x + dir * 3, w: 5.5, h: 3.6, dmg: 26, kb: [0, 0], stun: .35, tick: .22, pull: 13, life: 1.3, ult: true, final: { dmg: 130, kb: [7, 14], launch: true, ult: true, strong: true } }); break;
      case 'strike': Z({ vis: 'strike', x: o.x, w: 1.5, h: 8, dmg: 98, kb: [3, 0], stun: .35, fx: { shock: .45 }, delay: .55 }); break;
      case 'storm':
        for (let i = 0; i < 5; i++) this.sched.push({ t: i * .32, fn: () => Z({ vis: 'strike', x: o.x, w: 1.6, h: 8, dmg: 62, kb: [1, 0], stun: .4, fx: { shock: .25 }, delay: .28, ult: i === 0, strong: true }) });
        break;
      case 'trap': Z({ vis: 'trap', x: Math.max(-W + 1, Math.min(W - 1, f.x + dir * 3.2)), w: 1.3, h: .8, dmg: 40, kb: [0, 0], stun: .25, fx: { root: 1.5 }, delay: .4, life: 7, trap: true, onlyGround: true }); break;
      // Grikk: botol melengkung ±4 m, pecah menjadi awan racun
      case 'poisonBomb': P({ vis: 'flask', x: f.x + dir * .5, y: 1.3, vx: 6.2 * dir, vy: 6.5, g: 17, w: .45, h: .45, dmg: 18, kb: [1, 0], stun: .3, fx: { poison: 1 }, life: 3, then: 'cloud' }); break;
      // Gerombolan Goblin: 5 minion berlari dari belakang Grikk menyeberangi arena (tiap minion kena sekali)
      case 'horde': for (let i = 0; i < 5; i++) this.sched.push({ t: i * .14, fn: () => { if (this.phase === 'fight') P({ vis: 'goblin', x: Math.max(-W + .8, Math.min(W - .8, f.x - dir * (1 + (i % 2) * .4))), y: .5, vx: 14 * dir, w: .7, h: 1, dmg: 34, kb: [1.5, 0], stun: .35, fx: { poison: 1 }, ult: true, pierce: true, edge: true, life: 2 }); } }); break;
      // Raka: pisau lurus sangat cepat yang menandai lawan
      // Ulrak: anak panah lurus cepat setinggi dada (lawan yang menunduk lolos), dan versi miring ke bawah dari udara
      case 'arrow': P({ vis: 'arrow', x: f.x + dir * .8, y: f.y + 1.3, vx: 21 * dir, w: .6, h: .25, dmg: 56, kb: [3, 0], stun: .32, life: 1.2, far: true }); break;
      case 'diveArrow': P({ vis: 'arrow', x: f.x + dir * .5, y: f.y + 1, vx: 15 * dir, vy: -12, w: .6, h: .4, dmg: 50, kb: [3, 4], stun: .35, life: 1, far: true }); break;
      // Hujan Panah: area di posisi lawan ditandai 0,75 dtk, lalu panah beruntun (melambatkan, menguras 2 stamina bila ditangkis) + panah besar penutup
      case 'arrowRain': {
        const lim = (this.ringOut ? RING : W) - 1.6, tx = Math.max(-lim, Math.min(lim, o.x));
        Z({ vis: 'rain', x: tx, w: 4.4, h: 8, dmg: 30, kb: [0, 0], stun: .32, fx: { slow: .8 }, tick: .15, delay: .75, life: 1, ult: true, heavy: true,
          final: { dmg: 100, kb: [3, 10], launch: true, ult: true, strong: true, heavy: true } });
        break;
      }
      case 'knife': P({ vis: 'knife', x: f.x + dir * .6, y: f.y + 1.2, vx: 24 * dir, w: .45, h: .3, dmg: 22, kb: [1.5, 0], stun: .25, fx: { mark: 3 }, life: 1 }); break;
      // Serangan Atap: melompat keluar layar (tak terlihat & kebal), titik jatuh ditandai di bawah lawan 0,8 dtk, lalu mendarat
      case 'rooftop': {
        const lim = this.ringOut ? RING - .5 : W - .6, tx = Math.max(-lim, Math.min(lim, o.x));
        f.vy = 22; f.y = Math.max(f.y, .05); f.inv = Math.max(f.inv, 1.4);
        this.sched.push({ t: .25, fn: () => { f.cloak = .6; f.held = .55; f.y = 7; f.vy = 0; } });
        Z({ vis: 'roof', x: tx, w: 1.8, h: 3, dmg: 230, kb: [4, 11], stun: .5, launch: true, strong: true, ult: true, halfBlock: true, delay: .8, life: .12 });
        this.sched.push({ t: .78, fn: () => { f.held = 0; f.cloak = 0; f.x = tx - f.face * .2; f.y = 1.2; f.vy = -24; this.ev({ t: 'roofLand', f, x: tx }); } });
        break;
      }
      case 'blink': this.blink(f, o); break;
      case 'shadowStep': if (Math.abs(o.x - f.x) <= 5.2 && this.blink(f, o)) { f.ambush = 1; f.inv = Math.max(f.inv, .25); } else this.ev({ t: 'blinkFail', f }); break;
      case 'thousand': this.thousand(f, o); break;
      case 'golem': Z({ vis: 'golem', x: Math.max(-W + 1, Math.min(W - 1, f.x + dir * 1.3)), w: 1.6, h: 2.6, dmg: 0, life: 5, golem: true, cd: .7, swing: 0, sl: 0, hp: 280, hpMax: 280, hurt: 0, gseq: -1 }); break;
    }
  }

  /** Kunci Maut: lawan yang tertangkap ditindih (pukulan beruntun) lalu dikunci lengannya; keduanya tertahan sampai selesai. */
  private submission(att: Fighter, def: Fighter) {
    if (!def.alive) return;
    const lock = 1.95;
    def.state = 'down'; def.landed = true; def.y = 0; def.vx = def.vy = def.push = 0; def.st = 0; def.move = null;
    def.held = lock; def.comboN = 0; this.mount(att, def); // skala kombo direset agar seluruh rangkaian kena penuh
    att.startMove(att.def.moves.ultGnp, this); att.inv = lock + .3;
    const blow = (dmg: number, last = false) => { if (def.alive && this.phase === 'fight') this.applyHit(att, def, { dmg, ult: true, otg: true, pin: true, stun: .3, strong: last, kb: [0, 0] }, att.x); }; // kuncian penutup juga menahan lawan tetap terbaring
    for (let i = 0; i < 6; i++) this.sched.push({ t: .12 + i * .17, fn: () => blow(24) });
    this.sched.push({ t: 1.2, fn: () => { if (!att.alive) return; att.startMove(att.def.moves.ultArm, this);
      // melompat dari posisi menindih, berbalik di udara, lalu jatuh telentang di sisi kepala lawan (posisi armbar)
      const tx = def.x - def.face * .75; att.face = def.face; att.y = .01; att.vy = 6; att.vx = (tx - att.x) / .375; } });
    this.sched.push({ t: 1.65, fn: () => { def.held = 0; blow(150, true); this.ev({ t: 'subFinish', f: att, x: def.x }); } });
  }

  /** Posisi menindih lawan terbaring: lawan rebah dengan kepala di belakang arah hadapnya (lihat pose 'lie'),
   *  jadi penyerang ditaruh di atas dada menghadap kepalanya. */
  private mount(att: Fighter, def: Fighter) {
    const d = def.face; // .45: tinju penyerang tepat di kepala lawan
    def.x = Math.max(-W + 1.6, Math.min(W - 1.6, def.x));
    att.x = def.x - d * .45; att.face = -d;
  }
  /** Suplex: lawan dipeluk & diangkat di depan, lalu dilempar ke belakang penyerang (kecepatan dari knockback-nya). */
  private hurl(att: Fighter, def: Fighter, t: number) {
    if (!def.alive) return;
    const vx = def.vx;
    def.held = t + .1; def.x = att.x + att.face * .7; def.y = .35; // di depan dada penyerang, tidak saling tembus
    // ikut ayunan lengan penyerang yang melengkung ke belakang: busur dari depan dada ke atas bahunya sebelum dilepas
    const x0 = def.x, f = att.face;
    for (let k = 1; k <= 5; k++) this.sched.push({ t: t * (.4 + k * .12), fn: () => { if (def.held <= 0) return; const a = k / 5 * 1.25; def.x = x0 - f * .7 * (1 - Math.cos(a)); def.y = .35 + 1.1 * Math.sin(a); } });
    this.sched.push({ t, fn: () => { if (def.held > 0) { def.held = 0; def.vx = vx; def.vy = -6; def.thrown = true; def.st = 0; } } }); // sudah di atas bahu: dihempas turun ke lantai di belakang penyerang
  }

  private hurtGolem(g: Ent, dmg: number) {
    g.hp! -= dmg; g.hurt!++;
    if (g.hp! <= 0) { g.dead = true; this.ev({ t: 'entEnd', e: g }); }
  }

  /** Golem: berjalan mendekati lawan, ancang-ancang 0,4 dtk lalu menghantam tanah di depannya; hilang setelah `life`. */
  private golemStep(e: Ent, dt: number) {
    const o = this.f[1 - e.owner!.idx], d = o.x - e.x;
    if (e.dead) return;
    if (e.t >= e.life) { e.dead = true; this.ev({ t: 'entEnd', e }); return; }
    if (this.phase !== 'fight') return;
    if (e.swing! > 0) {
      e.swing! -= dt;
      if (e.swing! <= 0) { // hantaman
        e.sl!++; const hx = e.x + e.dir * 1.1;
        if (Math.abs(o.x - hx) < 1.4 && o.y < 1.6) this.applyHit(e.owner, o, { dmg: 55, kb: [2.5, 0], stun: .55, strong: true, heavy: true, ult: true, fx: { slow: 1.5 } }, e.x);
      }
      return;
    }
    e.dir = Math.sign(d) || e.dir; e.cd! -= dt;
    if (Math.abs(d) > 1.5) e.x = Math.max(-W + .8, Math.min(W - .8, e.x + Math.sign(d) * 2.6 * dt));
    else if (e.cd! <= 0) { e.swing = .4; e.cd = 1.1; }
  }

  private updateEnts(dt: number) {
    for (const e of this.ents) {
      e.t += dt;
      if (e.golem) { this.golemStep(e, dt); continue; }
      if (e.kind === 'proj') {
        e.vy -= (e.g || 0) * dt; e.x += (e.vx + this.wind * .5) * dt; e.y += e.vy * dt;
        if (Math.abs(e.x) > W + 4 || ((e.g || e.vy < 0) && e.y < .3) || (e.edge && Math.abs(e.x) > (this.ringOut ? RING : W) - .3)) { e.dead = true; if (e.g || e.edge || e.vy < 0) this.ev({ t: 'entEnd', e }); }
        for (const p of this.pillars) if (p.hp > 0 && !e.pushOnly && !e.ult && Math.abs(e.x - p.x) < .5 + e.w / 2 && e.y < 2.8) {
          e.dead = true; this.hurtPillar(p, e.dmg); this.ev({ t: 'entEnd', e });
        }
        for (const g of this.ents) if (g.golem && !g.dead && !e.dead && e.owner && g.owner !== e.owner && !e.pushOnly && Math.abs(e.x - g.x) < .7 + e.w / 2 && e.y < 2.8) {
          e.dead = true; this.hurtGolem(g, e.dmg); this.ev({ t: 'entEnd', e });
        }
      }
      const armed = e.t >= e.delay;
      if (armed && !e.fired) { e.fired = true; this.ev({ t: 'entFire', e }); }
      if (armed && !e.dead) for (const f of this.f) {
        if (f === e.owner) continue;
        if (e.tick ? e.t - e.hitAt[f.idx] < e.tick : e.hitAt[f.idx] >= 0) continue;
        const y0 = e.kind === 'proj' ? e.y - e.h / 2 : e.y, y1 = y0 + e.h;
        if (Math.abs(f.x - e.x) > e.w / 2 + .38 || f.y > y1 || f.y + f.hurtH < y0) continue;
        if (e.onlyGround && !f.grounded) continue;
        if (e.pushOnly) { if (f.alive && f.state !== 'down') f.push = e.pushOnly; e.hitAt[f.idx] = e.t; this.ev({ t: 'pushed', f }); continue; }
        const src = e.kind === 'proj' ? e.x - Math.sign(e.vx) * 2 : e.owner ? e.owner.x : e.x;
        // Naluri Pemburu: jarak dihitung dari posisi pemanah saat panah mengenai lawan
        const far = !!e.far && !!e.owner && Math.abs(e.owner.x - f.x) >= FAR;
        const ok = this.applyHit(e.owner, f, far ? { ...e, dmg: e.dmg * 1.25 } : e, src);
        if (ok && far) this.ev({ t: 'farShot', f, x: f.x, y: f.y + 1.6 });
        e.hitAt[f.idx] = e.t;
        if (ok && ((e.kind === 'proj' && !e.pierce) || e.trap)) { e.dead = true; this.ev({ t: 'entEnd', e }); }
        if (this.phase !== 'fight') return;
      }
      if (e.pull && armed && e.owner) {
        const o = this.f[1 - e.owner.idx];
        if (Math.abs(o.x - e.x) < e.w / 2 + 1.5 && o.alive && !(o.state === 'down' && o.landed)) o.x += Math.max(-e.pull * dt, Math.min(e.pull * dt, e.x - o.x));
      }
      if (e.t >= e.delay + e.life && !e.dead) {
        e.dead = true;
        if (e.final && e.owner) { const o = this.f[1 - e.owner.idx]; if (Math.abs(o.x - e.x) < e.w / 2 + .4) this.applyHit(e.owner, o, e.final, e.owner.x); }
        this.ev({ t: 'entEnd', e });
        if (this.phase !== 'fight') return;
      }
    }
    for (const e of this.ents) if (e.dead && e.then && e.owner && this.phase === 'fight') { const t = e.then; e.then = undefined; this.spawnAt(t, e.owner, Math.max(-W + 1, Math.min(W - 1, e.x))); }
    this.ents = this.ents.filter(e => !e.dead);
  }
  /** Zona susulan di titik tertentu (mis. awan racun saat botol pecah). */
  private spawnAt(key: string, f: Fighter, x: number) {
    if (key === 'cloud') this.add({ kind: 'zone', vis: 'cloud', owner: f, elem: f.elem, dir: f.face, x, w: 2.6, h: 2.2, dmg: 0, soft: true, fx: { poison: 1 }, tick: 1, life: 2.5 });
  }

  private updateArena(dt: number) {
    if (this.windT > 0) { this.windT -= dt; if (this.windT <= 0) { this.wind = 0; this.ev({ t: 'wind', v: 0 }); } }
    this.hazT -= dt; if (this.hazT > 0) return;
    const pick = () => this.f[Math.random() < .5 ? 0 : 1].x;
    const cl = (x: number) => Math.max(-W + 1, Math.min(W - 1, x));
    switch (this.arena.id) {
      case 'kuil': {
        const d = this.hazDir = -this.hazDir; this.hazT = 9.5;
        this.ev({ t: 'warn', kind: 'wave', dir: d });
        this.sched.push({ t: 1.4, fn: () => this.add({ kind: 'proj', vis: 'wave', x: -d * (W + 2), y: .65, vx: d * 11, w: 1.6, h: 1.3, pushOnly: d * 13, pierce: true, life: 2.4, dir: d }) });
        break;
      }
      case 'magma':
        this.hazT = 8;
        for (const s of [-1, 1]) this.add({ kind: 'zone', vis: 'lava', x: s * 7.8, w: 2.4, h: 3, dmg: 40, kb: [7, 3], stun: .3, fx: { burn: 3 }, delay: 1.3, life: .3, elem: 'api' });
        break;
      case 'awan': {
        this.hazT = 7.5; this.wind = (Math.random() < .5 ? -1 : 1) * rnd(3, 5); this.windT = 4;
        this.ev({ t: 'wind', v: this.wind }); break;
      }
      case 'hutan':
        this.hazT = 6.5;
        this.add({ kind: 'zone', vis: 'aroots', x: cl(pick() + rnd(-1.5, 1.5)), w: 2.6, h: 1, dmg: 0, soft: true, fx: { slow: 2.5 }, delay: 1.1, life: .5, onlyGround: true, elem: 'tumbuhan' });
        break;
      case 'menara': {
        this.hazT = 5.2;
        const n = Math.random() < .45 ? 2 : 1;
        for (let i = 0; i < n; i++) this.add({ kind: 'zone', vis: 'strike', x: cl(i ? rnd(-7, 7) : pick() + rnd(-1.2, 1.2)), w: 1.5, h: 8, dmg: 60, kb: [2, 0], stun: .3, fx: { shock: .45 }, delay: 1.15, elem: 'petir' });
        break;
      }
      case 'kota': { // Motor Ngebut: klakson + lampu merah 1,5 dtk lebih dulu, lalu motor melintas rendah (lompati atau tangkis)
        const d = this.hazDir = -this.hazDir; this.hazT = 10;
        this.ev({ t: 'warn', kind: 'motor', dir: d }); this.motorAt = this.clock + 1.5;
        this.sched.push({ t: 1.5, fn: () => this.add({ kind: 'proj', vis: 'motor', x: -d * (W + 2), y: .4, vx: d * 13, w: 1.6, h: .8, dmg: 45, kb: [9, 6], launch: true, stun: .4, pierce: true, life: 2.6, dir: d }) });
        break;
      }
      default: this.hazT = 99;
    }
  }
}
