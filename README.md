# Three Legend — Website P2W Statis

Website premium untuk **Three Legend** (katalog P2W, fitur, tim) beserta **Dashboard Admin** untuk mengelola katalog produk. Seluruhnya berjalan dengan **HTML5, CSS3, dan Vanilla JavaScript murni** — tanpa database, tanpa backend, tanpa framework, dan tanpa layanan eksternal wajib. Cukup jalankan lewat Live Server atau unggah ke static hosting apa pun.

> **Keterbatasan penting:** data katalog dan passphrase admin disimpan di `localStorage` browser. Data yang ditambahkan admin **hanya** tersimpan di browser yang dipakai admin dan **tidak** otomatis muncul di browser pengunjung lain. Untuk memindahkan katalog ke browser/perangkat lain, gunakan fitur **Ekspor JSON** dan **Impor JSON** di dashboard.

---

## 1. Struktur Proyek

```
project/
├── index.html              Halaman utama (Home)
├── features.html           Halaman fitur
├── p2w.html                Katalog P2W publik
├── team.html               Halaman tim
├── admin.html              Pengalih ke /admin (redirect)
├── admin/
│   └── index.html          Dashboard admin — dibuka lewat URL /admin
├── assets/
│   ├── logo.png.webp
│   ├── fonts/              Font lokal (Cinzel, Plus Jakarta Sans)
│   └── images/             Hero, placeholder, dan gambar produk bawaan
├── css/
│   ├── global.css          Design system, variabel, komponen bersama
│   ├── home.css
│   ├── features.css
│   ├── p2w.css
│   ├── team.css
│   └── admin.css
├── js/
│   ├── store.js            Lapisan data localStorage (dipakai publik & admin)
│   ├── main.js             Interaksi global, reveal, toast, util UI
│   ├── navigation.js       Navigasi header/mobile + scroll state
│   ├── p2w.js              Render katalog publik, filter, pencarian, modal
│   └── admin.js            Auth antarmuka + CRUD + impor/ekspor
└── README.md
```

Folder `admin/index.html` dipakai agar URL `/admin` (tanpa nama file) dapat dibuka di Live Server maupun static hosting yang mendukung *directory index*. Jika server tidak mendukungnya, buka `/admin.html` — halaman itu akan mengalihkan ke `admin/`.

Halaman admin **tidak** ditautkan di navigasi publik, memakai `admin.html` yang tidak terdaftar di menu, dan `<meta name="robots" content="noindex, nofollow">`.

---

## 2. Menjalankan Website

**Live Server (VS Code):** klik kanan `index.html` → *Open with Live Server*, lalu buka `http://127.0.0.1:5500/` dan `http://127.0.0.1:5500/admin`.

**Static hosting** (GitHub Pages, Netlify, Cloudflare Pages, dll.): unggah seluruh isi folder ini. Tidak ada langkah build.

**Server statis lain (opsional):** `npx serve .` atau `python -m http.server` — pastikan server menyajikan `admin/index.html` untuk path `/admin`.

Website juga tetap terbuka lewat `file://`, tetapi `localStorage` pada `file://` bisa bersifat per-file di sebagian browser; Live Server/hosting lebih disarankan.

---

## 3. Dashboard Admin (`/admin`)

### Passphrase awal
Saat pertama kali dibuka, admin diminta membuat **passphrase sendiri** (minimal 8 karakter). Tidak ada password yang ditulis di dalam source code.

- Passphrase disimpan sebagai **hash PBKDF2-SHA256 bergaram** (150.000 iterasi, Web Crypto API) di `localStorage`; jika `crypto.subtle` tidak tersedia, dipakai hash fallback lokal. Tidak ada teks passphrase asli yang disimpan.
- Sesi aktif disimpan di `sessionStorage` (`tl_admin_session_v1`) sehingga tetap masuk saat halaman di-refresh, dan berakhir saat tab ditutup.
- 5 kali percobaan gagal → login dikunci sementara 30 detik.
- **Lupa passphrase?** Tersedia tautan "Lupa passphrase?" yang menghapus kunci admin (katalog produk tidak terhapus), lalu meminta setup ulang. Ini konsekuensi wajar dari aplikasi tanpa backend.
- Saat dashboard terbuka, admin dapat menambah **petunjuk passphrase** opsional (maks. 80 karakter) yang tampil di layar login.

