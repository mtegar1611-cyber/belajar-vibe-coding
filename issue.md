# Rencana: Menambahkan dokumentasi API dengan Swagger

## Tujuan

Menyediakan Swagger UI agar pengguna dapat membaca dokumentasi API dan mencoba
request langsung dari browser tanpa harus menebak format endpoint, payload,
response, atau cara autentikasinya.

## Hasil yang diharapkan

- Swagger UI dapat dibuka di `http://localhost:3000/swagger`.
- Semua endpoint aplikasi tercantum di OpenAPI: `GET /`, `GET /health/`,
  registrasi, login, current user, dan logout.
- Pengguna dapat mencoba endpoint yang memerlukan login dengan memasukkan
  token melalui skema Bearer.
- Dokumentasi menjelaskan payload, response sukses, dan error yang memang
  dikembalikan API saat ini.
- Dokumentasi tidak mengubah perilaku endpoint yang sudah ada.

## Tahapan implementasi

### 1. Pelajari kontrak API sebelum mengubah kode

- Baca `src/app.ts`, `src/routes/health.ts`, dan
  `src/routes/user-route.ts`.
- Gunakan route dan test di `tes/api.test.ts` sebagai sumber perilaku aktual.
- Catat method, path, input wajib, batas panjang, status HTTP, dan bentuk
  response setiap endpoint.
- Jangan mengarang validasi atau response baru hanya untuk membuat dokumentasi
  terlihat lengkap. Jika ingin mengubah kontrak API, bahas sebagai perubahan
  terpisah.

### 2. Pasang plugin Swagger yang sesuai dengan Elysia

- Gunakan plugin Swagger untuk Elysia, yaitu package `@elysiajs/swagger`.
- Tambahkan dependency melalui Bun, bukan mengedit file lock secara manual.
- Pilih versi yang kompatibel dengan versi Elysia di `package.json`.
- Periksa dokumentasi versi plugin yang terpasang untuk mengetahui opsi
  konfigurasi dan URL OpenAPI JSON yang benar.

### 3. Pasang Swagger di app factory

- Integrasikan plugin di `src/app.ts`, yaitu tempat seluruh route aplikasi
  digabungkan.
- Pasang plugin sebelum route didaftarkan agar route root dan route dari plugin
  health maupun user dapat ditemukan di dokumentasi.
- Atur UI Swagger pada path `/swagger`.
- Pastikan alamat OpenAPI JSON yang disediakan plugin dapat diakses dan akan
  dicantumkan di README.
- Jangan menambahkan konfigurasi database atau rahasia ke dalam spesifikasi
  OpenAPI.

### 4. Tambahkan metadata API

- Isi informasi umum dokumentasi, minimal judul, deskripsi singkat, dan versi
  API.
- Tambahkan tag agar endpoint tersusun menjadi kelompok yang mudah ditemukan,
  misalnya `General`, `Health`, dan `User`.
- Beri setiap operasi ringkasan dan deskripsi singkat yang menjelaskan tujuan
  endpoint.
- Gunakan nama operasi yang konsisten dan mudah dipahami.

### 5. Dokumentasikan input, response, dan error

Tambahkan metadata route/schema di `src/routes/health.ts` dan
`src/routes/user-route.ts` agar Swagger menampilkan kontrak berikut:

| Method dan path | Informasi yang harus didokumentasikan |
| --- | --- |
| `GET /` | Response `200` dan pesan API berjalan |
| `GET /health/` | Response `200`, status `ok`, dan timestamp |
| `POST /api/user` | Body `name`, `email`, `password`; `name` 1–500 karakter; response `201`, email duplikat `409`, payload tidak valid `422` |
| `POST /api/user/login` | Body `email` dan `password`; response `200` dengan token, kredensial salah `401`, payload tidak valid `422` |
| `GET /api/user/current` | Memerlukan Bearer token; response `200` hanya berisi data publik user, token tidak valid `401` |
| `DELETE /api/user/logout` | Memerlukan Bearer token; response `200`, token tidak valid `401` |

- Tandai semua field body yang memang wajib.
- Gambarkan response sukses dan error dengan schema yang sesuai dengan
  response aktual. Validasi error Elysia yang kompleks boleh didokumentasikan
  secara umum bila bentuk detailnya belum menjadi kontrak stabil.
- Pastikan field password tidak muncul dalam response user.
- Untuk token login, jelaskan bahwa nilainya dipakai sebagai Bearer token pada
  endpoint current user dan logout.
- Periksa ejaan pesan error yang sudah dipakai aplikasi; jangan memperbaikinya
  diam-diam hanya dalam dokumentasi.

### 6. Dokumentasikan autentikasi Bearer

- Daftarkan security scheme HTTP Bearer pada OpenAPI.
- Kaitkan skema tersebut hanya dengan endpoint yang memerlukan token:
  `GET /api/user/current` dan `DELETE /api/user/logout`.
- Jangan menandai endpoint registrasi atau login sebagai endpoint yang
  memerlukan token.
- Pastikan alur Swagger mudah digunakan: login, salin nilai token dari
  response, tekan tombol **Authorize**, masukkan token, lalu coba endpoint
  terlindungi.

### 7. Tambahkan test dokumentasi

Tambahkan test pada `tes/api.test.ts` atau file test baru di folder `tes/`.
Gunakan Bun test dan pola isolasi data yang sudah dipakai test API.

- Pastikan route Swagger UI tersedia pada path yang dikonfigurasi.
- Pastikan endpoint OpenAPI JSON mengembalikan response sukses dan JSON yang
  valid.
- Periksa spesifikasi memuat semua enam endpoint aplikasi dengan method yang
  benar.
- Periksa schema request registrasi dan login mencantumkan field wajib serta
  batas nama.
- Periksa response login dan skema Bearer tercantum.
- Periksa hanya current user dan logout yang ditandai memerlukan Bearer token.
- Pastikan spesifikasi tidak mengekspos password sebagai response user,
  kredensial database, atau rahasia lain.
- Test tetap dapat dijalankan tanpa koneksi MySQL.

### 8. Perbarui dokumentasi project

Perbarui `README.md` agar pengguna mengetahui:

- URL Swagger UI lokal (`/swagger`) dan URL OpenAPI JSON yang sebenarnya.
- Cara menjalankan aplikasi sebelum membuka Swagger.
- Cara menggunakan login dan Bearer token di Swagger UI.
- Bahwa Swagger mendokumentasikan endpoint aplikasi dan bukan pengganti
  konfigurasi akses atau autentikasi server.

### 9. Validasi hasil

- Jalankan `bun run typecheck`.
- Jalankan seluruh test dengan `bun test`.
- Jalankan aplikasi dan buka `/swagger` melalui browser.
- Pastikan seluruh endpoint tampil, request body dapat dicoba, dan endpoint
  terlindungi berhasil setelah Bearer token diotorisasi.
- Pastikan halaman OpenAPI JSON dapat dibuka dan tidak berisi nilai sensitif.

## Kriteria selesai

- Swagger UI tersedia di `/swagger` dan spesifikasi OpenAPI dapat diambil.
- Semua endpoint dan kontrak pentingnya didokumentasikan secara akurat.
- Autentikasi Bearer dapat digunakan dari Swagger UI untuk current user dan
  logout.
- Test dokumentasi, test API, dan typecheck lulus.
- README menjelaskan cara membuka serta menggunakan Swagger.
