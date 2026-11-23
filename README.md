# Elemental Clash

Game fighting 1 lawan 1 berbasis elemen, offline melawan bot — implementasi MVP dari `PRD — Elemental Clash.md`.

Stack: **Three.js + TypeScript + Vite**, dikemas sebagai **PWA offline** dan dibungkus **Capacitor** untuk Android/iOS.
Semua karakter, arena, efek, dan audio dibuat prosedural lewat kode (tanpa berkas aset), sehingga ukuran build ±1,2 MB.

## Menjalankan

```bash
npm install
npm run dev        # buka http://localhost:5173 (di HP: pakai alamat Network, posisi landscape)
npm run build      # build produksi ke dist/
npm run preview    # menjalankan hasil build
npm run sim -- 20  # simulasi bot lawan bot untuk memeriksa keseimbangan
```

Kontrol desktop: `A/D` gerak · `W` lompat · `S` menunduk · `J` serangan ringan · `H` serangan berat · `K/L` jurus · `I`/`Spasi` tangkis · `O`/`Shift` dash · `U` pamungkas · `Esc` jeda.
Tambahkan `?demo` di URL agar karakter pemain dimainkan bot (mode tontonan), `?skip` untuk melewati layar ketuk.

## Main Bareng (multiplayer lokal, CR-001)

Menu **Main Bareng** punya tiga konfigurasi: **A** satu layar (dua set kontrol sentuh kiri/kanan; keyboard P1 `WASD J H K L I O U`,
P2 panah + `, M . / ' ; Shift kanan` atau numpad), **B** layar + 1 HP kontroler, **C** layar + 2 HP kontroler.
HP kontroler memilih **Gabung sebagai Kontroler**, memasukkan kode 6 karakter dari lobi, lalu menunggu izin host.

- Host satu-satunya penentu hasil; kontroler hanya mengirim input (UDP 60×/dtk, 3 frame terakhir ikut dikirim).
- Penemuan host lewat siaran UDP di port 47820, sesi lewat TCP 47821, hanya di jaringan lokal (Wi-Fi sama atau hotspot).
- Putus koneksi: pertandingan dijeda, kontroler menyambung ulang otomatis ≤ 15 dtk; lewat itu host memilih lanjut lawan bot atau akhiri.
- Halaman kontroler sempat dimuat ulang (mis. reload server dev): sesi tersimpan per tab, kontroler langsung menyambung lagi tanpa kode/izin.
- Di browser HP, ketukan pertama membuka layar penuh + kunci landscape, dan layar dijaga tetap menyala (NoSleep: Wake Lock di HTTPS, video senyap di `http://`).
- Koin Main Bareng: +15 per pertandingan untuk profil host, maksimal 10 pertandingan per hari.
- **D — 2 Layar** (mis. desktop vs desktop): host = Pemain 1; perangkat kedua memilih *Gabung dengan Kode* (kode bisa diketik
  dengan keyboard) dan menjadi Pemain 2 dengan layar sendiri. Host tetap satu-satunya yang menghitung; perangkat kedua
  mengirim input dan menerima snapshot keadaan ±60×/dtk + event (`src/net/sync.ts`) lalu merender arena, HUD, dan suara sendiri.
  Uji: `npm run test:mp2` (tambah `LAN=web` untuk jalur WebRTC).
- **Joystick HP untuk mode solo:** tombol *Joystick HP* di menu utama membuka ruangan 1 slot. HP bergabung lewat
  *Main Bareng → Gabung dengan Kode* dan menjadi joystick Pemain 1 di Pertandingan Cepat, Cerita, dan Latihan
  (keyboard/sentuh di layar tetap aktif bersamaan). HP putus → pertandingan dijeda. Uji: `npm run test:pad`.
- **Link undangan:** tombol *Bagikan link / QR* di lobi dan di modal Joystick HP menampilkan QR + link `…/?join=KODE`
  (salin / bagikan lewat menu bawaan HP). Membuka link langsung bergabung dengan kode itu tanpa mengetik; parameter
  dihapus dari alamat setelah dipakai. Hanya versi web (APK tidak punya alamat yang bisa dibuka HP lain). Uji: `npm run test:share`.
  Alamat dasar link diatur lewat env **`VITE_SHARE_URL`** (lihat `.env.example`; di Vercel: Project Settings → Environment
  Variables, lalu redeploy). Kosong = alamat halaman yang sedang dibuka.
