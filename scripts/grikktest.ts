// Uji karakter Grikk (CR-004) tanpa grafis: racun bertingkat, penangkal dash, hurtbox per ukuran, Bom Racun,
// Gerombolan Goblin di 7 arena, serangan udara ganda, dan rasio menang bot Mahir.
// Pakai: npx tsx scripts/grikktest.ts [jumlah pertandingan per pasangan, bawaan 60]
import { ARENAS, BOT_LEVELS, CHARS, charById } from '../src/data';
import { Match, W, RING } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { MAX_STAM, noInput } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const G = charById('grikk'), T = charById('terrok'), NO = noInput(), DT = 1 / 60;
const mk = (arena = 'dojo', p1 = G, p2 = T) => { const m = new Match({ p1, p2, arena: ARENAS.find(a => a.id === arena)!, pure: false }); m.phase = 'fight'; m.events.length = 0; return m; };
const run = (m: Match, s: number, i0 = NO, i1 = NO) => { for (let i = 0; i < Math.round(s * 60); i++) m.step(DT, i0, i1); };
const poison = (m: Match, n: number) => { for (let i = 0; i < n; i++) m.applyHit(m.f[0], m.f[1], { dmg: 0, soft: true, fx: { poison: 1 } }, m.f[0].x); };

console.log('1) Racun bertingkat');
{
  const m = mk(), t = m.f[1]; poison(m, 5);
  check(t.poison === 3, `tingkat maks. 3 (${t.poison})`);
  const h0 = t.hp; run(m, 4.05); const d = h0 - t.hp;
  check(d >= 60 && d <= 70, `tingkat 3 selama 4 dtk: damage ${d.toFixed(1)} (60–70)`);
  check(t.poison === 0, 'racun habis setelah 4 dtk');
  const m2 = mk(), t2 = m2.f[1]; t2.hp = 10; poison(m2, 3); run(m2, 4.2);
  check(t2.hp >= 1 && m2.phase === 'fight', `racun tidak mengalahkan lawan (HP ${t2.hp.toFixed(1)})`);
  const m3 = mk(), t3 = m3.f[1]; poison(m3, 1); run(m3, 3); poison(m3, 1); check(Math.abs(t3.poisonT - 4) < .02, 'durasi diperbarui saat tingkat bertambah');
  // pemulihan stamina: tingkat 3 = separuh
  const regen = (lv: number) => { const r = mk(), f = r.f[1]; f.stam = 0; f.stamWait = 0; poison(r, lv); run(r, 1); return f.stam; };
  check(Math.abs(regen(3) / regen(2) - .5) < .02, `tingkat 3 memperlambat pemulihan stamina separuh (${regen(3).toFixed(2)} vs ${regen(2).toFixed(2)})`);
}

console.log('2) Penangkal: dash berarah menurunkan 1 tingkat, kebal di tempat tidak');
{
  const m = mk(), t = m.f[1]; poison(m, 3); t.stam = MAX_STAM;
  m.step(DT, NO, { ...NO, dash: true, mx: 1 }); check(t.poison === 2, `dash berarah: 3 → ${t.poison}`);
  const m2 = mk(), t2 = m2.f[1]; poison(m2, 3); t2.stam = MAX_STAM;
  m2.step(DT, NO, { ...NO, dash: true }); check(t2.poison === 3, `kebal di tempat: tetap ${t2.poison}`);
}

console.log('3) Hurtbox per ukuran');
{
  const m = mk('dojo', G, T), [g, t] = m.f;
  check(Math.abs(g.hurtH - 1.7 * .74) < 1e-9, `Grikk berdiri ${g.hurtH.toFixed(2)} m`);
  for (const c of CHARS.filter(c => c.id !== 'grikk')) { const x = mk('dojo', c, T).f[0], h = 1.7 * (c.size ?? 1); check(Math.abs(x.hurtH - h) < 1e-9, `${c.name} ${h.toFixed(2)} m (${x.hurtH})`); }
  t.x = g.x + .8; t.face = -1; void t;
}

console.log('4) Bom Racun: botol melengkung lalu awan racun 2,5 dtk');
{
  const m = mk(), [g, t] = m.f; g.x = -3; t.x = 1.5; g.face = 1; t.state = 'idle';
  m.spawn('poisonBomb', g, t); let cloud = false, landX = 0;
  for (let i = 0; i < 120; i++) { m.step(DT, NO, NO); const c = m.ents.find(e => e.vis === 'cloud'); if (c && !cloud) { cloud = true; landX = c.x; } }
  check(cloud, 'awan racun muncul');
  check(landX - g.x > 3 && landX - g.x < 5.5, `jarak lempar ${(landX - g.x).toFixed(1)} m (±4)`);
  check(t.poison >= 2, `lawan di dalam awan mendapat racun (tingkat ${t.poison})`);
  run(m, 3); check(!m.ents.some(e => e.vis === 'cloud'), 'awan hilang setelah 2,5 dtk');
}

