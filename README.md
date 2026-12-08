# RABGo — Mobile-first RAB Editor

Aplikasi sederhana untuk menyusun RAB langsung dari HP.

## Prinsip produk

**Buat / Import → Isi → Preview → Download.**

## Scope MVP
- Membuat proyek dan kelompok pekerjaan
- Menambah, mengubah, dan menghapus item
- Input volume, satuan, biaya material, dan upah/alat
- Kalkulasi otomatis
- Penyimpanan lokal untuk prototipe
- Preview dan ekspor Excel standar/PDF via print

## Status

Fondasi development sedang disiapkan. Jangan menganggap Excel import/export telah kompatibel dengan semua template client. Target menjaga format asli memerlukan engine khusus dan uji pada BQ asli. Jangan menaruh dokumen client pada repositori public.

## Working agreement

Kerjakan per batch, audit dan test sebelum merge ke main. Jangan auto-deploy atau mengaktifkan layanan berbayar tanpa izin.

## Cara menjalankan

Gunakan Node.js 22+:

```bash
npm install
npm run dev
npm test
npm run build
```

## Batasan prototype

- Data disimpan di `localStorage` browser, bukan cloud; tidak otomatis pindah antar perangkat.
- Import Excel V1 hanya membaca baris dengan nama pekerjaan, satuan, dan volume yang dikenali. Hasil import wajib dicek ulang.
- Harga dari template client tidak dipetakan otomatis; isi ulang pada editor.
- Ekspor Excel menggunakan template RAB standar baru, **belum** mengembalikan format template asli client.
- Ekspor PDF memakai dialog cetak sistem (`Save as PDF`).
- Jangan gunakan untuk penawaran final tanpa memeriksa ulang item dan perhitungannya.
- Library `xlsx` yang dipakai untuk prototipe harus diaudit/diupgrade ke parser terawat sebelum membuka layanan publik yang menerima file tak tepercaya.

## Batch berikutnya

1. Audit file BQ Breeze dan golden-file testing (target 14 + 61 item)
2. Preview per sheet/kelompok dan fitur verifikasi hasil import
3. Round-trip Excel (preserve format/rumus asli)
4. Cloud draft sync lintas perangkat
5. PWA + QA perangkat mobile

Tidak ada auto-deploy.
