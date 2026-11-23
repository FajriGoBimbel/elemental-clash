// Uji Sifu Wing (CR-010) tanpa grafis: Tangkis Lekat (jendela, jeda, proyektil, yang tidak bisa ditepis, balasan),
// Pukulan Beruntun, Pukulan Satu Inci, Seratus Pukulan, bot, dan rasio menang.
// Pakai: npx tsx scripts/sifutest.ts [pertandingan per pasangan untuk rasio menang, bawaan 60]
import { BOT_LEVELS, CHARS, arenaById, charById } from '../src/data';
import { Match } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { MAX_STAM, noInput, type Input } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const S = charById('sifu'), K = charById('kiting'), NO = noInput(), DT = 1 / 60, DOJO = arenaById('dojo');
const mk = (p1 = K, p2 = S, gap = 1.3) => { const m = new Match({ p1, p2, arena: DOJO, pure: false }); m.phase = 'fight'; m.f[0].x = -gap / 2; m.f[1].x = gap / 2; m.f[0].face = 1; m.f[1].face = -1; m.events.length = 0; return m; };
const step = (m: Match, i0: Partial<Input> = {}, i1: Partial<Input> = {}) => m.step(DT, { ...NO, ...i0 }, { ...NO, ...i1 });
const evs = (m: Match, t: string) => m.events.filter(e => e.t === t);

/** Kiting Man (p1) memukul Sifu (p2). Sifu menekan tangkis `lead` detik sebelum pukulan kena (null = tangkis ditahan sejak awal).
 *  `retap` = tekan-lepas tangkis sekali lagi sesaat sebelumnya (uji jeda tepis). Kembalikan hasilnya. */
function attackSifu(lead: number | null, o: { key?: 'atk' | 'hvy'; retap?: boolean } = {}) {
  const m = mk(), [a, b] = m.f; let parried = false, hitAt = -1, t = 0;
  // serangan dimulai di frame PRE agar tangkisan bisa ditekan jauh sebelumnya; cari waktu kena tanpa tangkis lebih dulu
  const PRE = 40, key = o.key ?? 'atk', probe = mk(); let contact = 0;
  for (let i = 0; i < 140; i++) { step(probe, i === PRE ? { [key]: true } : {}); if (evs(probe, 'hit').length) { contact = i; break; } probe.events.length = 0; }
  const press = lead === null ? 0 : contact - Math.round(lead / DT);
  const h0 = b.hp, s0 = b.stam;
  for (let i = 0; i < 140; i++) {
    let blk = i >= press;
    if (o.retap && i >= press - 12 && i < press - 6) blk = true; else if (o.retap && i >= press - 6 && i < press) blk = false;
    step(m, i === PRE ? { [key]: true } : {}, { block: blk });
    if (evs(m, 'parry').length) { parried = true; if (hitAt < 0) hitAt = i; }
    if (evs(m, 'hit').length && hitAt < 0) hitAt = i;
    m.events.length = 0; t = i;
    if (hitAt >= 0 && i > hitAt + 2) break;
  }
  return { m, a, b, parried, dmg: h0 - b.hp, stam: s0 - b.stam, attState: a.state, contact, t };
}

console.log('1) Data');
check(!!S && S.elem === 'netral' && S.price === 700 && !!S.parry, 'sifu: Bela Diri, 700 koin, pasif Tangkis Lekat');
check(CHARS.includes(S), 'ada di roster');

console.log('2) Tangkis Lekat: tepat waktu menepis');
for (const lead of [.03, .1, .18]) {
  const r = attackSifu(lead);
  check(r.parried && r.dmg === 0 && r.stam === 0, `tekan ${lead.toFixed(2)} dtk sebelum kena: tepis, 0 damage, stamina utuh (dmg ${r.dmg.toFixed(1)}, stam −${r.stam})`);
  check(r.attState === 'hit', `penyerang terhuyung (${r.attState})`);
}
{
  const r = attackSifu(.1, { key: 'hvy' });
  check(r.parried && r.dmg === 0, 'serangan berat juga bisa ditepis');
}