- **Turnamen Bareng (CR-002):** Main Bareng → *Turnamen Bareng*. Pembuat mengatur nama, peserta maks. 2–16 (minimal 2; gugur ganda minimal 3), format
  (gugur tunggal, gugur ganda, liga, grup lalu gugur), best of 1/3, kunci karakter, arena, Mode Murni, bot pengisi, dan
  ikut bermain atau tidak. Peserta gabung lewat *Gabung dengan Kode* / link undangan, isi nama (maks. 12, unik) dan karakter.
  Undian ber-seed (Undi Ulang → Kunci Bagan), bye otomatis, klasemen (poin → selisih ronde → pertemuan langsung → playoff),
  panggilan giliran 60 dtk (tidak siap = WO; keduanya tidak siap = ditunda sekali lalu keduanya WO), putus 15 dtk → WO atau
  bot menggantikan. Tiap peserta bertanding di layar perangkatnya sendiri (laptop lawan laptop, keyboard atau tombol
  layar sentuh); layar host menjadi wasit/penonton dan tetap satu-satunya yang menghitung pertarungan. Status tersimpan otomatis (`localStorage` host); *Lanjutkan Turnamen* membuka kode yang sama dan HP
  peserta masuk lagi otomatis dengan namanya. Mesin bagan: `src/game/bracket.ts` (tanpa UI). Uji: `npm run test:bracket`
  (4 format × 2–16 peserta × 25 seed) dan `npm run test:tour` (host + 3 HP + bot, termasuk host dimuat ulang).
- **Versi web (mis. Vercel):** browser tidak bisa membuka UDP/TCP lokal, jadi dipakai WebRTC DataChannel lewat PeerJS
  (`src/net/transport.ts` → `PeerBus`). Internet hanya untuk perkenalan awal di server sinyal (default: cloud publik PeerJS),
  data permainan mengalir langsung antar-perangkat. Server sinyal sendiri: set `VITE_PEER_HOST`, `VITE_PEER_PORT`,
  `VITE_PEER_PATH`, `VITE_PEER_SECURE` di environment build Vercel. Main tanpa internet sama sekali tetap lewat APK Android.
- Uji transport web lokal: jalankan PeerServer (`npx peer --port 9000`), `VITE_PEER_HOST=localhost VITE_PEER_PORT=9000 VITE_PEER_SECURE=false npm run dev`,
  lalu `LAN=web npm run test:mp`.

Jaringan lokal butuh aplikasi Android (plugin native `LanPlugin`/`LanCore` di `android/`). Untuk uji tanpa APK:
`npm run dev`, lalu buka alamat Network di beberapa HP/tab — paket diteruskan lewat server dev (hanya mode dev).

```bash
npm run test:net                                   # uji protokol: pairing, izin, penuh, 5% paket hilang, putus-sambung
npm run dev & URL=http://localhost:5173 npm run test:mp -- <folder-screenshot>   # uji 3 tab: host + 2 kontroler
```

## Umbra, assassin Bayangan (CR-003)

Karakter ke-8 (700 koin), elemen **Bayangan** (×1 terhadap semua elemen, seperti Bela Diri). Rapier di tangan kanan untuk
Light, belati di tangan kiri untuk Heavy. Penutup L-L-L *Tebasan Bayangan* dan Spesial *Langkah Bayangan* teleport ke
belakang lawan (gagal bila lawan menempel di tepi arena); H-H-H *Silang Maut* membuat lawan berdarah 3 dtk (tidak menumpuk,
tidak bisa mengalahkan lawan); H-L *Tusukan Kilat* menembus lawan; pamungkas *Seribu Bayangan* 6 tebasan + tusukan penutup,
tidak bisa ditangkis. Pasif *Tikam Belakang*: serangan ke punggung lawan +20% damage dan menembus armor.

Modelnya berasal dari file GLB. `elf-assassin-base.glb` di-*enhance* oleh `npm run asset` (skrip `scripts/char-asset.mjs`)
(palet Bayangan, rune di pelindung lengan, sepatu bot dirampingkan, bilah rapier dipertebal, belati diperbesar, mesh
di-index, material diberi nama, kompresi meshopt) menjadi `public/models/umbra.glb` (±290 KB dari 1,5 MB). Di game,
`src/gfx/glbrig.ts` memakai rangka prosedural `CharModel` sebagai penggerak tak terlihat dan menyalin posenya ke tulang
GLB, jadi semua animasi yang ada otomatis berlaku. Tudung, masker, dan syal (berayun) ditambahkan saat dimuat; material
diganti toon + outline yang ikut skinning.

