export function isLikelyDlc(title) {
  const t = (title || "").toLowerCase();
  return (
    t.includes("dlc") ||
    t.includes("add-on") ||
    t.includes("addon") ||
    t.includes("season pass") ||
    t.includes("skin") ||
    t.includes("coins") ||
    t.includes("currency") ||
    t.includes("bundle of add-ons")
  );
}

export function pickEditionFromTitle(title) {
  if (!title) return null;
  const m = title.match(/(ultimate|deluxe|gold|complete|premium|standard)\b/i);
  return m ? m[1].toLowerCase() : null;
}

export function parseMoney(str) {
  if (!str) return { value: null, currency: null };
  const s = str.replace(/\s+/g, " ").trim();
  const currency = s.match(/[₺₴$€£]|TRY|UAH|USD|EUR|GBP/i)?.[0] ?? null;
  const num = s
    .replace(/[^\d,.\s]/g, "")
    .replace(/\s/g, "")
    .replace(/(\d)[,](\d{2})$/, "$1.$2")
    .replace(/[,]/g, "");
  const value = Number.isFinite(Number(num)) ? Number(num) : null;
  return { value, currency };
}
