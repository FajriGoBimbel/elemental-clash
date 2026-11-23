// Sembilan arena prosedural. Bidang tarung: z = 0, x ∈ [-9, 9], lantai di y = 0.
import * as THREE from 'three';
import type { FX } from './fx';

export interface ArenaView {
  group: THREE.Group; sky: [number, number, number]; fog: [number, number, number];
  hemi: [number, number, number]; sun: [number, number]; update(t: number, dt: number, fx: FX): void;
  pillars?: THREE.Object3D[]; flashLight?: number;
  /** Jalan Kota: lampu lalu lintas merah + sorot lampu depan motor dari sisi `dir` (-1 = dari kanan, 1 = dari kiri) */
  signal?(dir: number): void;
  /** Oktagon: pagar sisi `side` bergoyang karena Benturan Pagar */
  cage?(side: number): void;
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
// acak berbenih agar arena selalu sama
function seeded(s: number) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function buildArena(id: string): ArenaView {
  const g = new THREE.Group(), R = seeded(id.length * 7919 + id.charCodeAt(0) * 31);
  const r = (a: number, b: number) => a + R() * (b - a);
  const mats = new Map<string, THREE.Material>();
  const L = (c: number, flat = true): THREE.Material => { const k = c + (flat ? 'f' : 's'); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: flat })); return mats.get(k)!; };
  const B = (c: number, op = 1, addv = false): THREE.Material => new THREE.MeshBasicMaterial({ color: c, transparent: op < 1 || addv, opacity: op, blending: addv ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: !addv && op >= 1, side: THREE.DoubleSide });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, par: THREE.Object3D = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, par?: THREE.Object3D) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, par);
  const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 10, par?: THREE.Object3D) => add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, par);
  const sph = (rad: number, m: THREE.Material, x = 0, y = 0, z = 0, par?: THREE.Object3D) => add(new THREE.SphereGeometry(rad, 12, 8), m, x, y, z, par);
  const cone = (rad: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 7, par?: THREE.Object3D) => add(new THREE.ConeGeometry(rad, h, seg), m, x, y, z, par);
  const rock = (rad: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = add(new THREE.DodecahedronGeometry(rad, 0), m, x, y, z); o.rotation.set(r(0, 3), r(0, 3), r(0, 3)); return o; };
  const floor = (m: THREE.Material, w = 22, d = 8, z = -.6) => { const f = box(w, 1, d, m, 0, -.5, z); f.receiveShadow = true; return f; };
  const upd: ((t: number, dt: number, fx: FX) => void)[] = [];
  const v: ArenaView = { group: g, sky: [0, 0, 0], fog: [0, 30, 90], hemi: [0xffffff, 0x444444, 1.1], sun: [0xffffff, 1.6], update: (t, dt, fx) => { for (const u of upd) u(t, dt, fx); } };

  switch (id) {
    case 'kuil': {
      v.sky = [0x0b2f55, 0x1f8a96, 0xf6b580]; v.fog = [0x4fa3a8, 22, 85]; v.hemi = [0xbdf4f0, 0x2a5a66, 1.25]; v.sun = [0xffd9b0, 1.7];
      floor(L(0xb8c6c2)); box(22.4, .25, 8.4, L(0x8fa3a0), 0, -1.05, -.6); box(22, .06, .5, L(0x4fb8b0), 0, .0, 2.9); box(22, .06, .35, L(0x4fb8b0), 0, .0, -4.2);
      for (let i = -5; i <= 5; i++) box(.05, .02, 7, L(0x93a7a3), i * 2, .005, -.6);
      for (let i = 0; i < 7; i++) { // deretan pilar kuil
        const x = -10.5 + i * 3.5, h = i === 2 ? 2.6 : i === 5 ? 3.6 : 5.6;
        cyl(.42, .5, h, L(0xd5ded8), x, h / 2, -4.6, 10); box(1.2, .3, 1.2, L(0xc1ccc6), x, .15, -4.6);
        if (h > 5) { box(1.3, .35, 1.3, L(0xc1ccc6), x, h + .15, -4.6); sph(.2, B(0x7ff5ee), x, h + .7, -4.6); } else rock(.5, L(0xc1ccc6), x + .8, .3, -4.2);
      }
      box(8, .5, 1.4, L(0xc8d3cd), -7, 5.95, -4.6); box(4.6, .5, 1.4, L(0xc8d3cd), 8.2, 5.95, -4.6);
      for (let i = 0; i < 4; i++) box(16 - i * 3.6, 2.2, 6, L(0x5f8f96), 3, 1 + i * 2.2, -30); // kuil jauh
      cone(1.8, 3, L(0x76b0b3), 3, 10.2, -30, 4);
      add(new THREE.CircleGeometry(5, 32), B(0xffe2b8), -14, 6, -70);
      const sea = add(new THREE.PlaneGeometry(240, 120, 1, 1), new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform float t; varying vec3 p; void main(){ float w=sin(p.x*.5+t*1.3)*.5+sin(p.y*1.4-t*1.7+p.x*.2)*.5; float f=smoothstep(.72,.95,w); float d=clamp((p.y+10.)/60.,0.,1.); vec3 c=mix(vec3(.05,.45,.52),vec3(.55,.75,.72),d); c=mix(c,vec3(.85,1.,.98),f*.6*(1.-d)); gl_FragColor=vec4(c,1.); }',
      }), 0, -1.6, -30); sea.rotation.x = -Math.PI / 2;
      upd.push(t => { (sea.material as THREE.ShaderMaterial).uniforms.t.value = t; });
      break;
    }
    case 'magma': {
      v.sky = [0x14040a, 0x7d1c0e, 0xff8a2a]; v.fog = [0x6a1a10, 18, 70]; v.hemi = [0xffb080, 0x4a1208, 1.05]; v.sun = [0xffb070, 1.5];
      floor(L(0x2b2328)); box(22.4, .4, 8.4, L(0x1a1418), 0, -1.1, -.6);
      for (let i = 0; i < 14; i++) { const c = box(r(.8, 2.6), .02, .07, B(0xff6a1a), r(-6, 6), .012, r(-3.6, 2)); c.rotation.y = r(0, 3); }
      const pools = [-1, 1].map(s => { const p = box(2.4, .04, 7.6, B(0xff7a1f), s * 7.8, .02, -.6); box(.25, .12, 7.6, L(0x1a1418), s * 6.5, .05, -.6); return p; });
      const lava = add(new THREE.PlaneGeometry(240, 100), new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } },
        vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'uniform float t; varying vec3 p; void main(){ float w=sin(p.x*.35+t*.4)+sin(p.y*.6-t*.5)+sin((p.x+p.y)*.2+t*.3); float f=smoothstep(-.6,1.6,w); vec3 c=mix(vec3(.35,.04,.02),vec3(1.,.55,.1),f); c=mix(c,vec3(1.,.9,.5),smoothstep(1.9,2.6,w)); gl_FragColor=vec4(c,1.); }',
      }), 0, -1.4, -28); lava.rotation.x = -Math.PI / 2;
      for (let i = 0; i < 16; i++) { const x = r(-26, 26), z = r(-22, -5.5), h = r(3, 10); cone(r(1, 2.6), h, L(i % 3 ? 0x2a1c1e : 0x3a2426), x, h / 2 - 1.2, z, 6).rotation.y = r(0, 3); }
      cone(22, 22, L(0x24161a), -6, 9, -60, 9); cyl(3.5, 4.4, 1.2, B(0xffa23a), -6, 20, -60, 9); cone(14, 13, L(0x2c1a1c), 28, 5, -52, 8);
      upd.push((t, dt, fx) => {
        (lava.material as THREE.ShaderMaterial).uniforms.t.value = t;
        pools.forEach((p, i) => (p.material as THREE.MeshBasicMaterial).color.setHSL(.06, 1, .5 + Math.sin(t * 3 + i) * .06));
        if (Math.random() < .5) fx.one(rnd(-11, 11), rnd(-.5, .5), rnd(-5, 2.5), rnd(-.3, .3), rnd(1, 2.6), 0, 2.2, .09, Math.random() < .5 ? 0xff7a1f : 0xffd23a, -.2);
      });
      break;
    }
    case 'gunung': {
      v.sky = [0x5f86b3, 0xdcbc8e, 0xf3dfba]; v.fog = [0xdcc29a, 26, 95]; v.hemi = [0xfff0d0, 0x7a6248, 1.3]; v.sun = [0xfff0d6, 1.8];
      floor(L(0xa8906e)); box(22.4, .5, 8.4, L(0x8a7254), 0, -1.15, -.6);
      for (let i = 0; i < 9; i++) rock(r(.15, .4), L(0x8f775a), r(-10, 10), .05, r(-4, -2.2));
      for (let i = 0; i < 8; i++) { const x = -15 + i * 4.3 + r(-.8, .8), h = r(5, 12); const c = box(r(3.5, 6), h, r(3, 5), L(i % 2 ? 0x9b7f5e : 0x86694b), x, h / 2 - 1, r(-11, -8)); c.rotation.set(r(-.06, .06), r(-.4, .4), r(-.08, .08)); }
      for (const [x, h] of [[-8.6, 4.2], [-1.2, 2.2], [6.8, 5]] as const) { cyl(.5, .58, h, L(0xcdb48f), x, h / 2, -4.3, 8); rock(.62, L(0xbfa680), x, h + .1, -4.3); box(1.4, .3, 1.4, L(0xb39a76), x, .15, -4.3); }
      box(9, .6, 1.3, L(0xbfa680), -4.8, 4.6, -4.3).rotation.z = -.05;
      for (let i = 0; i < 6; i++) cone(r(12, 20), r(14, 26), L(0xc9b08e), -60 + i * 24 + r(-5, 5), 6, r(-80, -55), 6);
      // pilar gameplay (pelindung yang bisa dihancurkan)
      v.pillars = [-4.2, 4.2].map(x => {
        const p = new THREE.Group(); p.position.set(x, 0, -.95); g.add(p);
        cyl(.46, .54, 2.5, L(0xd9c39c), 0, 1.25, 0, 9, p).castShadow = true; box(1.25, .28, 1.25, L(0xc4ac84), 0, .14, 0, p); box(1.2, .26, 1.2, L(0xc4ac84), 0, 2.63, 0, p);
        cyl(.5, .5, .1, B(0xe0b955), 0, 1.9, 0, 9, p);
        return p;
      });
      upd.push((t, dt, fx) => { if (Math.random() < .25) fx.one(rnd(-12, 12), rnd(.2, 3), rnd(-3, 2), rnd(.8, 2), rnd(-.1, .2), 0, 2.5, .07, 0xe9d3aa, 0, true, 0); });
      break;
    }
    case 'awan': {
      v.sky = [0x2c6ad2, 0x8ecbf2, 0xffe6c8]; v.fog = [0xbfe0f5, 40, 140]; v.hemi = [0xffffff, 0x9fc4e8, 1.45]; v.sun = [0xfff6e0, 1.7];
      const f = box(15.2, .6, 6, L(0xeef2f0), 0, -.3, -.6); f.receiveShadow = true;
      box(15.6, .18, 6.4, L(0x6fe3b8), 0, -.52, -.6); box(15.2, .03, .3, L(0x8eeacb), 0, .005, 1.9); box(15.2, .03, .3, L(0x8eeacb), 0, .005, -3.1);
      const under = cone(7.4, 9, L(0xa9b7c2), 0, -5.2, -.6, 8); under.rotation.x = Math.PI; under.scale.z = .55;
      const banners: THREE.Object3D[] = [];
      for (const x of [-7, 7]) { cyl(.16, .2, 4.4, L(0xdfe6e4), x, 2.2, -3.2, 8); sph(.26, B(0x9ff5d6), x, 4.6, -3.2); const b = new THREE.Group(); b.position.set(x, 4.1, -3.2); g.add(b); box(1.5, .7, .03, L(0x2f9f84), .8, -.3, 0, b); banners.push(b); }
      const clouds: THREE.Group[] = [];
      for (let i = 0; i < 16; i++) {
        const c = new THREE.Group(), far = i > 5; c.position.set(r(-45, 45), far ? r(-6, 12) : r(-7, -3), far ? r(-60, -14) : r(-10, 6)); g.add(c);
        for (let j = 0; j < 5; j++) sph(r(1.2, 2.6) * (far ? 1.6 : 1), L(0xffffff, false), r(-3, 3), r(-.4, .6), r(-1, 1), c).scale.y = .6;
        clouds.push(c);
      }
      for (let i = 0; i < 4; i++) { const x = -34 + i * 22 + r(-4, 4), y = r(-2, 8), z = r(-50, -30), s = r(2.5, 5); const c = cone(s, s * 1.8, L(0x9aa9b6), x, y, z, 7); c.rotation.x = Math.PI; cyl(s, s, .5, L(0x7fcf8a), x, y + s * .9 + .2, z, 7); }
      add(new THREE.CircleGeometry(4, 32), B(0xfffbe8), 24, 26, -90);
      upd.push((t, dt) => { for (const c of clouds) { c.position.x += dt * .5; if (c.position.x > 48) c.position.x = -48; } banners.forEach((b, i) => { b.rotation.y = Math.sin(t * 2.4 + i) * .35; }); });
      break;
    }
    case 'hutan': {
      v.sky = [0x0b2418, 0x2c6a44, 0xa6dc8c]; v.fog = [0x356f4a, 12, 52]; v.hemi = [0xc8ffb0, 0x1c3a26, 1.2]; v.sun = [0xe8ffc0, 1.5];
      floor(L(0x3d5d36)); box(22.4, .5, 8.4, L(0x2a3f26), 0, -1.15, -.6);
      for (let i = 0; i < 16; i++) { const p = cyl(r(.5, 1.4), r(.5, 1.4), .03, L(i % 2 ? 0x4f7a3f : 0x35522f), r(-10, 10), .012, r(-4, 2.4), 9); p.scale.z = .6; }
      for (let i = 0; i < 11; i++) {
        const x = -22 + i * 4.4 + r(-1.2, 1.2), z = i % 2 ? r(-7, -5.4) : r(-15, -10), rad = r(.8, 1.7);
        cyl(rad * .8, rad * 1.15, 18, L(i % 2 ? 0x4a3524 : 0x3a2a1c), x, 8, z, 9);
        for (let k = 0; k < 3; k++) { const rt = add(new THREE.TorusGeometry(rad * 1.3, .22, 6, 10, Math.PI), L(0x4a3524), x + r(-.5, .5), 0, z + r(-.3, .6)); rt.rotation.y = r(0, 3); }
        for (let k = 0; k < 3; k++) sph(r(3, 5), L(k % 2 ? 0x1f5a34 : 0x2a7040), x + r(-3, 3), r(11, 15), z + r(-2, 2));
      }
      for (let i = 0; i < 9; i++) { const x = r(-10, 10), z = r(-4.2, -2.6), c = i % 2 ? 0xff8fc0 : 0x7ff5ee; cyl(.04, .05, .25, L(0xe8e0d0), x, .12, z, 6); sph(.14, B(c), x, .28, z).scale.y = .6; }
      const shafts: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) { const s = cone(r(1.4, 2.4), 16, B(0xd8ffb0, .09, true), -9 + i * 4.5 + r(-1, 1), 7.5, r(-5, -2), 12); s.rotation.z = .28; shafts.push(s); }
      upd.push((t, dt, fx) => {
        shafts.forEach((s, i) => { (s.material as THREE.MeshBasicMaterial).opacity = .07 + Math.sin(t * .7 + i * 1.7) * .03; });
        if (Math.random() < .35) fx.one(rnd(-11, 11), rnd(.3, 4), rnd(-4, 2.5), rnd(-.3, .3), rnd(-.1, .3), 0, 3, .08, Math.random() < .7 ? 0xd8ff8a : 0xff8fc0, 0, false, 0);
      });
      break;
    }
    case 'menara': {
      v.sky = [0x070a1e, 0x2a2674, 0x7a58c8]; v.fog = [0x2a2a5c, 22, 85]; v.hemi = [0xb8c0ff, 0x24244a, 1.2]; v.sun = [0xd4d8ff, 1.4];
      floor(L(0x3c3f62)); box(22.4, .6, 8.4, L(0x1c1d30), 0, -1.2, -.6);
      const rune = add(new THREE.RingGeometry(3.1, 3.3, 48), B(0x7a6bff, .9, true), 0, .012, -.6); rune.rotation.x = -Math.PI / 2; rune.scale.y = .55;
      const rune2 = add(new THREE.RingGeometry(5.6, 5.7, 48), B(0xffe83a, .5, true), 0, .012, -.6); rune2.rotation.x = -Math.PI / 2; rune2.scale.y = .55;
      for (let i = -5; i <= 5; i++) if (i % 2) box(1.6, 1.3, .7, L(0x34365a), i * 2, .65, -4.4); else box(1.6, .5, .7, L(0x34365a), i * 2, .25, -4.4);
      const tips: THREE.Mesh[] = [];
      for (const x of [-9.6, 9.6]) { cyl(.22, .34, 7, L(0x33355a), x, 3.5, -3.6, 8); for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(.5 - k * .1, .05, 6, 14), L(0x55588a), x, 5 + k * .7, -3.6).rotation.x = Math.PI / 2; tips.push(sph(.3, B(0xffe83a), x, 7.2, -3.6)); }
      for (let i = 0; i < 14; i++) { const c = sph(r(6, 12), L(0x23254a, false), r(-60, 60), r(14, 30), r(-70, -30)); c.scale.y = .4; }
      for (let i = 0; i < 7; i++) { const h = r(8, 22); box(r(2, 4), h, r(2, 4), L(0x1e2044), -40 + i * 13 + r(-3, 3), h / 2 - 12, r(-45, -30)); }
      let next = 2;
      upd.push((t, dt, fx) => {
        rune.rotation.z = t * .2; rune2.rotation.z = -t * .12;
        tips.forEach((m, i) => m.scale.setScalar(1 + Math.sin(t * 6 + i * 2) * .15));
        for (let i = 0; i < 5; i++) fx.one(rnd(-13, 13), rnd(6, 9), rnd(-6, 3), -1.5, -17, 0, .5, .05, 0x9fb0ff, 0, false, 0);
        v.flashLight = Math.max(0, (v.flashLight || 0) - dt * 4);
        if (t > next) { next = t + rnd(2.5, 6); v.flashLight = 1; fx.bolt(rnd(-30, 30), 30, rnd(2, 8), -40, 0x9f8fff, .3, .35); }
      });
      break;
    }
    case 'kota': {
      v.sky = [0x1b1440, 0x5a2f74, 0xff8c5a]; v.fog = [0x3e2a58, 24, 95]; v.hemi = [0xffd8c0, 0x2a2440, 1.2]; v.sun = [0xffc8a0, 1.45];
      floor(L(0x3a3a44), 26, 9, -.4); box(26.4, .4, 9.4, L(0x24242c), 0, -1.1, -.4);
      const W1 = L(0xeeeeee), Y1 = L(0xf2c230);
      for (let x = -12; x <= 12; x += 2.4) box(1.3, .02, .14, W1, x, .006, -1.9); // marka putus-putus
      box(26, .02, .12, Y1, 0, .006, 2.7); box(26, .02, .12, Y1, 0, .006, -3.95);
      for (let i = 0; i < 7; i++) box(2.6, .021, .38, W1, -6.2, .007, 2.2 - i * .85); // zebra cross
      for (let i = 0; i < 12; i++) { const c = box(r(.5, 1.8), .015, .05, L(0x2a2a32), r(-11, 11), .009, r(-3.6, 2.2)); c.rotation.y = r(0, 3); } // retakan aspal
      cyl(.42, .42, .03, L(0x55555e), 4.4, .012, -2.9, 14); // tutup selokan
      box(26, .26, .3, L(0xb0aca0), 0, .13, -4.25); box(26, .22, 2.8, L(0x8e8a84), 0, .11, -5.8); // trotoar
      for (let x = -12.5; x <= 12.5; x += 1) box(.03, .01, 2.8, L(0x75716c), x, .225, -5.8);
      // deretan ruko
      const neon: { m: THREE.MeshBasicMaterial; c: number; ph: number; sp: number }[] = [];
      const fac = [0xd8c8a8, 0x9fb7c4, 0xd4a48c, 0xb4c49a, 0xc9a6c0, 0xd9cfa0], awn = [0xd84a3a, 0x2f8f7a, 0xe8a830, 0x3a6ad8, 0xc0407a, 0x4aa04a];
      const neonC = [0xff3fa4, 0x3ff2ff, 0xffe23a, 0x8a5bff];
      for (let i = 0; i < 6; i++) {
        const x = -11 + i * 4.4, z = -7.4;
        box(4.3, 7.2, .5, L(fac[i]), x, 3.6, z); box(4.4, .3, .7, L(0x5a5560), x, 7.3, z + .1);
        box(3.2, 2.4, .1, B(i % 2 ? 0xffd890 : 0xffc070), x, 1.3, z + .26); // etalase menyala
        box(3.2, .9, .12, L(0x6d6a72), x, 2.15, z + .3); // rolling door setengah turun
        const a = box(4, .1, 1.2, L(awn[i]), x, 2.85, z + .8); a.rotation.x = .28;
        box(3.4, .6, .14, L(0x2a2630), x, 3.45, z + .3);
        for (const wx of [-1, 1]) { const lit = R() < .65; box(1.1, 1.3, .08, lit ? B(0xffe6a8) : L(0x2a2a3a), x + wx * 1.05, 5.1, z + .27); box(1.25, .12, .2, L(0x5a5560), x + wx * 1.05, 4.4, z + .3); }
        if (i % 3 !== 2) { const nm = new THREE.MeshBasicMaterial({ color: neonC[i % 4] }); add(new THREE.BoxGeometry(2.6, .34, .06), nm, x, 3.45, z + .4); neon.push({ m: nm, c: neonC[i % 4], ph: r(0, 6), sp: r(.6, 1.6) }); }
      }
      // papan reklame
      box(.2, 3.4, .2, L(0x3a3a44), -3.2, 9, -7.6); box(.2, 3.4, .2, L(0x3a3a44), 3.2, 9, -7.6);
      const bb = new THREE.MeshBasicMaterial({ color: 0xff6a3a }); add(new THREE.BoxGeometry(7.4, 2.4, .2), bb, 0, 10.4, -7.7);
      box(6.6, .5, .22, B(0xfff2d8), 0, 10.8, -7.6); box(4.2, .35, .22, B(0x2a1a40), -.8, 10, -7.6);
      neon.push({ m: bb, c: -1, ph: 0, sp: 0 }); // papan reklame: warna berganti pelan
      // lampu jalan
      const glow = B(0xffd9a0, .1, true);
      for (const x of [-8.2, 0, 8.2]) {
        cyl(.08, .11, 6, L(0x4a4a56), x, 3, -4.6, 8); box(1.3, .08, .08, L(0x4a4a56), x + .6, 6, -4.6); box(.5, .14, .3, L(0x4a4a56), x + 1.15, 5.93, -4.6);
        box(.42, .03, .24, B(0xffe8b8), x + 1.15, 5.85, -4.6); cone(1.7, 5.8, glow, x + 1.15, 2.95, -4.3, 12);
      }
      // lampu lalu lintas: [merah, kuning, hijau] per sisi
      const TLC = [0xff3030, 0xffc020, 0x30ff70];
      const tl = [-1, 1].map(s => {
        const x = s * 10.6; cyl(.09, .1, 4.2, L(0x3a3a44), x, 2.1, -4.5, 8); box(.42, 1.2, .36, L(0x1e1e26), x, 4.6, -4.5);
        return TLC.map((c, k) => { const m = new THREE.MeshBasicMaterial({ color: c }); add(new THREE.SphereGeometry(.13, 10, 8), m, x, 5 - k * .38, -4.3); return m; });
      });
      // hidran, tong sampah, gerobak
      cyl(.14, .16, .55, L(0xd83a2a), -4.6, .5, -4.75, 8); sph(.15, L(0xd83a2a), -4.6, .8, -4.75);
      cyl(.28, .24, .8, L(0x2f6f5a), 5.6, .62, -4.9, 10);
      box(1.6, .9, .8, L(0x8a5a34), 10.2, 1.05, -5.9); box(1.8, .08, 1, L(0xe8e0d0), 10.2, 2.3, -5.9); cyl(.04, .04, .8, L(0x6a4a2a), 9.5, 1.9, -5.6, 5); cyl(.04, .04, .8, L(0x6a4a2a), 10.9, 1.9, -5.6, 5);
      cyl(.32, .32, .08, L(0x2a2a2a), 9.7, .32, -5.45, 12).rotation.x = Math.PI / 2;
      // gedung tinggi berjendela (satu tekstur kanvas)
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const cx = cv.getContext('2d')!;
      cx.fillStyle = '#1c1830'; cx.fillRect(0, 0, 64, 128);
      for (let y = 4; y < 128; y += 8) for (let x = 4; x < 64; x += 8) { const k = R(); cx.fillStyle = k < .38 ? '#ffd890' : k < .48 ? '#9fd8ff' : '#2a2540'; cx.fillRect(x, y, 4, 5); }
      const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
      for (let i = 0; i < 11; i++) {
        const w = r(5, 9), h = r(14, 34), x = -46 + i * 9 + r(-2, 2), z = r(-42, -28), t = tex.clone(); t.needsUpdate = true; t.repeat.set(w / 8, h / 16);
        add(new THREE.BoxGeometry(w, h, r(4, 7)), new THREE.MeshBasicMaterial({ map: t, color: 0xb8a8d0 }), x, h / 2 - 2, z);
        if (i % 3 === 1) { cyl(.06, .06, 4, L(0x2a2540), x, h + 0, z, 4); sph(.25, B(0xff3030), x, h + 2, z); }
      }
      // jalan layang dengan lampu mobil
      box(90, .7, 2.6, L(0x4a4458), 0, 6.2, -18); box(90, .5, .2, L(0x6a6478), 0, 6.8, -16.8);
      for (let x = -40; x <= 40; x += 10) box(1, 6, 1, L(0x3e3a4c), x, 3, -18);
      const cars: { o: THREE.Object3D; v: number }[] = [];
      for (let i = 0; i < 10; i++) {
        const dir = i % 2 ? 1 : -1, c = new THREE.Group(); c.position.set(r(-45, 45), 6.75, -18 + dir * .55); g.add(c);
        box(1.6, .4, .7, L([0xe8e8f0, 0x3a6ad8, 0xd83a2a, 0x2a2a32][i % 4]), 0, 0, 0, c);
        box(.08, .14, .55, B(0xfff6d8), dir * .82, 0, 0, c); box(.08, .14, .55, B(0xff3030), -dir * .82, 0, 0, c);
        cars.push({ o: c, v: dir * r(5, 9) });
      }
      add(new THREE.CircleGeometry(3, 32), B(0xfff0d8), -22, 24, -90);
      // sorot lampu depan motor (muncul saat peringatan) + lampu lalu lintas
      const head = add(new THREE.CircleGeometry(1.4, 24), B(0xfff2c8, 0, true), 0, .6, .2); let sig = 0, sigDir = 1;
      v.signal = d => { sig = 2.2; sigDir = d; };
      upd.push((t, dt, fx) => {
        for (const n of neon) { // neon berkedip sesekali
          if (n.c < 0) { n.m.color.setHSL((t * .05) % 1, .85, .58); continue; }
          n.m.color.setHex(n.c); if (Math.sin(t * n.sp * 6 + n.ph) < -.9 && Math.random() < .7) n.m.color.multiplyScalar(.25);
        }
        for (const c of cars) { c.o.position.x += c.v * dt; if (c.o.position.x > 46) c.o.position.x = -46; if (c.o.position.x < -46) c.o.position.x = 46; }
        sig = Math.max(0, sig - dt);
        const ph = sig > 1.6 ? 1 : sig > 0 ? 0 : 2; // 1 = kuning, 0 = merah, 2 = hijau
        tl.forEach(ls => ls.forEach((m, k) => m.color.setHex(TLC[k]).multiplyScalar(k === ph ? 1 : .12)));
        const hm = head.material as THREE.MeshBasicMaterial;
        if (sig > .6) { head.position.x = -sigDir * 9.3; hm.opacity = Math.min(.85, (2.2 - sig) * .9) * (.75 + Math.sin(t * 30) * .25); head.scale.setScalar(.7 + (2.2 - sig) * .5); } else hm.opacity = Math.max(0, hm.opacity - dt * 3);
        if (Math.random() < .3) fx.one(4.4 + rnd(-.3, .3), .05, -2.9, rnd(-.2, .2), rnd(.6, 1.2), 0, 1.4, .2, 0xc8c0d8, 0, true, 0); // uap selokan
        if (Math.random() < .04) fx.one(rnd(-11, 11), rnd(2, 4), rnd(-4, -2), rnd(-1.5, 1.5), rnd(-.4, .2), 0, 3, .09, 0xefe8d8, 0, true, 0);
      });
      break;
    }
    case 'oktagon': {
      v.sky = [0x040408, 0x0b0b14, 0x161622]; v.fog = [0x0c0c16, 26, 80]; v.hemi = [0xffffff, 0x1a1a26, 1.15]; v.sun = [0xffffff, 1.9];
      const A = 9.2, RAD = A / Math.cos(Math.PI / 8), oct = (rad: number, y: number, m: THREE.Material) => { const o = add(new THREE.CircleGeometry(rad, 8, Math.PI / 8), m, 0, y, 0); o.rotation.x = -Math.PI / 2; return o; };
      // kanvas lantai: logo Elemental Clash di tengah, tulisan di dua sisi
      const fc = document.createElement('canvas'); fc.width = fc.height = 512; const c = fc.getContext('2d')!;
      c.fillStyle = '#e9e6e0'; c.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(120,110,100,${R() * .05})`; c.fillRect(R() * 512, R() * 512, 3, 3); }
      c.strokeStyle = '#b8343a'; c.lineWidth = 6; c.beginPath(); c.arc(256, 256, 120, 0, 7); c.stroke();
      c.fillStyle = '#1b1b24'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; c.lineTo(256 + Math.cos(a) * 78, 256 + Math.sin(a) * 78); } c.fill();
      c.fillStyle = '#e0b955'; c.font = 'bold 62px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EC', 256, 260);
      c.fillStyle = '#2a2a36'; c.font = 'bold 30px sans-serif'; c.fillText('ELEMENTAL CLASH', 256, 70); c.save(); c.translate(256, 442); c.rotate(Math.PI); c.fillText('ELEMENTAL CLASH', 0, 0); c.restore();
      const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 4;
      add(new THREE.CylinderGeometry(RAD + 1.6, RAD + 1.8, 1, 8, 1, false, Math.PI / 8), L(0x15151c), 0, -.5, 0); // apron
      oct(RAD, .002, new THREE.MeshLambertMaterial({ map: ft })).receiveShadow = true;
      add(new THREE.CylinderGeometry(60, 60, .2, 24), L(0x0a0a10), 0, -1.1, 0);
      // pagar: jaring kawat transparan, tiang & rel berbantal; panel depan tidak digambar (potongan ala siaran TV)
      const nc = document.createElement('canvas'); nc.width = nc.height = 64; const n = nc.getContext('2d')!;
      n.strokeStyle = 'rgba(30,30,36,.9)'; n.lineWidth = 3; n.beginPath(); n.moveTo(0, 32); n.lineTo(32, 0); n.lineTo(64, 32); n.lineTo(32, 64); n.closePath(); n.stroke();
      const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping;
      const pad = L(0x111116), black = L(0x1c1c24), H = 2.4, panels = new Map<number, THREE.Group>();
      for (let i = 0; i < 8; i++) {
        const a0 = i / 8 * Math.PI * 2 - Math.PI / 8, a1 = a0 + Math.PI / 4, x0 = Math.cos(a0) * RAD, z0 = -Math.sin(a0) * RAD, x1 = Math.cos(a1) * RAD, z1 = -Math.sin(a1) * RAD;
        cyl(.13, .13, H + .2, pad, x0, (H + .2) / 2, z0, 10); sph(.15, pad, x0, H + .2, z0);
        const mz = (z0 + z1) / 2; if (mz > 1) continue; // panel depan & diagonal depan
        const len = Math.hypot(x1 - x0, z1 - z0), p = new THREE.Group(); p.position.set((x0 + x1) / 2, 0, mz); p.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); g.add(p);
        const t = nt.clone(); t.needsUpdate = true; t.repeat.set(len * 3, H * 3);
        add(new THREE.PlaneGeometry(len, H - .25), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .3, side: THREE.DoubleSide, depthWrite: false }), 0, (H - .25) / 2 + .12, 0, p);
        box(len, .22, .2, black, 0, H, 0, p); box(len, .24, .14, L(0xb8343a), 0, .12, 0, p);
        const side = Math.abs(mz) < 1 ? Math.sign((x0 + x1) / 2) : 0; if (side) panels.set(side, p);
      }
      // rangka lampu, lampu sorot, layar besar
      const rig = new THREE.Group(); rig.position.y = 11; g.add(rig);
      add(new THREE.TorusGeometry(7.5, .18, 6, 8), black, 0, 0, 0, rig).rotation.x = Math.PI / 2;
      const beam = B(0xf4f6ff, .07, true);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 7.5, z = Math.sin(a) * 7.5; box(.5, .35, .5, black, x, -.3, z, rig); box(.36, .05, .36, B(0xffffff), x, -.5, z, rig); if (z < 2) { const cn = cone(3.2, 10.5, beam, x * .55, -5.6, z * .55, 14, rig); cn.rotation.set(-z * .03, 0, x * .03); } }
      const scr: THREE.MeshBasicMaterial[] = [];
      for (let i = 0; i < 4; i++) { const sg = new THREE.Group(); sg.rotation.y = i * Math.PI / 2; sg.position.y = 2.2; rig.add(sg); box(4.4, 2.5, .3, black, 0, 0, 2.3, sg); const m = new THREE.MeshBasicMaterial({ color: 0x3a6ad8 }); add(new THREE.PlaneGeometry(4, 2.2), m, 0, 0, 2.46, sg); scr.push(m); }
      cyl(.05, .05, 8, black, 0, 17, 0, 4);
      // tribun bertingkat + penonton (satu InstancedMesh)
      const ppl: { x: number; y: number; z: number; ph: number; sp: number }[] = [];
      for (let row = 0; row < 7; row++) {
        const rr = RAD + 4 + row * 1.25, y = .3 + row * .75;
        add(new THREE.CylinderGeometry(rr + .6, rr + .6, .75, 8, 1, true, Math.PI / 8), new THREE.MeshLambertMaterial({ color: row % 2 ? 0x1a1a24 : 0x22222e, side: THREE.BackSide }), 0, y - .35, 0);
        const cnt = Math.round(rr * 4.2);
        for (let k = 0; k < cnt; k++) { const a = k / cnt * Math.PI * 2, x = Math.cos(a) * (rr + .2), z = Math.sin(a) * (rr + .2); if (z > -1 && Math.abs(x) < RAD + 6) continue; ppl.push({ x, y: y + .35, z, ph: R() * 6, sp: .8 + R() * 1.6 }); }
      }
      const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(.42, .6, .3), new THREE.MeshLambertMaterial(), ppl.length); g.add(crowd);
      const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.14, 8, 6), new THREE.MeshLambertMaterial(), ppl.length); g.add(heads);
      const skins = [0xc68a5e, 0xe8b890, 0x8a5a3a, 0xf0c8a0, 0x6a4028];
      const shirt = [0xb8343a, 0xe8e8ec, 0x2a2a34, 0x3a6ad8, 0xe0b955, 0x4a4a58, 0x8a2a2a], col = new THREE.Color(), mtx = new THREE.Matrix4();
      ppl.forEach((p, i) => { crowd.setColorAt(i, col.setHex(shirt[Math.floor(R() * shirt.length)]).multiplyScalar(.5)); heads.setColorAt(i, col.setHex(skins[Math.floor(R() * skins.length)]).multiplyScalar(.6)); });
      const flashes = Array.from({ length: 6 }, () => { const f = add(new THREE.CircleGeometry(.22, 10), B(0xffffff, 0, true), 0, -9, 0); return f; });
      let hype = 0; const shake = new Map<number, number>();
      v.cage = side => { shake.set(side, .5); hype = 1.6; };
      upd.push((t, dt) => {
        hype = Math.max(0, hype - dt);
        const amp = .05 + hype * .12;
        for (let i = 0; i < ppl.length; i++) { const p = ppl[i], y = p.y - .05 + Math.max(0, Math.sin(t * p.sp * (3 + hype * 3) + p.ph)) * amp; crowd.setMatrixAt(i, mtx.makeTranslation(p.x, y, p.z)); heads.setMatrixAt(i, mtx.makeTranslation(p.x, y + .44, p.z)); }
        crowd.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
        for (const f of flashes) { const m = f.material as THREE.MeshBasicMaterial; m.opacity = Math.max(0, m.opacity - dt * 9); if (Math.random() < .012 + hype * .05) { const p = ppl[Math.floor(Math.random() * ppl.length)]; f.position.set(p.x, p.y + .3, p.z + .25); f.lookAt(0, 4, 14); m.opacity = 1; } }
        scr.forEach((m, i) => m.color.setHSL(.62 + Math.sin(t * .4 + i) * .04, .7, .3 + Math.sin(t * 2 + i) * .04 + hype * .1));
        for (const [s2, k] of shake) { const p = panels.get(s2); if (p) p.position.x = s2 * (A + Math.sin(k * 60) * k * .25); shake.set(s2, Math.max(0, k - dt)); }
      });
      break;
    }
    default: { // dojo
      v.sky = [0x1c120c, 0x3a2618, 0x5a3c24]; v.fog = [0x3a2618, 30, 90]; v.hemi = [0xffe8c8, 0x5a3c24, 1.3]; v.sun = [0xfff0d8, 1.6];
      floor(L(0x9d6c3e), 24, 9);
      for (let i = -11; i <= 11; i++) box(.04, .02, 9, L(0x7d5530), i + .5, .006, -.6);
      box(24, .12, 2.6, L(0xcfc8a8), 0, .008, -.4); // matras
      box(26, 9, .4, L(0x4a3020), 0, 4.5, -5.6);
      for (let i = -4; i <= 4; i++) { box(2.5, 4.6, .1, L(0xefe6cc), i * 2.8, 2.9, -5.35); for (let k = 0; k < 3; k++) box(2.5, .06, .14, L(0x4a3020), i * 2.8, 1.4 + k * 1.3, -5.3); box(.08, 4.6, .14, L(0x4a3020), i * 2.8, 2.9, -5.3); }
      for (const x of [-11, -5.6, 5.6, 11]) cyl(.28, .28, 9, L(0x7a2a1c), x, 4.5, -4.9, 10);
      box(26, .5, .8, L(0x7a2a1c), 0, 5.6, -4.9); box(26, .3, .6, L(0x3a2418), 0, .3, -5.2);
      const lan: THREE.Mesh[] = [];
      for (const x of [-8.4, -2.8, 2.8, 8.4]) { cyl(.015, .015, 1.4, L(0x2a1a10), x, 7.3, -3.6, 4); const l = sph(.36, B(0xffc878), x, 6.4, -3.6); l.scale.y = 1.25; lan.push(l); }
      const cols = [0x1fc7c1, 0xff5a1f, 0xb07a4c, 0x6fe3b8, 0x7a6bff, 0x1fae5e];
      cols.forEach((c, i) => { const a = i / 6 * Math.PI * 2; add(new THREE.CircleGeometry(.32, 20), B(c), Math.cos(a) * .95, 7.4 + Math.sin(a) * .95, -5.3); });
      add(new THREE.RingGeometry(1.5, 1.6, 40), B(0xefe6cc), 0, 7.4, -5.32);
      upd.push(t => lan.forEach((l, i) => l.position.x += Math.sin(t * 1.3 + i) * .0006));
    }
  }
  return v;
}

/** Kubah langit bergradasi. */
export function makeSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 d; void main(){ float y=normalize(d).y; vec3 c=mix(bot,mid,smoothstep(-.08,.22,y)); c=mix(c,top,smoothstep(.2,.75,y)); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(180, 24, 16), m); s.renderOrder = -10; s.frustumCulled = false;
  return s;
}
export function setSky(s: THREE.Mesh, c: [number, number, number]) {
  const u = (s.material as THREE.ShaderMaterial).uniforms;
  // warna shader mentah: konversi ke linear agar cocok dengan output sRGB renderer
  u.top.value.setHex(c[0]); u.mid.value.setHex(c[1]); u.bot.value.setHex(c[2]);
}
