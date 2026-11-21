// Uji karakter Umbra (CR-003) tanpa grafis: teleport, Tikam Belakang, berdarah, pamungkas, dan rasio menang bot Mahir.
// Pakai: npx tsx scripts/umbratest.ts [jumlah pertandingan per pasangan, bawaan 60]
import { ARENAS, BOT_LEVELS, CHARS, charById } from '../src/data';
import { Match, W, RING } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { noInput } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const U = charById('umbra'), T = charById('terrok'), NO = noInput(), DT = 1 / 60;
const mk = (arena = 'dojo', p2 = T) => { const m = new Match({ p1: U, p2, arena: ARENAS.find(a => a.id === arena)!, pure: false }); m.phase = 'fight'; m.events.length = 0; return m; };
const run = (m: Match, s: number) => { for (let i = 0; i < s * 60; i++) m.step(DT, NO, NO); };

console.log('1) Langkah Bayangan: 100× per arena, posisi acak termasuk tepi');
for (const a of ARENAS) {
  for (let k = 0; k < 100; k++) {
    const m = mk(a.id), [u, t] = m.f, lim = m.ringOut ? RING : W;
    t.x = (Math.random() * 2 - 1) * (lim - .5); u.x = t.x + (Math.random() < .5 ? -1 : 1) * (1 + Math.random() * 4); u.x = Math.max(-lim + .5, Math.min(lim - .5, u.x));
    u.face = Math.sign(t.x - u.x) || 1; const before = u.x;
    m.spawn('shadowStep', u, t); (m as any).bounds();
    const moved = u.x !== before;
    check(Math.abs(u.x) <= (m.ringOut ? RING - .3 : W - .45) + 1e-6, `${a.id}: keluar arena x=${u.x.toFixed(2)}`);
    check(!moved || Math.abs(u.x - t.x) >= .85, `${a.id}: tumpang tindih dengan lawan (${u.x.toFixed(2)} vs ${t.x.toFixed(2)})`);
    check(!moved || Math.sign(u.x - t.x) === Math.sign(t.x - before), `${a.id}: tidak berada di belakang lawan`);
    run(m, .3); check(u.state !== 'fall', `${a.id}: Umbra jatuh setelah teleport`);
  }
}
{ const m = mk(), [u, t] = m.f; t.x = W - .5; u.x = t.x - 2; const b = u.x; m.spawn('shadowStep', u, t); check(u.x === b, 'lawan menempel di tepi: teleport gagal, Umbra tetap di tempat'); }

console.log('2) Tikam Belakang: +20% dari belakang, tidak dari depan, tidak untuk pamungkas');
{
  const hit = (behind: boolean, ult = false) => {
    const m = mk(), [u, t] = m.f; t.x = 0; t.face = 1; u.x = behind ? -1 : 1; u.face = behind ? 1 : -1; t.state = 'idle';
    const hp = t.hp; m.applyHit(u, t, { dmg: 100, ult }, u.x); return hp - t.hp;
  };
  const front = hit(false), back = hit(true);
  check(Math.abs(back / front - 1.2) < 1e-6, `rasio belakang/depan ${(back / front).toFixed(3)} (harus 1,2)`);
  check(Math.abs(hit(true, true) - hit(false, true)) < 1e-6, 'pamungkas tidak mendapat bonus Tikam Belakang');
  const m = mk(), [u, t] = m.f; t.x = 0; t.face = -1; u.x = -1; u.ambush = 1; const hp = t.hp; m.applyHit(u, t, { dmg: 100 }, u.x);
  check(Math.abs((hp - t.hp) / front - 1.2) < 1e-6 && u.ambush === 0, 'setelah Langkah Bayangan: serangan pertama dihitung Tikam Belakang lalu habis');
}

console.log('3) Berdarah: tidak menumpuk, tidak mengalahkan lawan');
{
  const m = mk(), [, t] = m.f; t.hp = 20; m.applyHit(m.f[0], t, { dmg: 0, fx: { bleed: 3 }, stun: 0 }, 0); m.applyHit(m.f[0], t, { dmg: 0, fx: { bleed: 3 }, stun: 0 }, 0);
  check(t.bleed === 3, 'durasi berdarah tidak menumpuk (' + t.bleed + ')');
  run(m, 4); check(t.hp >= 1 && t.state !== 'ko' && m.phase === 'fight', `berdarah tidak mengalahkan lawan (HP ${t.hp.toFixed(1)})`);
  const m2 = mk(), t2 = m2.f[1], h0 = t2.hp; m2.applyHit(m2.f[0], t2, { dmg: 0, fx: { bleed: 3 }, stun: 0 }, 0); run(m2, 3.2); check(h0 - t2.hp > 20 && h0 - t2.hp < 50, `damage berdarah 3 dtk = ${(h0 - t2.hp).toFixed(1)}`);
}

