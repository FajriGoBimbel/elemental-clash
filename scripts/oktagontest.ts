// Uji arena Oktagon (CR-009) tanpa grafis: Benturan Pagar (damage, pantulan, sekali per serangan, pemicu),
// mode murni & arena lain, K.O. karena benturan, dan pertandingan bot. Pakai: npx tsx scripts/oktagontest.ts
import { BOT_LEVELS, CHARS, arenaById, charById } from '../src/data';
import { Match, W } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { noInput, type Input } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const K = charById('kiting'), T = charById('terrok'), NO = noInput(), DT = 1 / 60;
const mk = (arena = 'oktagon', pure = false, p2 = K) => { const m = new Match({ p1: K, p2, arena: arenaById(arena), pure }); m.phase = 'fight'; m.events.length = 0; return m; };
const step = (m: Match, i0: Partial<Input> = {}, i1: Partial<Input> = {}) => m.step(DT, { ...NO, ...i0 }, { ...NO, ...i1 });
const LAUNCH = { dmg: 30, kb: [11, 6] as [number, number], launch: true, strong: true };
/** lempar petarung 2 ke pagar sisi `side`; kembalikan hasil 1,2 dtk sesudahnya */
const throwAt = (side: number, o: { arena?: string; pure?: boolean; spec?: any; p2?: typeof K; d?: number } = {}) => {
  const m = mk(o.arena, o.pure, o.p2), [a, b] = m.f; b.x = side * (W - (o.d ?? 2.5)); a.x = b.x - side * 1.2; a.face = side; b.face = -side;
  const h0 = b.hp; m.applyHit(a, b, o.spec ?? LAUNCH, a.x); const h1 = b.hp;
  let slams = 0, minX = 99, vxAfter = 0, vyAfter = 0;
  for (let i = 0; i < 72; i++) {
    step(m);
    for (const e of m.events) if (e.t === 'cageSlam') { slams++; vxAfter = b.vx; vyAfter = b.vy; check(e.side === side && e.f === b, 'event cageSlam: sisi & petarung benar'); }
    m.events.length = 0; minX = Math.min(minX, Math.abs(b.x - side * (W - .45)));
  }
  return { m, b, hitDmg: h0 - h1, extra: h1 - b.hp, slams, vxAfter, vyAfter, endX: b.x };
};

console.log('1) Data arena');
const O = arenaById('oktagon');
check(!!O && O.elem === null && O.price === 300, 'oktagon: netral, 300 koin');

console.log('2) Benturan Pagar kiri & kanan');
for (const side of [-1, 1]) {
  const r = throwAt(side);
  check(r.slams === 1, `sisi ${side}: tepat satu benturan (${r.slams})`);
  check(Math.abs(r.extra - 25 / K.def) < 1e-6, `sisi ${side}: damage tambahan ${r.extra.toFixed(1)} (25)`);
  check(r.vxAfter * side < -3 && r.vyAfter >= 6, `sisi ${side}: memantul ke tengah (vx ${r.vxAfter.toFixed(1)}, vy ${r.vyAfter.toFixed(1)})`);
  check(Math.abs(r.endX) < W - .6, `sisi ${side}: berakhir menjauh dari pagar (x ${r.endX.toFixed(2)})`);
}
{
  const r = throwAt(1, { p2: T });
  check(Math.abs(r.extra - 25 / T.def) < 1e-6, `dibagi pertahanan: Terrok ${r.extra.toFixed(1)}`);
}

console.log('3) Tidak memicu');
check(throwAt(1, { pure: true }).slams === 0, 'mode murni: tanpa benturan');
check(throwAt(1, { arena: 'dojo' }).slams === 0 && throwAt(1, { arena: 'kota' }).slams === 0, 'arena lain: tanpa benturan');
check(throwAt(1, { spec: { dmg: 20, kb: [9, 0] } }).slams === 0, 'pukulan dorong biasa (tidak terlempar): tanpa benturan');
check(throwAt(1, { d: 7, spec: { dmg: 20, kb: [3, 6], launch: true } }).slams === 0, 'terlempar pelan & jauh dari pagar: tanpa benturan');
{
  const m = mk(), [, b] = m.f; b.x = W - 2; let slams = 0;
  for (let i = 0; i < 120; i++) { step(m, {}, { mx: 1, dash: i === 10 }); slams += m.events.filter(e => e.t === 'cageSlam').length; m.events.length = 0; }
  check(slams === 0 && b.x <= W - .45 + 1e-9, 'berjalan / dash ke pagar: tanpa benturan, tertahan pagar');
}

console.log('4) Sekali per serangan, lalu bisa dikejar');
{
  const r = throwAt(1);
  check(r.slams === 1, 'pantulan kedua dari serangan yang sama tidak memberi damage');
  const m = mk(), [a, b] = m.f; let n = 0;
  for (let k = 0; k < 3; k++) { b.x = W - 2; b.y = 0; b.state = 'idle'; b.landed = true; b.inv = 0; b.vx = b.vy = 0; a.x = b.x - 1.2; a.face = 1; m.applyHit(a, b, LAUNCH, a.x); for (let i = 0; i < 90; i++) { step(m); n += m.events.filter(e => e.t === 'cageSlam').length; m.events.length = 0; } }
  check(n === 3, `serangan baru memicu benturan baru (${n}/3)`);
}

console.log('5) K.O. karena benturan');
{
  const m = mk(), [a, b] = m.f; b.x = W - 2.5; a.x = b.x - 1.2; a.face = 1; b.hp = 30;
  m.applyHit(a, b, { ...LAUNCH, dmg: 10 }, a.x); for (let i = 0; i < 90 && m.phase === 'fight'; i++) step(m);
  check(b.hp === 0 && m.phase !== 'fight', `K.O. (hp ${b.hp.toFixed(1)}, fase ${m.phase})`);
}

console.log('6) Pertandingan bot Mahir di Oktagon selesai normal');
{
  const L = BOT_LEVELS.find(l => l.id === 'mahir')!; let done = 0, slams = 0;
  for (let g = 0; g < 20; g++) {
    const m = new Match({ p1: CHARS[g % CHARS.length], p2: CHARS[(g * 3 + 1) % CHARS.length], arena: O, pure: false }), b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); slams += m.events.filter(e => e.t === 'cageSlam').length; m.events.length = 0; }
    if (m.phase === 'over') done++;
  }
  check(done === 20, `${done}/20 pertandingan selesai`); check(slams > 0, 'benturan terjadi dalam pertandingan bot');
  console.log(`   ${slams} benturan pagar dalam 20 pertandingan`);
}
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
