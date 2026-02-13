require("dotenv").config();
const fs = require("fs");
const path = require("path");

const TARGET_COUNT = 1700;
const MIN_WORDS = 10000;
const START_URL = "https://gutendex.com/books?mime_type=text/plain";

const booksDir = path.resolve(__dirname, "../data/books");
fs.mkdirSync(booksDir, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchJsonWithRetry(url, tries = 6) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "mrec-search/1.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      const backoff = Math.min(30000, 1000 * Math.pow(2, i)); // 1s,2s,4s,... max 30s
      console.log(`Fetch failed (${i + 1}/${tries}). Backoff ${backoff}ms.`, String(e.message || e));
      await sleep(backoff);
    }
  }
  throw lastErr;
}

async function fetchTextWithRetry(url, tries = 4) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "mrec-search/1.0" } });
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
      return await res.text();
    } catch (e) {
      lastErr = e;
      const backoff = Math.min(20000, 800 * Math.pow(2, i));
      await sleep(backoff);
    }
  }
  throw lastErr;
}

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function pickPlainTextUrl(formats) {
  const preferredKeys = [
    "text/plain; charset=utf-8",
    "text/plain; charset=us-ascii",
    "text/plain",
  ];
  for (const k of preferredKeys) if (formats[k]) return formats[k];

  for (const [k, v] of Object.entries(formats)) {
    if (k.startsWith("text/plain") && v) return v;
  }
  return null;
}

async function main() {
  let url = START_URL;

  const existing = new Set(fs.readdirSync(booksDir));
  let savedCount = Array.from(existing).filter(f => /^[0-9]+\.txt$/.test(f)).length;

  console.log("Already have txt files:", savedCount);

  while (url && savedCount < TARGET_COUNT) {
    console.log("Fetching:", url);

    let data;
    try {
      data = await fetchJsonWithRetry(url);
    } catch (e) {
      console.log("⚠️ Gutendex unreachable. Waiting 30s then retrying page...");
      await sleep(30000);
      continue; // retry same url
    }

    for (const book of data.results) {
      if (savedCount >= TARGET_COUNT) break;

      const fileName = `${book.id}.txt`;
      const filePath = path.join(booksDir, fileName);

      if (fs.existsSync(filePath)) continue;

      const txtUrl = pickPlainTextUrl(book.formats);
      if (!txtUrl) continue;

      try {
        const text = await fetchTextWithRetry(txtUrl);
        const wc = countWords(text);
        if (wc < MIN_WORDS) continue;

        fs.writeFileSync(filePath, text, "utf8");
        savedCount++;
        console.log(`Saved (${savedCount}) [${wc} words] - ${book.title}`);
      } catch {
        
      }
    }

    url = data.next;
  }

  console.log("Done. Total books downloaded:", savedCount);
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
