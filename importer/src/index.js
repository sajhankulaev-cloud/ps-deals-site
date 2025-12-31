import express from "express";
import { runScrape, scrapeProductPage, normalizeProductData } from "./scrape.js";
import { upsertGameAndOffers } from "./db.js";
import { isLikelyDlc } from "./normalize.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

const timeoutMs = Number(process.env.SCRAPE_TIMEOUT_MS || 45000);
const maxItems = Number(process.env.MAX_ITEMS || 500);
const concurrency = Math.max(1, Number(process.env.CONCURRENCY || 3));

function toRegionUrl(inputUrl, region) {
  try {
    const u = new URL(inputUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const wanted = region === "TR" ? "en-tr" : "uk-ua";
    if (parts.length && /^[a-z]{2}-[a-z]{2}$/i.test(parts[0])) parts[0] = wanted;
    else parts.unshift(wanted);
    u.pathname = "/" + parts.join("/");
    return u.toString();
  } catch {
    return inputUrl;
  }
}

function productUrlToRegion(productUrl, region) {
  try {
    const u = new URL(productUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    const wanted = region === "TR" ? "en-tr" : "uk-ua";
    if (parts.length && /^[a-z]{2}-[a-z]{2}$/i.test(parts[0])) parts[0] = wanted;
    else parts.unshift(wanted);
    u.pathname = "/" + parts.join("/");
    return u.toString();
  } catch {
    return productUrl;
  }
}

async function mapWithConcurrency(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}

app.get("/health", (_, res) => res.json({ ok: true }));

app.post("/import", async (req, res) => {
  const url = req.body?.url;
  if (!url) return res.status(400).json({ error: "Missing url" });

  const urlsByRegion = {
    TR: toRegionUrl(url, "TR"),
    UA: toRegionUrl(url, "UA")
  };

  const { browser, trList, uaList } = await runScrape(urlsByRegion, { timeoutMs, maxItems });

  try {
    const all = new Map();
    for (const it of trList) {
      if (!it?.ps_store_url || !it?.title) continue;
      if (isLikelyDlc(it.title)) continue;
      all.set(it.ps_store_url, true);
    }
    for (const it of uaList) {
      if (!it?.ps_store_url || !it?.title) continue;
      if (isLikelyDlc(it.title)) continue;
      all.set(it.ps_store_url, true);
    }

    const urls = Array.from(all.keys());

    const results = await mapWithConcurrency(urls, concurrency, async (baseUrl) => {
      const trUrl = productUrlToRegion(baseUrl, "TR");
      const uaUrl = productUrlToRegion(baseUrl, "UA");

      const [trData, uaData] = await Promise.all([
        scrapeProductPage(browser, trUrl, { timeoutMs }),
        scrapeProductPage(browser, uaUrl, { timeoutMs })
      ]);

      const trNorm = normalizeProductData(trData, "TR");
      const uaNorm = normalizeProductData(uaData, "UA");

      const title = trNorm.title || uaNorm.title || "Unknown";
      const cover_url = trNorm.cover_url || uaNorm.cover_url || null;
      const platforms = (trNorm.platforms?.length ? trNorm.platforms : uaNorm.platforms) || [];
      const edition = trNorm.edition || uaNorm.edition || null;

      const ru_text = Boolean(trNorm.ru_text || uaNorm.ru_text);
      const ru_voice = Boolean(trNorm.ru_voice || uaNorm.ru_voice);

      const subRank = (s) => (s === "eaplay" ? 3 : s === "extra" ? 2 : s === "none" ? 1 : 0);
      const subscription = subRank(trNorm.subscription) >= subRank(uaNorm.subscription) ? trNorm.subscription : uaNorm.subscription;

      const offers = [trNorm.offer, uaNorm.offer].filter(Boolean);

      return {
        ps_store_url: baseUrl,
        title,
        edition,
        cover_url,
        platforms,
        ru_text,
        ru_voice,
        subscription: subscription || "unknown",
        offers
      };
    });

    let saved = 0;
    for (const g of results) {
      await upsertGameAndOffers(g);
      saved += 1;
    }

    res.json({
      ok: true,
      imported: saved,
      lists: { TR: trList.length, UA: uaList.length },
      regions_urls: urlsByRegion,
      concurrency
    });
  } finally {
    await browser.close().catch(() => {});
  }
});

app.listen(8787, () => console.log("Importer listening on :8787"));
