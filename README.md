# RABGo — Editor RAB Mobile-first

Susun RAB di browser, periksa hasilnya, lalu unduh PDF, Excel, atau file proyek RABGo. Aplikasi berjalan gratis di perangkat tanpa akun, API, atau database.

## Menjalankan aplikasi

Gunakan Node.js 22 atau lebih baru.

```bash
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Gunakan build produksi melalui localhost atau HTTPS untuk menguji service worker. Setelah cache selesai disiapkan, editor dan unduhan dapat digunakan offline. Cache dipisahkan menurut versi build dan cache lama dihapus saat service worker baru aktif.

## Data dan dokumen

- Draft disimpan di browser. Unduh file `.rabgo` untuk cadangan dan pindah perangkat. File menyimpan proyek, metadata, item berurutan beserta rinciannya, deskripsi kelompok, biaya, dan pengaturan dokumen. Batch 03.1 menulis skema versi 3 dan tetap bisa membuka file versi 1 dan 2 serta draft lama.
- Input Rupiah menampilkan pemisah ribuan dan desimal Indonesia saat diketik. Volume dan persentase pajak menerima titik atau koma sebagai pemisah desimal. Rincian item serta deskripsi kelompok tidak menambah biaya. Sub-item berharga menggantikan harga langsung pada induknya. Jasa opsional dihitung dari jumlah pekerjaan. Pajak dihitung dari total setelah jasa ditambah biaya tambahan. Pengaturan pembulatan diterapkan pada grand total.
- Periksa preview dan peringatan sebelum menerapkan impor Excel. Pemetaan memakai header tiap lembar dan membaca nilai formula yang telah disimpan oleh Excel. Formula belum dihitung ulang.
- Unduhan Excel menggunakan format standar RABGo. File `.rabgo` menyediakan roundtrip lengkap untuk pengaturan, biaya, dan struktur proyek.
- PDF A4 lanskap dan Excel memakai tabel konstruksi dengan header harga bertingkat. Orientasi PDF proyek dapat diubah. PDF dibuat langsung di browser. Bagikan PDF menggunakan menu perangkat atau lampirkan hasil unduhan melalui WhatsApp.

Jaga file klien di luar repositori publik. Perubahan diuji sebelum masuk ke main. Tidak ada auto-deploy.
