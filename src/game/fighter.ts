import { EMOTES, type CharDef, type Move, type Elem } from '../data';
import type { Match } from './match';
/** batas gerak di arena berdinding (sama dengan Match.bounds: W − 0,45) */
const W_LIM = 9 - .45;

export interface Input { mx: number; up: boolean; down: boolean; atk: boolean; hvy: boolean; s1: boolean; block: boolean; dash: boolean; ult: boolean; /** nomor emote yang dipilih (0 = tidak ada) */ emote: number; atkHold: boolean; hvyHold: boolean }
export const noInput = (): Input => ({ mx: 0, up: false, down: false, atk: false, hvy: false, s1: false, block: false, dash: false, ult: false, emote: 0, atkHold: false, hvyHold: false });
export type State = 'idle' | 'walk' | 'crouch' | 'jump' | 'attack' | 'block' | 'dash' | 'hit' | 'down' | 'getup' | 'ko' | 'win' | 'fall' | 'emote';

const G = 32;
export const MAX_STAM = 3;
/** pemulihan stamina per detik (penuh dalam ±5 dtk) dan biaya dash saat terhuyung (combo breaker) */
const STAM_REGEN = .6, BREAK_COST = 2;
/** damage racun per tick (0,5 dtk) per tingkat: tingkat 3 selama 4 dtk (7 tick) ≈ 65 */
export const POISON_TICK = 3.1;
/** Tangkis Lekat (Sifu Wing): jendela tepis dan jeda antartekanan (detik) */
export const PARRY_WIN = .2, PARRY_CD = .5;

export class Fighter {
  x = 0; y = 0; vx = 0; vy = 0; push = 0; face = 1;
  hp: number; energy = 0; stam = MAX_STAM; stamWait = 0;
  /** cheat: pamungkas selalu siap / dash tanpa memakai stamina / HP tidak pernah berkurang */
  freeUlt = false; freeDash = false; freeHp = false;
  /** dikunci pamungkas lawan (Kunci Maut): tidak bisa bergerak/bertindak selama sisa waktu ini */
  held = 0;
  /** baru dilempar suplex: berputar terus hingga terhempas punggung lebih dulu */
  thrown = false;
  state: State = 'idle'; st = 0;
  move: Move | null = null; mt = 0; su = 0; ac = 0; re = 0; hitDone = false; spawned = false; multiT = 0; seq = 0;
  cd1 = 0; cd2 = 0; burn = 0; burnTick = 0; slow = 0; root = 0; inv = 0; lock = 0; stunT = 0;
  /** Umbra: bleed = sisa berdarah, ambush = sisa waktu serangan berikut dihitung Tikam Belakang, cloak = tak terlihat (pamungkas) */
  bleed = 0; bleedTick = 0; ambush = 0; cloak = 0;
  /** Grikk: tingkat racun 0–3, sisa durasinya, penghitung tick; airBonus = sisa serangan udara tambahan dalam lompatan ini */
  poison = 0; poisonT = 0; poisonTick = 0; airBonus = 0;
  /** Raka: mark = sisa tanda pisau; jumps = sisa lompat ganda; upPrev = tombol atas frame sebelumnya (deteksi tekan) */
  mark = 0; jumps = 0; private upPrev = false;
  /** Sifu Wing (Tangkis Lekat): sisa jendela tepis sejak tombol tangkis ditekan, dan jeda sebelum bisa menepis lagi */
  parryT = 0; parryCd = 0;
  emo = 1; landed = false; airUsed = false; dashDir = 1; comboN = 0; hitSeq = 0; chargeT = 0;
  private blkPrev = false;
  elem: Elem;
  private buf = { atk: 0, hvy: 0, s1: 0, dash: 0, ult: 0, emote: 0 };

  constructor(public def: CharDef, public idx: number) { this.elem = def.elem; this.hp = def.hp; }

