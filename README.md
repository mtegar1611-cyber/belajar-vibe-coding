# Belajar Vibe Coding API

REST API sederhana untuk health check dan autentikasi user. Aplikasi dibuat
dengan Bun, TypeScript, Elysia, Drizzle ORM, dan MySQL.

## Technology stack

- **Bun** — runtime JavaScript/TypeScript, package manager, dan test runner.
- **TypeScript** — bahasa aplikasi dengan pemeriksaan tipe.
- **Elysia** — framework HTTP untuk menyusun route dan menangani request.
- **@elysiajs/swagger** — menghasilkan Swagger UI dan spesifikasi OpenAPI dari route Elysia.
- **Drizzle ORM** — akses database dan definisi schema berbasis TypeScript.
- **MySQL** — penyimpanan user dan session; koneksi dibuat melalui `mysql2`.
- **Drizzle Kit** — pembuatan dan penerapan migrasi database.

## Struktur project

```text
.
├── drizzle/                  # File migrasi SQL dan metadata Drizzle
├── src/
│   ├── app.ts                # Penyusunan aplikasi dan seluruh route
│   ├── index.ts              # Entry point: menjalankan server HTTP
│   ├── config/
│   │   └── env.ts            # Konfigurasi port dan URL database
│   ├── db/
│   │   ├── index.ts          # MySQL connection pool dan instance Drizzle
│   │   └── schema.ts         # Schema tabel user dan session
│   ├── routes/
│   │   ├── health.ts         # Endpoint health check
│   │   └── user-route.ts     # Endpoint registrasi dan autentikasi
│   └── services/
│       └── user-service.ts   # Logika bisnis user, password, dan session
├── tes/
│   └── api.test.ts           # Test endpoint dengan Bun test
├── .env.example              # Contoh variabel lingkungan
├── drizzle.config.ts          # Konfigurasi Drizzle Kit
├── package.json               # Scripts dan dependency
└── tsconfig.json              # Konfigurasi TypeScript
```

### Pola arsitektur

- `src/index.ts` membaca konfigurasi, membuat aplikasi dari `src/app.ts`, lalu
  membuka HTTP server.
- `src/app.ts` menggabungkan route. Pemisahan ini memungkinkan aplikasi diuji
  tanpa membuka port.
- `src/routes/` menangani HTTP request, validasi input, status, dan response.
- `src/services/` menjalankan logika bisnis dan interaksi dengan database.
- `src/db/` menyediakan koneksi database dan definisi schema yang dipakai
  service.
- Nama file mengikuti tanggung jawabnya: `*-route.ts` untuk route dan
  `*-service.ts` untuk logika bisnis.

## API

Default alamat server adalah `http://localhost:3000`. Port dapat diubah dengan
variabel `PORT`.

| Method | Path | Fungsi | Respons utama |
| --- | --- | --- | --- |
| `GET` | `/` | Memastikan API berjalan | `200`, `{ "message": "API is running" }` |
| `GET` | `/health/` | Health check | `200`, status `ok` dan timestamp ISO |
| `POST` | `/api/user` | Registrasi user | `201`; email duplikat menghasilkan `409` |
| `POST` | `/api/user/login` | Login dan membuat session | `200` dengan token; kredensial salah menghasilkan `401` |
| `GET` | `/api/user/current` | Mengambil user untuk token aktif | `200`; tanpa token valid menghasilkan `401` |
| `DELETE` | `/api/user/logout` | Menghapus session aktif | `200`; tanpa token valid menghasilkan `401` |

Payload registrasi:

```json
{
  "name": "Nama User",
  "email": "user@example.com",
  "password": "rahasia"
}
```

`name` wajib berisi 1–500 karakter; `email` dan `password` wajib tidak kosong.
Registrasi berhasil mengembalikan `{ "data": "ok" }`. Email harus unik.

Payload login:

```json
{
  "email": "user@example.com",
  "password": "rahasia"
}
```

Login berhasil mengembalikan token UUID di field `data`. Sertakan token tersebut
untuk endpoint current user dan logout:

```http
Authorization: Bearer <token>
```

