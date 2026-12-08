export function normalizeRupiah(value: string) {
  if (!/^\d*(?:\.\d*)?$/.test(value) || (value !== "" && !Number.isFinite(Number(value)))) return null;
  return value.replace(/^0+(?=\d)/, "");
}

export function formatRupiah(value: string) {
  const [integer, decimals] = value.replace(",", ".").split(".");
  const grouped = integer.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimals === undefined ? grouped : `${grouped || "0"},${decimals}`;
}

export function parseRupiahPaste(value: string) {
  const clean = value.trim().replace(/^rp\.?\s*/i, "").replace(/\s/g, "");
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d*)?$/.test(clean) || /^\d*,\d+$/.test(clean)) {
    return normalizeRupiah(clean.replace(/\./g, "").replace(",", "."));
  }
  return normalizeRupiah(clean);
}

export const stripRupiahGrouping = (value: string) => value.replace(/\./g, "").replace(",", ".");

export function rupiahCaret(display: string, digits: number) {
  if (digits <= 0) return 0;
  let index = 0;
  for (; index < display.length && digits > 0; index++) {
    if (display[index] !== ".") digits--;
  }
  return index;
}