console.log('4) Seribu Bayangan: kena dalam jangkauan, luput di luar ±5 m, tidak bisa ditangkis');
{
  const ult = (gap: number, block: boolean) => {
    const m = mk(), [u, t] = m.f; u.x = -gap / 2; t.x = gap / 2; u.face = 1; t.face = -1; u.energy = 100;
    let n = 0; const inp = { ...NO, ult: true }, binp = { ...NO, block };
    for (; n < 240 && m.phase === 'fight'; n++) m.step(DT, n < 3 ? inp : NO, binp);
    return { dmg: T.hp - t.hp, ux: u.x, lim: Math.abs(u.x) <= W };
  };
  const a = ult(3, false), b = ult(3, true), c = ult(7, false);
  check(a.dmg > 230, `jarak 3 m (lawan Terrok, pertahanan tinggi): damage ${a.dmg.toFixed(0)}`);
  check(Math.abs(b.dmg - a.dmg) < a.dmg * .05, `lawan menangkis: damage tetap ${b.dmg.toFixed(0)} (tidak bisa ditangkis)`);
  check(c.dmg < 1, `jarak 7 m: luput (damage ${c.dmg.toFixed(0)})`);
  check(a.lim && b.lim, 'Umbra tetap di dalam arena selama pamungkas');
}

console.log('5) Semua jurus Umbra bisa dikeluarkan tanpa galat');
{
  const m = mk(), [u, t] = m.f; u.x = -1; t.x = 1;
  for (const id of Object.keys(U.moves)) { u.state = 'idle'; u.startMove(U.moves[id], m); for (let i = 0; i < 120; i++) m.step(DT, NO, NO); }
  check(true, 'jurus');
  // kombo L-L-L sungguhan: penutup memindahkan Umbra ke belakang lawan dan kena Tikam Belakang
  const k = mk(), [a, d] = k.f; a.x = -.6; d.x = .6; k.events.length = 0;
  for (let i = 0; i < 90; i++) k.step(DT, { ...NO, atk: i % 12 === 0 }, NO);
  check(a.x > d.x, `L-L-L: Umbra di belakang lawan (Umbra ${a.x.toFixed(2)}, lawan ${d.x.toFixed(2)})`);
  check(k.events.some(e => e.t === 'blink') && k.events.some(e => e.t === 'backstab'), 'L-L-L: event teleport & Tikam Belakang muncul');
}

const N = Number(process.argv[2] || 60);
console.log(`6) Rasio menang Umbra vs tiap karakter, bot Mahir lawan bot Mahir, ${N} pertandingan per pasangan`);
const L = BOT_LEVELS.find(l => l.id === 'mahir')!, rates: string[] = [], all: number[] = [];
for (const o of CHARS.filter(c => c.id !== 'umbra')) {
  let win = 0, played = 0;
  for (let g = 0; g < N; g++) {
    const side = g % 2, a = ARENAS[g % ARENAS.length];
    const m = new Match({ p1: side ? o : U, p2: side ? U : o, arena: a, pure: false });
    const b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 60 * 60 * 6 && m.phase !== 'over'; i++) m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m));
    if (m.phase === 'over') { played++; if ((m.winner === 0 && !side) || (m.winner === 1 && side)) win++; }
    m.events.length = 0;
  }
  const r = win / Math.max(1, played); rates.push(`${o.name} ${(r * 100).toFixed(0)}%`); all.push(r);
}
console.log('   ' + rates.join(' · '));
// catatan: per pasangan sangat dipengaruhi tabel elemen & gaya bot (karakter lama pun 3–95%); yang dijaga adalah rata-ratanya
const avg = all.reduce((a, b) => a + b, 0) / all.length; console.log(`   rata-rata ${(avg * 100).toFixed(0)}%`);
if (N >= 100) check(avg >= .45 && avg <= .55, `rata-rata rasio menang ${(avg * 100).toFixed(0)}% di luar 45–55%`);
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
