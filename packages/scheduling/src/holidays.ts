// Indonesian national public holidays (hari libur nasional) from the SKB
// 3 Menteri. Cuti bersama is intentionally excluded. Update yearly.
export type PublicHoliday = { date: string; name: string };

export const INDONESIA_PUBLIC_HOLIDAYS: readonly PublicHoliday[] = [
  { date: "2026-01-01", name: "Tahun Baru 2026 Masehi" },
  { date: "2026-01-16", name: "Isra Mikraj Nabi Muhammad S.A.W." },
  { date: "2026-02-17", name: "Tahun Baru Imlek 2577 Kongzili" },
  { date: "2026-03-19", name: "Hari Suci Nyepi (Tahun Baru Saka 1948)" },
  { date: "2026-03-21", name: "Idul Fitri 1447 Hijriah" },
  { date: "2026-03-22", name: "Idul Fitri 1447 Hijriah" },
  { date: "2026-04-03", name: "Wafat Yesus Kristus" },
  { date: "2026-04-05", name: "Kebangkitan Yesus Kristus (Paskah)" },
  { date: "2026-05-01", name: "Hari Buruh Internasional" },
  { date: "2026-05-14", name: "Kenaikan Yesus Kristus" },
  { date: "2026-05-27", name: "Idul Adha 1447 Hijriah" },
  { date: "2026-05-31", name: "Hari Raya Waisak 2570 BE" },
  { date: "2026-06-01", name: "Hari Lahir Pancasila" },
  { date: "2026-06-16", name: "1 Muharam Tahun Baru Islam 1448 Hijriah" },
  { date: "2026-08-17", name: "Proklamasi Kemerdekaan" },
  { date: "2026-08-25", name: "Maulid Nabi Muhammad S.A.W." },
  { date: "2026-12-25", name: "Kelahiran Yesus Kristus" },
  { date: "2027-01-01", name: "Tahun Baru 2027 Masehi" },
  { date: "2027-01-05", name: "Isra Mikraj Nabi Muhammad S.A.W." },
  { date: "2027-02-06", name: "Tahun Baru Imlek 2578 Kongzili" },
  { date: "2027-03-08", name: "Hari Suci Nyepi (Tahun Baru Saka 1949)" },
  { date: "2027-03-10", name: "Idul Fitri 1448 Hijriah" },
  { date: "2027-03-11", name: "Idul Fitri 1448 Hijriah" },
  { date: "2027-03-26", name: "Wafat Yesus Kristus" },
  { date: "2027-03-28", name: "Kebangkitan Yesus Kristus (Paskah)" },
  { date: "2027-05-01", name: "Hari Buruh Internasional" },
  { date: "2027-05-06", name: "Kenaikan Yesus Kristus" },
  { date: "2027-05-17", name: "Idul Adha 1448 Hijriah" },
  { date: "2027-05-20", name: "Hari Raya Waisak 2571 BE" },
  { date: "2027-06-01", name: "Hari Lahir Pancasila" },
  { date: "2027-06-06", name: "1 Muharam Tahun Baru Islam 1449 Hijriah" },
  { date: "2027-08-15", name: "Maulid Nabi Muhammad S.A.W." },
  { date: "2027-08-17", name: "Proklamasi Kemerdekaan" },
  { date: "2027-12-25", name: "Kelahiran Yesus Kristus" },
  { date: "2027-12-26", name: "Isra Mikraj Nabi Muhammad S.A.W." },
];

/** Adds the national holidays to a calendar, keeping custom dates, sorted and de-duplicated. */
export function withPublicHolidays(holidays: readonly string[]): string[] {
  return [
    ...new Set([...holidays, ...INDONESIA_PUBLIC_HOLIDAYS.map((h) => h.date)]),
  ].sort();
}
