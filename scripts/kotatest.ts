// Uji arena Jalan Kota (CR-008) tanpa grafis: jadwal & arah Motor Ngebut, damage berdiri/menunduk/menangkis,
// lompat lolos untuk semua karakter, mode murni, dan bot Mahir menghindari motor. Pakai: npx tsx scripts/kotatest.ts [jumlah motor uji bot, bawaan 40]
import { BOT_LEVELS, CHARS, arenaById, charById } from '../src/data';
import { Match, W } from '../src/game/match';
import { Bot } from '../src/game/bot';
import { noInput, type Input } from '../src/game/fighter';

let ok = 0, bad = 0; const check = (c: boolean, m: string) => { if (c) ok++; else { bad++; console.log('  GAGAL ' + m); } };
const K = charById('kiting'), NO = noInput(), DT = 1 / 60, KOTA = arenaById('kota');
const mk = (p1 = K, p2 = K, pure = false) => { const m = new Match({ p1, p2, arena: KOTA, pure }); m.phase = 'fight'; m.events.length = 0; return m; };
const step = (m: Match, i0: Partial<Input> = {}, i1: Partial<Input> = {}) => m.step(DT, { ...NO, ...i0 }, { ...NO, ...i1 });
const motor = (m: Match) => m.ents.find(e => e.vis === 'motor');
/** maju sampai motor muncul; kembalikan arahnya */
const untilMotor = (m: Match, i1: () => Partial<Input> = () => ({})) => { for (let i = 0; i < 1200 && !motor(m); i++) step(m, {}, i1()); return motor(m); };

console.log('1) Data dan jadwal Motor Ngebut');
{
  check(!!KOTA && KOTA.elem === null && KOTA.price === 300, 'arena kota: netral, 300 koin');
  const m = mk(), warns: { t: number; dir: number }[] = [], spawns: { t: number; dir: number }[] = [];
  m.f[0].x = -6; m.f[1].x = 6;
  for (let i = 0; i < 60 * 27; i++) {
    step(m); m.time = 60; // ronde tidak habis
    for (const e of m.events) { if (e.t === 'warn' && e.kind === 'motor') warns.push({ t: m.pt, dir: e.dir }); if (e.t === 'ent' && e.e.vis === 'motor') spawns.push({ t: m.pt, dir: e.e.dir }); }
    m.events.length = 0; m.f[0].hp = m.f[1].hp = K.hp;
  }
  check(warns.length === 3 && Math.abs(warns[0].t - 5) < .05, `peringatan pertama di 5 dtk, lalu tiap 10 dtk (${warns.map(w => w.t.toFixed(1)).join(', ')})`);
  check(warns.every((w, i) => !i || Math.abs(w.t - warns[i - 1].t - 10) < .05), 'jeda 10 dtk');
  check(spawns.length === 3 && spawns.every((s, i) => Math.abs(s.t - warns[i].t - 1.5) < .05 && s.dir === warns[i].dir), 'motor muncul 1,5 dtk setelah peringatan, arah sama');
  check(warns.every((w, i) => !i || w.dir === -warns[i - 1].dir), 'arah bergantian');
  const p = mk(K, K, true); for (let i = 0; i < 60 * 12; i++) step(p);
  check(!p.events.some(e => e.t === 'warn') && !p.ents.length, 'mode murni: tanpa motor');
}

console.log('2) Kena saat berdiri, menunduk, dan menangkis');
const hit = (mode: 'stand' | 'crouch' | 'block') => {
  const m = mk(), [a, b] = m.f; a.x = -8; b.x = 2;
  const e = untilMotor(m)!; a.x = -e.dir * 8.5; b.x = 0; b.face = e.dir > 0 ? -1 : 1; // menghadap datangnya motor
  const in1 = mode === 'crouch' ? { down: true } : mode === 'block' ? { block: true } : {};
  const h = b.hp; let launched = false, gone = false;
  for (let i = 0; i < 150; i++) { step(m, {}, in1); if (b.y > .3) launched = true; if (!motor(m)) gone = true; }
  return { dmg: h - b.hp, launched, gone, dx: b.x * e.dir };
};
{
  const s = hit('stand'), c = hit('crouch'), bl = hit('block');
  check(Math.abs(s.dmg - 45 / K.def) < 1, `berdiri: ${s.dmg.toFixed(1)} damage (45)`);
  check(s.launched && s.dx > .5, `terlempar searah laju motor (${s.dx.toFixed(2)} m)`);
  check(Math.abs(c.dmg - s.dmg) < 1e-6, 'menunduk tetap terkena');
  check(bl.dmg < s.dmg * .5 && !bl.launched, `menangkis: ${bl.dmg.toFixed(1)} damage, tidak terlempar`);
  check(s.gone, 'motor hilang setelah keluar arena');
}

