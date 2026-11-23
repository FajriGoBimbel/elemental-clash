// Tampilan pertarungan: model petarung, efek jurus, bahaya arena, dan kamera.
import * as THREE from 'three';
import { ELEMS, Elem } from '../data';
import { Fighter } from '../game/fighter';
import { Match, Ent, Ev, W } from '../game/match';
import { CharModel, P, poseFor, AnimCtx, gradient } from './character';
import { makeMinion } from './glbrig';
import { ArenaView, buildArena } from './arenas';
import type { Stage } from './stage';
import type { FX } from './fx';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Anak panah Ulrak (proyektil & Hujan Panah): batang kayu, mata baja, bulu mint; menunjuk ke +X lokal. */
function arrowMesh(k = 1) {
  const A = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .8, 5), new THREE.MeshBasicMaterial({ color: 0x8a5a2b })); shaft.rotation.z = Math.PI / 2; A.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.05, .16, 4), new THREE.MeshBasicMaterial({ color: 0xe8ecf4 })); tip.rotation.z = -Math.PI / 2; tip.position.x = .46; A.add(tip);
  for (const s of [-1, 1]) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(.18, .07), new THREE.MeshBasicMaterial({ color: ELEMS.angin.col, side: THREE.DoubleSide })); fl.position.set(-.34, s * .035, 0); A.add(fl); }
  A.scale.setScalar(k); return A;
}
const V = new THREE.Vector3();
const LASH_N = 26, LASH_GEO = new THREE.SphereGeometry(1, 10, 8);
/** Model golem hutan menghadap +z (seperti model petarung, diputar 3/4 ke arah lawan): badan batu berlumut, mata bercahaya; lengan berporos di bahu (diayun saat menghantam). */
function buildGolem() {
  const g = new THREE.Group(), stone = new THREE.MeshLambertMaterial({ color: 0x6b5a48, flatShading: true }), moss = new THREE.MeshLambertMaterial({ color: 0x2fa45c, flatShading: true });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, par: THREE.Object3D = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; par.add(m); return m; };
  add(new THREE.DodecahedronGeometry(.62, 0), stone, 0, 1.45, 0).scale.set(1.1, 1.15, .85);
  add(new THREE.DodecahedronGeometry(.32, 0), stone, 0, 2.25, .12);
  add(new THREE.DodecahedronGeometry(.45, 0), moss, 0, 1.95, -.05).scale.set(1.3, .45, 1.1);
  for (const x of [-.12, .12]) add(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9dffb0 }), x, 2.3, .4);
  // kaki berporos di pinggul agar bisa melangkah bergantian
  const legs: THREE.Group[] = [];
  for (const x of [-.3, .3]) {
    const hip = new THREE.Group(); hip.position.set(x, .88, 0); g.add(hip); legs.push(hip);
    add(new THREE.CylinderGeometry(.18, .24, .85, 6), stone, 0, -.44, 0, hip);
    add(new THREE.BoxGeometry(.36, .14, .5), stone, 0, -.83, .08, hip);
  }
  const arms: THREE.Group[] = [];
  for (const x of [-.78, .78]) {
    const sh = new THREE.Group(); sh.position.set(x, 1.85, 0); g.add(sh); arms.push(sh);
    add(new THREE.CylinderGeometry(.16, .2, .9, 6), stone, 0, -.45, 0, sh);
    add(new THREE.DodecahedronGeometry(.28, 0), stone, 0, -1, 0, sh);
    add(new THREE.ConeGeometry(.12, .3, 5), moss, 0, -.05, 0, sh);
  }
  return { g, arms, legs, stone };
}
// dipakai bersama semua duri batu (FX hanya membuang geometri, bukan material)
const ROCK_MATS = [0x6b5440, 0x8a6a4a].map(color => new THREE.MeshLambertMaterial({ color, flatShading: true }));