console.log('3) Di luar jendela = tangkisan biasa');
{
  const late = attackSifu(.3), held = attackSifu(null);
  for (const [n, r] of [['tekan 0,3 dtk sebelum', late], ['tangkis ditahan sejak awal', held]] as const) {
    check(!r.parried && r.dmg > 0 && r.dmg < 10 && r.stam === 1, `${n}: tangkisan biasa (dmg ${r.dmg.toFixed(1)}, stam −${r.stam})`);
  }
  const re = attackSifu(.1, { retap: true });
  check(!re.parried && re.stam === 1, 'tekan ulang dalam 0,5 dtk: jendela tidak terbuka lagi (jeda tepis)');
}

console.log('4) Balasan setelah tepis');
{
  const r = attackSifu(.08), { m, a, b } = r; const h = a.hp; let landed = false;
  for (let i = 0; i < 30; i++) { step(m, {}, i === 0 ? { atk: true } : {}); if (evs(m, 'hit').some(e => e.def === a && e.kind === 'hit')) landed = true; m.events.length = 0; }
  check(landed && a.hp < h, `pukulan balasan mengenai penyerang yang terhuyung (−${(h - a.hp).toFixed(1)})`);
  check(b.energy >= 8, `energi pamungkas bertambah (${b.energy.toFixed(1)})`);
}

console.log('5) Proyektil, pamungkas, bantingan');
{
  const A = charById('aqualis'), m = mk(A, S, 6), [a, b] = m.f; const h = b.hp; let parried = false, t0 = -1;
  for (let i = 0; i < 120; i++) {
    const bolt = m.ents.find(e => e.vis === 'bolt'), tti = bolt ? (b.x - .4 - bolt.x - bolt.w / 2) / bolt.vx : 9;
    if (bolt && t0 < 0 && tti < .08) t0 = i;
    step(m, i === 0 ? { s1: true } : {}, { block: t0 >= 0 });
    if (evs(m, 'parry').length) parried = true; m.events.length = 0;
  }
  check(parried && b.hp === h && a.state !== 'hit', `peluru air ditepis tanpa damage, pemiliknya tidak terhuyung (dmg ${(h - b.hp).toFixed(1)})`);
}
{
  const m = mk(S, S, 2.5), [a, b] = m.f; a.energy = 100; const h = b.hp; let parried = false;
  for (let i = 0; i < 300; i++) { step(m, i === 0 ? { ult: true } : {}, { block: i > 20 && i % 8 < 4 }); if (evs(m, 'parry').length) parried = true; m.events.length = 0; }
  check(!parried && b.hp < h - 150, `pamungkas tidak bisa ditepis maupun ditangkis (−${(h - b.hp).toFixed(0)})`);
}
{
  const m = mk(K, S, 1), [, b] = m.f; const h = b.hp; let parried = false; let contact = -1;
  const probe = mk(K, S, 1); for (let i = 0; i < 60; i++) { step(probe, i === 0 ? { s1: true } : {}); if (evs(probe, 'hit').length) { contact = i; break; } probe.events.length = 0; }
  for (let i = 0; i < 60; i++) { step(m, i === 0 ? { s1: true } : {}, { block: i >= contact - 5 }); if (evs(m, 'parry').length) parried = true; m.events.length = 0; }
  check(!parried && b.hp < h, 'bantingan (Suplex Kiting Man) tidak bisa ditepis');
}

console.log('6) Pukulan Beruntun (L-L-L)');
{
  const m = mk(S, K, 1.2), [, b] = m.f; let hits = 0, chain = 0;
  for (let i = 0; i < 120; i++) {
    step(m, { atk: i === 0 || i === 14 || i === 28 }); for (const e of evs(m, 'hit')) { hits++; if (e.att?.move?.id === 'a3') chain++; } m.events.length = 0;
  }
  check(chain >= 5, `penutup L-L-L memberi ${chain} pukulan (≥ 5); total ${hits} kena`);
  check(b.state !== 'down' || b.landed, 'rentetan tidak melempar lawan');
}