```bash
npm run test:umbra -- 150   # teleport 700× di 7 arena, Tikam Belakang, berdarah, pamungkas, kombo, rasio menang bot Mahir
```

## Grikk, goblin peracun (CR-004)

Karakter ke-9 (600 koin), elemen **Racun** (×1 terhadap semua elemen), tinggi ±1,25 m dengan hurtbox ikut kecil
(`size` di `CharDef`; karakter lain tetap 1,7 m). Kombo Light 4 pukulan (*Cakar Licik*), 2 serangan udara per lompatan,
H-L *Gigitan Goblin* (tangkapan, memulihkan HP), Spesial *Bom Racun* (botol melengkung → awan racun 2,5 dtk), pamungkas
*Gerombolan Goblin* (5 minion memakai model yang sama + klip *Run* bawaan). Pasif *Racun Menumpuk*: tingkat 1–3, tiap
tingkat 3,1 damage per 0,5 dtk selama 4 dtk (tidak bisa mengalahkan lawan), tingkat 3 memperlambat pemulihan stamina
separuh; dash berarah lawan menurunkan 1 tingkat. Menang & emote memutar klip *Eating* bawaan model.
Model: `goblin-assassin-base.glb` → `public/models/grikk.glb` (±195 KB) lewat `npm run asset`; mata & cairan racun menyala
(warna verteks #d8ff3a diberi emissive), botol racun di pinggang ditambahkan saat dimuat.

```bash
npm run test:grikk -- 150   # racun, penangkal dash, hurtbox, Bom Racun, minion di 7 arena, udara ganda, rasio menang
```

## Raka, assassin jalanan berjaket hoodie (CR-005)

Karakter ke-10 (650 koin), elemen Bela Diri. Pasif *Parkour*: lompat ganda (tekan lompat lagi di udara) dan memantul dari
dinding arena (tidak aktif di Puncak Awan). Spesial *Pisau Lempar* (bisa di udara) menandai lawan 3 dtk: serangan
berikutnya +15%. Pamungkas *Serangan Atap*: melompat keluar layar, titik jatuh ditandai 0,8 dtk di bawah lawan; dash keluar
tanda menghindar, ditangkis tetap separuh damage. H-L *Selip Rendah* lolos di bawah proyektil, udara + Heavy *Injak Tikam*
memantul ke udara bila kena. Emote apa pun menurunkan tudung.
Model: `human-assassin-base.glb` (perempuan berkorset) diubah oleh `npm run asset` menjadi pria berjaket hoodie: dada
diratakan, pinggang diluruskan, pinggul & bokong dirampingkan, korset/harness/capelet/pelindung bahu dibuang, rompi
dicat menjadi hoodie (ritsleting, kantong, manset, ujung rajut), tudung arang berlapis merah, jogger, sneakers bersol
putih, rambut dipendekkan → `public/models/raka.glb` (±250 KB). Alis tebal dan tali tudung berayun ditambahkan saat dimuat.

```bash
npm run test:raka -- 150   # lompat ganda, pantulan dinding 100× per arena, tanda pisau, Serangan Atap, Selip Rendah, rasio menang
```

## Ulrak, pemburu orc pemanah (CR-006)

Karakter ke-11 (750 koin), elemen **Angin**, penembak jarak jauh pertama. Badan besar (`size` 1,1: hurtbox 1,87 m), lambat.
Spesial *Panah Berburu*: anak panah lurus setinggi dada (lawan yang menunduk lolos), tidak bisa di udara. Pasif *Naluri
Pemburu*: anak panah yang kena dari jarak ≥ 5 m +25% damage ("Tembakan Jauh!"). L-L-L ditutup *Tembakan Dekat* (lawan
terdorong, Ulrak terhentak mundur), H-L *Lompat Mundur Tembak*, udara + Heavy *Panah Tukik* (miring ke bawah). Pamungkas
*Hujan Panah*: area 4,4 m di posisi lawan ditandai 0,75 dtk, lalu dihujani panah (melambatkan, tangkisan cepat jebol) dan
ditutup panah besar yang melontarkan. Bot menjaga jarak. Menang & emote memutar klip *Eating* bawaan model.
Model: `orc-hunter-base.glb` → `public/models/ulrak.glb` (±225 KB) lewat `npm run asset`: kulit hijau lebih cerah, jubah
bulu serigala abu-perak, tunik hijau hutan, tali busur terang, bulu panah mint. Busur & anak panah diarahkan ulang tiap
frame (busur tegak, anak panah dari kepalan kanan ke busur); tempat anak panah di punggung ditambahkan saat dimuat.

```bash
npm run test:ulrak -- 150   # bonus jarak, panah vs lawan menunduk, Hujan Panah di 7 arena, lompat mundur di tepi, rasio menang
```

## Model baru Pyrra, Sylva, Terrok (CR-007)

Tiga karakter awal memakai model GLB (gameplay tidak berubah). `npm run asset` mengubah:
- `fire-cultist-base.glb` → `public/models/pyrra.glb`: jubah merah tua dipotong selutut, kulit hangat, kaki dipertebal
  dengan pembalut betis; tudung dilepas dan diganti rambut api di `glbrig.ts`. Menang & emote memutar klip *Dance*.
- `root-colossus-base.glb` → `public/models/sylva.glb`: kulit kayu hangat, daun hijau segar, bunga merah muda, mata menyala.
- `furnace-golem-base.glb` → `public/models/terrok.glb`: lava jadi batu abu-cokelat berurat emas, inti dada amber menyala.

Warna jingga/amber sangat terang di warna verteks otomatis menyala (aturan "bara" di `glowShader`). Pertandingan cermin:
Pyrra api biru, Sylva daun gugur (pergeseran hue di shader), Terrok batu kebiruan. Bentuk prosedural lama (`look.base`)
tampil bila model gagal dimuat.

## Model baru Aqualis, Zephyr, Voltrix

Tiga karakter awal berikutnya juga memakai model GLB (gameplay tidak berubah; bentuk prosedural lama tetap jadi cadangan).
Tidak ada model dasar baru, jadi model yang ada dipakai ulang lalu dibedakan lewat pakaian, warna, rambut, dan aksesori:

| Karakter | Model dasar | Hasil |
| --- | --- | --- |
| Aqualis | `human-assassin-base.glb` (bentuk asli) | Korset toska, capelet putih, rok jubah mengalir bertepi putih, rambut panjang berkuncir sian, cincin air bercahaya di lengan |
| Zephyr | `elf-assassin-base.glb` | Mantel hijau giok, rambut putih, sabuk putih, syal angin panjang yang berkibar; tudung & senjata dilepas |
| Voltrix | `human-assassin-base.glb` (dada rata) | Jaket indigo dengan lambang petir, pelindung bahu & lutut kuning, rambut runcing kuning yang sedikit menyala |

Model manusia hanya punya pelat wajah, jadi tempurung kepala, telinga, leher belakang, alis, dan rambut dibuat di
`GlbRig.humanHead` (dipakai Sifu, Aqualis, Voltrix); masker model dasar diwarnai kulit menjadi dagu dan leher. Rok berkulit
(`GlbRig.skirt`) dipakai Sifu dan Aqualis. Palet pemain 2 memutar kanal warna kain (`rot`): Aqualis magenta, Zephyr violet,
Voltrix merah. Bangun ulang model: `npm run asset -- aqualis zephyr voltrix`.

## Arena Jalan Kota (CR-008)

Arena kedelapan, netral (tanpa bonus elemen), 300 koin: jalan raya kota saat senja dengan ruko, neon, lampu jalan,
lampu lalu lintas, gedung berjendela menyala, dan jalan layang. Semua prosedural di `arenas.ts` (jendela gedung jauh
memakai satu tekstur kanvas). Efek *Motor Ngebut*: 5 dtk setelah ronde mulai lalu tiap 10 dtk, klakson + lampu merah +
sorot lampu depan 1,5 dtk lebih dulu, lalu motor melintas 13 m/s setinggi 0–0,8 m: 45 damage dan terlempar; menunduk
tetap kena, tangkis hanya chip, lompat lolos. Bot Mahir ke atas berhenti menyerang saat klakson dan melompati motor.

```bash
npm run test:kota -- 40   # jadwal & arah motor, berdiri/menunduk/tangkis, jendela lompat tiap karakter, bot menghindar
```

## Arena Oktagon (CR-009)

Arena kesembilan, netral, 300 koin: kandang segi delapan bergaya laga MMA (tanpa merek pihak ketiga). Lantai kanvas
dengan logo Elemental Clash, pagar kawat (panel depan tidak digambar agar kamera bebas), rangka lampu sorot, layar besar,
tribun penonton bersorak (InstancedMesh), dan kilatan kamera. Efek *Benturan Pagar*: petarung yang terlempar ke pagar
dengan kecepatan ≥ 4 m/s kena 25 damage tambahan (dibagi pertahanan), memantul ke tengah, dan masih bisa dikejar;
sekali per serangan, tidak berlaku untuk dorongan biasa atau di mode murni.

```bash
npm run test:oktagon   # benturan kiri/kanan, damage, pantulan, sekali per serangan, pemicu, K.O., pertandingan bot
```

## Sifu Wing, guru Wing Chun (CR-010)

Karakter Bela Diri, 700 koin. Model GLB dari `human-assassin-base.glb` (`npm run asset -- sifu`): atasan jubah
changshan; rok jubah berkulit yang ikut paha, tempurung kepala, rambut pendek, dan kancing simpul dibuat di `glbrig.ts`
(model dasar hanya punya pelat wajah). Gaya prosedural `sifu` menjadi cadangan. Nama kerja
"IPMAN" hanya inspirasi gaya; nama dan wajah dibuat generik. Kombo L-L-L ditutup *Pukulan Beruntun* (±6 pukulan,
`multi`), H-H-H ditutup *Dorongan Telapak Ganda*. Spesial *Pukulan Satu Inci* menjebol tangkisan dan melempar jauh.
Pamungkas *Seratus Pukulan* (`flurry`): terjangan yang tidak bisa ditangkis, 8 pukulan terkunci, lalu penutup melempar.
Pasif *Tangkis Lekat* (`parry`): tangkis yang ditekan ≤ 0,2 dtk sebelum kena menepis tanpa damage dan stamina,
penyerang jarak dekat terhuyung 0,55 dtk; jeda 0,5 dtk antartekanan; pamungkas dan bantingan tidak bisa ditepis.
Bot Mahir ke atas menunda tekanan tangkis agar jatuh di jendela tepis lalu langsung membalas.

```bash
npm run test:sifu -- 60   # jendela & jeda tepis, proyektil, balasan, jurus, pamungkas, bot, rasio menang per lawan
```

## Android

Proyek Android ada di `android/` (landscape, layar penuh imersif, minSdk 26 = Android 8).
JDK 21 (`~/.local/opt`) dan Android command-line tools (`~/Android/Sdk`) sudah terpasang; paket SDK belum,
karena lisensinya harus Anda setujui sendiri:

```bash
bash scripts/android-build.sh   # tampilkan lisensi → pasang SDK → build → APK debug
```

iOS: jalankan `npm i @capacitor/ios && npx cap add ios` di macOS dengan Xcode, lalu kunci orientasi ke landscape.

## Struktur

| Lokasi | Isi |
| --- | --- |
| `src/data.ts` | Elemen, 12 karakter + bos, jurus, 9 arena, 4 tingkat bot, tangga Mode Cerita |
| `src/game/` | Logika murni tanpa grafis: `fighter.ts` (state petarung), `match.ts` (hit, ronde, efek arena), `bot.ts` (AI) |
| `src/gfx/` | `character.ts` (model + rangka + animasi), `glbrig.ts` (karakter dari model GLB), `arenas.ts`, `fx.ts` (partikel), `fightview.ts` (kamera, efek jurus), `stage.ts` (renderer, kualitas) |
| `src/ui/` | HUD, kontrol sentuh/keyboard, ikon elemen, `controller.ts` (mode HP kontroler) |
| `src/net/` | `transport.ts` (soket native / relay dev / antar-tab), `room.ts` (protokol host & kontroler) |
| `src/main.ts` | Alur layar dan loop game |
| `src/save.ts`, `src/audio.ts` | Data simpanan lokal, audio sintetis |
| `scripts/` | `sim.ts` (simulasi keseimbangan), `shot.mjs` (uji visual headless), `android-build.sh` |

## Menyetel keseimbangan

Angka karakter dan jurus ada di `src/data.ts`. Setelah mengubahnya, jalankan `npm run sim -- 30` dan lihat tabel
menang per pasangan, urutan tingkat bot, serta durasi per arena.

## Cheat Code

┌────────────────┬────────────────────────────┐
│      Kode      │            Efek            │
├────────────────┼────────────────────────────┤
│ rich-guy       │ +1000 koin                 │
├────────────────┼────────────────────────────┤
│ unlimited-ulti │ Pamungkas selalu siap      │
├────────────────┼────────────────────────────┤
│ unlimited-dash │ Dash tidak memakai stamina │
├────────────────┼────────────────────────────┤
│ unlimited-hp   │ HP tidak pernah berkurang  │
└────────────────┴────────────────────────────┘