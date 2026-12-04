# Panduan Deploy di VPS (Docker)

Panduan ini ditujukan untuk menjalankan **Prototipe Desa Air Mesu Barat** di VPS menggunakan Docker Compose. Seluruh database dan build frontend sudah dikemas di dalam container, jadi di VPS tidak perlu install Node.js, Vite, Laragon, atau MySQL secara manual.

> **Catatan:** File `.env.example` yang ada di repo adalah untuk development lokal anggota tim (Laragon). Untuk VPS, gunakan template **[`.env.docker.example`](.env.docker.example)**.

---

## 1. Prasyarat di VPS

Pastikan di VPS sudah terpasang:
- **Docker** dan **Docker Compose v2** (cek dengan `docker --version` dan `docker compose version`)
- **Git**

---

## 2. Langkah Menjalankan (Deploy Pertama Kali)

1. **Clone repositori dan masuk ke folder proyek:**

   ```bash
   git clone <URL_REPO_INI>
   cd komas-landing-page
   ```

2. **Buat file konfigurasi `.env.docker`:**

   ```bash
   cp .env.docker.example .env.docker
   nano .env.docker
   ```

   Ubah minimal password database berikut:
   ```env
   DOCKER_APP_PORT=3001
   DOCKER_DB_NAME=air_mesu_barat_prototype
   DOCKER_DB_USER=komas
   DOCKER_DB_PASSWORD=isi_password_db_yang_aman
   DOCKER_DB_ROOT_PASSWORD=isi_password_root_yang_aman
   DOCKER_TRUST_PROXY=1
   ```

   > **Penting:**
   > - `DOCKER_DB_NAME` **wajib berakhiran `_prototype`** (validasi di `server/db.js`).
   > - Jika port `3001` di VPS sudah dipakai aplikasi lain, ganti `DOCKER_APP_PORT` ke port lain yang kosong (misal `8080`).
   > - Jangan gunakan `.env` milik Laragon untuk menjalankan Docker.

3. **Build dan jalankan container di background:**

   ```bash
   docker compose --env-file .env.docker up -d --build
   ```

   Saat pertama kali menyala, container `app` akan otomatis menunggu MySQL siap, membuat seluruh tabel, akun demo, dan 3 data pengajuan contoh.

4. **Pastikan status container `healthy`:**

   ```bash
   docker compose --env-file .env.docker ps
   docker compose --env-file .env.docker logs -f app
   ```

   Tekan `Ctrl+C` untuk keluar dari tampilan log.

5. **Tes endpoint health dari VPS:**

   ```bash
   curl http://127.0.0.1:3001/api/health
   ```

   Jika berhasil, outputnya:
   ```json
   {"ok":true,"database":"MySQL Docker","mode":"docker"}
   ```

---

## 3. Akses Website (Pilih Salah Satu Cara)

### Opsi A: Akses Langsung via IP & Port (Tanpa Domain)

Buka port aplikasi di firewall VPS (contoh jika memakai `ufw` dan port `3001`):

```bash
sudo ufw allow 3001/tcp
```

Lalu buka di browser: `http://<IP-PUBLIC-VPS>:3001/`

### Opsi B: Pakai Domain + HTTPS lewat Reverse Proxy (Direkomendasikan)

Jika di VPS sudah ada **Nginx** atau **Caddy**, arahkan domain ke `127.0.0.1:3001` (atau sesuai `DOCKER_APP_PORT`). Untuk keamanan, port `3001` tidak perlu dibuka ke publik jika memakai reverse proxy di VPS yang sama.

#### Contoh Nginx:

```nginx
server {
    listen 80;
    server_name desa.domainkamu.com;

    # Penting: izinkan unggah hingga 3 lampiran @ 2 MB (default Nginx hanya 1 MB)
    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
```

Setelah aktif, pasang SSL dengan Certbot:
```bash
sudo certbot --nginx -d desa.domainkamu.com
```

#### Contoh Caddy (Otomatis HTTPS):

```caddy
desa.domainkamu.com {
    reverse_proxy 127.0.0.1:3001
}
```

> **Catatan Origin Check:** Server memvalidasi header `Origin` pada request `POST`/`PUT`. Selama reverse proxy meneruskan header `Host` atau `X-Forwarded-Host` sesuai domain yang diakses user, validasi otomatis lolos. Jika memakai proxy yang mengubah header `Host` (misal Cloudflare Tunnel / setup khusus), isi domain di `.env.docker`:
> ```env
> DOCKER_ALLOWED_ORIGINS=https://desa.domainkamu.com
> ```
> Lalu restart container `app`: `docker compose --env-file .env.docker up -d`.

---

## 4. Akun Demo untuk Pengujian

| Peran | Email | Kata Sandi |
| --- | --- | --- |
| Warga | `warga@demo.test` | `WargaDemo123!` |
| Operator | `operator@demo.test` | `OperatorDemo123!` |
| Warga kedua (uji batas akses) | `warga2@demo.test` | `WargaDemo123!` |

*(Pengajuan baru wajib memakai identitas berawalan `DEMO-`, bukan NIK asli.)*

---

## 5. Perintah Operasional & Update

- **Update setelah ada perubahan kode di Git:**
  ```bash
  git pull
  docker compose --env-file .env.docker up -d --build
  ```

- **Lihat log terbaru:**
  ```bash
  docker compose --env-file .env.docker logs -f --tail=100 app
  ```

- **Restart aplikasi:**
  ```bash
  docker compose --env-file .env.docker restart app
  ```

- **Hentikan container (data database tetap aman):**
  ```bash
  docker compose --env-file .env.docker down
  ```
  > **Jangan** jalankan `down -v` kecuali memang ingin menghapus seluruh data database dan mengulang dari awal.

---

## 6. Troubleshooting Singkat

| Gejala | Penyebab Umum & Solusi |
| --- | --- |
| Error `Asal permintaan tidak diizinkan` saat login/kirim surat | Pastikan Nginx meneruskan `Host $host` dan `X-Forwarded-Host $host`, atau isi `DOCKER_ALLOWED_ORIGINS=https://domain-anda.com` di `.env.docker` lalu `up -d`. |
| Gagal upload lampiran (`413 Request Entity Too Large`) | Tambahkan `client_max_body_size 10M;` pada konfigurasi Nginx. |
| Container `app` restart terus dengan error nama database | Pastikan `DOCKER_DB_NAME` di `.env.docker` berakhiran `_prototype`. |
| Port `3001` sudah dipakai aplikasi lain di VPS | Ubah `DOCKER_APP_PORT` di `.env.docker` (misal ke `3005`), lalu jalankan `docker compose --env-file .env.docker up -d`. |