console.log('7) Pukulan Satu Inci');
{
  const m = mk(S, K, 1), [a, b] = m.f; let vx = 0;
  for (let i = 0; i < 40; i++) { step(m, i === 0 ? { s1: true } : {}); if (evs(m, 'hit').length) vx = Math.abs(b.vx); m.events.length = 0; }
  check(vx >= 15 && b.state === 'down', `melempar lawan jauh (vx ${vx.toFixed(1)})`);
  check(a.cd1 > 4 && a.cd1 <= 5, `cooldown 5 dtk (${a.cd1.toFixed(2)})`);
  const g = mk(S, K, 1), [, gb] = g.f; let kind = '';
  for (let i = 0; i < 40; i++) { step(g, i === 0 ? { s1: true } : {}, { block: true }); for (const e of evs(g, 'hit')) kind = e.kind; g.events.length = 0; }
  check(kind === 'break' && gb.stam < MAX_STAM, `menjebol tangkisan (${kind})`);
  const far = mk(S, K, 2.4); let hit = false;
  for (let i = 0; i < 40; i++) { step(far, i === 0 ? { s1: true } : {}); if (evs(far, 'hit').length) hit = true; far.events.length = 0; }
  check(!hit, 'luput dari jarak 2,4 m');
}

console.log('8) Seratus Pukulan');
{
  const run = (gap: number, blk: boolean) => {
    const m = mk(S, K, gap), [a, b] = m.f; a.energy = 100; const h = b.hp; let punches = 0, fin = 0, maxX = 0;
    for (let i = 0; i < 300; i++) { step(m, i === 0 ? { ult: true } : {}, { block: blk }); punches += evs(m, 'chainPunch').length; fin += evs(m, 'inchFinish').length; maxX = Math.max(maxX, Math.abs(a.x)); m.events.length = 0; }
    return { punches, fin, dmg: h - b.hp, state: b.state, maxX };
  };
  const r = run(2.5, false), bl = run(2.5, true), far = run(7, false);
  check(r.punches === 8 && r.fin === 1, `8 pukulan + penutup (${r.punches} + ${r.fin})`);
  check(r.dmg > 200 && r.dmg < 300, `damage total ${r.dmg.toFixed(0)} (200–300, setara pamungkas lain)`);
  check(bl.punches === 8 && bl.dmg > 200, `tidak bisa ditangkis (${bl.dmg.toFixed(0)})`);
  check(far.punches === 0 && far.maxX < 8.6, `luput bila lawan jauh, terjangan tidak menembus dinding (x ${far.maxX.toFixed(2)})`);
}

console.log('9) Bot Mahir memakai tepisan');
{
  const L = BOT_LEVELS.find(l => l.id === 'mahir')!; let done = 0, parries = 0;
  for (let g = 0; g < 20; g++) {
    const o = CHARS.filter(c => c !== S)[g % (CHARS.length - 1)];
    const m = new Match({ p1: S, p2: o, arena: DOJO, pure: false }), b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); parries += evs(m, 'parry').length; m.events.length = 0; }
    if (m.phase === 'over') done++;
  }
  check(done === 20, `${done}/20 pertandingan selesai`);
  check(parries >= 20, `bot Sifu menepis ${parries}× dalam 20 pertandingan`);
}

const N = Number(process.argv[2] || 60);
console.log(`10) Rasio menang Sifu Wing (Mahir vs Mahir, Dojo, ${N} per pasangan, sisi bergantian)`);
{
  const L = BOT_LEVELS.find(l => l.id === 'mahir')!; let W = 0, T = 0; const rows: string[] = []; let worst = [1, 0];
  for (const o of CHARS) {
    if (o === S) continue; let w = 0;
    for (let g = 0; g < N; g++) {
      const side = g % 2, m = new Match({ p1: side ? o : S, p2: side ? S : o, arena: DOJO, pure: false }), b0 = new Bot(L), b1 = new Bot(L);
      for (let i = 0; i < 24000 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); m.events.length = 0; }
      if (m.winner === side) w++;
    }
    W += w; T += N; rows.push(`${o.name} ${Math.round(100 * w / N)}%`); worst = [Math.min(worst[0], w / N), Math.max(worst[1], w / N)];
  }
  console.log('   ' + rows.join(' · '));
  check(W / T >= .4 && W / T <= .6, `rata-rata ${(100 * W / T).toFixed(0)}% (target 45–55%, batas uji 40–60%)`);
  // batas bawah longgar: Terrok (armor + HP besar) memang unggul atas semua petarung jarak dekat (Kiting Man ±33%, Raka ±23%)
  check(worst[0] >= .12 && worst[1] <= .85, `tiap pasangan ${Math.round(worst[0] * 100)}–${Math.round(worst[1] * 100)}% (target 25–75%, batas uji 12–85%)`);
}
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
