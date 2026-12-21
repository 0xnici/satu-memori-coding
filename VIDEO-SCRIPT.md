# Naskah Video Demo (caption tanpa suara, di bawah 5 menit)

Sudah dirender dengan subtitle English humanize di bar bawah, tidak
menutupi layar, lalu dipublikasikan lewat GitHub release untuk submit
ContextCon HackerEarth.
Visual yang direkam adalah versi final Knowledge Codex editorial
blueprint: krem, hijau botol, pohon memori kiri, codex kanan.

1. Hook: "Agent A belajar sekali. Agent B langsung patuh. Tanpa brief ulang."
2. Masalah vs Solusi: tim multi-agent mengulang konteks tiap sesi baru,
   lalu layar diff menunjukkan jawabannya.
3. Knowledge Codex: pohon ~/memory/ di kiri, aturan tim tiap aturan ada
   alasan kenapanya, tooltip aturan, Ctrl K cari memori tanpa geser layout.
4. Adu Model: tombol Jalankan Adu Live memutar ulang bukti live yang
   sudah tercatat (Agent A claude-haiku-5-5 menyimpan keputusan,
   animasi COMMITTED ke RETRIEVED, Agent B deepseek-v4.1-flash sesi fresh
   menjawab dari memori saja). Caption jujur: "Replay deterministik dari
   bukti live, biar demo tidak gagal jaringan."
5. Jejak Keputusan: aturan salah direvisi lalu di-rollback, jejak utuh.
6. Strip Meko: 4 memories seed, Collective Memory 5, Shared Knowledge 5,
   antrean Learnings 0 sesudah promosi, vectorized, API key sudah dibuat.
7. Penutup: "Satu memori. Semua agent. Keputusan bisa ditanya kenapa."