  reset(x: number, face: number) {
    this.x = x; this.y = 0; this.vx = this.vy = this.push = 0; this.face = face; this.hp = this.def.hp;
    this.stam = MAX_STAM; this.stamWait = 0; this.state = 'idle'; this.st = 0; this.move = null;
    this.cd1 = this.cd2 = this.burn = this.slow = this.root = this.inv = this.lock = this.held = 0; this.comboN = 0;
    this.bleed = this.ambush = this.cloak = 0; this.poison = this.poisonT = 0; this.mark = this.jumps = 0; this.parryT = this.parryCd = 0;
    this.buf = { atk: 0, hvy: 0, s1: 0, dash: 0, ult: 0, emote: 0 };
  }
  get grounded() { return this.y <= 0.001; }
  get actionable() { return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' || (this.state === 'block' && this.lock <= 0); }
  get alive() { return this.state !== 'ko' && this.state !== 'fall'; }
  /** 0 tidak menyerang, 1 startup, 2 aktif, 3 recovery */
  get phase() { return this.state !== 'attack' ? 0 : this.mt < this.su ? 1 : this.mt < this.su + this.ac ? 2 : 3; }
  /** tinggi area kena; karakter kecil (size < 1) ikut lebih pendek */
  get hurtH() { return (this.state === 'attack' && !!this.move?.slide && this.mt < this.su + this.ac + this.re * .5 ? .65 : this.state === 'crouch' ? 1.05 : this.state === 'down' || this.state === 'ko' ? .6 : 1.7) * (this.def.size ?? 1); }

  startMove(mv: Move, m: Match) {
    this.state = 'attack'; this.st = 0; this.move = mv; this.mt = 0; this.chargeT = 0; this.hitDone = false; this.spawned = false; this.multiT = 0; this.seq++;
    const t = this.def.tempo; this.su = mv.su * t; this.ac = mv.ac; this.re = mv.re * t;
    if (mv.inv) this.inv = Math.max(this.inv, this.su + this.ac);
    if (!mv.air) this.vx = 0;
    m.ev({ t: 'move', f: this, mv });
  }

  setHit(stun: number, kx: number, ky: number, launch: boolean) {
    this.move = null; this.lock = 0; this.st = 0; this.hitSeq++; this.chargeT = 0; this.thrown = false;
    if (launch || !this.grounded) {
      this.state = 'down'; this.landed = false; this.vx = kx; this.vy = ky < 0 ? ky : Math.max(ky, 5); // ky negatif = dibanting ke bawah this.y = Math.max(this.y, .02);
    } else { this.state = 'hit'; this.stunT = stun; this.vx = 0; this.push = kx; }
  }

  private tryActions(inp: Input, m: Match): boolean {
    const mv = this.def.moves, b = this.buf;
    if (b.ult > 0 && this.energy >= 100) { b.ult = 0; this.energy = 0; this.startMove(mv.ult, m); m.freeze = 1.0; m.ev({ t: 'ult', f: this }); return true; }
    // bawah + Spesial memakai spesial kedua bila karakter punya (saat ini hanya bos Omnis)
    if (b.s1 > 0 && inp.down && mv.s2) { if (this.cd2 <= 0) { b.s1 = 0; this.cd2 = mv.s2.cd!; this.startMove(mv.s2, m); return true; } }
    else if (b.s1 > 0 && this.cd1 <= 0) { b.s1 = 0; this.cd1 = mv.s1.cd!; this.startMove(mv.s1, m); return true; }
    if (b.hvy > 0) { b.hvy = 0; this.startMove(inp.down ? mv.hvLow : mv.hv, m); return true; }
    if (b.atk > 0) { b.atk = 0; this.startMove(inp.down ? mv.low : mv.a1, m); return true; }
    return this.tryDash(inp, m);
  }

  /** Dash + arah = melesat; dash tanpa arah = kebal di tempat (dashDir 0). Dari posisi terbaring/terlempar = lepas dari kombo.
   *  Saat terhuyung (state hit) juga bisa sebagai combo breaker, tapi memakan 2 stamina. */
  private tryDash(inp: Input, m: Match): boolean {
    const dir = Math.abs(inp.mx) > .2 ? Math.sign(inp.mx) : 0, wake = this.state === 'down' || this.state === 'hit';
    const cost = this.freeDash ? 0 : this.state === 'hit' ? BREAK_COST : 1;
    if (!(this.buf.dash > 0 && this.stam >= cost && (this.root <= 0 || !dir))) return false;
    this.buf.dash = 0; this.stam -= cost; this.stamWait = 1; this.state = 'dash'; this.st = 0; this.move = null;
    this.dashDir = dir; this.inv = Math.max(this.inv, wake ? (dir ? .3 : .5) : dir ? .16 : .3);
    if (wake) this.comboN = 0;
    if (dir && this.poison > 0) { this.poison--; if (!this.poison) this.poisonT = 0; m.ev({ t: 'cleanse', f: this }); } // penangkal racun: dash berarah
    m.ev({ t: 'dash', f: this }); return true;
  }

  /** Menyimpan tombol sekali-tekan ke buffer tanpa menjalankan simulasi (dipakai saat hitstop). */
  hold(inp: Input) { if (inp.emote) this.emo = inp.emote; for (const k of ['atk', 'hvy', 's1', 'dash', 'ult', 'emote'] as const) if (inp[k]) this.buf[k] = .16; }

  update(dt: number, inp: Input, opp: Fighter, m: Match) {
    if (this.freeUlt) this.energy = 100;
    const d = this.def, b = this.buf;
    this.cd1 = Math.max(0, this.cd1 - dt); this.cd2 = Math.max(0, this.cd2 - dt);
    this.slow = Math.max(0, this.slow - dt); this.root = Math.max(0, this.root - dt);
    this.inv = Math.max(0, this.inv - dt); this.lock = Math.max(0, this.lock - dt);
    if (this.burn > 0 && this.alive) {
      this.burn -= dt; this.burnTick -= dt;
      if (this.burnTick <= 0) { this.burnTick = .5; m.dot(this, 9); }
    }
    if (this.bleed > 0 && this.alive) {
      this.bleed -= dt; this.bleedTick -= dt;
      if (this.bleedTick <= 0) { this.bleedTick = .5; m.dot(this, 6, true); }
    }
    this.ambush = Math.max(0, this.ambush - dt); this.cloak = Math.max(0, this.cloak - dt); this.mark = Math.max(0, this.mark - dt);
    const upTap = inp.up && !this.upPrev; this.upPrev = inp.up;
    // racun bertingkat: damage tiap 0,5 dtk sebanding tingkat; habis waktunya = hilang semua
    if (this.poison > 0) {
      this.poisonT -= dt; this.poisonTick -= dt;
      if (this.poisonT <= 0) this.poison = 0;
      else if (this.poisonTick <= 0 && this.alive) { this.poisonTick = .5; m.dot(this, POISON_TICK * this.poison, true); }
    }
    if (d.regen && this.alive && this.hp > 0) this.hp = Math.min(d.hp, this.hp + d.hp * d.regen * dt);
    if (this.stamWait > 0) this.stamWait -= dt; else this.stam = Math.min(MAX_STAM, this.stam + dt * STAM_REGEN * (this.poison >= 3 ? .5 : 1)); // racun tingkat 3: pemulihan separuh
    if (inp.emote) this.emo = inp.emote;
    for (const k of ['atk', 'hvy', 's1', 'dash', 'ult', 'emote'] as const) b[k] = inp[k] ? .16 : b[k] - dt;
    const blkTap = inp.block && !this.blkPrev; this.blkPrev = inp.block;
    // Tangkis Lekat: tiap tekanan tangkis membuka jendela tepis 0,2 dtk, paling cepat sekali per 0,5 dtk
    this.parryT = Math.max(0, this.parryT - dt); this.parryCd = Math.max(0, this.parryCd - dt);
    if (d.parry && blkTap && this.parryCd <= 0 && this.actionable) { this.parryT = PARRY_WIN; this.parryCd = PARRY_CD; }
    if (!inp.block) this.parryT = 0;
    this.st += dt;
    const spd = d.spd * (this.slow > 0 ? .55 : 1);
    if (this.held > 0) { this.held -= dt; this.vx = this.vy = this.push = 0; if (this.state === 'down') this.st = 0; return; }

    switch (this.state) {
      // emote: diam menari sampai selesai; gerak/tombol apa pun langsung membatalkan (lanjut ke logika idle)
      case 'emote':
        if (this.st < (EMOTES[this.emo - 1]?.dur ?? 0) && Math.abs(inp.mx) <= .2 && !inp.up && !inp.down && !inp.block && Math.max(b.atk, b.hvy, b.s1, b.dash, b.ult) <= 0) { this.vx = 0; break; }
        this.state = 'idle'; this.st = 0;
      // falls through
      case 'idle': case 'walk': case 'crouch': case 'block': {
        this.face = opp.x >= this.x ? 1 : -1;
        if (this.lock > 0) { this.vx = 0; break; }
        if (this.tryActions(inp, m)) break;
        if (b.emote > 0 && this.grounded) { b.emote = 0; this.state = 'emote'; this.st = 0; this.vx = 0; m.ev({ t: 'emote', f: this }); break; }
        if (inp.block) { this.state = 'block'; this.vx = 0; }
        else if (inp.up && this.root <= 0) {
          this.state = 'jump'; this.st = 0; this.vy = d.jump; this.y = .01; this.vx = inp.mx * spd * .95; this.airUsed = false; this.airBonus = (d.airAtk ?? 1) - 1; this.jumps = d.airJump ? 1 : 0;
          m.ev({ t: 'jump', f: this });
        }
        else if (inp.down) { this.state = 'crouch'; this.vx = 0; }
        else if (Math.abs(inp.mx) > .2 && this.root <= 0) {
          this.state = 'walk'; this.vx = inp.mx * spd * (Math.sign(inp.mx) === this.face ? 1 : .82);
        } else { this.state = 'idle'; this.vx = 0; }
        break;
      }
      case 'jump':
        // kendali di udara: arah kiri/kanan mengarahkan lompatan secara bertahap (tidak bisa berbalik seketika)
        if (Math.abs(inp.mx) > .2 && this.root <= 0) this.vx += (inp.mx * spd * .95 - this.vx) * Math.min(1, dt * 7);
        // Parkour (Raka): menyentuh dinding + tekan lompat = memantul & jatah lompat ganda terisi; di udara = lompat ganda
        if (d.airJump && upTap && this.st > .08) {
          const lim = W_LIM, wall = !m.ringOut && Math.abs(this.x) >= lim - .12;
          if (wall) { this.vx = -Math.sign(this.x) * 7.5; this.vy = d.jump * .95; this.face = -Math.sign(this.x); this.jumps = 1; this.airUsed = false; this.st = 0; m.ev({ t: 'wallJump', f: this }); }
          else if (this.jumps > 0) { this.jumps--; this.vy = d.airJump; this.vx = Math.abs(inp.mx) > .2 ? inp.mx * spd : this.vx; this.airUsed = false; this.airBonus = (d.airAtk ?? 1) - 1; this.st = 0; m.ev({ t: 'airJump', f: this }); }
        }
        if (b.s1 > 0 && d.moves.s1.air && this.cd1 <= 0) { b.s1 = 0; this.cd1 = d.moves.s1.cd!; this.face = opp.x >= this.x ? 1 : -1; this.startMove(d.moves.s1, m); break; } // pisau lempar di udara
        if ((b.atk > 0 || b.hvy > 0) && (!this.airUsed || this.airBonus > 0)) {
          if (this.airUsed) this.airBonus--;
          const k = b.hvy > 0 ? 'hvAir' : 'air'; b.atk = b.hvy = 0; this.airUsed = true; this.face = opp.x >= this.x ? 1 : -1; this.startMove(d.moves[k], m);
        }
        break;
      case 'attack': {
        const mv = this.move!; this.mt += dt;
        // hold penutup: tombolnya masih ditahan di ujung ancang-ancang → pose ditahan sambil mengumpulkan tenaga,
        // dilepas setelah cukup lama (atau mencapai batas) → berubah ke versi hold
        // !spawned: hanya di ujung ancang-ancang; tanpa ini spam tombol saat aktif/recovery memundurkan mt → hit ke-3 berulang terus
        if (mv.hold && !this.spawned && this.mt >= this.su * .9) {
          const hvy = mv.hold[1] === 'hvy', held = hvy ? inp.hvyHold : inp.atkHold, min = hvy ? .4 : .3;
          if (held && this.chargeT < .8) {
            if (this.chargeT < min && this.chargeT + dt >= min) m.ev({ t: 'charged', f: this });
            this.chargeT += dt; this.mt = this.su * .9; this.vx = 0; break;
          }
          if (this.chargeT >= min) {
            const v = d.moves[mv.hold[0]], t = d.tempo;
            this.move = v; this.su = v.su * t; this.ac = v.ac; this.re = v.re * t; this.mt = this.su * .9; this.chargeT = 0;
            m.ev({ t: 'move', f: this, mv: v }); break;
          }
          this.chargeT = 0;
        }
        const total = this.su + this.ac + this.re;
        if (mv.lunge && this.mt >= this.su * .5 && this.mt < this.su + this.ac && !((mv.pin || mv.flurry) && this.hitDone)) this.vx = this.face * mv.lunge * (this.root > 0 ? 0 : 1);
        else if (this.grounded) this.vx = 0;
        // lompatan mundur (Lompat Mundur Tembak) tidak boleh membawa keluar platform Puncak Awan
        if (mv.lunge && mv.lunge < 0 && m.ringOut && Math.sign(this.vx) === Math.sign(this.x) && Math.abs(this.x) > m.edge - 1.3) this.vx = 0;
        if (!this.spawned && this.mt >= this.su) {
          this.spawned = true; if (mv.spawn) m.spawn(mv.spawn, this, opp);
          if (mv.hop) { this.vy = mv.hop; this.y = Math.max(this.y, .01); this.airUsed = false; this.airBonus = (d.airAtk ?? 1) - 1; if (d.airJump) this.jumps = 1; } // boleh menyerang lagi di udara
        }
        // kombo: tombol yang ditekan memilih cabang berikutnya (lihat daftar kombo di data.ts).
        // Gerakan Heavy menunggu 30% recovery bila kena (50% bila meleset) agar ritmenya terasa lebih berat dari Light.
        const br = mv.branch, nx = br && (b.hvy > 0 && br.hvy ? br.hvy : b.atk > 0 && br.atk ? br.atk : null);
        if (nx && this.mt >= this.su + this.ac + (!mv.heavy ? (this.hitDone ? 0 : this.re * .5) : this.re * (this.hitDone ? .3 : .5))) {
          b.atk = b.hvy = 0; this.face = opp.x >= this.x ? 1 : -1; this.startMove(d.moves[nx], m); break;
        }
        // knockup (otg) yang kena boleh langsung dibatalkan ke serangan apa pun agar lawan yang terangkat bisa dikejar
        if (mv.otg && this.hitDone && this.grounded && this.mt >= this.su + this.ac) { this.face = opp.x >= this.x ? 1 : -1; if (this.tryActions(inp, m)) break; }
        // dash-cancel: begitu pukulan darat kena, dash langsung keluar tanpa menunggu recovery agar bisa lanjut kombo
        if (this.hitDone && this.grounded && !mv.air && this.tryDash(inp, m)) break;
        if (this.mt >= total) { this.move = null; this.state = this.grounded ? 'idle' : 'jump'; this.st = 0; }
        break;
      }
      case 'dash':
        this.vx = this.dashDir * 14;
        if (this.st >= (this.dashDir ? .2 : .3)) { this.state = this.grounded ? 'idle' : 'jump'; this.st = 0; this.vx = 0; this.airUsed = true; }
        break;
      case 'hit':
        if (this.tryDash(inp, m)) break; // combo breaker
        if (this.st >= this.stunT) { this.state = 'idle'; this.st = 0; }
        break;
      case 'down':
        if (this.tryDash(inp, m)) break; // terbaring maupun masih terlempar di udara
        // tekan tangkis saat jatuh = bangun kebal di tempat, sama seperti dash tanpa arah (1 stamina)
        if (blkTap) { this.buf.dash = .16; if (this.tryDash({ ...inp, mx: 0 }, m)) break; this.buf.dash = 0; }
        if (this.landed && this.st >= (d.tough ? .5 : .8)) { this.state = 'getup'; this.st = 0; this.inv = .5; }
        break;
      case 'getup':
        if (this.st >= .28) { this.state = 'idle'; this.st = 0; this.comboN = 0; }
        break;
      case 'ko': case 'win': if (this.grounded) this.vx = 0; break;
      case 'fall': break;
    }

    // fisika
    // vy !== 0: petarung yang dibanting (vy < 0) di y = 0 tetap harus diproses agar tercatat mendarat.
    // pakai y > 0 (bukan !grounded): ambang grounded 0,001 dulu membuat petarung yang jatuh
    // berhenti tepat di atas lantai tanpa pernah tercatat mendarat, sehingga tidak bisa bangun.
    if (this.y > 0 || this.vy !== 0 || this.state === 'fall') {
      this.vy -= G * dt; this.y += this.vy * dt;
      if (m.wind && this.state !== 'fall') this.x += m.wind * dt * .9;
      if (this.y <= .001 && this.state !== 'fall') {
        const vy0 = this.vy; this.y = 0; this.vy = 0;
        if (this.state === 'jump') { this.state = 'idle'; this.st = 0; m.ev({ t: 'land', f: this }); }
        else if (this.state === 'attack' && this.move?.air) { this.move = null; this.state = 'idle'; this.st = 0; m.ev({ t: 'land', f: this }); }
        else if (this.state === 'down' || this.state === 'ko') { this.landed = true; this.st = 0; this.vx = 0; this.push = 0; m.ev({ t: 'land', f: this, heavy: true, slam: vy0 < -15.5 || this.thrown }); this.thrown = false; }
      }
    }
    this.x += (this.vx + this.push) * dt;
    this.push *= Math.exp(-9 * dt);
    if (Math.abs(this.push) < .05) this.push = 0;
  }
}
