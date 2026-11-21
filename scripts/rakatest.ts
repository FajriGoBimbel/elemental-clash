// Uji karakter Raka (CR-005) tanpa grafis: lompat ganda, pantulan dinding, pisau lempar & tanda, Serangan Atap,
// Selip Rendah, Injak Tikam, dan rasio menang bot Mahir. Pakai: npx tsx scripts/rakatest.ts [pertandingan per pasangan, bawaan 60]
import { ARENAS, BOT_LEVELS, CHARS, charById } from '../src/data';
import { Match, W, RING } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { MAX_STAM, noInput, type Input } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const R = charById('raka'), T = charById('terrok'), NO = noInput(), DT = 1 / 60;
const mk = (arena = 'dojo', p1 = R, p2 = T) => { const m = new Match({ p1, p2, arena: ARENAS.find(a => a.id === arena)!, pure: false }); m.phase = 'fight'; m.events.length = 0; return m; };
const step = (m: Match, i0: Partial<Input> = {}, i1: Partial<Input> = {}) => m.step(DT, { ...NO, ...i0 }, { ...NO, ...i1 });

console.log('1) Lompat ganda: sekali per lompatan, terisi lagi saat mendarat');
{
  const m = mk(), r = m.f[0]; r.x = -3; m.f[1].x = 5;
  const ev = () => m.events.filter(e => e.t === 'airJump' && e.f === r).length;
  step(m, { up: true }); for (let i = 0; i < 10; i++) step(m);
  step(m, { up: true }); for (let i = 0; i < 5; i++) step(m); step(m, { up: true }); for (let i = 0; i < 5; i++) step(m);
  check(ev() === 1, `hanya 1 lompat ganda per lompatan (${ev()})`);
  for (let i = 0; i < 120 && r.state !== 'idle'; i++) step(m);
  step(m, { up: true }); for (let i = 0; i < 10; i++) step(m); step(m, { up: true }); step(m);
  check(ev() === 2, 'jatah terisi lagi setelah mendarat');
  const k = mk('dojo', T, R), t = k.f[0]; step(k, { up: true }); for (let i = 0; i < 10; i++) step(k); const vy = t.vy; step(k, { up: true });
  check(t.vy < vy, 'karakter lain tidak bisa lompat ganda');
}

console.log('2) Pantulan dinding: 100× per arena berdinding, tidak keluar/tersangkut; tidak aktif di Puncak Awan');
for (const a of ARENAS) {
  let bounces = 0, out = false, stuck = 0, refill = true;
  for (let k = 0; k < 100; k++) {
    const m = mk(a.id), r = m.f[0], side = k % 2 ? 1 : -1; m.f[1].x = 0; r.x = side * (W - 1.6); r.face = side;
    step(m, { up: true, mx: side }); for (let i = 0; i < 12; i++) step(m, { mx: side });
    for (let i = 0; i < 10; i++) step(m, { mx: side });
    const n0 = m.events.filter(e => e.t === 'wallJump').length; step(m, { up: true });
    const did = m.events.filter(e => e.t === 'wallJump').length > n0; if (did) { bounces++; if (r.jumps !== 1) refill = false; }
    for (let i = 0; i < 90; i++) { step(m); if (Math.abs(r.x) > W) out = true; }
    if (r.state === 'jump' && r.y > 0) stuck++;
  }
  if (a.id === 'awan') check(bounces === 0, `awan: pantulan tidak aktif (${bounces})`);
  else { check(bounces === 100, `${a.id}: memantul ${bounces}/100`); check(refill, `${a.id}: jatah lompat ganda terisi saat memantul`); }
  if (a.id !== 'awan') check(!out && stuck === 0, `${a.id}: tidak keluar arena / tersangkut (keluar ${out}, tersangkut ${stuck})`); // Puncak Awan tanpa dinding: terdorong ke tepi = ring-out (wajar)
}

console.log('3) Pisau Lempar & tanda');
{
  const m = mk(), [r, t] = m.f; r.x = -4; t.x = 3; r.face = 1;
  m.spawn('knife', r, t); for (let i = 0; i < 30; i++) step(m);
  check(t.mark > 2.4 && t.mark <= 3, `lawan ditandai (${t.mark.toFixed(2)} dtk)`);
  const hit = (mark: boolean) => { const k = mk(), [a, d] = k.f; a.x = 0; d.x = 1; d.state = 'idle'; d.mark = mark ? 2 : 0; const h = d.hp; k.applyHit(a, d, { dmg: 100 }, a.x); return [h - d.hp, d.mark] as const; };
  const [plain] = hit(false), [boost, left] = hit(true);
  check(Math.abs(boost / plain - 1.15) < 1e-6 && left === 0, `+15% tepat sekali lalu tanda hilang (×${(boost / plain).toFixed(3)})`);
  const k = mk(), [a] = k.f; a.x = -3; k.f[1].x = 4; step(k, { up: true }); for (let i = 0; i < 8; i++) step(k); step(k, { s1: true }); for (let i = 0; i < 20; i++) step(k);
  check(k.events.some(e => e.t === 'ent' && e.e.vis === 'knife'), 'pisau bisa dilempar di udara');
}

