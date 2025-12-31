import { chromium } from "playwright";
import { isLikelyDlc, parseMoney, pickEditionFromTitle } from "./normalize.js";

function parseOfferEndFromText(txt) {
  if (!txt) return null;
  const t = txt.replace(/\s+/g, " ").trim();

  let m = t.match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T23:59:59Z`).toISOString();

  m = t.match(/(\d{1,2})[./](\d{1,2})[./](20\d{2})/);
  if (m) {
    const dd = m[1].padStart(2, "0");
    const mm = m[2].padStart(2, "0");
    const yy = m[3];
    return new Date(`${yy}-${mm}-${dd}T23:59:59Z`).toISOString();
  }

  m = t.match(/(\d{1,2})\/(\d{1,2})\/(20\d{2})/);
  if (m) {
    const mm = m[1].padStart(2, "0");
    const dd = m[2].padStart(2, "0");
    const yy = m[3];
    return new Date(`${yy}-${mm}-${dd}T23:59:59Z`).toISOString();
  }

  return null;
}

function extractFromNextData(nextData) {
  if (!nextData) return {};
  const dump = JSON.stringify(nextData);
  const out = {};

  if (/subtitle/i.test(dump) && /\bru\b/i.test(dump)) out.ru_text = true;
  if (/(voice|audio)/i.test(dump) && /\bru\b/i.test(dump)) out.ru_voice = true;

  if (/ea\s*play/i.test(dump)) out.subscription = "eaplay";
  if (/ps\s*plus|playstation\s*plus/i.test(dump) && /(extra|premium|deluxe)/i.test(dump)) out.subscription = "extra";

  return out;
}

export async function scrapeDealsPage(browser, url, { timeoutMs, maxItems }) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(timeoutMs);

  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);

    const items = await page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll('a[href*="/product/"]'));
      const uniq = new Map();

      for (const a of anchors) {
        const href = a.getAttribute("href") || "";
        const u = href.startsWith("http") ? href : new URL(href, location.origin).toString();

        const card = a.closest("li, article, div") || a.parentElement;
        if (!card) continue;

        const title =
          card.querySelector("[data-qa='gameTitle'], [data-testid*='title'], h3, h2")?.textContent?.trim() ||
          a.textContent?.trim() ||
          "";

        const img = card.querySelector("img");
        const cover_url = img?.getAttribute("src") || img?.getAttribute("data-src") || null;

        let discount_percent = null;
        const percNode = Array.from(card.querySelectorAll("span,div")).find(n => /-\d+%/.test(n.textContent || ""));
        if (percNode) {
          const m = (percNode.textContent || "").match(/-(\d+)%/);
          discount_percent = m ? Number(m[1]) : null;
        }

        const txt = (card.textContent || "").toUpperCase();
        const platforms = [];
        if (txt.includes("PS5")) platforms.push("PS5");
        if (txt.includes("PS4")) platforms.push("PS4");

        if (title && u) {
          uniq.set(u, { ps_store_url: u, title, cover_url, platforms, discount_percent });
        }
      }

      return Array.from(uniq.values());
    });

    return items.slice(0, maxItems);
  } finally {
    await page.close().catch(() => {});
  }
}

export async function scrapeProductPage(browser, url, { timeoutMs }) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.setDefaultTimeout(timeoutMs);

  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(600);

    const data = await page.evaluate(() => {
      const getText = (sel) => document.querySelector(sel)?.textContent?.trim() || null;

      const title = getText("h1") || getText("[data-qa='mfe-game-title'], [data-testid*='product-title']") || null;

      const img =
        document.querySelector("img[data-qa*='game-background'], img[data-qa*='hero'], img") || null;
      const cover_url = img?.getAttribute("src") || img?.getAttribute("data-src") || null;

      const bodyTxt = (document.body?.textContent || "").toUpperCase();
      const platforms = [];
      if (bodyTxt.includes("PS5")) platforms.push("PS5");
      if (bodyTxt.includes("PS4")) platforms.push("PS4");

      let discount_percent = null;
      const percNode = Array.from(document.querySelectorAll("span,div")).find(n => /-\d+%/.test(n.textContent || ""));
      if (percNode) {
        const m = (percNode.textContent || "").match(/-(\d+)%/);
        discount_percent = m ? Number(m[1]) : null;
      }

      const priceCandidates = Array.from(document.querySelectorAll("span,div"))
        .map(n => (n.textContent || "").trim())
        .filter(t => t && /[₺₴$€£]/.test(t));
      const curPriceText = priceCandidates[0] || null;
      const oldPriceText = document.querySelector("s, del")?.textContent?.trim() || null;

      const endLine = Array.from(document.querySelectorAll("span,div,p"))
        .map(n => (n.textContent || "").trim())
        .find(t => /offer ends|ends\b|offer end/i.test(t)) || null;

      const subText = Array.from(document.querySelectorAll("span,div,p"))
        .map(n => (n.textContent || "").trim())
        .find(t => /EA\s*Play|PlayStation\s*Plus|PS\s*Plus|Extra/i.test(t)) || null;

      const lower = (document.body?.textContent || "").toLowerCase();
      const ru_text = lower.includes("russian") && (lower.includes("subtitle") || lower.includes("subtitles"));
      const ru_voice = lower.includes("russian") && (lower.includes("voice") || lower.includes("audio"));

      const next = document.getElementById("__NEXT_DATA__")?.textContent || null;

      return { title, cover_url, platforms, discount_percent, curPriceText, oldPriceText, endLine, subText, ru_text, ru_voice, next };
    });

    return data;
  } finally {
    await page.close().catch(() => {});
  }
}

export async function runScrape(urlsByRegion, opts) {
  const browser = await chromium.launch({ headless: true });
  const [trList, uaList] = await Promise.all([
    scrapeDealsPage(browser, urlsByRegion.TR, opts),
    scrapeDealsPage(browser, urlsByRegion.UA, opts)
  ]);
  return { browser, trList, uaList };
}

export function normalizeProductData(productData, region) {
  const title = productData.title || "";
  const edition = pickEditionFromTitle(title);

  const cur = parseMoney(productData.curPriceText);
  const old = parseMoney(productData.oldPriceText);

  let subscription = "unknown";
  const st = (productData.subText || "").toLowerCase();
  if (st.includes("ea play")) subscription = "eaplay";
  else if (st.includes("extra") || st.includes("playstation plus") || st.includes("ps plus")) subscription = "extra";

  const discount_end_iso = parseOfferEndFromText(productData.endLine);
  const discount_end = discount_end_iso ? new Date(discount_end_iso) : null;

  let nextHints = {};
  try {
    if (productData.next) nextHints = extractFromNextData(JSON.parse(productData.next));
  } catch {}

  const ru_text = Boolean(productData.ru_text || nextHints.ru_text);
  const ru_voice = Boolean(productData.ru_voice || nextHints.ru_voice);

  const sub = nextHints.subscription || subscription;

  return {
    title: title || null,
    cover_url: productData.cover_url || null,
    platforms: productData.platforms || [],
    edition,
    ru_text,
    ru_voice,
    subscription: sub,
    offer: {
      region,
      price_current: cur.value,
      price_old: old.value,
      currency: cur.currency || old.currency || null,
      discount_percent: productData.discount_percent ?? null,
      discount_end
    }
  };
}
