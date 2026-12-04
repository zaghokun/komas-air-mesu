# Panduan Menjalankan dengan Docker & Deploy ke VPS

Konfigurasi Docker ini ditambahkan berdampingan dengan setup Laragon lokal. File `.env.example`, alur `npm run dev`, `npm run db:setup`, dan `npm test` tetap dipertahankan agar anggota tim lain masih bisa menjalankan proyek di laptop masing-masing menggunakan Laragon.

## Ringkasan File

| File | Fungsi |
| --- | --- |
| `.env.example` | Template untuk development lokal Laragon (tidak diubah) |
| `.env.docker.example` | Template konfigurasi untuk Docker & VPS |
| `Dockerfile` | Build frontend Vite dan menjalankan Express + static `dist/` pada Node 22 |
| `compose.yaml` | Menjalankan layanan `app` dan `db` (MySQL 8.4) beserta volume persisten `mysql_data` |
| `scripts/docker-start.mjs` | Menunggu MySQL siap, menjalankan setup/seed awal jika tabel kosong, lalu menyalakan server |

## 1. Uji Coba Docker di Laptop (Sebelum ke VPS)

1. Pastikan Docker Desktop berjalan.
2. Opsional: salin konfigurasi Docker jika ingin mengubah port atau password bawaan:

   ```powershell
   Copy-Item .env.docker.example .env.docker
   ```

3. Build dan jalankan container:

   ```powershell
   # Jika memakai .env.docker:
   docker compose --env-file .env.docker up -d --build

   # Atau langsung pakai nilai bawaan compose.yaml:
   docker compose up -d --build
   ```

4. Pantau status container hingga `healthy`:

   ```powershell
   docker compose ps
   docker compose logs -f app
   ```

5. Buka `http://127.0.0.1:3001/` dan periksa `http://127.0.0.1:3001/api/health`.
   - Saat pertama kali dijalankan, tabel dan data contoh otomatis dibuat (tidak menimpa data yang sudah ada).
   - Setup Docker tidak mengganggu database MySQL Laragon karena memakai container dan volume terpisah (`mysql_data`), serta tidak mengekspos port 3306 ke host.

6. Untuk menghentikan container uji lokal:

   ```powershell
   docker compose down
   ```

## 2. Deploy ke VPS

1. Masuk ke VPS via SSH, pastikan Docker & Docker Compose v2 terpasang, lalu clone repositori proyek.
2. Buat file `.env.docker` dari template dan ganti password database:

   ```bash
   cp .env.docker.example .env.docker
   nano .env.docker
   ```

   Pastikan `DOCKER_DB_NAME` tetap berakhiran `_prototype` (aturan validasi di `server/db.js`).

3. Jalankan container di background:

   ```bash
   docker compose --env-file .env.docker up -d --build
   ```

4. Cek healthcheck dan log:

   ```bash
   docker compose --env-file .env.docker ps
   docker compose --env-file .env.docker logs -f app
   ```

5. Aplikasi aktif di port `DOCKER_APP_PORT` (default `3001`).

### Jika Memakai Domain + Reverse Proxy (Nginx / Caddy)

Jika VPS teman Anda sudah memakai Nginx atau Caddy untuk HTTPS:

- Arahkan proxy ke `http://127.0.0.1:3001` (atau sesuai `DOCKER_APP_PORT`).
- Pada Nginx, teruskan header `Host` dan IP klien agar validasi origin dan rate-limit berjalan benar:

  ```nginx
  location / {
      proxy_pass http://127.0.0.1:3001;
      proxy_http_version 1.1;
      proxy_set_header Host $host;
      proxy_set_header X-Forwarded-Host $host;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      client_max_body_size 10M;
  }
  ```

  `client_max_body_size 10M;` penting agar unggah hingga 3 lampiran (maks. 2 MB per berkas) tidak ditolak oleh Nginx (default Nginx adalah 1 MB).
- Jika reverse proxy mengubah header `Host`, tambahkan domain Anda ke `DOCKER_ALLOWED_ORIGINS` di `.env.docker`, misalnya:

  ```env
  DOCKER_ALLOWED_ORIGINS=https://desa.example.com
  ```

## 3. Update & Pemeliharaan

```bash
# Tarik perubahan terbaru dan rebuild container app
git pull
docker compose --env-file .env.docker up -d --build

# Lihat log
docker compose --env-file .env.docker logs -f --tail=100

# Hentikan tanpa menghapus data MySQL
docker compose --env-file .env.docker down
```

Data pengajuan, lampiran, dan PDF tersimpan di Docker volume `mysql_data`. Jangan gunakan `docker compose down -v` kecuali memang ingin menghapus seluruh database dari awal.
