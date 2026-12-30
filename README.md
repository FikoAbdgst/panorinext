# PanoriCam Web

Aplikasi web PanoriCam: katalog frame photo booth, sesi booth, hasil foto/GIF, flipbook, testimoni, panel admin, dan **paket frame premium**.

Dokumen ini sekaligus menjadi catatan produk + teknis untuk fitur premium (belum ada PRD terpisah). Bagian **“Hal yang perlu diperhatikan”** menjelaskan masalah, dampak, dan saran perbaikan. Bagian **“Rencana eksekusi P0”** adalah rencana yang **belum dikerjakan**.

---

## Daftar isi

1. [Menjalankan proyek](#1-menjalankan-proyek)
2. [Environment variables](#2-environment-variables)
3. [Status fitur premium saat ini](#3-status-fitur-premium-saat-ini)
4. [Konsep dasar premium (penjelasan awam)](#4-konsep-dasar-premium-penjelasan-awam)
5. [Alur premium end-to-end](#5-alur-premium-end-to-end)
6. [Peta file premium](#6-peta-file-premium)
7. [Model data premium](#7-model-data-premium)
8. [Keputusan desain yang sudah berlaku](#8-keputusan-desain-yang-sudah-berlaku)
9. [Hal yang perlu diperhatikan + saran](#9-hal-yang-perlu-diperhatikan--saran)
10. [Keputusan produk yang perlu dijawab](#10-keputusan-produk-yang-perlu-dijawab)
11. [Rencana eksekusi P0](#11-rencana-eksekusi-p0)
12. [Checklist rilis premium](#12-checklist-rilis-premium)
13. [Glossary](#13-glossary)
14. [Cetak & Kirim](#14-cetak--kirim)
15. [Live Photobooth (jarak jauh)](#15-live-photobooth-jarak-jauh)

---

## 1. Menjalankan proyek

Prasyarat: Node.js, pnpm, dan akses ke project Supabase.

```bash
pnpm install
pnpm dev
```

Perintah penting:

| Perintah            | Fungsi                                                    |
| ------------------- | --------------------------------------------------------- |
| `pnpm dev`          | Menjalankan Next.js di mode development.                  |
| `pnpm build`        | Build produksi.                                           |
| `pnpm start`        | Menjalankan hasil build.                                  |
| `pnpm lint`         | ESLint.                                                   |
| `pnpm seed:frames`  | Seed frame dari folder aset. Bisa menandai frame premium. |
| `pnpm create:admin` | Membuat akun admin.                                       |
| `pnpm check:slots`  | Memeriksa deteksi slot frame.                             |

Contoh seed frame premium (detail ada di komentar `scripts/seed-frames.ts`):

```bash
pnpm seed:frames --premium=slug-frame-a,slug-frame-b --premium-price=25000
```

Migrasi database ada di `supabase/migrations/` dan dijalankan lewat Supabase CLI/Studio sesuai alur tim.

---

## 2. Environment variables

| Variable                        | Wajib             | Dipakai untuk                                                                                      |
| ------------------------------- | ----------------- | -------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Ya                | URL project Supabase (client & server).                                                            |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya                | Supabase client publik (auth/admin login).                                                         |
| `SUPABASE_SERVICE_ROLE_KEY`     | Ya                | Query server yang melewati RLS (premium, transaksi, storage). **Jangan pernah** dipakai di client. |
| `GMAIL_USER`                    | Untuk fitur email | Akun Gmail pengirim hasil foto.                                                                    |
| `GMAIL_APP_PASSWORD`            | Untuk fitur email | App password Gmail.                                                                                |
| `EMAIL_FROM`                    | Opsional          | Nama/alamat pengirim email.                                                                        |
| `GEMINI_API_KEY`                | Opsional          | Isi otomatis form admin dengan AI Gemini (termasuk analisis gambar). Tanpa ini memakai mode lokal. |
| `OPENAI_API_KEY`                | Opsional          | Alternatif provider AI untuk isi otomatis form admin (OpenAI-compatible).                           |
| `NEXT_PUBLIC_PREMIUM_ENABLED`   | Usulan baru       | Saklar halaman premium publik. Belum dipakai di kode saat ini.                                     |
| `LIVEKIT_URL`                   | Untuk fitur live  | URL WebSocket project LiveKit Cloud (`wss://...`).                                                  |
| `LIVEKIT_API_KEY`               | Untuk fitur live  | API key LiveKit untuk menerbitkan token peserta & membuat room.                                    |
| `LIVEKIT_API_SECRET`            | Untuk fitur live  | API secret LiveKit. **Hanya di server**, jangan pernah diekspos ke client.                         |

Catatan:

- Variabel `NEXT_PUBLIC_*` ditanam saat **build**, jadi mengubahnya di hosting biasanya perlu redeploy.
- `SUPABASE_SERVICE_ROLE_KEY` hanya boleh dipakai di server (`src/lib/supabase/admin.ts`).
- Tombol **Isi dengan AI** di form CRUD admin memakai `GEMINI_API_KEY`/`OPENAI_API_KEY` bila diisi. Tanpa API key, fitur tetap berjalan memakai generator lokal (tanpa jaringan).

---

## 3. Status fitur premium saat ini

Saklar utama ada di `src/lib/premium/availability.ts`:

```ts
export const PREMIUM_PUBLIC_ENABLED = false
```

Selama `false`:

- `/premium` menampilkan halaman **“Ruang Premium segera hadir”**.
- `/premium/[slug]` juga menampilkan halaman coming soon.
- `/premium/room` tanpa sesi menampilkan coming soon.
- Link premium di navbar/footer/katalog frame mengarah ke halaman coming soon.
- **Panel admin tetap berfungsi**: admin masih bisa membuat paket, menyetujui transaksi, dan membuat ruang manual.
- Database, RPC, dan alur pembayaran tetap ada; yang dimatikan hanya akses publik.

Jadi saat ini produknya **“sudah dibangun tapi belum dibuka”**, bukan “belum ada”.

---

## 4. Konsep dasar premium (penjelasan awam)

Supaya alurnya mudah dipahami, ini istilah yang dipakai:

| Istilah               | Arti sederhana                                                                                                        |
| --------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Frame**             | Overlay PNG yang dipakai di atas foto. Punya lubang (slot) tempat foto masuk.                                         |
| **Frame gratis**      | `access_type = 'free'`, bisa dipakai siapa saja.                                                                      |
| **Frame premium**     | `access_type = 'premium'`, hanya bisa dipakai kalau punya akses.                                                      |
| **Paket (pack)**      | Kumpulan frame premium yang dijual satu harga. Contoh: “Paket Ulang Tahun, 8 frame, 7 hari”.                          |
| **Kode akses**        | 8 karakter, misalnya `ABCD-EFGH`. Ini seperti tiket masuk.                                                            |
| **Redeem**            | Memasukkan kode untuk membuka ruang premium di perangkat tersebut.                                                    |
| **Masa aktif**        | Dihitung **mulai pertama kali kode dipakai**, bukan saat dibeli.                                                      |
| **Cookie sesi**       | Semacam gelang masuk: setelah redeem, browser tidak perlu mengetik kode lagi.                                         |
| **Snapshot**          | Salinan isi paket saat pembelian. Kalau admin mengubah isi paket nanti, pembeli lama tetap mendapat isi yang ia beli. |
| **Pembayaran manual** | Customer transfer/QRIS, upload bukti, lalu admin memeriksa dan menyetujui.                                            |

Contoh sederhana:

> Budi membeli Paket A (7 hari) tanggal 10 Januari. Kode baru dibuat setelah admin menyetujui tanggal 11 Januari. Budi baru memasukkan kode tanggal 12 Januari pukul 10.00. Maka masa aktifnya sampai 19 Januari pukul 10.00. Kalau Budi tidak pernah memasukkan kode, masa aktifnya tidak pernah mulai.

Satu kode membuka **semua frame dalam paket itu**, bukan satu frame per kode. Kode bisa dipakai di beberapa perangkat dengan cara memasukkan kode yang sama; cookie tiap perangkat akan menunjuk ke sesi yang sama.

---

## 5. Alur premium end-to-end

### 5.1 Gambaran besar

```mermaid
flowchart TD
  A[Customer buka /premium] --> B[Pilih paket]
  B --> C[Checkout: nama, WhatsApp, metode, bukti]
  C --> D[POST /api/payment]
  D --> E[(transactions: pending)]
  E --> F[Admin cek bukti di /admin/transactions]
  F -->|Approve| G[RPC approve_transaction_with_code]
  G --> H[(premium_access: kode 8 karakter)]
  H --> I[Kode tampil di status pembayaran + dikirim via WhatsApp]
  I --> J[Customer redeem kode]
  J --> K[RPC redeem_premium_code]
  K --> L[(first_used_at, expires_at, session_token)]
  L --> M[Cookie panoricam_premium]
  M --> N[/premium/room]
  N --> O[/booth?frame_id=...]
  F -->|Reject| P[(transactions: rejected)]
```

### 5.2 Pembelian

1. **Customer membuka `/premium`** (`src/app/(public)/premium/page.tsx`).
   - Kalau saklar aktif, server memanggil `listPacks({ activeOnly: true })`.
   - Setiap paket dirender sebagai `PackCard` dengan preview frame (ada watermark CSS “Preview”).
   - Panel “Sudah punya kode?” menampilkan `RedeemForm`, atau tombol “Buka ruang premium” kalau cookie sesi masih valid.

2. **Customer membuka detail paket** `/premium/[slug]` (`src/app/(public)/premium/[slug]/page.tsx`).
   - Menampilkan harga, durasi, jumlah frame, dan preview isi paket.
   - Kalau customer sudah punya akses aktif untuk paket yang sama, tombol berubah menjadi “Buka ruang premium”.
   - Kalau belum, muncul tombol “Beli paket” yang membuka modal `PackCheckout`.

3. **Customer mengisi checkout** (`src/components/public/premium/pack-checkout.tsx`).
   - Nama (wajib), WhatsApp (opsional).
   - Metode: **E-Wallet (DANA)** atau **QRIS**.
   - Bukti pembayaran: JPG/PNG, maksimal **2 MB**.
   - Nomor DANA dan gambar QRIS saat ini ditulis langsung di komponen.

4. **Submit ke `POST /api/payment`** (`src/app/api/payment/route.ts`).
   - Validasi input, paket harus aktif dan punya frame.
   - Upload bukti ke bucket privat `payment-proofs` dengan nama UUID.
   - Insert ke tabel `transactions` dengan `pack_id`, `frame_id = null`, `status = pending`.
   - Trigger database mengisi `order_id`, `amount`, dan snapshot `transaction_frames`.
   - Response mengembalikan `order_id`.

5. **Customer menunggu**.
   - `order_id` disimpan di `localStorage` dengan key `pendingPackPayment` (berlaku 24 jam).
   - Modal menampilkan status “Menunggu konfirmasi admin”.
   - Client memanggil `GET /api/payment-status/[orderId]` setiap **5 detik**.

### 5.3 Status pembayaran

`src/app/api/payment-status/[orderId]/route.ts`:

- Mencari transaksi berdasarkan `order_id`.
- Kalau status `approved` dan `pack_id` tidak null:
  - ambil `premium_access.code` berdasarkan `transaction_id`;
  - ambil nama paket;
  - kembalikan `room_code` dan `pack_name`.
- Response contoh setelah disetujui:

```json
{
  "success": true,
  "status": "approved",
  "room_code": "ABCDEFGH",
  "pack_id": 12,
  "pack_name": "Paket Ulang Tahun"
}
```

Client lalu menyimpan kode di `localStorage` (`approvedPackPayment`) dan menampilkan form redeem yang sudah terisi otomatis.

### 5.4 Persetujuan admin

1. Admin membuka `/admin/transactions`.
2. Admin melihat bukti pembayaran (signed URL, berlaku 1 jam).
3. **Approve** memanggil `approveTransactionAction` (`src/app/admin/(panel)/transactions/actions.ts`).
4. Server action memastikan transaksi masih `pending`, lalu memanggil RPC:

```sql
select * from public.approve_transaction_with_code(p_transaction_id);
```

5. RPC (`supabase/migrations/20261020000001_packs_premium.sql`) melakukan secara atomik:
   - update transaksi menjadi `approved` dan isi `approved_at`;
   - kalau `pack_id` null (transaksi frame lama), selesai tanpa kode;
   - kalau sudah ada `premium_access` untuk transaksi itu, pakai yang lama;
   - kalau belum, buat kode 8 karakter unik;
   - trigger `snapshot_premium_access_frames` menyalin isi paket ke `premium_access_frames`.
6. Server action mengembalikan kode dan nama paket.
7. UI admin menampilkan kode + tombol **Salin kode** dan **Kirim via WhatsApp** (`wa.me`, bukan API otomatis).
8. **Reject** hanya mengubah status transaksi menjadi `rejected`.

Kode dibuat dari alfabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (tanpa huruf/angka yang mudah tertukar seperti `I`, `O`, `0`, `1`).

### 5.5 Redeem kode

1. Customer mengisi `RedeemForm` di `/premium` atau `/premium/room`.
2. `redeemPremiumCodeAction` (`src/app/(public)/premium/actions.ts`):
   - normalisasi kode (huruf besar, buang spasi/tanda hubung);
   - wajib 8 karakter;
   - panggil RPC `redeem_premium_code`.
3. RPC (`supabase/migrations/20261020000003_fix_redeem_premium_code.sql`) melakukan:
   - cari kode dengan `for update` (mencegah race condition);
   - tolak kalau kode tidak ada atau `revoked_at` terisi;
   - pastikan paket masih aktif;
   - **pemakaian pertama**: isi `first_used_at`, `expires_at = now() + duration_days`, buat `session_token`;
   - **pemakaian berikutnya**: kalau masih aktif, kembalikan token yang sama; kalau sudah kedaluwarsa, gagal;
   - kalau token belum ada, buat token baru.
4. Server action menyimpan cookie `panoricam_premium` berisi token, `httpOnly`, `sameSite=lax`, `secure` di produksi, dan `maxAge` sampai `expires_at`.
5. Redirect ke `/premium/room`.

### 5.6 Ruang premium

`src/app/(public)/premium/room/page.tsx`:

- Membaca cookie lalu memanggil `getActivePremiumAccessByToken`.
- Query valid: `session_token = token`, `revoked_at is null`, `expires_at > now`.
- Daftar frame diambil dari **snapshot** `premium_access_frames`, bukan langsung dari `pack_frames`.
- Preview di ruang premium **tanpa watermark**.
- Tombol “Pakai frame” mengarah ke `/booth?frame_id=...`.
- Tombol “Keluar ruang” hanya menghapus cookie lokal; kode dan akses tetap valid.

### 5.7 Pemakaian di booth

`src/app/booth/page.tsx`:

- Frame `free` → langsung boleh dipakai.
- Frame `premium` → harus memenuhi salah satu:
  - cookie sesi valid **dan** frame ada di snapshot akses; atau
  - `order_id` dari transaksi lama yang `approved` untuk frame tersebut (jalur legacy per-frame).
- Kalau tidak memenuhi → redirect ke `/premium`.
- `accessExpiresAt` dikirim ke client; `booth-client.tsx` mengecek setiap maksimal 60 detik dan redirect ke `/premium` saat habis.

### 5.8 Jalur manual admin

`/admin/rooms` (`src/app/admin/(panel)/rooms/actions.ts`):

- **Buat ruang manual**: pilih paket, kode opsional (kalau kosong dibuat otomatis), nama, WhatsApp, expiry opsional.
- **Ubah ruang**: ganti paket, kode, nama, WhatsApp, expiry, revoke.
- **Hapus ruang**.
- Kalau admin mengisi expiry, `first_used_at` langsung diisi sekarang (masa aktif dianggap sudah berjalan).
- Kalau expiry dikosongkan, `first_used_at` dan `session_token` dikosongkan lagi.

Jalur ini berguna untuk penjualan offline, kompensasi, atau customer yang membayar langsung ke admin.

### 5.9 Ringkasan status akses

| Status    | Arti                                                                |
| --------- | ------------------------------------------------------------------- |
| `unused`  | Kode belum pernah dipakai; `first_used_at` dan `expires_at` kosong. |
| `active`  | Sudah dipakai dan belum kedaluwarsa.                                |
| `expired` | `expires_at` sudah lewat.                                           |
| `revoked` | Admin mencabut akses lewat `revoked_at`.                            |

---

## 6. Peta file premium

| File                                                             | Tanggung jawab                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------- |
| `src/lib/premium/availability.ts`                                | Saklar halaman premium publik.                                       |
| `src/lib/premium/types.ts`                                       | Tipe data, nama cookie, normalisasi & format kode, status akses.     |
| `src/lib/premium/session.ts`                                     | Baca/set/hapus cookie sesi premium.                                  |
| `src/lib/premium/queries.ts`                                     | Query akses aktif, frame akses, daftar ruang (server, service role). |
| `src/lib/premium/code.ts`                                        | Generator kode untuk pembuatan ruang manual.                         |
| `src/app/(public)/premium/page.tsx`                              | Halaman katalog paket + panel redeem.                                |
| `src/app/(public)/premium/[slug]/page.tsx`                       | Detail paket + checkout.                                             |
| `src/app/(public)/premium/room/page.tsx`                         | Ruang premium dan daftar frame.                                      |
| `src/app/(public)/premium/actions.ts`                            | Server action redeem & keluar ruang.                                 |
| `src/components/public/premium/pack-checkout.tsx`                | Modal checkout, upload bukti, polling status.                        |
| `src/components/public/premium/frame-preview.tsx`                | Preview frame + watermark CSS.                                       |
| `src/components/public/premium/redeem-form.tsx`                  | Form redeem kode.                                                    |
| `src/app/api/payment/route.ts`                                   | API pembuatan transaksi + upload bukti.                              |
| `src/app/api/payment-status/[orderId]/route.ts`                  | API status pembayaran.                                               |
| `src/lib/transactions/queries.ts`                                | Data transaksi untuk admin.                                          |
| `src/app/admin/(panel)/transactions/actions.ts`                  | Approve/reject transaksi.                                            |
| `src/app/admin/(panel)/rooms/actions.ts`                         | CRUD ruang premium manual.                                           |
| `supabase/migrations/20261020000001_packs_premium.sql`           | Tabel, RPC approve & redeem, generator kode.                         |
| `supabase/migrations/20261020000002_packs_premium_rls.sql`       | RLS tabel premium.                                                   |
| `supabase/migrations/20261020000003_fix_redeem_premium_code.sql` | Perbaikan RPC redeem.                                                |
| `supabase/migrations/20261020000004_pack_frame_integrity.sql`    | Paket hanya boleh berisi frame premium.                              |
| `supabase/migrations/20261021000001_pack_frame_snapshots.sql`    | Snapshot transaksi & akses.                                          |

---

## 7. Model data premium

### 7.1 `packs`

Satu baris = satu paket jual.

| Kolom           | Arti                                                               |
| --------------- | ------------------------------------------------------------------ |
| `id`            | Primary key.                                                       |
| `name`, `slug`  | Nama & URL paket.                                                  |
| `description`   | Deskripsi opsional.                                                |
| `price`         | Harga paket.                                                       |
| `duration_days` | Lama masa aktif setelah redeem pertama.                            |
| `is_active`     | Kalau false, paket tidak muncul di publik dan tidak bisa diredeem. |
| `sort_order`    | Urutan tampil.                                                     |

### 7.2 `pack_frames`

Isi paket (many-to-many ke `frames`). Trigger memastikan hanya frame `access_type = 'premium'` yang boleh masuk.

### 7.3 `frames.access_type`

- `free` → bisa dipakai siapa saja.
- `premium` → butuh akses.

### 7.4 `transactions`

Mencatat pembelian. Untuk paket, `frame_id` null dan `pack_id` terisi.

| Kolom penting   | Arti                                           |
| --------------- | ---------------------------------------------- |
| `order_id`      | Kode pesanan, format `ORD + YYYYMMDD + 6 hex`. |
| `status`        | `pending`, `approved`, `rejected`.             |
| `amount`        | Diisi trigger dari harga paket/frame.          |
| `payment_proof` | Path file di bucket `payment-proofs`.          |
| `approved_at`   | Waktu disetujui.                               |

### 7.5 `transaction_frames`

Snapshot isi paket **saat transaksi dibuat**. Kalau isi paket diubah setelah pembelian, transaksi lama tetap punya daftar frame aslinya.

### 7.6 `premium_access`

Satu baris = satu kode / satu akses.

| Kolom            | Arti                                 |
| ---------------- | ------------------------------------ |
| `transaction_id` | Unik, boleh null untuk ruang manual. |
| `pack_id`        | Paket yang dibeli.                   |
| `code`           | 8 karakter unik, uppercase.          |
| `first_used_at`  | Kapan kode pertama dipakai.          |
| `expires_at`     | Kapan akses berakhir.                |
| `session_token`  | UUID untuk cookie sesi. Unik.        |
| `revoked_at`     | Kalau diisi, akses dicabut.          |

Constraint:

- `code ~ '^[A-Z0-9]{8}$'`.
- `first_used_at` dan `expires_at` harus sama-sama kosong atau sama-sama terisi.
- `transaction_id` unik → satu transaksi maksimal satu akses.

### 7.7 `premium_access_frames`

Snapshot isi paket untuk satu akses. Ini yang dibaca ruang premium dan guard booth.

- `on delete cascade` dari `premium_access`.
- `on delete cascade` dari `frames` (kalau frame dihapus, hilang dari snapshot).

### 7.8 RLS dan service role

- `premium_access` hanya bisa dibaca lewat service role / admin; tidak ada akses publik langsung.
- Semua query premium di server memakai `createAdminClient()` yang memakai `SUPABASE_SERVICE_ROLE_KEY`.
- Artinya: **validasi akses harus benar-benar terjadi di server**. Jangan pernah mengandalkan tampilan/JS client saja.

---

## 8. Keputusan desain yang sudah berlaku

1. **Satu kode per pembelian paket**, bukan per frame. Tujuannya sederhana untuk customer.
2. **Masa aktif mulai saat redeem pertama**, bukan saat pembelian. Pembeli tidak dirugikan kalau telat memakai.
3. **Pembayaran manual** (transfer/QRIS + bukti) supaya tidak perlu payment gateway.
4. **Snapshot isi paket** supaya perubahan paket oleh admin tidak mengubah hak pembeli lama.
5. **Kode dibuat di server** dengan alfabet yang tidak ambigu.
6. **Sesi memakai cookie httpOnly** supaya token tidak bisa dibaca JavaScript.
7. **Halaman publik dimatikan lewat flag** supaya fitur bisa disiapkan tanpa membuka akses.
8. **Akses legacy per-frame tetap didukung** lewat `order_id` yang approved, untuk transaksi lama sebelum sistem paket.

---

## 9. Hal yang perlu diperhatikan + saran

Bagian ini menjelaskan setiap temuan: **kondisi sekarang**, **kenapa penting**, **skenario**, dan **saran**. Prioritas:

- **P0** = sebaiknya selesai sebelum premium dibuka ke publik.
- **P1** = penting, segera setelah launch.
- **P2** = peningkatan/kebersihan.

### P0-1. Saklar premium masih hardcoded

**Kondisi sekarang**

`src/lib/premium/availability.ts` berisi `export const PREMIUM_PUBLIC_ENABLED = false;`. Untuk mengaktifkan, developer harus mengubah kode lalu deploy.

**Kenapa penting**

- Tidak bisa membedakan perilaku staging dan produksi tanpa mengubah kode.
- Risiko lupa mengembalikan flag saat ada masalah.
- Tidak ada cara cepat mematikan fitur tanpa deploy ulang.

**Skenario**

Admin ingin mencoba alur premium di staging, sementara produksi tetap “segera hadir”. Dengan kondisi sekarang, keduanya memakai nilai yang sama dari kode.

**Saran**

- Ubah menjadi env, misalnya:

  ```ts
  export const PREMIUM_PUBLIC_ENABLED =
    process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true"
  ```

- Dokumentasikan bahwa perubahan env butuh redeploy.
- Tambahkan `.env.example` (atau catatan di README ini) berisi variabel tersebut.
- Saat mau rollback, cukup set `false` lalu redeploy.

**File:** `src/lib/premium/availability.ts`, konfigurasi hosting.

---

### P0-2. Kode aktif bisa gagal diredeem kalau paket dinonaktifkan

**Kondisi sekarang**

Di `redeem_premium_code`, paket dicek `is_active = true` **sebelum** memeriksa apakah kode sudah pernah dipakai. Urutannya kira-kira:

1. cari kode;
2. cek revoked;
3. **cari paket yang aktif**;
4. kalau `first_used_at` null → mulai masa aktif;
5. kalau sudah aktif → kembalikan token.

**Kenapa penting**

Kalau admin menonaktifkan paket (`is_active = false`) — misalnya paket sudah tidak dijual — customer yang **masih dalam masa aktif** tidak bisa redeem di perangkat baru. Cookie lama masih jalan karena pengecekan sesi tidak melihat status paket, jadi perilakunya tidak konsisten:

- di HP yang sudah login → masih bisa masuk;
- di laptop baru → kode ditolak.

**Skenario**

Budi membeli Paket A 30 hari. Di hari ke-10, admin mengarsipkan Paket A karena sudah tidak dijual. Budi ingin membuka ruang premium dari laptop kantor. Kode Budi ditolak, padahal masa aktifnya masih 20 hari.

**Saran**

- Cek `is_active` **hanya** saat `first_used_at is null` (pembelian baru).
- Kalau akses sudah pernah dipakai dan belum expired, izinkan redeem meskipun paket sudah diarsipkan.
- Tambahkan test untuk kasus ini.

**File:** migrasi RPC `redeem_premium_code`.

---

### P0-3. Endpoint status pembayaran membocorkan kode akses

**Kondisi sekarang**

`GET /api/payment-status/[orderId]` bisa dipanggil tanpa login. Kalau transaksi sudah `approved`, endpoint mengembalikan `room_code` (kode akses premium).

`order_id` berformat:

```text
ORD + YYYYMMDD + 6 karakter hex
```

Enam karakter hex = `16^6 = 16.777.216` kemungkinan per tanggal. Tidak ada rate limit.

**Kenapa penting**

`order_id` berfungsi seperti **kunci** untuk melihat kode. Siapa pun yang bisa menebak atau mendapatkan `order_id` orang lain bisa memperoleh kode premium tanpa membayar. Angka 16,7 juta terdengar besar, tetapi dengan request otomatis dan tanpa pembatasan, ruang tebaknya bukan tidak mungkin. Yang lebih mungkin: `order_id` bocor lewat screenshot, log, atau tautan yang dibagikan.

**Skenario**

Seorang penyerang mengirim banyak request ke endpoint status dengan `order_id` tebakan. Setiap transaksi approved yang berhasil ditebak menghasilkan kode premium yang bisa langsung dipakai.

**Saran (pilih salah satu)**

1. **Terbaik — token status terpisah**
   - Tambah kolom `status_token` (random 32 byte) di `transactions`.
   - Saat `/api/payment` membuat transaksi, generate token dan kembalikan ke client.
   - Client menyimpan token bersama `order_id`.
   - Endpoint mewajibkan `?token=...` dan mencocokkannya.
   - Response salah selalu 404 generik.

2. **Alternatif murah — jangan kirim kode dari endpoint publik**
   - Endpoint hanya mengembalikan status (`pending`/`approved`/`rejected`).
   - Kode hanya terlihat di admin dan dikirim via WhatsApp.
   - Kelemahan: customer yang menutup modal tidak bisa melihat kode lagi.

3. **Minimal**
   - Tambah `Cache-Control: no-store`.
   - Tambah rate limit per IP dan per `order_id`.
   - Jangan bedakan pesan “tidak ditemukan” vs “token salah”.

**File:** `src/app/api/payment-status/[orderId]/route.ts`, `src/app/api/payment/route.ts`, `pack-checkout.tsx`, migrasi `transactions`.

---

### P0-4. Siapa pun dengan anon key bisa upload ke bucket bukti bayar

**Kondisi sekarang**

Policy storage `payment_proofs_insert_public` mengizinkan role `anon` dan `authenticated` melakukan insert ke bucket `payment-proofs`:

```sql
create policy payment_proofs_insert_public
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'payment-proofs');
```

Padahal upload bukti pembayaran dilakukan **di server** (`/api/payment`) memakai service role.

**Kenapa penting**

Anon key memang publik (dipakai browser untuk login admin). Dengan policy ini, siapa pun yang punya anon key bisa mengunggah file 2 MB berulang kali ke storage project, meskipun tidak pernah checkout. Ini bisa:

- menghabiskan kuota storage;
- menimbulkan biaya;
- menjadi tempat menaruh file yang tidak diinginkan.

**Skenario**

Script sederhana memakai anon key mengunggah ribuan file 2 MB ke `payment-proofs` tanpa pernah membuat transaksi.

**Saran**

- Hapus policy insert anon untuk `payment-proofs`.
- Pastikan tidak ada jalur upload langsung dari client untuk bucket ini (saat ini tidak ada; hanya `/api/payment`).
- Audit juga bucket `photo-results`: upload memakai signed URL dari server, jadi policy insert publiknya bisa ditinjau ulang.

**File:** migrasi storage, `src/app/api/payment/route.ts`.

---

### P0-5. Belum ada rate limit redeem

**Kondisi sekarang**

`redeemPremiumCodeAction` bisa dipanggil berkali-kali tanpa pembatasan. Pesan error juga langsung berasal dari RPC/aksi.

**Kenapa penting**

Ruang kode 8 karakter dari 32 alfabet memang sangat besar (sekitar 1,1 triliun kombinasi), jadi brute force murni tidak realistis. Tetapi tanpa rate limit:

- kode yang bocor bisa dicoba terus-menerus;
- percobaan otomatis tidak terdeteksi;
- tidak ada sinyal untuk monitoring.

**Skenario**

Sebuah kode pernah tersebar di grup WhatsApp. Seseorang mencoba variasi kode secara otomatis. Tanpa rate limit dan log, tidak ada cara mengetahui atau menghentikannya.

**Saran**

- Batasi per IP: misalnya 5 percobaan/menit dan 20/jam.
- Batasi per kode: misalnya 10 percobaan/jam (simpan hash/prefix, jangan kode penuh).
- Log percobaan gagal untuk monitoring.
- Tampilkan pesan generik: “Kode tidak valid atau sudah kedaluwarsa.”
- Implementasi awal bisa memakai tabel Postgres (`premium_redeem_attempts`) supaya tidak menambah layanan baru; nanti bisa pindah ke Upstash/Redis kalau traffic naik.
- Bersihkan data attempt lama secara berkala.

**File:** `src/app/(public)/premium/actions.ts`, migrasi baru, kemungkinan helper `src/lib/premium/rate-limit.ts`.

---

### P1-1. Aset frame premium tetap bisa diambil publik

**Kondisi sekarang**

- Bucket `frames` bersifat **public read**.
- `getFramePublicUrl()` membentuk URL publik langsung ke Supabase Storage.
- Watermark di `PremiumFramePreview` hanya lapisan CSS, bukan bagian dari gambar.
- URL yang sama dipakai di katalog dan di ruang premium.

**Kenapa penting**

Paywall melindungi **alur** dan **daftar frame**, tetapi tidak melindungi **file overlay**. Siapa pun yang menyimpan gambar dari halaman preview bisa mendapatkan overlay tanpa watermark. Kalau overlay premium adalah aset bernilai, ini kebocoran.

**Saran**

Pilih sesuai keputusan bisnis:

1. **Lindungi** → pindahkan frame premium ke bucket privat, sajikan lewat signed URL berumur pendek dari server, dan batasi route gambar berdasarkan cookie premium.
2. **Watermark server-side** → buat varian preview yang watermark-nya sudah dibakar ke gambar.
3. **Terima risikonya** → dokumentasikan bahwa yang dijual adalah alur & kenyamanan, bukan kerahasiaan file overlay.

**File:** `src/lib/frames/url.ts`, `src/components/public/premium/frame-preview.tsx`, bucket storage, route gambar.

---

### P1-2. Satu sesi untuk semua perangkat

**Kondisi sekarang**

Satu `premium_access` hanya punya satu `session_token`. Redeem di perangkat lain mengembalikan token yang sama. “Keluar ruang” hanya menghapus cookie lokal.

**Kenapa penting**

- Tidak ada cara melihat/mengelola perangkat yang aktif.
- Kalau kode dibagikan, semua perangkat memakai sesi yang sama dan tidak bisa dibedakan.
- Logout tidak benar-benar mencabut akses.

**Saran**

- Kalau multi-device resmi: buat tabel `premium_sessions` (hash token, user agent, IP opsional, `last_seen_at`, `revoked_at`) dan izinkan beberapa sesi per akses.
- Kalau single-device: rotasi `session_token` setiap redeem sehingga perangkat lama otomatis keluar.
- Minimal: tambah aksi admin **“Reset sesi”** untuk merotasi token tanpa mengganti kode.

**File:** `src/lib/premium/session.ts`, RPC redeem, halaman admin rooms.

---

### P1-3. Belum ada audit log admin

**Kondisi sekarang**

Approve, reject, buat ruang manual, ubah kode, revoke, dan hapus memakai service role yang melewati RLS. Tidak ada catatan siapa melakukan apa.

**Kenapa penting**

Pembayaran bersifat manual. Kalau terjadi sengketa (“saya sudah bayar, kenapa ditolak?”), tim tidak punya jejak tindakan admin. Untuk keamanan internal, ini penting.

**Saran**

- Buat tabel `admin_audit_log`:

  ```text
  id, actor_id, actor_email, action, entity, entity_id, metadata jsonb, created_at
  ```

- Tulis dari setiap server action admin (approve, reject, create/update/delete room, reset session).
- Tampilkan riwayat singkat di detail transaksi/ruang.

**File:** server actions admin, migrasi baru.

---

### P1-4. Ganti paket pada ruang transaksi membuat data tidak konsisten

**Kondisi sekarang**

`updateRoomAction` mengizinkan `pack_id` diubah. Trigger `snapshot_premium_access_frames` hanya menyegarkan snapshot kalau:

```sql
new.transaction_id is null
```

Untuk ruang yang berasal dari transaksi, trigger langsung `return`. Akibatnya:

- nama paket di UI berubah;
- daftar frame tetap dari paket lama;
- durasi redeem memakai `duration_days` paket baru.

**Kenapa penting**

Customer bisa melihat nama paket baru tetapi isi lama, atau sebaliknya. Ini membingungkan dan bisa dianggap curang.

**Saran**

- Larang perubahan `pack_id` kalau `transaction_id is not null`.
- Larang juga kalau `first_used_at is not null`.
- Kalau benar-benar perlu koreksi, buat alur eksplisit dengan konfirmasi dan reset masa aktif.

**File:** `src/app/admin/(panel)/rooms/actions.ts`, trigger snapshot.

---

### P1-5. Hapus ruang meninggalkan transaksi approved tanpa kode

**Kondisi sekarang**

`premium_access.transaction_id` memakai `on delete set null`. Menghapus ruang membuat transaksi tetap `approved`, tetapi `payment-status` tidak menemukan kode.

**Kenapa penting**

Riwayat pembayaran menjadi tidak lengkap. Customer yang membuka status akan melihat “approved” tanpa kode, dan admin kehilangan jejak bahwa kode pernah ada.

**Saran**

- Utamakan **revoke** (`revoked_at`) daripada delete.
- Kalau delete tetap perlu, blokir untuk ruang yang punya `transaction_id`, atau gunakan soft delete/arsip.
- Jangan biarkan transaksi approved kehilangan referensi kode tanpa jejak.

**File:** `src/app/admin/(panel)/rooms/actions.ts`, model data.

---

### P1-6. Bukti pembayaran tidak pernah dibersihkan

**Kondisi sekarang**

Setiap checkout mengunggah file ke `payment-proofs`. Tidak ada proses yang menghapus file untuk transaksi rejected atau pending yang lama.

**Kenapa penting**

Storage dan biaya akan terus naik. File bukti juga berisi data pribadi (nama, nominal, kadang nomor rekening), jadi sebaiknya tidak disimpan selamanya.

**Saran**

- Job berkala untuk menghapus bukti transaksi `rejected` lebih dari 30 hari.
- Hapus bukti transaksi `pending` lebih dari 7–14 hari (setelah dipastikan tidak akan diproses).
- Simpan metadata transaksi, cukup hapus file storage.
- Implementasi bisa lewat pg_cron, cron job hosting, atau route cron terlindungi.

**File:** `payment-proofs`, `transactions`, job scheduler.

---

### P1-7. Validasi file hanya dari MIME browser

**Kondisi sekarang**

`/api/payment` memakai `proof.type` dari browser untuk menentukan ekstensi. Bucket membatasi `allowed_mime_types`, tetapi header Content-Type bisa dipalsukan.

**Kenapa penting**

File yang bukan gambar bisa lolos sebagai “image/png”. Walaupun dibaca admin lewat signed URL, ini tetap memperbesar permukaan risiko dan membuat data tidak konsisten.

**Saran**

- Cek magic bytes (signature JPEG/PNG) sebelum upload.
- Idealnya re-encode dengan `sharp` untuk memastikan file benar-benar gambar dan membuang metadata.
- Tentukan ekstensi dari hasil deteksi, bukan dari input client.

**File:** `src/app/api/payment/route.ts`.

---

### P1-8. Pesan error database bocor ke client

**Kondisi sekarang**

`/api/payment` mengembalikan `packError.message`, `uploadError.message`, dan `insertError.message` apa adanya.

**Kenapa penting**

Pesan internal bisa membocorkan nama tabel, constraint, atau detail infrastruktur. Ini membantu penyerang memetakan sistem.

**Saran**

- Log detail di server.
- Kembalikan pesan generik ke client.
- Pertahankan pesan validasi yang memang untuk user (misalnya “Bukti pembayaran wajib diunggah”).

**File:** `src/app/api/payment/route.ts`.

---

### P1-9. Konfigurasi pembayaran masih hardcoded

**Kondisi sekarang**

- Nomor DANA `0895413770137` ada di `pack-checkout.tsx`.
- Gambar QRIS memakai file statis `/qris.jpg`.
- Nomor WhatsApp admin ada di `src/lib/whatsapp.ts`.

**Kenapa penting**

Mengganti nomor rekening/QRIS/nomor admin berarti mengubah kode dan deploy. Ini rawan salah dan memperlambat operasional.

**Saran**

- Pindahkan ke env atau tabel `site_settings`.
- Minimal jadikan satu sumber konstanta bersama.
- Tampilkan konfigurasi aktif di admin agar mudah dicek.

**File:** `pack-checkout.tsx`, `src/lib/whatsapp.ts`, konfigurasi.

---

### P1-10. Label metode pembayaran tidak konsisten

**Kondisi sekarang**

Nilai yang disimpan adalah `bank_transfer`, tetapi label UI-nya “E-Wallet (DANA)”.

**Kenapa penting**

Laporan dan rekonsiliasi menjadi membingungkan. Data historis juga akan sulit diubah kalau nanti ingin membedakan transfer bank, DANA, dan QRIS.

**Saran**

- Tambahkan nilai enum yang sesuai (`ewallet`, `dana`, `qris`), atau
- ubah label menjadi “Transfer / E-Wallet” dan dokumentasikan pemetaannya.

**File:** `src/app/api/payment/route.ts`, `pack-checkout.tsx`, tipe database.

---

### P1-11. Tidak ada pencegahan transaksi ganda

**Kondisi sekarang**

Customer bisa mengirim checkout berkali-kali untuk paket yang sama. Setelah dua-duanya di-approve, tercipta dua kode dan dua akses.

**Kenapa penting**

- Admin harus memeriksa pembayaran duplikat.
- Customer bisa bingung kode mana yang dipakai.
- Kalau yang dibayar hanya satu, ada risiko salah approve.

**Saran**

- Cek transaksi `pending` terakhir berdasarkan WhatsApp/nama + paket dalam 24 jam.
- Tawarkan “lanjutkan pembayaran yang ada” alih-alih membuat transaksi baru.
- Tampilkan peringatan duplikat di admin.

**File:** `src/app/api/payment/route.ts`, `pack-checkout.tsx`, admin transactions.

---

### P1-12. Pengiriman kode masih manual

**Kondisi sekarang**

Kode muncul di modal status dan di admin. Admin mengirim lewat link `wa.me`. Tidak ada pengiriman otomatis.

**Kenapa penting**

Kalau customer menutup modal dan tidak membuka WhatsApp, mereka bisa kehilangan kode. Admin juga harus mengirim satu per satu.

**Saran**

- Tambahkan email opsional di checkout, lalu kirim kode otomatis saat approve memakai nodemailer yang sudah ada (perhatikan kuota Gmail; sebaiknya lewat queue/retry).
- Atau integrasikan WhatsApp API.
- Minimal: buat halaman status permanen dan simpan `order_id` lebih lama.

**File:** `pack-checkout.tsx`, `src/app/api/payment/route.ts`, server action approve, `src/lib/whatsapp.ts`.

---

### P1-13. Polling status kurang tahan lama

**Kondisi sekarang**

Polling setiap 5 detik, tanpa backoff, tanpa pause saat tab disembunyikan, dan berhenti saat modal ditutup.

**Kenapa penting**

- Boros request kalau customer meninggalkan tab terbuka.
- Customer kehilangan kode kalau modal ditutup sebelum admin approve.
- Tidak ada cara melanjutkan pengecekan tanpa membuka modal lagi.

**Saran**

- Exponential backoff: 5 detik → 15 detik → 30 detik.
- Pause saat `document.hidden`.
- Hentikan setelah 30–60 menit dan tampilkan tombol “Cek manual”.
- Sediakan halaman `/premium/status/[orderId]` yang bisa dibuka kapan saja.

**File:** `pack-checkout.tsx`, route status.

---

### P1-14. Deep link ke booth hilang setelah redeem

**Kondisi sekarang**

Dari ruang premium, “Pakai frame” mengarah ke `/booth?frame_id=...`. Kalau sesi belum ada, `/booth` redirect ke `/premium`, dan setelah redeem selalu ke `/premium/room`. Frame yang dipilih tadi hilang.

**Kenapa penting**

Customer harus mencari frame lagi. Ini gesekan yang tidak perlu, terutama kalau frame premium jumlahnya banyak.

**Saran**

- Dukung parameter `next`/`redirect_to` yang divalidasi (hanya path internal).
- Contoh: `/premium?next=/booth?frame_id=12`.
- Setelah redeem, redirect ke `next` kalau aman.

**File:** `booth/page.tsx`, `premium/actions.ts`, `redeem-form.tsx`.

---

### P1-15. Admin belum scalable

**Kondisi sekarang**

- `listTransactions()` memuat semua transaksi dan membuat signed URL untuk **semua** bukti setiap render.
- `listPremiumAccesses()` memuat semua ruang.
- Dashboard memuat seluruh transaksi.

**Kenapa penting**

Semakin banyak transaksi, halaman admin semakin lambat dan boros. Signed URL yang dibuat massal juga akan kedaluwarsa saat halaman masih terbuka.

**Saran**

- Pagination + filter server-side.
- Buat signed URL hanya saat detail dibuka.
- Gunakan query agregasi untuk dashboard.
- Tambahkan index `transactions(status, created_at)`.

**File:** `src/lib/transactions/queries.ts`, `src/lib/premium/queries.ts`, halaman admin.

---

### P2-1. Gabungkan pengecekan akses jadi satu query

Booth memanggil `getActivePremiumAccessByToken` lalu `loadAccessFrameLinks` (dua round trip). Bisa dibuat satu RPC/join `premium_access + premium_access_frames` untuk mengurangi latensi.

### P2-2. Hardening cookie (opsional)

Cookie sudah `httpOnly`, `sameSite=lax`, dan `secure` di produksi. Pertimbangkan prefix `__Host-` dan `priority: "high"`. Tidak mendesak.

### P2-3. Hash `session_token` di database

Token disimpan plaintext. Kalau database bocor, token bisa dipakai langsung. Simpan hash (misalnya SHA-256) dan bandingkan saat lookup.

### P2-4. Snapshot identitas paket di transaksi

Transaksi hanya menyimpan `pack_id` dan `amount`; nama paket diambil live. Kalau paket di-rename, riwayat ikut berubah. Pertimbangkan snapshot `pack_name`/`price`.

### P2-5. Test integrasi RPC premium

Belum terlihat test untuk alur premium. Prioritaskan:

- redeem pertama (mengisi expiry + token);
- redeem ulang (token sama);
- expired;
- revoked;
- paket nonaktif (lihat P0-2);
- approve idempotent;
- snapshot frame saat ganti paket.

### P2-6. Monitoring & backup

Kode premium adalah aset revenue. Pastikan `premium_access` dan `transactions` masuk backup rutin, dan tambahkan log/alert untuk lonjakan redeem gagal serta error approval.

---

## 10. Keputusan produk yang perlu dijawab

Sebelum mengerjakan P1, beberapa keputusan ini sebaiknya diputuskan dulu karena mengubah arah implementasi:

1. **Apakah file frame premium perlu benar-benar dilindungi?**
   - Kalau ya → bucket privat + signed URL/route proxy + watermark server-side.
   - Kalau tidak → cukup dokumentasikan risikonya.

2. **Apakah satu kode boleh dipakai di banyak perangkat?**
   - Ya → pertahankan satu token, atau buat tabel sesi.
   - Tidak → rotasi token setiap redeem.

3. **Apakah kode dikirim otomatis?**
   - Email → pakai nodemailer yang sudah ada.
   - WhatsApp → perlu provider/API.
   - Manual → pertahankan `wa.me` dan tambah halaman status permanen.

4. **Apakah customer boleh memilih sendiri kapan masa aktif dimulai?**
   - Sekarang: otomatis saat redeem pertama.
   - Alternatif: aktif saat pembayaran disetujui (perlu perubahan RPC).

5. **Apakah transaksi duplikat perlu dicegah atau hanya diberi peringatan?**

---

## 11. Rencana eksekusi P0

**Status: belum dikerjakan.** Bagian ini menjelaskan langkah yang akan diambil saat eksekusi P0 dimulai.

### P0-A. Saklar premium lewat environment

**Tujuan:** premium bisa dinyalakan/dimatikan per environment tanpa mengubah kode.

**Langkah:**

1. Ubah `src/lib/premium/availability.ts`:

   ```ts
   export const PREMIUM_PUBLIC_ENABLED =
     process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true"
   ```

2. Tambahkan variabel ke environment lokal dan hosting:
   - staging: `NEXT_PUBLIC_PREMIUM_ENABLED=false` atau `true` sesuai kebutuhan;
   - produksi: `false` sampai siap.
3. Redeploy.
4. Verifikasi:
   - `false` → `/premium` menampilkan coming soon;
   - `true` + ada paket aktif → katalog tampil.

**Rollback:** set `false`, redeploy.

---

### P0-B. Perbaiki redeem saat paket nonaktif

**Tujuan:** customer dengan akses aktif tetap bisa redeem meskipun paket sudah diarsipkan.

**Langkah:**

1. Buat migrasi baru, misalnya `supabase/migrations/YYYYMMDDHHMMSS_fix_redeem_inactive_pack.sql`.
2. Salin fungsi `redeem_premium_code` yang sekarang.
3. Pindahkan pengecekan paket aktif ke dalam cabang `first_used_at is null`.
   - Jika belum pernah dipakai → paket wajib aktif.
   - Jika sudah pernah dipakai dan belum expired → tidak perlu paket aktif.
4. Tetap tolak kode yang `revoked_at` terisi.
5. Jalankan migrasi di lokal/staging, lalu test:

| Kasus                                                | Ekspektasi                         |
| ---------------------------------------------------- | ---------------------------------- |
| Kode baru, paket aktif                               | Berhasil, expiry terisi.           |
| Kode baru, paket nonaktif                            | Gagal.                             |
| Kode sudah aktif, paket dinonaktifkan, belum expired | Berhasil redeem di perangkat baru. |
| Kode sudah aktif, paket dinonaktifkan, sudah expired | Gagal.                             |
| Kode revoked                                         | Gagal.                             |

6. Pastikan tidak ada perubahan perilaku untuk kode manual admin.

**Rollback:** jalankan ulang definisi fungsi versi sebelumnya.

---

### P0-C. Amankan endpoint status pembayaran

**Tujuan:** kode premium tidak bisa diambil hanya dengan menebak `order_id`.

**Rekomendasi implementasi:** token status acak per transaksi.

**Langkah:**

1. Migrasi `transactions`:
   - tambah `status_token text unique`;
   - isi token untuk transaksi baru dari aplikasi;
   - untuk data lama, boleh dibiarkan null (kode tidak bisa diambil lewat endpoint; admin tetap bisa mengirim manual).
2. `/api/payment`:
   - generate token acak (misalnya `crypto.randomUUID()` dua kali atau `crypto.getRandomValues` 32 byte);
   - simpan ke transaksi;
   - kembalikan `status_token` di response.
3. `pack-checkout.tsx`:
   - simpan `status_token` bersama `order_id` di `localStorage`;
   - kirim sebagai query `?token=...` saat polling.
4. `/api/payment-status/[orderId]`:
   - wajibkan token;
   - cocokkan token dengan baris transaksi;
   - kalau tidak cocok → 404 generik;
   - tambahkan `Cache-Control: no-store`.
5. Uji:
   - tanpa token → 404;
   - token salah → 404;
   - token benar + pending → status pending tanpa kode;
   - token benar + approved → kode muncul;
   - data lama tanpa token → 404 (admin tetap bisa kirim kode manual).

**Alternatif cepat:** hapus `room_code` dari response dan andalkan admin/WhatsApp. Pilih salah satu, jangan campur tanpa aturan jelas.

**Rollback:** endpoint bisa diubah kembali mengembalikan status tanpa kode; token tidak berbahaya kalau tidak dipakai.

---

### P0-D. Tutup upload anon ke bucket bukti bayar

**Tujuan:** hanya server yang bisa menulis bukti pembayaran.

**Langkah:**

1. Pastikan tidak ada upload langsung dari client ke `payment-proofs` (saat ini hanya `/api/payment`).
2. Buat migrasi:

   ```sql
   drop policy if exists payment_proofs_insert_public on storage.objects;
   ```

3. Verifikasi:
   - upload dari client dengan anon key → ditolak;
   - checkout normal → tetap berhasil (karena server memakai service role);
   - admin masih bisa membaca bukti lewat signed URL.
4. Audit bucket `photo-results`:
   - upload memakai signed URL dari `/api/send-email/upload-urls`;
   - kalau tidak ada kebutuhan upload anon langsung, policy insert publiknya juga bisa dihapus.

**Rollback:** buat ulang policy jika ternyata ada jalur client yang membutuhkannya.

---

### P0-E. Rate limit redeem

**Tujuan:** membatasi percobaan kode dan meninggalkan jejak untuk monitoring.

**Rekomendasi awal:** tabel Postgres, tanpa layanan baru.

**Langkah:**

1. Migrasi tabel:

   ```sql
   create table if not exists public.premium_redeem_attempts (
     id bigint generated by default as identity primary key,
     ip text not null,
     code_prefix text,
     success boolean not null default false,
     created_at timestamptz not null default now()
   );

   create index if not exists premium_redeem_attempts_ip_idx
     on public.premium_redeem_attempts (ip, created_at desc);
   ```

2. Helper `src/lib/premium/rate-limit.ts`:
   - ambil IP dari header `x-forwarded-for` / `x-real-ip`;
   - hitung attempt dalam window;
   - tolak kalau melewati batas;
   - catat attempt (jangan simpan kode penuh; cukup prefix/hash).
3. Panggil helper di `redeemPremiumCodeAction` sebelum RPC.
4. Batas awal yang disarankan:
   - 5 percobaan/menit per IP;
   - 20 percobaan/jam per IP;
   - 10 percobaan/jam per prefix kode.
5. Pesan ke user dibuat generik.
6. Bersihkan attempt lebih dari 7 hari (bisa digabung dengan job cleanup P1-6).
7. Uji:
   - 5 gagal → percobaan ke-6 ditolak sementara;
   - sukses tidak boleh mengunci user normal;
   - IP berbeda tidak saling memblokir.

**Catatan:** kalau aplikasi tidak berada di belakang proxy tepercaya, header IP bisa dipalsukan. Di Vercel, `x-forwarded-for` bisa dipakai, tetapi tetap dokumentasikan asumsinya.

**Rollback:** hapus pemanggilan helper; tabel boleh tetap ada.

---

### Definition of done P0

- [ ] Flag premium memakai environment dan terdokumentasi.
- [ ] Migrasi redeem paket nonaktif diuji di lokal/staging.
- [ ] Endpoint status mewajibkan token (atau kode dihapus dari response).
- [ ] Policy upload anon `payment-proofs` dihapus.
- [ ] Rate limit redeem aktif dan tercatat.
- [ ] Checkout → approve → redeem → booth diuji ulang end-to-end.
- [ ] README diperbarui dengan status implementasi.

---

## 12. Checklist rilis premium

Sebelum mengubah `NEXT_PUBLIC_PREMIUM_ENABLED` menjadi `true` di produksi:

- [ ] Minimal satu paket aktif dan berisi frame premium.
- [ ] Preview frame tampil dan watermark terlihat.
- [ ] Harga dan durasi paket benar.
- [ ] Checkout menghasilkan transaksi `pending`.
- [ ] Admin bisa approve dan kode muncul.
- [ ] Customer bisa redeem dan masuk ruang.
- [ ] Frame premium bisa dipakai di booth tanpa watermark.
- [ ] Frame gratis tetap bisa dipakai tanpa login.
- [ ] Kode yang di-revoke tidak bisa dipakai.
- [ ] Kode yang expired ditolak.
- [ ] Halaman coming soon kembali muncul saat flag dimatikan.
- [ ] Admin tahu cara mengirim kode manual lewat WhatsApp.
- [ ] Backup database aktif.

---

## 13. Glossary

| Istilah            | Penjelasan                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------ |
| **RLS**            | Row Level Security. Aturan di database tentang siapa boleh membaca/menulis baris tertentu. |
| **Service role**   | Kunci server Supabase yang melewati RLS. Sangat sensitif.                                  |
| **RPC**            | Fungsi database yang dipanggil dari aplikasi, di sini lewat `supabase.rpc(...)`.           |
| **Snapshot**       | Salinan data pada saat tertentu, agar perubahan di masa depan tidak mengubah riwayat.      |
| **Signed URL**     | URL sementara dengan tanda tangan, dipakai untuk file privat.                              |
| **Bearer token**   | Nilai yang cukup dimiliki untuk mendapatkan akses, seperti kunci.                          |
| **httpOnly**       | Cookie yang tidak bisa dibaca JavaScript, mengurangi risiko pencurian lewat XSS.           |
| **Race condition** | Dua proses berjalan bersamaan dan saling mengganggu. Di sini dicegah dengan `for update`.  |
| **Idempotent**     | Operasi yang dijalankan berulang menghasilkan efek yang sama, tidak menggandakan data.     |
| **Entropy**        | Tingkat kesulitan menebak sebuah nilai. Semakin tinggi, semakin aman.                      |
| **Hash**           | Sidik jari data. Dipakai untuk menyimpan token tanpa menyimpan aslinya.                    |

---

## 14. Cetak & Kirim

Fitur lanjutan dari modal hasil booth: customer bisa mencetak photostrip lalu mengambil di studio atau meminta antar area Bandung.

### Harga dinamis

Harga **tidak di-hardcode** di komponen. Tiga tabel Supabase menjadi sumbernya:

| Tabel                  | Isi                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------- |
| `print_products`       | Nama produk, harga per lembar, batas qty, status aktif.                             |
| `print_shipping_zones` | Label zona, rentang km, tarif ongkir, status aktif.                                 |
| `print_settings`       | Origin studio, radius antar, masa berlaku quote, kebijakan alamat, nomor DANA/QRIS. |

Semua bisa diubah dari **`/admin/print`** tanpa deploy. Order menyimpan snapshot `unit_price`, `subtotal`, `shipping_cost`, `total_amount`, `distance_km`, dan `zone_label`, sehingga perubahan tarif tidak mengubah riwayat.

### Alur singkat

1. Customer menekan **Cetak & Kirim** di modal hasil.
2. Pilih produk, jumlah, lalu ambil di studio atau antar.
3. Untuk antar: isi alamat, cari lokasi di peta, dan ongkir dihitung per zona.
4. Pilih transfer/QRIS, unggah bukti bayar, centang konfirmasi alamat.
5. Foto strip diunggah ke bucket privat `photo-results`; bukti bayar ke `payment-proofs`.
6. Admin memverifikasi di `/admin/print` lalu mengubah status pesanan.

### Endpoint

| Endpoint                           | Fungsi                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/print/config`            | Produk, zona, pengaturan, dan info pembayaran aktif.                            |
| `POST /api/print/quote`            | Validasi produk/metode, hitung jarak & ongkir, keluarkan quote bertanda tangan. |
| `POST /api/print/photo-upload-url` | Signed upload URL untuk foto strip.                                             |
| `POST /api/print/order`            | Verifikasi quote, hitung ulang harga, simpan order + bukti bayar.               |
| `GET /api/print/geocode?q=`        | Proxy Nominatim untuk pencarian alamat (browser tidak memanggil langsung).      |

Jarak memakai **haversine × 1,3** sebagai estimasi jalan. Harga final selalu dihitung ulang di server; client hanya menampilkan hasil quote. `PRINT_QUOTE_SECRET` dipakai untuk menandatangani quote (fallback ke service role key bila kosong).

---

## 15. Live Photobooth (jarak jauh)

Fitur free-tool untuk 2 orang di tempat berbeda: host membuat room, membagikan link, lalu keduanya melakukan video call, jepret sinkron, dan mendapatkan photostrip PNG yang bisa diunduh/dibagikan lewat link atau QR selama **7 hari**.

### Layanan yang dipakai

| Kebutuhan | Layanan | Catatan |
| --------- | ------- | ------- |
| Video, audio, data kontrol | LiveKit Cloud free tier | SFU + TURN sudah ditangani; token diterbitkan server. |
| Database & penyimpanan hasil | Supabase (yang sudah dipakai) | Tabel `live_rooms`, `live_results`, bucket privat `live-results`. |
| Hosting | Cloudflare (disarankan untuk produksi komersial) | Vercel Hobby tidak boleh untuk penggunaan komersial. Catatan: `nodemailer`/SMTP tidak jalan di Cloudflare Workers; fitur email perlu adaptor lain saat pindah hosting. |

### Setup

1. Jalankan migrasi `supabase/migrations/20261229000001_live_photobooth.sql`, `20261229000002_live_room_single_use.sql`, dan `20261229000003_live_guest_single_seat.sql` di Supabase (membuat tabel, bucket privat `live-results`, kolom kunci sekali pakai, dan kunci kursi tamu).
2. Buat project gratis di LiveKit Cloud, lalu isi `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` di `.env.local` (pastikan menyalin secret asli, bukan tampilan tersamar `••••` dari dashboard).
3. Pastikan Supabase admin (`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`) sudah terisi.
4. Set `NEXT_PUBLIC_APP_URL` ke domain publik (mis. `https://panoricam.vercel.app`) agar link undangan tamu, QR, dan link hasil selalu mengarah ke domain tersebut—termasuk saat host menguji di localhost. Jika kosong, sistem memakai origin browser saat ini.
5. Buka `/live` → **Buat room live** → bagikan link `/live/{KODE}` ke tamu (jangan bagikan URL yang mengandung `#host=...`; token host hanya untuk perangkat host). Tamu juga bisa masuk lewat halaman khusus `/live/masuk` dengan mengetik kode room atau menempel link undangan.

Tanpa kredensial LiveKit, `/live` menampilkan pesan bahwa fitur belum dikonfigurasi dan tidak crash.

### Aturan main

- Room maksimal 2 peserta: `host-{KODE}` dan `guest-{KODE}`. Link tamu langsung masuk panggilan video tanpa ruang tunggu; tamu yang punya kode bisa masuk lewat `/live/masuk`.
- **Kode room sekali pakai**: setelah photostrip berhasil diunggah dan disimpan, room dikunci (`completed_at` + `result_token`). Token LiveKit baru tidak diterbitkan lagi untuk kode itu, halaman room mengarah ke hasil, dan sesi berikutnya wajib membuat room/kode baru.
- **Kursi tamu terkunci pada tamu pertama**: saat tamu pertama masuk, server mengklaim kursi tamu secara atomik dan menyimpan token tamu di perangkatnya (localStorage). Tamu tersebut tetap bisa reload/reconnect; perangkat/tamu lain yang membuka kode yang sama ditolak (`409 guest_taken`). Untuk mengganti tamu, host harus membuat room baru.
- Hanya **host** yang bisa memilih frame dan menekan tombol jepret. Tamu melihat briefing/status, hitung mundur, dan panel **Efek kamera** (filter + AR wajah + latar) untuk fotonya sendiri.
- **Efek kamera ala booth**: host dan tamu bisa memilih filter (`STRIP_FILTERS`) sebelum dijepret. Tiap preset kini menggabungkan CSS filter warna + tint, vignette, dan grain (pratinjau `StripFilterOverlay`, capture `applyStripFilterEffects`). Filter dibakar ke JPEG saat capture (`captureVideoFrame`). Fitur stiker kamera di live sudah dihilangkan.
- **AR wajah (Face Landmarker)**: tab **Wajah** di panel Efek kamera (live, booth, dan flipbook) menawarkan efek Kacamata, Kucing, Kelinci, Rias, dan Mahkota. Pelacakan berjalan di perangkat memakai model MediaPipe lokal `public/models/face_landmarker.task` yang baru dimuat saat efek AR dipilih; pratinjau digambar di canvas overlay (`useFaceAr`) dan hasilnya dibakar ke foto (`drawFaceArEffect`). Efek mengikuti wajah di masing-masing perangkat; video partner saat panggilan live belum membawa AR (AR ikut di foto yang dijepret).
- **Susunan kamera fleksibel**: host bisa memilih **Sebelah** (kiri/kanan) atau **Atas bawah** sebelum jepretan, berapapun rasio slot frame-nya. Pilihan disinkronkan ke tamu lewat `layout` / `capture_start`, dan pratinjau kamera + hasil kolase mengikuti susunan yang sama.
- Setelah putaran terakhir, host menyusun photostrip dasar lalu membuka meja edit `StripEditor` (teks, filter, atau ganti latar; tab stiker disembunyikan di live) sebelum menekan **Simpan photostrip**. Host bisa memilih **Simpan tanpa dekorasi** atau menutup editor dulu untuk menyimpan nanti.
- Semua **frame photostrip** yang punya minimal 1 slot bisa dipakai (gratis maupun premium, jumlah slot genap maupun ganjil).
- Tiap putaran mengisi 1 slot berisi foto host + tamu berdampingan. Frame 4 slot = 4 putaran, 6 slot = 6 putaran.
- Foto tamu dikirim ke host lewat LiveKit byte stream (topik `panoricam-live-photo`), lalu host menyusun photostrip lokal memakai pipeline `composeStrip` dan mengunggah PNG ke bucket privat setelah dekorasi akhir disetujui.
- Setiap foto gabungan slot dikirim balik dari host ke tamu lewat LiveKit byte stream (topik `panoricam-live-slot`) agar pratinjau slot di sisi tamu ikut terisi. Saat tamu reconnect, host mengirim ulang semua slot yang sudah jadi; saat reset, pratinjau tamu dikosongkan.
- **Host keluar = room ditutup**: tombol **Keluar** host meminta konfirmasi, mengirim `room_closed`, menandai room selesai tanpa hasil, lalu menghapus room LiveKit sehingga tamu langsung keluar. Menutup tab/reload juga memicu peringatan sebelum keluar dan beacon penutupan room. Tamu menerima dialog "Room ditutup oleh host".
- Kontrol kamera dan mikrofon berupa tombol ikon toggle (aktif/mati) dengan status aksesibel.
- Room berlaku 24 jam; hasil dan link/QR berlaku 7 hari. Pembersihan data kedaluwarsa dilakukan lazy saat membuat room/hasil baru.

### Endpoint & halaman

| Route | Fungsi |
| ----- | ------ |
| `GET /live` | Landing + tombol buat room. |
| `GET /live/masuk` | Halaman khusus tamu: masukkan kode room / tempel link undangan. |
| `GET /live/[code]` | Room video call (host & tamu), termasuk panel filter & latar kamera. |
| `GET /live/hasil/[token]` | Halaman hasil publik: unduh PNG, salin link, QR. |
| `POST /api/live/rooms` | Buat room; mengembalikan kode + `hostToken` sekali saja. |
| `POST /api/live/rooms/[code]/token` | Terbitkan token LiveKit (host jika `hostToken` valid, selain itu tamu). |
| `PATCH /api/live/rooms/[code]` | Host mengganti frame sebelum jepretan pertama. |
| `POST /api/live/rooms/[code]/result` | Host menyiapkan token hasil + signed upload URL PNG. |
| `POST /api/live/rooms/[code]/complete` | Host mengunci room setelah PNG berhasil diunggah (sekali pakai). |
| `POST /api/live/rooms/[code]/close` | Host menutup room (tanpa hasil) dan menghapus room LiveKit. |
| `GET /api/live/rooms/[code]` | Cek status ringkas room (`open` / `closed` / `completed` / `expired`). |
| `GET /api/live/results/[token]/image` | Redirect ke signed URL gambar; `?download=1` untuk unduhan. |

### Batasan MVP

- Hasil masih berupa **photostrip PNG** (belum ada live flipbook/GIF); arsitektur pesan kontrol + byte stream disiapkan agar bisa ditambah rekaman frame nanti.
- Belum ada rate limit khusus untuk pembuatan room; pantau kuota gratis LiveKit/Supabase bila dibuka publik.
- Token host disimpan di `localStorage` perangkat host dan di-hash SHA-256 di database. Jangan bagikan link yang mengandung fragmen `#host=...`.

---

## Referensi Next.js

- [Dokumentasi Next.js](https://nextjs.org/docs)
- [Belajar Next.js](https://nextjs.org/learn)
- [Deploy di Vercel](https://vercel.com/new)
