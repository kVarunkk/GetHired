/**
 * Text helpers shared by the location tools. Pure, so scripts and server code
 * can both import them.
 */

/**
 * Repairs UTF-8 text that was read as Latin-1 ("MÃ¼nchen" for "München").
 * Stored names were lowercased after the damage, so "Ã" often arrives as "ã":
 * both are treated as the start of a damaged pair. Text that doesn't look
 * damaged, or doesn't decode cleanly, is returned as it was.
 */
export function fixEncoding(text: string): string {
  if (!/[Ãã][\u0080-¿]/.test(text)) return text;
  const fixed = Buffer.from(text.replace(/ã/g, "Ã"), "latin1").toString("utf8");
  return fixed.includes("�") ? text : fixed;
}

/**
 * The keys a name may be stored under: GeoNames writes some German umlauts as
 * two letters ("unterfoehring"), job text usually keeps or drops them.
 */
export function nameKeys(name: string): string[] {
  const expanded = fixEncoding(name)
    .normalize("NFC")
    .replace(/ä/gi, "ae")
    .replace(/ö/gi, "oe")
    .replace(/ü/gi, "ue");
  return [...new Set([foldName(name), foldName(expanded)])];
}

/**
 * The key a place name is matched by: encoding repaired, accents removed,
 * lowercased, and spaces collapsed. "Zürich" and "zurich" share a key.
 */
export function foldName(name: string): string {
  return fixEncoding(name)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