> **Penting:** login ini hanya **penghalang antarmuka**, bukan keamanan sungguhan. Karena tidak ada backend, siapa pun yang menguasai browser/perangkat yang sama secara teknis dapat membaca atau menghapus `localStorage`. Jangan gunakan passphrase yang sama dengan akun penting lain.

### Kemampuan dashboard
- **Statistik katalog:** total, tersedia, langka, habis, draft.
- **Tabel produk:** cari (nama/kategori/kode), filter status, filter kategori, ubah status cepat lewat dropdown.
- **Tambah / Edit produk:** nama, kategori, harga (Rupiah, bilangan bulat), status, deskripsi, gambar — dilengkapi penghitung karakter, validasi per field, pratinjau kartu langsung, dan pratinjau gambar.
- **Hapus produk:** selalu melalui dialog konfirmasi.
- **Preview produk:** modal detail produk berisi semua metadata.
- **Empty state:** tampilan khusus saat katalog kosong atau filter tidak menemukan hasil.
- **Impor & Ekspor JSON:** unduh seluruh katalog, salin JSON ke clipboard, atau impor file JSON dengan mode **Gabung (merge)** / **Ganti semua (replace)** beserta ringkasan jumlah produk baru/diperbarui/sama.
- **Penyimpanan lokal:** meter perkiraan pemakaian, daftar cadangan otomatis (backup), muat ulang dari `localStorage`, dan pulihkan katalog bawaan (dengan konfirmasi).
- **Sinkronisasi antar-tab:** perubahan dari tab lain langsung dimuat ulang; jika kunci admin direset di tab lain, tab lain otomatis keluar.
- **Mode baca-saja:** jika `localStorage` tidak tersedia/diblokir, dashboard menampilkan peringatan dan menonaktifkan semua aksi yang mengubah data.
- **Panduan:** panel bantuan singkat di dalam dashboard.

---

## 4. Model Data

### Kunci penyimpanan
| Kunci | Media | Isi |
|---|---|---|
| `tl_products_v1` | `localStorage` | Array produk katalog |
| `tl_admin_auth_v1` | `localStorage` | Rekaman autentikasi admin (hash bergaram, bukan passphrase) |
| `tl_admin_session_v1` | `sessionStorage` | Sesi login tab aktif |
| `tl_products_v1_backup_<waktu>` | `localStorage` | Cadangan otomatis saat data produk rusak terdeteksi |

### Skema produk
```json
{
  "id": "p-lx2k9a-7f3c1b",
  "name": "Blade Ascendant",
  "description": "Deskripsi produk 10–400 karakter.",
  "price": 49000,
  "category": "Senjata",
  "image": "assets/images/products/blade-ascendant.webp",
  "imageSource": "url | upload | asset | none",
  "status": "active | limited | soldout | draft",
  "createdAt": "2026-12-15T09:00:00.000Z",
  "updatedAt": "2026-12-15T09:00:00.000Z"
}
```

- `imageSource: "url"` → `image` berupa `http(s)://…` atau `data:image/…`.
- `imageSource: "upload"` → `image` berupa data URL hasil kompresi browser.
- `imageSource: "asset"` → `image` berupa path relatif aset situs (mis. `assets/images/products/…`).
- `imageSource: "none"` → `image` kosong, memakai gambar placeholder.

### Status produk
| Status | Label | Tampil di publik | Bisa dipesan |
|---|---|---|---|
| `active` | Tersedia | Ya | Ya |
| `limited` | Langka | Ya | Ya |
| `soldout` | Habis | Ya | Tidak (tombol pesan dinonaktifkan) |
| `draft` | Draft | Tidak | Tidak |

### Format file ekspor/impor
```json
{
  "app": "three-legend",
  "type": "p2w-catalog",
  "version": 1,
  "exportedAt": "2026-12-17T10:00:00.000Z",
  "count": 6,
  "products": [ /* array produk dengan skema di atas */ ]
}
```
Impor menerima file ekspor ini **atau** array produk polos. Setiap produk divalidasi sebelum disimpan; produk tanpa `id` yang valid ditolak (impor tidak membuat ID otomatis; gunakan file hasil ekspor). Kesalahan ditampilkan lengkap sebelum data diterapkan.

