// Uji karakter Ulrak (CR-006) tanpa grafis: Panah Berburu & Naluri Pemburu, Hujan Panah di 7 arena, Lompat Mundur Tembak,
// Tembakan Dekat, Panah Tukik, dan rasio menang bot Mahir. Pakai: npx tsx scripts/ulraktest.ts [pertandingan per pasangan, bawaan 60]
import { ARENAS, BOT_LEVELS, CHARS, charById, elemMul } from '../src/data';
import { Match, W, RING, FAR } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { MAX_STAM, noInput, type Input } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const U = charById('ulrak'), T = charById('terrok'), K = charById('kiting'), NO = noInput(), DT = 1 / 60;
const mk = (arena = 'dojo', p1 = U, p2 = T) => { const m = new Match({ p1, p2, arena: ARENAS.find(a => a.id === arena)!, pure: false }); m.phase = 'fight'; m.events.length = 0; return m; };
const step = (m: Match, i0: Partial<Input> = {}, i1: Partial<Input> = {}) => m.step(DT, { ...NO, ...i0 }, { ...NO, ...i1 });

console.log(`1) Panah Berburu & Naluri Pemburu (+25% mulai ${FAR} m)`);
{
  const shot = (d: number, crouch = false) => {
    const m = mk(), [u, t] = m.f; u.x = -4; t.x = -4 + d; u.face = 1; t.face = -1; if (crouch) t.state = 'crouch';
    m.spawn('arrow', u, t); const h = t.hp;
    for (let i = 0; i < 60; i++) step(m, {}, crouch ? { down: true } : {});
    return { dmg: h - t.hp, far: m.events.some(e => e.t === 'farShot') };
  };
  const base = shot(3).dmg;
  check(base > 30, `panah kena di 3 m (${base.toFixed(1)})`);
  check(Math.abs(shot(4.9).dmg - base) < 1e-6 && !shot(4.9).far, '4,9 m: tanpa bonus');
  for (const d of [5, 7]) { const r = shot(d); check(Math.abs(r.dmg / base - 1.25) < 1e-6 && r.far, `${d} m: ×${(r.dmg / base).toFixed(3)} (1,25)`); }
  check(shot(5, true).dmg === 0, 'lawan yang menunduk lolos di bawah panah');
  const m = mk(), u = m.f[0]; u.x = -3; m.f[1].x = 4; step(m, { up: true }); for (let i = 0; i < 6; i++) step(m); step(m, { s1: true }); for (let i = 0; i < 20; i++) step(m);
  check(!m.events.some(e => e.t === 'ent' && e.e.vis === 'arrow'), 'Panah Berburu tidak bisa dipakai di udara');
  const k = mk(), a = k.f[0]; a.x = -3; k.f[1].x = 4; step(k, { s1: true }); for (let i = 0; i < 30; i++) step(k);
  check(k.events.some(e => e.t === 'ent' && e.e.vis === 'arrow') && a.cd1 > 1.0, `Panah Berburu di darat, cooldown ${U.moves.s1.cd} dtk`);
}

console.log('2) Hujan Panah di 7 arena (lawan Kiting Man, elemen netral): diam, keluar tanda, menangkis');
for (const a of ARENAS) {
  const run = (mode: 'still' | 'flee' | 'block') => {
    const m = mk(a.id, U, K), [u, t] = m.f; u.x = -3; t.x = 2; u.face = 1; t.face = -1; u.energy = 100; t.stam = MAX_STAM;
    let zone: { x: number } | null = null, brk = false;
    for (let n = 0; n < 240; n++) {
      const z = m.ents.find(e => e.vis === 'rain'); if (z) zone = { x: z.x };
      const i1: Partial<Input> = mode === 'block' ? { block: true } : mode === 'flee' && z && z.t > .25 && Math.abs(t.x - z.x) < 3.2 ? { mx: Math.sign(t.x - z.x) || 1, dash: z.t < .3 } : {};
      step(m, n < 2 ? { ult: true } : {}, i1);
      if (m.events.some(e => e.t === 'hit' && e.kind === 'break' && e.def === t)) brk = true;
    }
    return { dmg: K.hp - t.hp, zone, brk };
  };
  const still = run('still'), flee = run('flee'), blk = run('block'), lim = (a.id === 'awan' ? RING : W);
  check(!!still.zone && Math.abs(still.zone.x) <= lim - 1.6 + 1e-9, `${a.id}: tanda di dalam arena (x ${still.zone?.x.toFixed(2)})`);
  check(still.dmg > 150, `${a.id}: lawan diam terkena (${still.dmg.toFixed(0)})`);
  check(flee.dmg < 1, `${a.id}: keluar tanda sebelum panah jatuh = lolos (${flee.dmg.toFixed(0)})`);
  check(blk.brk, `${a.id}: tangkisan jebol`);
}