Endpoint current user hanya mengembalikan `id`, `name`, `email`, dan
`created_at`; password tidak disertakan. Payload tidak valid ditolak dengan
`422`. Kesalahan autentikasi mengembalikan `401`.

## Swagger API documentation

Jalankan aplikasi, lalu buka Swagger UI di
[http://localhost:3000/swagger](http://localhost:3000/swagger). Dokumen OpenAPI
JSON tersedia di
[http://localhost:3000/swagger/json](http://localhost:3000/swagger/json).

Untuk mencoba endpoint yang membutuhkan autentikasi:

1. Gunakan `POST /api/user/login` dengan kredensial user yang sudah terdaftar.
2. Salin token UUID dari field `data` pada response login.
3. Klik **Authorize** di Swagger UI, lalu masukkan token tersebut. Swagger UI
   akan mengirimkannya sebagai `Authorization: Bearer <token>`.
4. Jalankan `GET /api/user/current` atau `DELETE /api/user/logout` dengan
   tombol **Try it out**.

Swagger membantu menjelajahi kontrak API, tetapi tidak menggantikan autentikasi
atau kontrol akses aplikasi.

## Database schema

Schema didefinisikan di `src/db/schema.ts`, menggunakan dua tabel MySQL:

### `user`

| Kolom | Tipe | Aturan |
| --- | --- | --- |
| `id` | `int` | Primary key, auto-increment |
| `name` | `varchar(500)` | Wajib |
| `email` | `varchar(255)` | Wajib, unique |
| `password` | `varchar(255)` | Wajib; menyimpan hash bcrypt |
| `created_at` | `timestamp` | Wajib, default waktu saat ini |

### `session`

| Kolom | Tipe | Aturan |
| --- | --- | --- |
| `id` | `int` | Primary key, auto-increment |
| `token` | `varchar(255)` | Wajib, unique |
| `user_id` | `int` | Wajib, foreign key ke `user.id` |
| `create_at` | `timestamp` | Wajib, default waktu saat ini |

Satu user dapat memiliki beberapa session. Login membuat token UUID dan
menyimpan session; logout menghapus session tersebut. Password di-hash
menggunakan `Bun.password` dengan algoritma bcrypt.

## Setup

### Prasyarat

- Bun (lihat [bun.sh](https://bun.sh/))
- MySQL

### Instalasi dan konfigurasi

1. Pasang dependency:

   ```sh
   bun install
   ```

2. Salin `.env.example` menjadi `.env`:

   ```sh
   cp .env.example .env
   ```

   Di Windows PowerShell, gunakan:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Sesuaikan `DATABASE_URL` pada `.env` dengan kredensial MySQL. Contoh:

   ```dotenv
   PORT=3000
   DATABASE_URL=mysql://root:password@localhost:3306/app_db
   ```

4. Buat database MySQL `app_db` jika belum ada:

   ```sql
   CREATE DATABASE app_db;
   ```

5. Terapkan migrasi yang tersedia:

   ```sh
   bun run db:migrate
   ```

Jangan gunakan kredensial contoh untuk deployment atau lingkungan produksi.

## Menjalankan aplikasi

Jalankan server dengan hot reload:

```sh
bun run dev
```

Atau jalankan tanpa mode watch:

```sh
bun run start
```

Server mencetak alamat dan port saat mulai. Default-nya `http://localhost:3000`.

## Test dan pemeriksaan tipe

Jalankan semua test:

```sh
bun test
```

Test endpoint berada di `tes/api.test.ts` dan menggunakan Bun test. Dependensi
service diisolasi dengan data in-memory, sehingga test tidak memerlukan MySQL;
data user dan session dibersihkan sebelum dan sesudah setiap skenario.

Periksa tipe TypeScript:

```sh
bun run typecheck
```

## Perintah database

- `bun run db:generate` — membuat file migrasi dari perubahan schema.
- `bun run db:migrate` — menerapkan migrasi ke database.
- `bun run db:push` — menerapkan schema langsung tanpa membuat file migrasi.
- `bun run db:studio` — membuka Drizzle Studio.
