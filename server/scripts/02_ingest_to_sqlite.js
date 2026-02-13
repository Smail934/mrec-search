require("dotenv").config();
const fs = require("fs");
const path = require("path");
const db = require("../src/db");

const booksDir = path.resolve(__dirname, "../data/books");
const META_CACHE_PATH = path.resolve(__dirname, "../data/meta_cache.json");

function countWords(text) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function listBookIds() {
  return fs
    .readdirSync(booksDir)
    .filter((f) => /^[0-9]+\.txt$/.test(f))
    .map((f) => Number(f.replace(".txt", "")));
}

async function fetchMeta(id) {
  const url = `https://gutendex.com/books/${id}`;
  const res = await fetch(url);
  if (!res.ok) return { title: `Book #${id}`, author: null };
  const data = await res.json();
  const author = (data.authors && data.authors[0] && data.authors[0].name) || null;
  return { title: data.title || `Book #${id}`, author };
}

async function loadOrBuildMeta(ids) {
  let cache = {};
  if (fs.existsSync(META_CACHE_PATH)) {
    try {
      cache = JSON.parse(fs.readFileSync(META_CACHE_PATH, "utf8"));
    } catch {
      cache = {};
    }
  }

  let fetched = 0;
  for (const id of ids) {
    if (cache[id]) continue;
    try {
      cache[id] = await fetchMeta(id);
      fetched++;
      if (fetched % 10 === 0) console.log(`Fetched meta: ${fetched}`);
    } catch {
      cache[id] = { title: `Book #${id}`, author: null };
    }
  }

  fs.mkdirSync(path.dirname(META_CACHE_PATH), { recursive: true });
  fs.writeFileSync(META_CACHE_PATH, JSON.stringify(cache, null, 2), "utf8");
  return cache;
}

function mainSync(ids, metaById) {
  const selectExisting = db.prepare("SELECT 1 FROM books WHERE id = ?");
  const insertBook = db.prepare(`
    INSERT INTO books (id, title, author, txt_path, word_count)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertFts = db.prepare(`
    INSERT INTO books_fts (title, author, content, book_id)
    VALUES (?, ?, ?, ?)
  `);

  let inserted = 0;
  let skipped = 0;

  const tx = db.transaction(() => {
    for (const id of ids) {
      const filePath = path.join(booksDir, `${id}.txt`);

      if (selectExisting.get(id)) {
        skipped++;
        continue;
      }

      const content = fs.readFileSync(filePath, "utf8");
      const wc = countWords(content);

      if (wc < 10000) {
        skipped++;
        continue;
      }

      const meta = metaById[id] || { title: `Book #${id}`, author: null };

      insertBook.run(id, meta.title, meta.author, filePath, wc);
      insertFts.run(meta.title, meta.author, content, id);

      inserted++;
      if (inserted % 20 === 0) {
        console.log(`Inserted: ${inserted} (skipped: ${skipped})`);
      }
    }
  });

  tx();
  console.log("DONE ✅ Inserted:", inserted, "Skipped:", skipped);
}

async function main() {
  if (!fs.existsSync(booksDir)) {
    console.error("Missing data/books directory:", booksDir);
    process.exit(1);
  }

  const ids = listBookIds();
  console.log("Found .txt books:", ids.length);

  // 1) Build meta cache asynchronously (outside transaction)
  const metaById = await loadOrBuildMeta(ids);

  // 2) Do inserts synchronously in a transaction
  mainSync(ids, metaById);
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