console.log('4) Serangan Atap di 7 arena: diam, dash keluar, menangkis');
for (const a of ARENAS) {
  const run = (o: Partial<Input>, t0 = 0) => {
    const m = mk(a.id), [r, t] = m.f; r.x = -2; t.x = 2; r.face = 1; r.energy = 100; t.stam = MAX_STAM; let out = false;
    for (let n = 0; n < 200; n++) { step(m, n < 2 ? { ult: true } : {}, n >= t0 && n < t0 + 3 ? o : o.block ? o : {}); if (Math.abs(r.x) > (m.ringOut ? RING : W)) out = true; }
    return { dmg: T.hp - t.hp, out, r };
  };
  const still = run({}), dash = run({ dash: true, mx: 1 }, 90), blk = run({ block: true });
  check(still.dmg > 150, `${a.id}: kena saat diam (${still.dmg.toFixed(0)})`);
  check(dash.dmg < 1, `${a.id}: dash keluar tanda menghindar (${dash.dmg.toFixed(0)})`);
  check(Math.abs(blk.dmg / still.dmg - .5) < .02, `${a.id}: ditangkis = separuh (${(blk.dmg / still.dmg).toFixed(2)})`);
  check(!still.out && !dash.out, `${a.id}: Raka tetap di dalam arena`);
  check(still.r.state !== 'fall' && still.r.cloak <= 0, `${a.id}: Raka mendarat & terlihat lagi`);
}

console.log('5) Selip Rendah lolos di bawah proyektil setinggi dada; Injak Tikam memantul');
{
  const m = mk('dojo', R, charById('voltrix')), [r, v] = m.f; r.x = -2; v.x = 4; r.face = 1;
  r.startMove(R.moves.hl, m); for (let i = 0; i < 3; i++) step(m);
  m.spawn('bolt', v, r); const h = r.hp; for (let i = 0; i < 20; i++) step(m);
  check(r.hp === h, 'baut Voltrix lewat di atas Raka yang meluncur');
  const k = mk(), [a, d] = k.f; a.x = 0; d.x = .7; a.y = 1.2; a.vy = 0; a.state = 'jump'; a.face = 1;
  a.startMove(R.moves.hvAir, k); let up = false; for (let i = 0; i < 30; i++) { step(k); if (a.vy > 8 && a.state === 'jump') up = true; }
  check(up, 'Injak Tikam yang kena memantulkan Raka ke udara');
}

console.log('6) Semua jurus Raka bisa dikeluarkan tanpa galat');
{ const m = mk(), [r, t] = m.f; r.x = -1; t.x = 1; for (const id of Object.keys(R.moves)) { r.state = 'idle'; r.startMove(R.moves[id], m); for (let i = 0; i < 150; i++) step(m); } check(true, 'jurus'); }

const N = Number(process.argv[2] || 60);
console.log(`7) Rasio menang Raka vs tiap karakter, bot Mahir lawan bot Mahir, ${N} pertandingan per pasangan`);
const L = BOT_LEVELS.find(l => l.id === 'mahir')!, rates: string[] = [], all: number[] = [];
for (const o of CHARS.filter(c => c.id !== 'raka')) {
  let win = 0, played = 0;
  for (let g = 0; g < N; g++) {
    const side = g % 2, m = new Match({ p1: side ? o : R, p2: side ? R : o, arena: ARENAS[g % ARENAS.length], pure: false });
    const b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); m.events.length = 0; }
    if (m.phase === 'over') { played++; if (m.winner === (side ? 1 : 0)) win++; }
  }
  const r = win / Math.max(1, played); rates.push(`${o.name} ${(r * 100).toFixed(0)}%`); all.push(r);
}
console.log('   ' + rates.join(' · '));
const avg = all.reduce((a, b) => a + b, 0) / all.length; console.log(`   rata-rata ${(avg * 100).toFixed(0)}%`);
if (N >= 100) { check(avg >= .45 && avg <= .55, `rata-rata ${(avg * 100).toFixed(0)}% di luar 45–55%`); all.forEach((r, i) => check(r >= .25 && r <= .75, `pasangan ${rates[i]} di luar 25–75%`)); }
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