console.log('5) Gerombolan Goblin di 7 arena');
for (const a of ARENAS) {
  const m = mk(a.id), [g, t] = m.f; g.x = -3; t.x = 2; g.face = 1; g.energy = 100; const lim = m.ringOut ? RING : W;
  let maxN = 0, outside = false, n = 0; const t0 = performance.now(); void t0;
  for (; n < 60 * 4; n++) {
    m.step(DT, n < 2 ? { ...NO, ult: true } : NO, NO);
    const gs = m.ents.filter(e => e.vis === 'goblin'); maxN = Math.max(maxN, gs.length);
    if (gs.some(e => Math.abs(e.x) > lim)) outside = true;
    if (n > 60 * 1.6 && !gs.length) break;
  }
  const spawned = m.events.filter(e => e.t === 'ent' && e.e.vis === 'goblin').length;
  check(spawned === 5, `${a.id}: 5 minion muncul (${spawned})`);
  check(!outside, `${a.id}: minion tidak keluar arena`);
  check(n / 60 <= 2 + 1.0 + .35, `${a.id}: selesai ${(n / 60).toFixed(2)} dtk setelah tombol (termasuk jeda sinematik 1 dtk)`);
  check(t.poison === 3, `${a.id}: lawan mendapat racun tingkat 3 (${t.poison})`);
  void maxN;
}
{
  const m = mk(), [g, t] = m.f; g.x = -3; t.x = 2; g.face = 1; g.energy = 100; t.stam = MAX_STAM;
  for (let n = 0; n < 240; n++) m.step(DT, n < 2 ? { ...NO, ult: true } : NO, { ...NO, block: true });
  check(t.stam < MAX_STAM, `ditangkis menguras stamina (${t.stam.toFixed(2)})`);
}

console.log('6) Serangan udara ganda');
{
  const m = mk(), g = m.f[0]; g.x = -3; m.f[1].x = 4;
  let air = 0; for (let i = 0; i < 70; i++) { m.step(DT, { ...NO, up: i === 0, hvy: i === 6, atk: i === 36 }, NO); if (m.events.some(e => e.t === 'move' && e.f === g && e.mv.air)) air++; m.events.length = 0; }
  check(air === 2, `Grikk menyerang 2× dalam satu lompatan (${air})`);
  const m2 = mk('dojo', T, G), k = m2.f[0]; k.x = -3; m2.f[1].x = 4;
  let air2 = 0; for (let i = 0; i < 70; i++) { m2.step(DT, { ...NO, up: i === 0, hvy: i === 6, atk: i === 36 }, NO); if (m2.events.some(e => e.t === 'move' && e.f === k && e.mv.air)) air2++; m2.events.length = 0; }
  check(air2 === 1, `karakter lain tetap 1× (${air2})`);
}

console.log('7) Semua jurus Grikk bisa dikeluarkan tanpa galat');
{ const m = mk(), [g, t] = m.f; g.x = -1; t.x = 1; for (const id of Object.keys(G.moves)) { g.state = 'idle'; g.startMove(G.moves[id], m); run(m, 2); } check(true, 'jurus'); }

const N = Number(process.argv[2] || 60);
console.log(`8) Rasio menang Grikk vs tiap karakter, bot Mahir lawan bot Mahir, ${N} pertandingan per pasangan`);
const L = BOT_LEVELS.find(l => l.id === 'mahir')!, rates: string[] = [], all: number[] = [];
for (const o of CHARS.filter(c => c.id !== 'grikk')) {
  let win = 0, played = 0;
  for (let g = 0; g < N; g++) {
    const side = g % 2, m = new Match({ p1: side ? o : G, p2: side ? G : o, arena: ARENAS[g % ARENAS.length], pure: false });
    const b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); m.events.length = 0; }
    if (m.phase === 'over') { played++; if (m.winner === (side ? 1 : 0)) win++; }
  }
  const r = win / Math.max(1, played); rates.push(`${o.name} ${(r * 100).toFixed(0)}%`); all.push(r);
}
console.log('   ' + rates.join(' · '));
const avg = all.reduce((a, b) => a + b, 0) / all.length; console.log(`   rata-rata ${(avg * 100).toFixed(0)}%`);
if (N >= 100) {
  check(avg >= .45 && avg <= .55, `rata-rata rasio menang ${(avg * 100).toFixed(0)}% di luar 45–55%`);
  all.forEach((r, i) => check(r >= .25 && r <= .75, `pasangan ${rates[i]} di luar 25–75%`));
}
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