class FighterView {
  model: CharModel; shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>; target = P(); yaw: number; flashT = 0; walkPh = 0; lastX: number; lastHit = 0; alt = false;
  aura: THREE.Mesh; auraOn = false; hitJ = 0; hitK = 0; lash = new THREE.Group(); reveal = 0; tinted = false;
  private ctx: AnimCtx = { state: 'idle', u: 0, st: 0, t: 0, vy: 0, walkPh: 0, back: false, landed: false, alt: false };
  constructor(public f: Fighter, par: THREE.Group, alt = false) {
    this.model = new CharModel(f.def, f.elem, alt);
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(.55, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2;
    // aura bundar penanda kebal (dash tanpa arah)
    this.aura = new THREE.Mesh(new THREE.SphereGeometry(1.15, 28, 18), new THREE.MeshBasicMaterial({ color: ELEMS[f.elem].col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.aura.scale.set(1, 1.05, .8); this.aura.visible = false;
    // tali elemen untuk gerakan cambuk (anim 'whip'): rantai bola yang menjulur dari tangan ke ujung jangkauan
    const lm = new THREE.MeshBasicMaterial({ color: ELEMS[f.elem].col, transparent: true, opacity: .85, depthWrite: false });
    for (let i = 0; i < LASH_N; i++) this.lash.add(new THREE.Mesh(LASH_GEO, lm));
    this.lash.visible = false;
    par.add(this.model.group, this.shadow, this.aura, this.lash);
    this.yaw = f.face * (Math.PI / 2 - .42); this.lastX = f.x;
  }
  update(m: Match, rdt: number, t: number, fx: FX) {
    const f = this.f, c = this.ctx, md = this.model;
    this.walkPh += Math.abs(f.x - this.lastX) * 2.7; this.lastX = f.x;
    if (f.hitSeq !== this.lastHit) { this.lastHit = f.hitSeq; this.alt = !this.alt; }
    c.state = f.state; c.st = f.st; c.t = t + f.idx * 1.7; c.vy = f.vy; c.walkPh = this.walkPh; c.back = Math.sign(f.vx) !== f.face; c.landed = f.landed; c.alt = this.alt; c.emo = f.emo; c.held = f.held > 0 ? f.y : undefined; c.thrown = f.thrown;
    if (f.state === 'attack' && f.move) {
      c.anim = f.move.anim;
      c.u = f.mt < f.su ? f.mt / f.su : f.mt < f.su + f.ac ? 1 + (f.mt - f.su) / f.ac : 2 + Math.min(1, (f.mt - f.su - f.ac) / f.re);
    } else if (f.state === 'dash' && !f.dashDir) c.state = 'immune';
    else if (m.phase === 'ko' && m.winner >= 0 && m.winner !== f.idx && f.actionable && m.pt > .6) c.state = 'lose';
    poseFor(c, this.target);
    if (f.state === 'dash' && !f.dashDir) this.auraOn = true; else if (f.inv <= 0 || f.state === 'hit' || f.state === 'down') this.auraOn = false;
    const am = this.aura.material as THREE.MeshBasicMaterial;
    am.opacity += ((this.auraOn ? .28 : 0) - am.opacity) * Math.min(1, rdt * 18);
    this.aura.visible = am.opacity > .01;
    if (this.aura.visible) {
      this.aura.position.set(f.x, f.y + .95, 0); this.aura.scale.setScalar(1 + Math.sin(t * 14) * .04); this.aura.scale.z *= .8;
      if (this.auraOn && Math.random() < .8) { const a = rnd(0, Math.PI * 2); fx.one(f.x + Math.cos(a) * 1.1, f.y + .95 + Math.sin(a) * 1.1, .3, -Math.cos(a) * .6, -Math.sin(a) * .6, 0, .3, .1, ELEMS[f.elem].acc); }
    }
    const fast = f.state === 'attack' || f.state === 'hit' || f.state === 'block' || f.state === 'dash';
    md.apply(this.target, rdt, fast ? 26 : 14, t);
    // dibanting terbalik: angkat badan secukupnya agar kepala menyentuh lantai, bukan tenggelam (badan menekuk di pose)
    const flip = f.thrown ? Math.max(0, -Math.cos(md.pose[4] * Math.PI / 180) * 1.55 * md.scale - f.y) : 0;
    md.group.position.set(f.x, f.y + flip, 0);
    // Seribu Bayangan: Umbra tak terlihat, hanya muncul sekilas tiap tebasan
    this.reveal = Math.max(0, this.reveal - rdt);
    const hidden = f.cloak > 0 && this.reveal <= 0; md.group.visible = !hidden; this.shadow.material.opacity = hidden ? 0 : .35;
    if (f.cloak > 0 && Math.random() < .6) fx.one(f.x + rnd(-.4, .4), f.y + rnd(.2, 1.8), .2, rnd(-.4, .4), rnd(.3, 1), 0, .5, .2, Math.random() < .3 ? ELEMS.bayangan.acc : 0x1d1530, -.3, true);
    // kena pukul: badan bergetar selama hitstop lalu gepeng sesaat dan memantul kembali
    if (this.hitJ > 0) {
      this.hitJ = Math.max(0, this.hitJ - rdt); const p = this.hitJ / this.hitK;
      md.group.position.x += rnd(-1, 1) * .07 * p; md.group.position.y += rnd(0, 1) * .03 * p;
      const sq = Math.sin(p * Math.PI) * .09 * Math.min(1.6, this.hitK / .12); md.group.scale.set(1 + sq, 1 - sq, 1 + sq);
    } else md.group.scale.set(1, 1, 1);
    const ty = f.state === 'win' || f.state === 'emote' ? f.face * .3 : f.face * (Math.PI / 2 - .42);
    this.yaw += (ty - this.yaw) * Math.min(1, rdt * 14); md.group.rotation.y = this.yaw;
    this.shadow.position.set(f.x, .02, 0); const s = Math.max(.35, 1 - Math.max(0, f.y) * .22) * f.def.look.bulk; this.shadow.scale.setScalar(s);
    this.shadow.visible = f.y > -.5;
    if (this.flashT > 0) { this.flashT -= rdt; md.flash(this.flashT > 0 ? .9 : 0); }
    // efek elemen di tangan + status
    const act = f.state === 'attack' ? 1 : .25;
    for (const h of [md.handL, md.handR]) if (Math.random() < act) { h.getWorldPosition(V); fx.elemPuff(f.elem, V.x, V.y, V.z + .05, f.state === 'attack' ? 1.3 : .8); }
    const cy = f.y + 1.1;
    const lmv = f.state === 'attack' ? f.move : null;
    // langkah topan: garis-garis angin memanjang di belakang selama menerjang
    if (lmv?.vis === 'galeStep' && f.mt >= f.su * .5 && f.mt < f.su + f.ac + f.re * .3) {
      for (let i = 0; i < 6; i++) fx.one(f.x - f.face * rnd(0, .6), f.y + rnd(.2, 1.8), rnd(-.4, .4), -f.face * rnd(4, 9), 0, 0, rnd(.15, .3), rnd(.06, .1), i % 2 ? 0xffffff : ELEMS.angin.acc, 0, false, 5);
    }
    // tendangan badai: pusaran angin melingkari Zephyr saat melompat berputar
    if (lmv?.vis === 'storm' && f.mt >= f.su && f.mt < f.su + f.ac + f.re * .6) {
      for (let i = 0; i < 4; i++) { const a = t * 18 + i * 1.57, r = rnd(.7, 1.1); fx.one(f.x + Math.cos(a) * r, f.y + rnd(.2, 1.8), Math.sin(a) * r * .6, -Math.sin(a) * 5, rnd(1, 3), Math.cos(a) * 3, .3, .1, i % 2 ? 0xffffff : ELEMS.angin.acc, 0, false, 3); }
    }
    // tinju berapi: kepalan diselimuti api sejak ancang-ancang sampai pukulan selesai, meninggalkan jejak bara
    if (lmv?.vis === 'fireFist' && f.mt < f.su + f.ac) {
      md.handR.getWorldPosition(V); const k = f.mt < f.su ? .5 + f.mt / f.su * .5 : 1.3;
      for (let i = 0; i < 5; i++) fx.one(V.x + rnd(-.1, .1), V.y + rnd(-.1, .1), V.z + rnd(-.1, .1), rnd(-.6, .6) - f.face * rnd(0, 2) * k, rnd(.5, 2.4), 0, rnd(.2, .4), rnd(.14, .24) * k, Math.random() < .4 ? 0xffd23a : 0xff5a1f, -2);
      if (Math.random() < .5) fx.one(V.x, V.y, V.z, -f.face * rnd(.5, 1.5), rnd(.3, 1), 0, .6, .07, 0xfff1b0, 2);
    }
    // menjulur saat aktif, ditarik kembali di paruh awal recovery
    const ext = !lmv || lmv.anim !== 'whip' || !lmv.box ? 0 : f.mt < f.su ? 0 : f.mt < f.su + f.ac ? Math.min(1, (f.mt - f.su) / (f.ac * .6)) : Math.max(0, 1 - (f.mt - f.su - f.ac) / (f.re * .5));
    this.lash.visible = ext > .02;
    if (this.lash.visible) {
      md.handR.getWorldPosition(V); const hx = V.x, hy = V.y, hz = V.z, box = lmv!.box!;
      const tx = f.x + f.face * box[1] * ext, ty = f.y + (box[2] + box[3]) / 2, mx = (hx + tx) / 2, my = Math.max(hy, ty) + .45 * ext;
      this.lash.children.forEach((o, i) => {
        const u = (i + 1) / LASH_N, iu = 1 - u; // kurva bezier kuadrat tangan → ujung, ujungnya bergelombang
        o.position.set(iu * iu * hx + 2 * iu * u * mx + u * u * tx, iu * iu * hy + 2 * iu * u * my + u * u * ty + Math.sin(t * 30 - u * 9) * .06 * u, hz * iu);
        o.scale.setScalar(.1 * (1 - u * .4) * (.9 + Math.sin(t * 40 + i) * .1));
      });
      if (Math.random() < .7) fx.one(tx, ty, 0, f.face * rnd(.5, 2), rnd(0, 2), rnd(-.5, .5), .35, .1, ELEMS[f.elem].acc, 6);
    }
    if (f.burn > 0 && Math.random() < .7) fx.one(f.x + rnd(-.3, .3), cy + rnd(-.6, .5), .2, rnd(-.3, .3), rnd(1, 2.2), 0, .4, .2, Math.random() < .5 ? 0xff5a1f : 0xffd23a, -1);
    // racun: gelembung hijau naik (makin banyak makin tinggi tingkatnya) dan kulit kehijauan
    if (f.poison > 0) { if (Math.random() < .25 * f.poison) fx.one(f.x + rnd(-.3, .3), f.y + rnd(.2, f.hurtH), .25, rnd(-.2, .2), rnd(.4, 1.1), 0, .7, rnd(.05, .1), Math.random() < .3 ? ELEMS.racun.acc : ELEMS.racun.col, -.4, true); if (this.flashT <= 0) md.tint(f.poison / 3); this.tinted = true; }
    else if (this.tinted) { this.tinted = false; md.flash(0); }
    // klip bawaan GLB (Grikk: Ngemil) untuk pose menang & emote
    if (f.def.airJump) md.hoodDown(f.state === 'emote' && f.st > .35 && f.st < 1.9); // Raka: emote Tudung
    // tanda pisau: bidikan merah berputar di atas kepala
    if (f.mark > 0 && Math.random() < .6) { const a = t * 6 + rnd(0, .3); fx.one(f.x + Math.cos(a) * .35, f.y + f.hurtH + .35 + Math.sin(a) * .12, .3, 0, 0, 0, .25, .07, 0xff3b4e, 0, false, 0); }
    if (f.def.winClip) md.clip(f.state === 'win' || f.state === 'emote' ? f.def.winClip : null);
    if (f.bleed > 0 && Math.random() < .5) fx.one(f.x + rnd(-.25, .25), cy + rnd(-.3, .4), .25, rnd(-.6, .6), rnd(0, 1.2), 0, .5, .07, Math.random() < .7 ? 0xc0102c : 0x6a0a1e, 9, true); // berdarah: tetesan jatuh
    // tusukan kilat: bayangan sisa (afterimage) memanjang di belakang selama menerjang
    if (lmv?.vis === 'flashThrust' && f.mt >= f.su * .5 && f.mt < f.su + f.ac) for (let i = 0; i < 4; i++) fx.one(f.x - f.face * rnd(0, 1.2), f.y + rnd(.3, 1.7), rnd(-.2, .2), -f.face * rnd(1, 3), 0, 0, .3, rnd(.12, .2), i % 2 ? ELEMS.bayangan.acc : 0x2a1f44, 0, true);
    if (f.slow > 0 && Math.random() < .4) fx.one(f.x + rnd(-.4, .4), f.y + rnd(.1, .7), .2, 0, rnd(-.4, -.1), 0, .6, .12, 0x58d68a, 0, true);
    if (f.root > 0 && Math.random() < .6) fx.one(f.x + rnd(-.45, .45), f.y + rnd(0, .9), .25, 0, rnd(.2, .8), 0, .5, .13, Math.random() < .5 ? 0x7b4f2c : 0x2fc46c, 0, true);
    if (f.energy >= 100 && Math.random() < .5) fx.one(f.x + rnd(-.4, .4), f.y + rnd(0, .4), rnd(-.3, .3), 0, rnd(1.5, 3), 0, .5, .1, ELEMS[f.elem].acc);
    // hold penutup: partikel elemen tertarik ke tubuh selama mengumpulkan tenaga
    if (f.chargeT > 0) for (let k = 0; k < 2; k++) { const a = rnd(0, Math.PI * 2), r = rnd(.8, 1.3); fx.one(f.x + Math.cos(a) * r, cy + Math.sin(a) * r, .3, -Math.cos(a) * r * 3, -Math.sin(a) * r * 3, 0, .3, .1, ELEMS[f.elem].acc); }
    if (f.state === 'dash' && f.dashDir && Math.random() < .9) fx.one(f.x, cy + rnd(-.7, .5), 0, -f.dashDir * rnd(2, 5), 0, 0, .25, .14, ELEMS[f.elem].acc, 0, false, 2);
  }
}

interface EntView { o?: THREE.Object3D; mark?: THREE.Mesh; upd?(e: Ent, dt: number, t: number): void; fire?(e: Ent): void; end?(e: Ent): void }

export class FightView {
  views: FighterView[]; av: ArenaView; group = new THREE.Group(); time = 0; shake = 0; vsT = 0;
  private ents = new Map<number, EntView>(); private cine: { f: Fighter; t: number } | null = null;
  private punch = { x: 0, y: 0, t: 0 }; private cracks: { o: THREE.Group; t: number }[] = [];
  private camPos = new THREE.Vector3(0, 2.2, 13); private camLook = new THREE.Vector3(0, 1.35, 0);
  private base = { hemi: 1, sun: 1 }; private pillarOn: boolean[] = [];
  onEvent: (e: Ev) => void = () => { };

  constructor(public stage: Stage, public m: Match) {
    stage.clear();
    this.av = buildArena(m.arena.id); stage.setEnv(this.av); this.base = { hemi: this.av.hemi[2], sun: this.av.sun[1] };
    this.group.add(this.av.group); stage.content.add(this.group);
    this.views = m.f.map(f => new FighterView(f, this.group, f.idx === 1 && m.f[0].def === f.def));
    this.views.forEach(v => v.model.setOutline(stage.quality > 0));
    if (m.pure && this.av.pillars) this.av.pillars.forEach(p => p.visible = false);
    this.pillarOn = (this.av.pillars || []).map(() => true);
    this.updateCamera(1, true);
  }
  private get fx() { return this.stage.fx; }
  private basic(c: number, op = 1) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); }
  private marker(e: Ent, color: number) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(e.w, 18), 2.4), this.basic(color, .3)); m.rotation.x = -Math.PI / 2; m.position.set(e.x, .03, -.2);
    this.group.add(m); return m;
  }
  /** duri batu yang mencuat beruntun dari tanah sepanjang w, lalu tenggelam */
  private spikes(x: number, w: number, dir: number, n: number, h: number, life: number) {
    for (let i = 0; i < n; i++) setTimeout(() => {
      if (!this.alive) return;
      const px = x + dir * ((i / (n - 1) - .5) * w), sh = h * rnd(.6, 1.1) * (.7 + .3 * Math.sin(i / (n - 1) * Math.PI));
      const c = new THREE.Mesh(new THREE.ConeGeometry(rnd(.18, .3), sh, 5), ROCK_MATS[i % 3 ? 1 : 0]);
      c.position.set(px, sh * .4, rnd(-.6, .6)); c.rotation.set(rnd(-.25, .25), rnd(0, 3), rnd(-.3, .3)); c.castShadow = true;
      this.fx.rise(c, sh, life * rnd(.85, 1));
      this.fx.burst(px, .15, .2, 6, 0x8a6a4a, 4, .6, .12, { g: 16, solid: true, up: 3 });
    }, i * 22);
    this.shake = Math.max(this.shake, .45);
  }
  private roots(x: number, w: number, n: number, h: number, life: number) {
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(rnd(.1, .2), h * rnd(.6, 1.1), 6), new THREE.MeshLambertMaterial({ color: i % 3 ? 0x6b4a2c : 0x2fa45c }));
      c.position.set(x + (i / (n - 1) - .5) * w + rnd(-.1, .1), h * .4, rnd(-.5, .5)); c.rotation.set(rnd(-.3, .3), 0, rnd(-.35, .35));
      this.fx.rise(c, h * 1.2, life * rnd(.85, 1));
    }
    this.fx.burst(x, .4, .2, 22, 0x58d68a, 5, .8, .13, { g: 6, solid: true, spread: w / 3 });
  }

  /** Retakan lantai sesaat: garis-garis gelap memancar dari titik hantaman, memudar dalam ±0,8 dtk. */
  private crack(x: number) {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x1a1410, transparent: true, opacity: .7, depthWrite: false });
    for (let i = 0; i < 7; i++) {
      const len = rnd(.6, 1.5), m = new THREE.Mesh(new THREE.PlaneGeometry(len, rnd(.04, .08)), mat.clone()), a = (i / 7) * Math.PI * 2 + rnd(-.3, .3);
      m.rotation.x = -Math.PI / 2; m.rotation.z = a; m.position.set(Math.cos(a) * len / 2, .025, -Math.sin(a) * len / 2); g.add(m);
    }
    g.position.x = x; this.group.add(g); this.cracks.push({ o: g, t: .8 });
  }

  private makeEnt(e: Ent): EntView {
    const fx = this.fx, E = e.elem ? ELEMS[e.elem] : { col: 0xffffff, acc: 0xffffff }, g = new THREE.Group(); g.position.set(e.x, e.y, 0);
    const sphere = (r: number, c: number, op: number, par: THREE.Object3D = g) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), op >= 1 ? new THREE.MeshBasicMaterial({ color: c }) : this.basic(c, op)); par.add(s); return s; };
    switch (e.vis) {
      case 'bolt': case 'orb': {
        const r = e.vis === 'orb' ? .3 : .22; sphere(r, E.acc, 1); sphere(r * 2, E.col, .45); this.group.add(g);
        return { o: g, upd: () => { g.position.set(e.x, e.y, 0); g.scale.setScalar(1 + Math.sin(this.time * 30) * .1); for (let i = 0; i < 2; i++) fx.elemPuff(e.elem, e.x - e.dir * .2, e.y + rnd(-.15, .15), 0, 1.2); }, end: () => { fx.burst(e.x, e.y, .2, 16, E.col, 5, .4, .15, { g: 6 }); fx.ring(e.x, e.y, .2, E.acc, .2, 1, .2, false); } };
      }
      case 'boulder': {
        const b = new THREE.Mesh(new THREE.DodecahedronGeometry(.45, 0), new THREE.MeshLambertMaterial({ color: 0x8a6a4a, flatShading: true })); b.castShadow = true; g.add(b); this.group.add(g);
        return { o: g, upd: (_, dt) => { g.position.set(e.x, e.y, 0); b.rotation.z -= e.dir * dt * 9; b.rotation.x += dt * 3; if (Math.random() < .6) fx.one(e.x, e.y, 0, rnd(-.5, .5), rnd(0, 1), 0, .5, .12, 0xbfa680, 3, true); }, end: () => { fx.burst(e.x, Math.max(.3, e.y), .2, 20, 0x8a6a4a, 6, .7, .15, { g: 18, solid: true }); fx.burst(e.x, .3, .2, 10, 0xd9c39c, 2.5, .6, .3, { solid: true }); this.shake = Math.max(this.shake, .25); } };
      }
      case 'gust': {
        for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.35 + i * .2, .035, 6, 18, Math.PI * 1.3), this.basic(i % 2 ? E.col : E.acc, .7)); t.rotation.y = Math.PI / 2; t.position.x = -e.dir * i * .3; g.add(t); }
        this.group.add(g);
        return { o: g, upd: (_, dt) => { g.position.set(e.x, e.y, 0); g.children.forEach((c, i) => c.rotation.x += dt * (14 + i * 5)); for (let i = 0; i < 2; i++) fx.one(e.x, e.y + rnd(-.6, .6), rnd(-.3, .3), -e.dir * rnd(2, 6), 0, 0, .25, .1, E.acc, 0, false, 2); }, end: () => fx.burst(e.x, e.y, .2, 12, E.acc, 7, .25, .1, { flat: true }) };
      }
      case 'tsunami': case 'wave': {
        const big = e.vis === 'tsunami', hh = big ? 2.3 : 1.0, col = big ? E.col : 0x1fc7c1;
        const a = sphere(1, col, .55); a.scale.set(big ? 1.4 : 1, hh, 3.6); const b = sphere(1, 0xeaffff, .3); b.scale.set(big ? .9 : .6, hh * .85, 3.2); b.position.x = e.dir * .5;
        g.position.y = hh * .35; this.group.add(g);
        return { o: g, upd: () => { g.position.x = e.x; g.scale.y = 1 + Math.sin(this.time * 14) * .06; for (let i = 0; i < (big ? 5 : 2); i++) fx.one(e.x + e.dir * rnd(0, 1.2), rnd(.2, hh * 1.5), rnd(-2.5, 2.5), e.dir * rnd(1, 5), rnd(1, 4), 0, .55, .17, Math.random() < .5 ? 0xeaffff : col, 9); if (big) this.shake = Math.max(this.shake, .08); } };
      }
      case 'cyclone': {
        for (let i = 0; i < 8; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.45 + i * .17, .05, 6, 20, Math.PI * 1.5), this.basic(i % 2 ? E.col : E.acc, .6)); t.rotation.x = Math.PI / 2; t.position.y = .25 + i * .42; g.add(t); }
        g.position.set(e.x, 0, 0); this.group.add(g);
        return { o: g, upd: (_, dt) => { g.children.forEach((c, i) => { c.rotation.z += dt * (11 + i * 1.5); c.position.x = Math.sin(this.time * 6 + i * .6) * .12; }); for (let i = 0; i < 3; i++) { const a = rnd(0, 6.3), r = rnd(.4, 2.2); fx.one(e.x + Math.cos(a) * r, rnd(.1, 3.4), Math.sin(a) * r * .5, -Math.sin(a) * 6, rnd(1, 3), 0, .35, .11, E.acc, 0, false, 2); } this.shake = Math.max(this.shake, .06); }, end: () => { fx.ring(e.x, .1, 0, E.acc, .5, 4, .35); fx.burst(e.x, 1.5, .2, 30, E.acc, 10, .4, .12); this.shake = .35; } };
      }
      case 'strike': {
        const col = ELEMS.petir, mark = this.marker(e, col.acc);
        return { mark, upd: () => { (mark.material as THREE.MeshBasicMaterial).opacity = .2 + Math.abs(Math.sin(e.t * 16)) * .35; if (Math.random() < .5) fx.one(e.x + rnd(-.6, .6), rnd(0, .3), rnd(-.5, .5), 0, rnd(1, 3), 0, .3, .08, col.acc); }, fire: () => { fx.bolt(e.x, 16, 0, .1, col.col, .25, .16); fx.flash(e.x, .6, .2, col.acc, 1.5, .18); fx.ring(e.x, .05, 0, col.acc, .3, 2, .3); fx.burst(e.x, .4, .2, 26, col.acc, 9, .3, .13, { drag: 4 }); this.shake = Math.max(this.shake, .22); this.av.flashLight = .7; } };
      }
      case 'eruption': return { fire: () => { fx.flash(e.x, 1.4, .2, E.acc, 3.8, .35); fx.pillar(e.x, 0, E.col, 2.4, 8, .55); fx.ring(e.x, .05, 0, E.acc, .6, 4.4, .45); fx.burst(e.x, 1, .2, 80, E.col, 9, .8, .28, { up: 4, g: -2, spread: 1 }); fx.burst(e.x, 1, .2, 40, E.acc, 13, .5, .14); this.shake = .6; } };
      case 'quake': return { fire: () => { const ox = e.owner ? e.owner.x : 0; fx.ring(ox, .05, 0, 0xe0b955, 1, 14, .6); fx.ring(ox, .05, 0, 0xffffff, .5, 9, .45); for (let x = -W; x <= W; x += 1.2) { fx.burst(x, .1, rnd(-.5, .5), 6, 0x8a6a4a, 7, .8, .16, { g: 20, solid: true, up: 5 }); fx.burst(x, .2, 0, 3, 0xd9c39c, 2, .7, .35, { solid: true }); } this.shake = .8; } };
      case 'geyser': return { fire: () => { fx.pillar(e.x, 0, E.col, 1.1, 5, .45); fx.ring(e.x, .05, 0, E.acc, .3, 2, .35); fx.burst(e.x, .6, .2, 44, E.col, 8, .7, .18, { up: 8, g: 12, spread: .6 }); fx.burst(e.x, 1, .2, 20, 0xeaffff, 6, .4, .12, { up: 5 }); this.shake = Math.max(this.shake, .25); } };
      case 'blast': return { fire: () => {
        // semburan api dari telapak Pyrra ke depan, lalu meledak di ujung jangkauan
        const d = e.dir || 1, x0 = e.x - d * e.w / 2, x1 = e.x + d * e.w / 2 * .8;
        fx.flash(x0, 1.1, .3, E.acc, 1.2, .14);
        for (let i = 0; i < 150; i++) { const c = Math.random() < .25 ? 0xffe07a : Math.random() < .5 ? E.acc : E.col; fx.one(x0, 1.1 + rnd(-.1, .1), .2 + rnd(-.1, .1), d * rnd(6, 13), rnd(-.7, 1), rnd(-.4, .4), rnd(.3, .5), rnd(.22, .42), c, -1.5, false, 2.5); }
        fx.flash(x1, 1.1, .3, E.acc, 1.4, .2); fx.ring(x1, 1.1, .2, E.acc, .3, 1.6, .3, false); fx.burst(x1, 1.1, .2, 40, E.col, 8, .45, .2, { up: 2, g: -3, spread: .4 }); fx.burst(x1, 1.1, .2, 20, E.acc, 5, .35, .14);
        this.shake = Math.max(this.shake, .3); } };
      case 'crag': return { fire: () => { this.spikes(e.x, e.w, e.dir, 9, 1.9, .9); fx.ring(e.x, .05, 0, ELEMS.batu.acc, .4, 2.4, .4); fx.burst(e.x, .3, .2, 24, 0xd9c39c, 3, .8, .3, { solid: true, flat: true }); } };
      case 'static': return { upd: () => { if (Math.random() < .55) { const x = e.x + rnd(-e.w / 2, e.w / 2); fx.bolt(x, rnd(1.6, 2.6), 0, rnd(-.4, .4), ELEMS.petir.acc, .1, .03); } if (Math.random() < .3) fx.ring(e.x, .05, 0, ELEMS.petir.acc, .3, e.w / 2, .2); for (let i = 0; i < 2; i++) fx.one(e.x + rnd(-1.8, 1.8), rnd(0, 2.4), rnd(-.5, .5), rnd(-3, 3), rnd(-3, 3), 0, .12, .1, 0xffffff, 0, false, 6); this.shake = Math.max(this.shake, .08); },
        end: () => { fx.flash(e.x, 1.1, .3, ELEMS.petir.acc, 1.4, .2); fx.ring(e.x, 1.1, .2, ELEMS.petir.acc, .3, 2.6, .3, false, .08); fx.burst(e.x, 1.1, .3, 40, ELEMS.petir.acc, 12, .25, .12, { drag: 5 }); for (let i = 0; i < 4; i++) fx.bolt(e.x + rnd(-1.5, 1.5), 3, 0, 0, ELEMS.petir.col, .18, .06); this.shake = Math.max(this.shake, .45); this.av.flashLight = .6; } };
      case 'snare': return { fire: () => { this.roots(e.x, e.w, 7, 1.3, 1.6); fx.ring(e.x, .05, 0, 0x58d68a, .3, 1.6, .35); } };
      case 'flask': { // botol racun berputar di udara
        const b = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshToonMaterial({ color: 0xd8ff3a, emissive: 0x4a6a10 })); b.scale.set(1, 1.25, 1); g.add(b);
        const c = new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .12, 8), new THREE.MeshToonMaterial({ color: 0x6b4a2a })); c.position.y = .2; b.add(c); this.group.add(g);
        return { o: g, upd: (_, dt) => { g.position.set(e.x, e.y, 0); b.rotation.z -= e.dir * dt * 12; if (Math.random() < .5) fx.one(e.x, e.y, 0, rnd(-.3, .3), rnd(-.2, .4), 0, .4, .07, ELEMS.racun.col, 2, true); },
          end: () => { fx.burst(e.x, Math.max(.3, e.y), .2, 18, 0xeaffc0, 6, .3, .06, { g: 14, solid: true }); fx.burst(e.x, .4, .2, 26, ELEMS.racun.col, 3, .8, .2, { up: 1.5, solid: true }); fx.ring(e.x, .05, 0, ELEMS.racun.col, .3, 1.4, .35); } };
      }
      case 'knife': { // pisau berputar cepat dengan jejak putih
        const k = new THREE.Mesh(new THREE.ConeGeometry(.05, .4, 4), new THREE.MeshBasicMaterial({ color: 0xe8ecf4 })); k.rotation.z = -(e.dir || 1) * Math.PI / 2; g.add(k); this.group.add(g);
        return { o: g, upd: () => { g.position.set(e.x, e.y, 0); for (let i = 0; i < 2; i++) fx.one(e.x - e.dir * rnd(0, .6), e.y + rnd(-.03, .03), 0, -e.dir * 2, 0, 0, .15, .05, i ? 0xffffff : 0xff3b4e, 0, false, 4); },
          end: () => fx.burst(e.x, e.y, .2, 10, 0xffffff, 5, .2, .06, { drag: 5 }) };
      }
      case 'arrow': { // anak panah Ulrak: batang kayu, mata baja, bulu mint; menghadap arah terbangnya
        const A = arrowMesh(); g.add(A); this.group.add(g);
        return { o: g, upd: () => { g.position.set(e.x, e.y, 0); A.rotation.z = Math.atan2(e.vy, e.vx); fx.one(e.x - Math.sign(e.vx) * rnd(.3, .9), e.y + rnd(-.03, .03), 0, -e.vx * .1, -e.vy * .1, 0, .18, .04, ELEMS.angin.acc, 0, false, 4); },
          end: () => { fx.burst(e.x, Math.max(.1, e.y), .2, 10, 0xd8d0c0, 4, .3, .06, { drag: 5 }); fx.burst(e.x, Math.max(.1, e.y), .2, 6, ELEMS.angin.col, 3, .3, .05, { drag: 5 }); } };
      }
      case 'rain': { // Hujan Panah: tanda area, lalu 16 anak panah berjatuhan bergiliran (posisi acak tiap putaran)
        const mark = this.marker(e, ELEMS.angin.col), rain: { a: THREE.Object3D; x: number; z: number; ph: number; last: number }[] = [];
        g.position.set(0, 0, 0); this.group.add(g);
        for (let i = 0; i < 16; i++) { const a = arrowMesh(1.4); a.rotation.z = -Math.PI / 2 + rnd(-.12, .12); a.visible = false; g.add(a); rain.push({ a, x: 0, z: 0, ph: i / 16, last: 1 }); }
        return { o: g, mark, upd: () => {
          const m = mark.material as THREE.MeshBasicMaterial;
          if (e.t < e.delay) { m.opacity = .25 + Math.abs(Math.sin(e.t * 16)) * .4; if (Math.random() < .5) fx.one(e.x + rnd(-e.w / 2, e.w / 2), .05, rnd(-.6, .6), 0, rnd(.5, 1.5), 0, .3, .07, ELEMS.angin.acc); return; }
          m.opacity = .35; this.shake = Math.max(this.shake, .07);
          for (const r of rain) {
            const k = ((e.t - e.delay) * 2.6 + r.ph) % 1; // 0 = di atas, 1 = menancap
            if (k < r.last) { r.x = e.x + rnd(-e.w / 2, e.w / 2); r.z = rnd(-.7, .7); if (r.last < 1) fx.burst(r.x, .06, r.z, 4, 0xd8d0c0, 2, .25, .08, { flat: true, solid: true }); }
            r.last = k; r.a.visible = true; r.a.position.set(r.x, .3 + (1 - k) * 6, r.z);
          }
        },
          fire: () => { fx.ring(e.x, .05, 0, ELEMS.angin.col, .4, e.w / 2, .35); },
          end: () => { fx.flash(e.x, .8, .2, ELEMS.angin.acc, 2, .2); fx.ring(e.x, .05, 0, 0xffffff, .4, e.w / 2 + .5, .4); fx.burst(e.x, .4, .2, 30, 0xd8d0c0, 6, .7, .18, { g: 14, solid: true, up: 4 }); this.shake = .5; } };
      }
      case 'motor': { // Motor Ngebut (Jalan Kota): motor bebek + pengendara merunduk berhelm, lampu depan menyala
        const d = e.dir || 1, M = (c: number) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
        const bx = (w: number, h: number, dd: number, c: THREE.Material, x: number, y: number, z = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), c); o.position.set(x * d, y, z); o.rotation.z = rz * d; o.castShadow = true; g.add(o); return o; };
        const wheels = [-.55, .55].map(x => { const w = new THREE.Mesh(new THREE.TorusGeometry(.24, .09, 6, 14), M(0x1a1a1e)); w.position.set(x * d, .33, 0); g.add(w); const hub = new THREE.Mesh(new THREE.BoxGeometry(.36, .06, .06), M(0xb8bcc4)); w.add(hub); return w; });
        const body = M(0xd83a2a), dark = M(0x2a2a32), skin = M(0xc68a5e), jacket = M(0x2f8f4a), helm = M(0xf2c230);
        bx(.9, .22, .34, body, 0, .58); bx(.4, .4, .3, body, .45, .72, 0, -.35); bx(.5, .12, .36, dark, -.12, .76); bx(.06, .5, .06, dark, .58, .62, 0, -.35);
        bx(.36, .08, .5, dark, .52, .98); bx(.1, .12, .16, new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), .66, .88); bx(.06, .08, .14, new THREE.MeshBasicMaterial({ color: 0xff3030 }), -.58, .7);
        bx(.4, .46, .36, jacket, -.05, 1.0, 0, -.7); bx(.22, .34, .14, M(0x24324a), .05, .66, .14, .4); bx(.22, .34, .14, M(0x24324a), .05, .66, -.14, .4);
        bx(.36, .09, .09, jacket, .3, 1.02, .17, -.25); bx(.36, .09, .09, jacket, .3, 1.02, -.17, -.25);
        const h = new THREE.Mesh(new THREE.SphereGeometry(.17, 12, 9), helm); h.position.set(.22 * d, 1.26, 0); g.add(h); bx(.1, .1, .22, new THREE.MeshBasicMaterial({ color: 0x223040 }), .36, 1.24); bx(.06, .06, .06, skin, .3, 1.12);
        const beam = new THREE.Mesh(new THREE.ConeGeometry(.6, 3, 12, 1, true), this.basic(0xfff2c8, .18)); beam.rotation.z = d * Math.PI / 2; beam.position.set(d * 2.1, .85, 0); g.add(beam);
        g.position.y = 0; this.group.add(g);
        return { o: g, upd: (_, dt) => {
          g.position.set(e.x, Math.abs(Math.sin(this.time * 40)) * .02, 0); for (const w of wheels) w.rotation.z -= d * dt * 40;
          if (Math.abs(e.x) < W + 1) { this.shake = Math.max(this.shake, .05); for (let i = 0; i < 2; i++) fx.one(e.x - d * rnd(.6, 1), rnd(.05, .4), rnd(-.3, .3), -d * rnd(1, 3), rnd(.2, 1), 0, .45, .16, i ? 0x8a8494 : 0xc8c0b8, 0, true, 2); }
        } };
      }
      case 'roof': { // penanda titik jatuh Serangan Atap
        const mark = this.marker(e, 0xff3b4e);
        return { mark, upd: () => { (mark.material as THREE.MeshBasicMaterial).opacity = .25 + Math.abs(Math.sin(e.t * 18)) * .45; if (Math.random() < .5) fx.one(e.x + rnd(-.8, .8), .05, rnd(-.6, .6), 0, rnd(.5, 1.5), 0, .3, .08, 0xff3b4e); },
          fire: () => { fx.flash(e.x, .8, .2, 0xffffff, 2.4, .2); fx.ring(e.x, .05, 0, 0xff3b4e, .4, 3, .45); fx.ring(e.x, .05, 0, 0xffffff, .3, 2, .35); fx.burst(e.x, .3, .2, 40, 0xd8d0c0, 6, .8, .2, { g: 14, solid: true, up: 5 }); this.crack(e.x); this.shake = .7; } };
      }
      case 'cloud': return { upd: () => { for (let i = 0; i < 3; i++) fx.one(e.x + rnd(-e.w / 2, e.w / 2), rnd(.1, e.h * .8), rnd(-.6, .6), rnd(-.3, .3), rnd(.1, .5), 0, rnd(.6, 1.1), rnd(.2, .38), Math.random() < .2 ? ELEMS.racun.acc : Math.random() < .5 ? ELEMS.racun.col : 0x6a8a2a, -.2, true); } };
      case 'goblin': { // minion berlari dengan klip Run bawaan model
        const mn = makeMinion('grikk', gradient(), .75);
        if (mn) { mn.obj.rotation.y = (e.dir || 1) * Math.PI / 2; g.add(mn.obj); }
        else { const s = sphere(.3, ELEMS.racun.col, 1); s.position.y = .3; }
        g.position.set(e.x, 0, rnd(-.4, .4)); this.group.add(g); fx.burst(e.x, .3, .2, 10, 0xd8d0c0, 2, .4, .2, { flat: true, solid: true });
        return { o: g, upd: (_, dt) => { g.position.x = e.x; mn?.update(dt); if (Math.random() < .4) fx.one(e.x - e.dir * .3, .08, g.position.z, -e.dir * rnd(.5, 1.5), rnd(0, .5), 0, .35, .12, 0xd8d0c0, 2, true); },
          end: () => { fx.burst(e.x, .5, g.position.z, 16, 0x3a4824, 3, .5, .2, { solid: true, up: 1 }); mn?.dispose(); } };
      }
      case 'golem': {
        const { g: body, arms, legs, stone } = buildGolem(), bob = new THREE.Group(); bob.add(body); g.add(bob); this.group.add(g);
        // bar HP di kaki golem (di atas kepala tertutup HUD), tidak ikut berputar dengan badan
        const barBg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .12), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: .7, depthWrite: false, depthTest: false }));
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.16, .08), new THREE.MeshBasicMaterial({ color: 0x58d68a, transparent: true, depthWrite: false, depthTest: false }));
        barBg.position.set(0, .15, .9); bar.position.set(0, .15, .91); barBg.renderOrder = 10; bar.renderOrder = 11; /* isi bar digambar setelah latarnya */ g.add(barBg, bar);
        let sl = e.sl || 0, hurt = e.hurt || 0, flash = 0, lastX = e.x, walk = 0, moving = 0;
        fx.burst(e.x, .3, .2, 30, 0x58d68a, 5, .9, .14, { up: 4, g: 8, solid: true }); fx.ring(e.x, .05, 0, 0x58d68a, .4, 2.2, .5);
        return { o: g, upd: (en, dt) => {
          const dx = Math.abs(en.x - lastX); lastX = en.x; g.position.x = en.x; body.rotation.y = (en.dir || 1) * (Math.PI / 2 - .42);
          moving += ((dx > .001 ? 1 : 0) - moving) * Math.min(1, dt * 10); walk += dx * 3.2;
          const k = Math.max(0, Math.min(1, (en.hp ?? 1) / (en.hpMax ?? 1))); bar.scale.x = Math.max(.001, k); bar.position.x = -.58 * (1 - k);
          if (en.hurt !== hurt) { hurt = en.hurt || 0; flash = .12; fx.burst(en.x, 1.4, .3, 10, 0x8a6a4a, 5, .5, .1, { g: 14, solid: true }); }
          flash = Math.max(0, flash - dt); stone.emissive.setHex(flash > 0 ? 0x664433 : 0x000000); bob.position.x = flash > 0 ? rnd(-.05, .05) : 0;
          // muncul dari tanah 0,4 dtk pertama, tenggelam 0,4 dtk terakhir
          const rise = Math.min(1, en.t / .4, (en.life - en.t) / .4); g.position.y = -2.6 * (1 - Math.max(0, rise));
          // langkah berat: kaki mengayun bergantian, badan naik-turun & bergoyang mengikuti langkah
          bob.position.y = Math.abs(Math.sin(walk)) * .1 * moving; bob.rotation.z = Math.sin(walk) * .06 * moving;
          legs[0].rotation.x = Math.sin(walk) * .55 * moving; legs[1].rotation.x = -Math.sin(walk) * .55 * moving;
          const sw = en.swing || 0, raise = sw > 0 ? 1 - sw / .4 : 0; // lengan terangkat ke belakang selama ancang-ancang lalu menghantam ke depan
          arms.forEach((a, i) => { const rest = -.25 + (i ? 1 : -1) * Math.sin(walk) * .35 * moving; a.rotation.x += ((sw > 0 ? 2.6 * raise : rest) - a.rotation.x) * Math.min(1, dt * (sw > 0 ? 10 : 12)); });
          if (en.sl !== sl) {
            sl = en.sl || 0; const hx = en.x + (en.dir || 1) * 1.1;
            for (const a of arms) a.rotation.x = -1.2;
            fx.ring(hx, .05, 0, 0x8a6a4a, .3, 2.2, .45); fx.ring(hx, .05, 0, 0x58d68a, .2, 1.4, .5, true, .25);
            fx.burst(hx, .2, .2, 24, 0x8a6a4a, 6, .8, .14, { g: 18, solid: true, up: 5 }); fx.burst(hx, .3, .2, 14, 0x58d68a, 4, 1, .12, { g: 5, solid: true });
            this.roots(hx, 1.2, 4, .8, .5); this.shake = Math.max(this.shake, .4);
          }
          if (Math.random() < .3) fx.one(en.x + rnd(-.5, .5), g.position.y + rnd(1, 2.3), rnd(-.4, .4), rnd(-.3, .3), rnd(-.5, .2), 0, .9, .08, Math.random() < .3 ? 0xff8fc0 : 0x58d68a, 1, true);
        }, end: en => {
          // hancur oleh lawan: runtuh jadi pecahan batu; habis waktu: daun berhamburan saja
          if ((en.hp ?? 1) <= 0) { fx.burst(en.x, 1.3, .2, 40, 0x6b5a48, 7, 1, .18, { g: 18, solid: true, up: 3, spread: .5 }); fx.flash(en.x, 1.3, .3, 0x9dffb0, 1.2, .2); this.shake = Math.max(this.shake, .4); }
          fx.burst(en.x, 1.2, .2, 30, 0x58d68a, 4, 1, .14, { g: 4, solid: true });
        } };
      }
      case 'tide': return { fire: () => { fx.ring(e.x, .08, 0, E.col, .4, 3.4, .4); fx.ring(e.x, .08, 0, E.acc, .2, 2.4, .5); fx.burst(e.x, .5, .2, 36, E.col, 7, .6, .16, { g: 10, flat: true, up: 3 }); } };
      case 'lava': {
        const mark = this.marker(e, 0xff7a1f);
        return { mark, upd: () => { (mark.material as THREE.MeshBasicMaterial).opacity = .25 + Math.abs(Math.sin(e.t * 12)) * .4; fx.one(e.x + rnd(-1, 1), .1, rnd(-1, 1), 0, rnd(1, 3), 0, .4, .14, 0xffa23a); }, fire: () => { fx.pillar(e.x, 0, 0xff5a1f, 1.3, 6, .5); fx.burst(e.x, .5, .2, 50, 0xff7a1f, 8, .8, .25, { up: 7, g: 9, spread: .8 }); this.shake = Math.max(this.shake, .2); } };
      }
      case 'aroots': case 'forest': {
        const big = e.vis === 'forest', mark = this.marker(e, 0x58d68a);
        return { mark, upd: () => { (mark.material as THREE.MeshBasicMaterial).opacity = .2 + Math.abs(Math.sin(e.t * 12)) * .3; }, fire: () => { this.roots(e.x, e.w, big ? 9 : 6, big ? 2.4 : 1.1, big ? 2.6 : 1.3); if (big) { fx.ring(e.x, .05, 0, 0xff8fc0, .5, 3.2, .4); this.shake = .4; } } };
      }
      case 'trap': {
        const t = new THREE.Mesh(new THREE.TorusGeometry(.55, .05, 6, 20), new THREE.MeshLambertMaterial({ color: 0x2fa45c })); t.rotation.x = Math.PI / 2; t.position.set(e.x, .05, 0); t.scale.y = .6; this.group.add(t);
        return { o: t, upd: () => { if (e.fired && Math.random() < .25) fx.one(e.x + rnd(-.5, .5), .1, rnd(-.3, .3), 0, rnd(.3, .9), 0, .6, .09, 0xff8fc0, 0, true); }, end: () => { if (e.hitAt[0] >= 0 || e.hitAt[1] >= 0) this.roots(e.x, 1.2, 5, 1.2, 1.5); } };
      }
    }
    return {};
  }

  private handle(e: Ev) {
    const fx = this.fx;
    switch (e.t) {
      case 'ent': this.ents.set(e.e.id, this.makeEnt(e.e)); break;
      case 'entFire': { const v = this.ents.get(e.e.id); v?.fire?.(e.e); if (v?.mark && e.e.vis !== 'trap') { this.group.remove(v.mark); v.mark = undefined; } break; }
      case 'entEnd': this.ents.get(e.e.id)?.end?.(e.e); break;
      case 'hit': {
        fx.hit(e.elem, e.x, e.y, e.strong, e.kind === 'block');
        if (e.kind !== 'block') { const v = this.views[e.def.idx]; v.flashT = .07; v.hitK = v.hitJ = e.fin ? .28 : e.strong ? .17 : .12; }
        // getaran naik tiap pukulan kombo; penutup: getaran besar, kamera menyentak ke titik kena, kilat putih besar
        this.shake = Math.max(this.shake, e.kind === 'block' ? .04 : e.fin ? .55 : (e.strong ? .3 : .12) * (1 + Math.min(5, (e.n || 1) - 1) * .15));
        if (e.fin) { this.punch = { x: e.x, y: e.y, t: .32 }; const ff = !!e.att?.move?.vis && !!e.elem; fx.flash(e.x, e.y, .4, ff ? ELEMS[e.elem as Elem].col : 0xffffff, ff ? .8 : 2.6, .16); /* gerakan ber-efek khas: kilat kecil berwarna elemen agar efeknya tidak tertutup */ fx.ring(e.x, e.y, .3, e.elem ? ELEMS[e.elem as Elem].acc : 0xffffff, .3, 2.4, .3, false); }
        // Pukulan Satu Inci: gelombang kejut bulat menembus badan lawan
        if (e.att?.move?.vis === 'inch' && e.kind !== 'block') { fx.ring(e.x, e.y, .3, 0xffffff, .2, 2.8, .32, false, .22); fx.ring(e.x + e.dir * .6, e.y, .3, 0xff4d4d, .1, 1.6, .28, false, .14); fx.burst(e.x, e.y, .3, 22, 0xffffff, 10, .25, .1, { drag: 5 }); }
        if (e.kind === 'break') { fx.ring(e.x, e.y, .3, 0xff4a4a, .3, 2, .35, false); fx.burst(e.x, e.y, .3, 24, 0xffd0d0, 9, .35, .13); }
        // tinju berapi kena: bola api meledak, cincin api, bara beterbangan, asap gelap membubung
        if (e.att?.move?.vis === 'fireFist' && e.kind !== 'block' && e.att.move.multi) fx.burst(e.x, e.y, .3, 16, 0xff5a1f, 5, .4, .2, { up: 2, g: -3 }); // versi rentetan: semburan kecil tiap pukulan
        else if (e.att?.move?.vis === 'fireFist' && e.kind !== 'block') {
          const X = e.x, Y = e.y, d = e.dir;
          fx.flash(X, Y, .4, 0xff5a1f, .8, .14); fx.ring(X, Y, .3, 0xff7a1f, .3, 2.2, .35, false, .2); fx.ring(X, .06, 0, 0xff5a1f, .3, 2, .45);
          fx.burst(X, Y, .3, 46, 0xff5a1f, 7, .55, .26, { up: 2.5, g: -3, spread: .3 }); fx.burst(X, Y, .3, 26, 0xffd23a, 10, .3, .14);
          for (let i = 0; i < 18; i++) fx.one(X, Y, rnd(-.3, .3), d * rnd(2, 8), rnd(1, 6), rnd(-1, 1), rnd(.6, 1.1), rnd(.05, .09), 0xffb347, 9);
          fx.burst(X, Y + .3, .2, 14, 0x3a2a24, 2, 1.1, .3, { up: 2, g: -1.5, solid: true });
          this.shake = Math.max(this.shake, .6);
        }
        // langkah topan kena: dua tebasan angin menyilang + gelombang datar
        if (e.att?.move?.vis === 'galeStep' && e.kind !== 'block') {
          fx.slash(e.x, e.y, e.dir, 0xffffff, 1.3, .22); fx.slash(e.x, e.y + .2, -e.dir, ELEMS.angin.acc, 1.1, .22);
          fx.ring(e.x, e.y, .3, ELEMS.angin.acc, .3, 2, .3, false, .06); fx.burst(e.x, e.y, .3, 20, 0xffffff, 10, .25, .08, { flat: true, drag: 5 });
        }
        // tendangan badai kena: cincin angin naik ke atas + semburan ke atas
        if (e.att?.move?.vis === 'storm' && e.kind !== 'block') {
          for (let i = 0; i < 3; i++) setTimeout(() => this.alive && fx.ring(e.x, e.y + i * .7, 0, i % 2 ? 0xffffff : ELEMS.angin.acc, .4, 1.6 - i * .3, .35), i * 50);
          fx.burst(e.x, e.y, .3, 26, ELEMS.angin.acc, 9, .4, .1, { up: 8, drag: 3 });
        }
        // kilat kejut kena: sambaran dari langit ke lawan + percikan listrik
        if (e.att?.move?.vis === 'thunder' && e.kind !== 'block' && !e.att.move.multi) {
          fx.bolt(e.def.x, 12, e.def.y + .4, .2, ELEMS.petir.col, .3, .14); fx.flash(e.def.x, e.def.y + 1, .3, ELEMS.petir.acc, 1, .16);
          fx.burst(e.x, e.y, .3, 28, ELEMS.petir.acc, 11, .2, .1, { drag: 6 }); fx.ring(e.def.x, .05, 0, ELEMS.petir.acc, .3, 1.6, .3); this.av.flashLight = .6;
        }
        // mekar berduri kena: kelopak merah muda & daun berhamburan, cincin bunga di titik kena
        if (e.att?.move?.vis === 'bloom' && e.kind !== 'block') {
          fx.ring(e.x, e.y, .3, 0xff8fc0, .2, 1.5, .4, false, .14); fx.ring(e.x, e.y, .3, 0x58d68a, .3, 2.1, .45, false, .06);
          fx.burst(e.x, e.y, .3, 30, 0xff8fc0, 6, 1.1, .13, { g: 2, solid: true }); fx.burst(e.x, e.y, .3, 20, 0x58d68a, 5, 1.2, .12, { g: 3, solid: true });
          fx.burst(e.att.x, e.att.y + 1, .3, 16, 0x9dffb0, 2, .9, .12, { up: 2 });
        }
        // palu karang kena: lantai retak berdebu, pecahan batu terlempar
        if (e.att?.move?.vis === 'rockSmash' && e.kind !== 'block') {
          const X = e.def.x;
          fx.ring(X, .05, 0, 0xd9b24f, .3, 2.2, .45); fx.ring(X, .05, 0, 0x8a6a4a, .2, 1.4, .6, true, .3);
          fx.burst(X, .2, .2, 26, 0x8a6a4a, 7, .9, .14, { g: 18, solid: true, up: 5 }); fx.burst(X, .1, .2, 18, 0xd9c39c, 2.5, .9, .35, { solid: true, flat: true });
          if (!e.att.move.multi) this.spikes(X, 1.2, e.dir, 4, 1, .6);
          this.shake = Math.max(this.shake, e.att.move.multi ? .25 : .6);
        }
        // silang maut / tebasan bayangan kena: dua sayatan menyilang (merah gelap = berdarah)
        // Tembakan Dekat: kilatan tali busur dan serpihan panah di titik kena
        if (e.att?.move?.vis === 'pointBlank') { fx.flash(e.x, e.y, .3, ELEMS.angin.acc, 1.4, .14); fx.ring(e.x, e.y, .3, ELEMS.angin.col, .2, 1.4, .22, false, .08); fx.burst(e.x, e.y, .3, 14, 0x8a5a2b, 6, .35, .06, { drag: 4 }); }
        if (e.att?.move?.vis === 'poisonSlash' && e.kind !== 'block') { fx.slash(e.x, e.y, e.dir, ELEMS.racun.col, 1.3, .22); fx.burst(e.x, e.y, .3, 16, ELEMS.racun.col, 4, .6, .1, { g: 8, solid: true }); }
        if ((e.att?.move?.vis === 'xslash' || e.att?.move?.vis === 'shadowCut') && e.kind !== 'block') {
          const red = e.att.move.vis === 'xslash';
          fx.slash(e.x, e.y + .25, e.dir, red ? 0xff3355 : 0xffffff, 1.5, .22); fx.slash(e.x, e.y - .15, -e.dir, ELEMS.bayangan.acc, 1.5, .22);
          if (red) fx.burst(e.x, e.y, .3, 22, 0xc0102c, 5, .6, .09, { g: 14, solid: true });
        }
        if (e.fx?.shock && e.kind === 'hit') fx.bolt(e.def.x, e.def.y + 2.4, e.def.y, .3, ELEMS.petir.acc, .3, .05);
        break;
      }
      case 'move': {
        const f: Fighter = e.f, E = ELEMS[f.elem];
        if (e.mv.box) setTimeout(() => this.alive && fx.slash(f.x + f.face * (e.mv.box[1] * .6), f.y + (e.mv.box[2] + e.mv.box[3]) / 2, f.face, E.acc, Math.min(1.3, e.mv.box[1] * .7)), f.su * 1000);
        break;
      }
      case 'ult': {
        const f: Fighter = e.f, E = ELEMS[f.elem]; this.cine = { f, t: 0 };
        fx.ring(f.x, f.y + 1.1, .2, E.acc, 3, .3, .5, false, .05); fx.ring(f.x, .05, 0, E.col, .4, 2.6, .9);
        break;
      }
      case 'ko': fx.flash(e.f.x, e.f.y + 1.1, .3, 0xffffff, 3, .3); this.shake = .7; break;
      case 'land':
        fx.burst(e.f.x, .08, .2, e.heavy ? 14 : 6, 0xd8d0c0, e.heavy ? 3 : 1.6, .5, .22, { flat: true, solid: true }); if (e.heavy) this.shake = Math.max(this.shake, .15);
        if (e.slam) { // dibanting: gelombang debu, puing, retakan di lantai
          fx.ring(e.f.x, .06, 0, 0xe8dcc4, .4, 3.4, .45); fx.ring(e.f.x, .06, 0, 0xffffff, .2, 2, .3);
          fx.burst(e.f.x, .2, .2, 26, 0x8a7a64, 7, .8, .16, { g: 18, solid: true, up: 6 }); fx.burst(e.f.x, .15, .2, 18, 0xd8d0c0, 4, .9, .32, { flat: true, solid: true });
          this.crack(e.f.x); this.shake = Math.max(this.shake, .6);
        }
        break;
      case 'jump': fx.burst(e.f.x, .08, .2, 5, 0xd8d0c0, 1.6, .4, .18, { flat: true, solid: true }); break;
      case 'heal': for (let i = 0; i < 26; i++) fx.one(e.f.x + rnd(-.6, .6), e.f.y + rnd(0, 1.6), .3, 0, rnd(1, 2.6), 0, .9, .14, i % 2 ? 0x8affc8 : 0xeaffff); break;
      case 'dot': fx.burst(e.f.x, e.f.y + 1.2, .3, 6, 0xff7a1f, 2, .3, .16, { up: 1.5 }); break;
      case 'soft': fx.burst(e.f.x, .3, .3, 12, 0x58d68a, 3, .6, .12, { solid: true }); break;
      case 'charged': fx.flash(e.f.x, e.f.y + 1.1, .3, ELEMS[e.f.elem as Elem].acc, 1.4, .25); fx.ring(e.f.x, e.f.y + 1.1, .2, ELEMS[e.f.elem as Elem].col, .3, 1.6, .3, false); break;
      case 'pushed': fx.burst(e.f.x, .6, .3, 22, 0xeaffff, 6, .5, .15, { g: 10 }); break;
      case 'pillarHit': fx.burst(e.p.x, 1.4, -.5, 8, 0xd9c39c, 4, .6, .12, { g: 14, solid: true }); break;
      case 'pillarBreak': fx.burst(e.p.x, 1.3, -.6, 40, 0xcdb48f, 7, .9, .2, { g: 16, solid: true, spread: .6 }); this.shake = Math.max(this.shake, .3); break;
      // Kunci Maut tuntas: kilatan merah, gelombang benturan, dan debu di lantai
      case 'subFinish': fx.flash(e.x, .5, .3, ELEMS.netral.acc, 2, .25); fx.ring(e.x, .1, 0, ELEMS.netral.acc, .4, 3, .45); fx.ring(e.x, .6, .2, 0xffffff, .3, 2, .3, false); fx.burst(e.x, .3, .2, 30, 0xd9c8b0, 5, .7, .2, { solid: true, flat: true }); this.shake = Math.max(this.shake, .55); this.av.flashLight = .5; break;
      case 'elemShift': this.views[e.f.idx].model.setElem(e.f.elem); fx.ring(e.f.x, e.f.y + 1.1, .2, ELEMS[e.f.elem as Elem].col, .3, 2.6, .5, false); fx.burst(e.f.x, e.f.y + 1.1, .2, 30, ELEMS[e.f.elem as Elem].col, 6, .6, .16); break;
      case 'fallStart': fx.burst(e.f.x, .2, .2, 14, 0xffffff, 4, .5, .2, { solid: true }); break;
      case 'round': this.cine = null; break;
      case 'warn': if (e.kind === 'motor') this.av.signal?.(e.dir); break;
      case 'cageSlam': { // Benturan Pagar (Oktagon)
        this.av.cage?.(e.side); this.shake = Math.max(this.shake, .5);
        fx.flash(e.x, e.y, 0, 0xffffff, 1.6, .18); fx.ring(e.x - e.side * .1, e.y, 0, 0xffffff, .3, 1.8, .3, false);
        fx.burst(e.x - e.side * .2, e.y, 0, 26, 0xe9e6e0, 6, .5, .1, { g: 10 }); fx.burst(e.x - e.side * .2, e.y, 0, 10, 0xb8343a, 4, .4, .08);
        break;
      }
      // ---- Umbra ----
      case 'blink': { // asap di titik asal & tujuan
        for (const x of [e.from, e.to]) { fx.burst(x, 1, .2, 26, 0x1d1530, 3, .55, .3, { up: 1.2, solid: true, spread: .3 }); fx.burst(x, 1, .2, 14, ELEMS.bayangan.acc, 6, .3, .1, { drag: 4 }); }
        fx.ring(e.to, .06, 0, ELEMS.bayangan.col, .3, 1.4, .3); break;
      }
      case 'airJump': fx.ring(e.f.x, e.f.y + .1, 0, 0xffffff, .3, 1, .25); fx.burst(e.f.x, e.f.y + .1, .2, 10, 0xffffff, 3, .3, .08, { flat: true }); break;
      case 'wallJump': fx.burst(e.f.x - e.f.face * .3, e.f.y + .9, .2, 16, 0xd8d0c0, 4, .5, .15, { solid: true }); fx.ring(e.f.x - e.f.face * .3, e.f.y + .9, .2, 0xffffff, .3, 1.2, .25, false); break;
      case 'farShot': fx.ring(e.x, e.y - .4, .3, ELEMS.angin.col, .2, 1.3, .25, false, .1); fx.burst(e.x, e.y - .4, .3, 12, ELEMS.angin.acc, 5, .3, .07, { drag: 4 }); break;
      // ---- Sifu Wing ----
      case 'parry': { // tepisan: kilat putih tajam di tangan depan, percikan, getar kecil
        fx.flash(e.x, e.y, .4, 0xffffff, 1.1, .12); fx.ring(e.x, e.y, .3, 0xffffff, .15, 1.3, .2, false, .18); fx.ring(e.x, e.y, .3, 0xff4d4d, .1, .8, .2, false, .1);
        fx.burst(e.x, e.y, .3, 14, 0xfff4d6, 7, .22, .08, { drag: 4 }); this.shake = Math.max(this.shake, .22); break;
      }
      case 'chainPunch': fx.burst(e.x, e.y, .3, 6, 0xffffff, 6, .15, .08, { drag: 5 }); fx.ring(e.x, e.y, .3, 0xffffff, .1, .7, .12, false, .12); this.shake = Math.max(this.shake, .16); break;
      case 'inchFinish': fx.flash(e.x, e.y, .4, 0xffffff, 2.4, .16); fx.ring(e.x, e.y, .3, 0xffffff, .3, 3.4, .4, false, .25); fx.ring(e.x, e.y, .3, 0xff4d4d, .2, 2.2, .35, false, .16); this.shake = Math.max(this.shake, .6); break;
      case 'markHit': fx.ring(e.x, e.y, .3, 0xff3b4e, .2, 1.4, .25, false, .1); break;
      case 'roofLand': fx.burst(e.f.x, 1.5, .2, 18, 0x23232b, 3, .4, .2, { solid: true }); break;
      case 'poison': fx.burst(e.f.x, e.f.y + e.f.hurtH * .7, .3, 8 + e.n * 4, ELEMS.racun.col, 2.5, .6, .12, { up: 1, solid: true }); break;
      case 'cleanse': fx.burst(e.f.x, e.f.y + 1, .3, 14, 0xeaffc0, 4, .35, .1, { drag: 3 }); break;
      case 'blinkFail': fx.burst(e.f.x, 1, .2, 10, 0x1d1530, 2, .4, .25, { solid: true }); break;
      case 'backstab': fx.flash(e.x, e.y, .4, ELEMS.bayangan.acc, 1.2, .16); fx.slash(e.x, e.y + .15, e.f.face, 0xffffff, 1.4, .2); fx.ring(e.x, e.y, .3, ELEMS.bayangan.acc, .2, 1.6, .25, false, .08); break;
      case 'shadowSlash': {
        const v = this.views[e.f.idx]; v.reveal = .09;
        fx.slash(e.x, e.y + (e.i % 2 ? .2 : -.1), e.i % 2 ? 1 : -1, e.i % 2 ? ELEMS.bayangan.acc : 0xffffff, 1.6, .22);
        fx.burst(e.x, e.y, .3, 10, 0x1d1530, 3, .4, .22, { solid: true }); this.shake = Math.max(this.shake, .2); break;
      }
      case 'shadowFinish': this.views[e.f.idx].reveal = .5; fx.flash(e.x, e.y, .4, ELEMS.bayangan.acc, 2.4, .25); fx.ring(e.x, e.y, .3, ELEMS.bayangan.acc, .3, 3, .4, false); fx.burst(e.x, e.y, .3, 40, 0x1d1530, 6, .7, .28, { solid: true, up: 1 }); this.shake = .6; this.av.flashLight = .4; break;
    }
    this.onEvent(e);
  }
  private alive = true;

  private updateCamera(rdt: number, snap = false) {
    const m = this.m, [a, b] = m.f, cam = this.stage.camera, asp = Math.max(1, 1.9 / cam.aspect);
    const mid = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x);
    const look = new THREE.Vector3(Math.max(-5.2, Math.min(5.2, mid)), 1.18 + Math.max(0, Math.max(a.y, b.y)) * .25, 0);
    const pos = new THREE.Vector3(look.x, 1.75, Math.max(7.6, Math.min(15.5, 5.4 + sep * .68)) * asp);
    let k = 6;
    if (this.vsT > 0) { const p = 1 - this.vsT / 2.2, e = p * p * (3 - 2 * p); pos.set(-4.5 + e * 4.5, 1.45 + e * .3, (5.6 + e * 3.4) * asp); look.set(0, 1.18, 0); k = 30; }
    else if (this.cine) { const f = this.cine.f; pos.set(f.x + f.face * 2.3, f.y + 1.45, 4.4 * asp); look.set(f.x - f.face * .2, f.y + 1.2, 0); k = 12; }
    else if (m.phase === 'ko' || m.phase === 'over') {
      const w = m.winner >= 0 ? m.f[m.winner] : null;
      if (w && w.state === 'win') { pos.set(w.x + w.face * 1.4, 1.5, 5.6 * asp); look.set(w.x, 1.15, 0); k = 3.5; }
    }
    const t = snap ? 1 : 1 - Math.exp(-k * rdt);
    this.camPos.lerp(pos, t); this.camLook.lerp(look, t);
    cam.position.copy(this.camPos); cam.lookAt(this.camLook);
    if (this.punch.t > 0) { // sentakan kamera mendekati titik kena penutup, lalu kembali
      this.punch.t = Math.max(0, this.punch.t - rdt); const p = Math.sin((this.punch.t / .32) * Math.PI) * .22;
      V.set(this.punch.x, this.punch.y, 0).sub(cam.position); cam.position.addScaledVector(V, p); cam.lookAt(this.camLook.x + (this.punch.x - this.camLook.x) * p, this.camLook.y, 0);
    }
    if (this.shake > .005) { cam.position.x += rnd(-1, 1) * this.shake * .35; cam.position.y += rnd(-1, 1) * this.shake * .35; }
  }

  /** dt = waktu simulasi (bisa melambat), rdt = waktu nyata. */
  update(dt: number, rdt: number) {
    const m = this.m, st = this.stage;
    this.time += rdt; this.vsT = Math.max(0, this.vsT - rdt);
    for (const e of m.events) this.handle(e);
    m.events.length = 0;
    for (const v of this.views) v.update(m, rdt, this.time, st.fx);
    for (const c of this.cracks) { c.t -= rdt; c.o.children.forEach(o => ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = Math.min(.7, c.t * .9)); if (c.t <= 0) { this.group.remove(c.o); c.o.traverse(o => { const k = o as THREE.Mesh; k.geometry?.dispose(); (k.material as THREE.Material | undefined)?.dispose(); }); } }
    this.cracks = this.cracks.filter(c => c.t > 0);
    const live = new Set(m.ents.map(e => e.id));
    for (const [id, v] of this.ents) {
      const e = m.ents.find(x => x.id === id);
      if (e && !e.dead) v.upd?.(e, dt, this.time);
      if (!live.has(id)) { if (v.o) this.group.remove(v.o); if (v.mark) this.group.remove(v.mark); this.ents.delete(id); }
    }
    (this.av.pillars || []).forEach((p, i) => { const on = !!m.pillars[i] && m.pillars[i].hp > 0; if (on !== this.pillarOn[i]) { this.pillarOn[i] = on; p.visible = on; } if (on) p.rotation.z = Math.sin(this.time * 40) * .0; });
    this.av.update(this.time, rdt, st.fx);
    // pamungkas: redupkan arena, kamera sinematik
    if (this.cine) { this.cine.t += rdt; const f = this.cine.f, E = ELEMS[f.elem]; if (Math.random() < .9) { const a = rnd(0, 6.3), r = rnd(1.2, 2.2); st.fx.one(f.x + Math.cos(a) * r, f.y + 1.1 + Math.sin(a) * r, .2, -Math.cos(a) * r * 2.4, -Math.sin(a) * r * 2.4, 0, .4, .16, Math.random() < .5 ? E.col : E.acc, 0, false, 0); } if (m.freeze <= 0) this.cine = null; }
    const dim = this.cine ? .35 : 1, fl = this.av.flashLight || 0;
    st.hemi.intensity += ((this.base.hemi * dim + fl * 1.2) - st.hemi.intensity) * Math.min(1, rdt * 12);
    st.sun.intensity += (this.base.sun * (this.cine ? .6 : 1) - st.sun.intensity) * Math.min(1, rdt * 12);
    this.shake *= Math.exp(-9 * rdt);
    st.sun.target.position.set(this.camLook.x, 0, 0); st.sun.position.set(this.camLook.x - 5, 11, 8);
    this.updateCamera(rdt);
  }
  dispose() { this.alive = false; this.stage.clear(); this.stage.hemi.intensity = this.base.hemi; }
}