### Validasi
| Field | Aturan |
|---|---|
| Nama | 3–64 karakter |
| Deskripsi | 10–400 karakter |
| Kategori | 2–30 karakter |
| Harga | Bilangan bulat 0–1.000.000.000 (0 = Gratis) |
| URL gambar | Maksimal 2.048 karakter, harus `http(s)://` atau `data:image/` |
| Unggah gambar | File gambar PNG/JPEG/WebP/GIF maks. 2 MB; dikompresi di browser ke sisi terpanjang 800 px (WebP → JPEG → PNG) hingga data URL ≤ 520.000 karakter |
| File impor JSON | Maks. 5 MB |
| Jumlah produk | Maks. 500 |
| Perkiraan kapasitas | ± 5 MB per origin (meter di dashboard bersifat perkiraan) |

### Penanganan data rusak
- Jika isi `tl_products_v1` bukan JSON valid / bukan array produk yang benar, data rusak disalin dulu ke `tl_products_v1_backup_<timestamp>`, lalu katalog bawaan (6 produk) dipulihkan dan banner pemberitahuan ditampilkan. Cadangan dapat diunduh ulang (via ekspor setelah muat) atau dihapus dari panel *Impor & Ekspor*.
- Jika rekaman auth rusak, rekaman dihapus dan layar setup passphrase baru ditampilkan beserta peringatan.
- Jika `localStorage` tidak bisa ditulis (mode privat/blokir), aplikasi masuk mode baca-saja tanpa crash.

---

## 5. Mengubah Katalog Bawaan

Produk bawaan (seed) didefinisikan di `DEFAULT_PRODUCTS` pada `js/store.js`. Jika daftar bawaan diubah, naikkan atau ubah `id` seed agar tidak bentrok, lalu gunakan tombol **Pulihkan Katalog Bawaan** di dashboard (atau hapus kunci `tl_products_v1` lewat DevTools) untuk menerapkannya.

Untuk menambah gambar produk bawaan baru: simpan file di `assets/images/products/`, lalu rujuk path relatifnya dengan `imageSource: "asset"`.

---

## 6. Alur Pengelolaan Tanpa Database

1. Admin mengelola katalog di `/admin` pada browsernya → tersimpan di `localStorage` browser tersebut.
2. Untuk menerbitkan ke pengunjung: admin membuka panel **Impor & Ekspor** → **Unduh File JSON**, lalu membagikan file itu ke pengelola situs. Cara paling sederhana untuk situs statis: jadikan isi file sebagai daftar bawaan di `js/store.js` lalu unggah ulang situs; atau minta pengunjung mengimpor sendiri file JSON tersebut lewat browser mereka (data tersimpan di browser masing-masing).
3. Tidak ada sinkronisasi otomatis antar-browser. Jangan menganggap perubahan admin langsung terlihat oleh pengunjung lain.

---

## 7. Checklist Uji Manual Singkat

1. Buka `/admin` → buat passphrase → dashboard tampil dengan 6 produk bawaan.
2. Tambah produk baru (semua field) → muncul di urutan teratas → refresh halaman → data tetap ada.
3. Edit produk, ubah status cepat, preview, hapus (batalkan lalu konfirmasi).
4. Coba validasi: nama < 3 karakter, harga huruf/negatif, deskripsi < 10 karakter, URL tidak valid, file non-gambar, file > 2 MB.
5. Ekspor JSON → impor kembali dengan mode Gabung dan Ganti semua.
6. Buka `p2w.html` di tab lain → produk `draft` tidak tampil, `soldout` tidak bisa dipesan, tombol pesan menyalin ringkasan pesanan ke clipboard.
7. Kosongkan katalog → tampil empty state; **Pulihkan Katalog Bawaan** memulihkan 6 produk.
8. Rusak `tl_products_v1` lewat DevTools (isi teks acak) → refresh → cadangan otomatis terbentuk dan katalog bawaan dipulihkan.
9. Blokir `localStorage`/mode privat → situs tetap tampil; dashboard masuk mode baca-saja.
10. Ukur tampilan di lebar 360–430 px (mobile) dan 1280–1440 px (desktop) — tidak ada scroll horizontal.