console.log('3) Lompat Mundur Tembak: membuka jarak, tidak keluar arena / tersangkut');
{
  const m = mk(), [u, t] = m.f; u.x = 0; t.x = 1.4; u.face = 1;
  u.startMove(U.moves.hl, m); for (let i = 0; i < 120; i++) step(m);
  check(u.x < -2, `mundur ${(-u.x).toFixed(1)} m`);
  check(m.events.some(e => e.t === 'ent' && e.e.vis === 'arrow'), 'menembakkan panah');
  for (const a of ARENAS) {
    let out = false, stuck = 0;
    for (let k = 0; k < 20; k++) {
      const m = mk(a.id), [u, t] = m.f, side = k % 2 ? 1 : -1, lim = a.id === 'awan' ? RING : W;
      u.x = side * (lim - .6 - (k % 5) * .4); u.face = -side; t.x = u.x - side * 1.4;
      u.startMove(U.moves.hl, m); for (let i = 0; i < 150; i++) { step(m); if (Math.abs(u.x) > lim || u.state === 'fall') out = true; }
      if (u.state !== 'idle') stuck++;
    }
    check(!out && stuck === 0, `${a.id}: punggung ke tepi 20× (keluar ${out}, tersangkut ${stuck})`);
  }
}

console.log('4) Tembakan Dekat: lawan terdorong jauh, Ulrak terhentak mundur');
{
  for (const a of ['dojo', 'awan']) {
    const m = mk(a), [u, t] = m.f, lim = a === 'awan' ? RING : W; u.x = -(lim - .8); t.x = u.x + 1.2; u.face = 1; t.face = -1;
    const x0 = u.x; if (a === 'dojo') { u.x = 0; t.x = 1.2; }
    const ux = u.x, tx = t.x; u.startMove(U.moves.a3, m); let fell = false;
    for (let i = 0; i < 90; i++) { step(m); if (u.state === 'fall') fell = true; }
    if (a === 'dojo') { check(ux - u.x > .5, `Ulrak mundur ${(ux - u.x).toFixed(2)} m`); check(t.x - tx > 1.5, `lawan terdorong ${(t.x - tx).toFixed(2)} m`); }
    else check(!fell && Math.abs(u.x) <= RING, `awan: di tepi platform tidak jatuh (x ${u.x.toFixed(2)}, awal ${x0.toFixed(2)})`);
  }
}

console.log('5) Panah Tukik dari udara');
{
  const m = mk(), [u, t] = m.f; u.x = -2; t.x = .2; u.face = 1; u.y = 2.4; u.vy = 0; u.state = 'jump';
  u.startMove(U.moves.hvAir, m); const h = t.hp; let floor = false;
  for (let i = 0; i < 90; i++) { step(m); }
  check(h - t.hp > 20, `kena lawan di depan-bawah (${(h - t.hp).toFixed(0)})`);
  const k = mk(), [a] = k.f; a.x = -2; k.f[1].x = 8; a.face = 1; a.y = 2; a.vy = 0; a.state = 'jump'; a.startMove(U.moves.hvAir, k);
  for (let i = 0; i < 90; i++) { step(k); if (k.events.some(e => e.t === 'entEnd' && e.e.vis === 'arrow')) floor = true; }
  check(floor && !k.ents.length, 'panah meleset hilang saat menyentuh lantai');
}

console.log('6) Semua jurus Ulrak bisa dikeluarkan tanpa galat; badan besar');
{
  const m = mk(), [u, t] = m.f; u.x = -1; t.x = 1;
  for (const id of Object.keys(U.moves)) { u.state = 'idle'; u.y = 0; u.startMove(U.moves[id], m); for (let i = 0; i < 150; i++) step(m); }
  check(true, 'jurus');
  check(Math.abs(mk().f[0].hurtH - 1.7 * 1.1) < 1e-9, `hurtbox ${mk().f[0].hurtH.toFixed(2)} m`);
}

const N = Number(process.argv[2] || 60);
console.log(`7) Rasio menang Ulrak vs tiap karakter, bot Mahir lawan bot Mahir, ${N} pertandingan per pasangan`);
const L = BOT_LEVELS.find(l => l.id === 'mahir')!, rates: string[] = [], all: number[] = [];
const others = CHARS.filter(c => c.id !== 'ulrak');
for (const o of others) {
  let win = 0, played = 0;
  for (let g = 0; g < N; g++) {
    const side = g % 2, m = new Match({ p1: side ? o : U, p2: side ? U : o, arena: ARENAS[g % ARENAS.length], pure: false });
    const b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); m.events.length = 0; }
    if (m.phase === 'over') { played++; if (m.winner === (side ? 1 : 0)) win++; }
  }
  const r = win / Math.max(1, played); rates.push(`${o.name} ${(r * 100).toFixed(0)}%`); all.push(r);
}
console.log('   ' + rates.join(' · '));
const avg = all.reduce((a, b) => a + b, 0) / all.length; console.log(`   rata-rata ${(avg * 100).toFixed(0)}%`);
if (N >= 100) { check(avg >= .45 && avg <= .55, `rata-rata ${(avg * 100).toFixed(0)}% di luar 45–55%`); // pasangan dengan keunggulan elemen (Angin vs Batu/Petir/Api/Tumbuhan) mengikuti pola Zephyr (0–95%), jadi hanya pasangan netral yang dibatasi
  others.forEach((o, i) => { if (elemMul(U.elem, o.elem) === 1 && elemMul(o.elem, U.elem) === 1) check(all[i] >= .25 && all[i] <= .75, `pasangan ${rates[i]} di luar 25–75%`); }); }
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