console.log('3) Lompat tepat waktu lolos, untuk semua karakter');
for (const c of CHARS) {
  const ok2: number[] = [];
  for (let lead = 0; lead <= .65; lead += .025) { // tekan lompat `lead` dtk sebelum motor menyentuh badan
    const m = mk(K, c), [a, b] = m.f; a.x = -8; b.x = 2;
    const e = untilMotor(m)!; a.x = -e.dir * 8.5; b.x = 0;
    const touch = (Math.abs(e.x - b.x) - (e.w / 2 + .38)) / Math.abs(e.vx), h = b.hp;
    for (let t = 0; t < 2.5; t += DT) step(m, {}, Math.abs(t - (touch - lead)) < DT / 2 ? { up: true } : {});
    if (b.hp === h) ok2.push(lead);
  }
  console.log(`   ${c.name} jump ${c.jump}: ${ok2.map(x => x.toFixed(2)).join(" ")}`);
  check(ok2.length >= 7, `${c.name}: jendela lompat ≥ 0,15 dtk: ${ok2.length ? ok2[0].toFixed(2) + '–' + ok2[ok2.length - 1].toFixed(2) : '-'} dtk sebelum kena`);
}

const N = Number(process.argv[2] || 40);
console.log(`4) Bot menghadapi motor (${N} motor per level, lawan diam di sisi lain)`);
for (const id of ['mahir', 'master', 'hardcore']) {
  const L = BOT_LEVELS.find(l => l.id === id)!; let dodged = 0, total = 0, g = 0;
  while (total < N) {
    const c = CHARS[g++ % CHARS.length], m = mk(c, K), bot = new Bot(L), [b, o] = m.f; b.x = 0; o.x = W - .5; b.energy = 0;
    for (let n = 0; n < 2 && total < N; n++) {
      const e = untilMotor(m, () => bot.update(DT, b, o, m))!; o.x = -e.dir * (W - .5); b.energy = 0; m.events.length = 0; let hit = false;
      for (let t = 0; t < 2.6; t += DT) { step(m, bot.update(DT, b, o, m)); o.x = -e.dir * (W - .5); m.time = 60; if (m.events.some(v => v.t === 'hit' && !v.att && v.def === b && v.kind !== 'block')) hit = true; m.events.length = 0; }
      total++; if (!hit) dodged++; // lolos = melompati atau menangkis
      m.events.length = 0;
    }
  }
  check(dodged / total >= .75, `${L.name[0]}: menghindari ${dodged}/${total} motor`);
  console.log(`   ${L.name[0]}: ${dodged}/${total} lolos`);
}

console.log('5) Pertandingan bot Mahir di Jalan Kota selesai normal');
{
  const L = BOT_LEVELS.find(l => l.id === 'mahir')!; let done = 0, hits = 0;
  for (let g = 0; g < 20; g++) {
    const m = new Match({ p1: CHARS[g % CHARS.length], p2: CHARS[(g * 3 + 1) % CHARS.length], arena: KOTA, pure: false }), b0 = new Bot(L), b1 = new Bot(L);
    for (let i = 0; i < 21600 && m.phase !== 'over'; i++) { m.step(DT, b0.update(DT, m.f[0], m.f[1], m), b1.update(DT, m.f[1], m.f[0], m)); hits += m.events.filter(e => e.t === 'hit' && !e.att).length; m.events.length = 0; }
    if (m.phase === 'over') done++;
  }
  check(done === 20, `${done}/20 pertandingan selesai`); console.log(`   petarung terserempet motor ${hits}× dalam 20 pertandingan`);
}
console.log(`\n${ok} lolos, ${bad} gagal`); process.exit(bad ? 1 : 0);
