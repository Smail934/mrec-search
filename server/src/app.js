require("dotenv").config();
const express = require("express");
const cors = require("cors");
const db = require("./db");

const graphStore = require("./graphStore");
graphStore.load();

const centralityStore = require("./centralityStore");
centralityStore.load();

const levStore = require("./levStore");
levStore.load();

const termTrieStore = require("./termTrieStore");
termTrieStore.load();

const patriciaStore = require("./patriciaStore");
patriciaStore.load();


const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

app.get("/api/search", (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: "Missing query param q" });

  // poids réglables via query params si tu veux tester
  const w_bm25 = Number(req.query.w_bm25 ?? 1.0);     // poids du -bm25
  const w_pr = Number(req.query.w_pr ?? 4.0);
  const w_cl = Number(req.query.w_cl ?? 0.8);
  const w_bt = Number(req.query.w_bt ?? 0.3);

  const stmt = db.prepare(`
    SELECT
      b.id,
      b.title,
      b.author,
      b.word_count,
      bm25(books_fts) AS bm25
    FROM books_fts
    JOIN books b ON b.id = books_fts.book_id
    WHERE books_fts MATCH ?
    ORDER BY bm25
    LIMIT 30
  `);

  const rows = stmt.all(q);

  const results = rows
    .map((r) => {
      const prOld = graphStore.getPageRank(r.id); // ton pagerank basé sur ancien graphe (optionnel)
      const c = centralityStore.get(r.id);        // pagerank/closeness/betweenness du graphe doc_sim

      // composantes
      const bm25_score = -r.bm25; // plus grand = meilleur
      const pr_score = c.pagerank;
      const cl_score = c.closeness;
      const bt_score = c.betweenness;

      // score final pondéré
      const score =
        w_bm25 * bm25_score +
        w_pr * pr_score +
        w_cl * cl_score +
        w_bt * bt_score;

      return {
        ...r,

        // pour comparaison (toutes les features)
        bm25_score,
        pagerank_old: prOld,  // si tu veux comparer avec l’ancien graphe
        pagerank: pr_score,
        closeness: cl_score,
        betweenness: bt_score,

        // pour transparence: contributions pondérées
        contrib: {
          bm25: w_bm25 * bm25_score,
          pagerank: w_pr * pr_score,
          closeness: w_cl * cl_score,
          betweenness: w_bt * bt_score,
        },

        // score final
        score,
      };
    })
    .sort((a, b) => b.score - a.score);

  const topIds = results.slice(0, 3).map((x) => x.id);
  const suggestions = graphStore.neighbors(topIds).slice(0, 10);

  res.json({
    q,
    count: results.length,
    weights: { w_bm25, w_pr, w_cl, w_bt },
    topIds,
    results,
    suggestions,
  });
});


app.get("/api/search/regex", (req, res) => {
  const reStr = (req.query.re || "").trim();
  const mode = (req.query.mode || "index").trim(); // index | full

  if (!reStr) return res.status(400).json({ error: "Missing query param re" });

  let re;
  try {
    // i = insensible à la casse (pratique)
    re = new RegExp(reStr, "i");
  } catch (e) {
    return res.status(400).json({ error: "Invalid RegExp", details: String(e.message || e) });
  }

  // MODE 1: index (rapide)
 if (mode === "index") {
    try {
      // On utilise la fonction 'regexp' qu'on a définie dans db.js
      // On ne récupère QUE les livres qui matchent, LIMITÉ à 50
      const stmt = db.prepare(`
        SELECT b.id, b.title, b.author, b.word_count
        FROM books_fts
        JOIN books b ON b.id = books_fts.book_id
        WHERE regexp(?, books_fts.content) OR regexp(?, b.title)
        LIMIT 50
      `);

      // On passe la regex (reStr) deux fois : une pour le contenu, une pour le titre
      const matches = stmt.all(reStr, reStr);

      return res.json({ mode, re: reStr, count: matches.length, results: matches });
    } catch (e) {
      console.error(e);
      return res.status(500).json({ error: "Erreur DB Regex", details: e.message });
    }
  }

  // MODE 2: full (plus lent)
  if (mode === "full") {
    const stmt = db.prepare(`SELECT id, title, author, txt_path, word_count FROM books`);
    const rows = stmt.all();

    const fs = require("fs");
    const matches = [];
    for (const b of rows) {
      try {
        const text = fs.readFileSync(b.txt_path, "utf8");
        if (re.test(text)) {
          matches.push({ id: b.id, title: b.title, author: b.author, word_count: b.word_count });
          if (matches.length >= 50) break;
        }
      } catch {
        // ignore
      }
    }

    return res.json({ mode, re: reStr, count: matches.length, results: matches });
  }

  return res.status(400).json({ error: "mode must be 'index' or 'full'" });
});
app.get("/api/suggest", (req, res) => {
  const idsStr = (req.query.ids || "").trim();
  if (!idsStr) return res.status(400).json({ error: "Missing ids" });

  const ids = idsStr
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n));

  const suggestions = graphStore.neighbors(ids).slice(0, 20);
  res.json({ ids, suggestions });
});

function nowMs() {
  return Number(process.hrtime.bigint()) / 1e6;
}

// Benchmark simple
// GET /api/bench?q=whale&re=\bsea\w*&regexMode=full&loops=5
app.get("/api/bench", (req, res) => {
  const q = (req.query.q || "whale").trim();
  const reStr = (req.query.re || "\\bsea\\w*").trim();
  const regexMode = (req.query.regexMode || "index").trim(); // index|full
  const loops = Math.max(1, Math.min(50, Number(req.query.loops || 5)));

  // --- 1) SEARCH benchmark
  const searchStmt = db.prepare(`
    SELECT b.id, b.title, b.author, b.word_count, bm25(books_fts) AS bm25
    FROM books_fts
    JOIN books b ON b.id = books_fts.book_id
    WHERE books_fts MATCH ?
    ORDER BY bm25
    LIMIT 30
  `);

  const t0 = nowMs();
  let lastSearch = null;
  for (let i = 0; i < loops; i++) {
    const rows = searchStmt.all(q);
    const alpha = 5.0;
    const results = rows
      .map(r => {
        const pr = graphStore.getPageRank(r.id);
        const score = (-r.bm25) + alpha * pr;
        return { ...r, pagerank: pr, score };
      })
      .sort((a, b) => b.score - a.score);

    const topIds = results.slice(0, 3).map(x => x.id);
    const suggestions = graphStore.neighbors(topIds).slice(0, 10);
    lastSearch = { resultsCount: results.length, suggestionsCount: suggestions.length };
  }
  const t1 = nowMs();

  // --- 2) REGEX benchmark (index or full)
  let re;
  try {
    re = new RegExp(reStr, "i");
  } catch (e) {
    return res.status(400).json({ error: "Invalid RegExp", details: String(e.message || e) });
  }

  const fs = require("fs");

  const t2 = nowMs();
  let lastRegexCount = 0;

  if (regexMode === "index") {
    const stmt = db.prepare(`
      SELECT b.id, b.title, b.author, b.word_count, books_fts.content AS content
      FROM books_fts
      JOIN books b ON b.id = books_fts.book_id
    `);
    for (let i = 0; i < loops; i++) {
      const rows = stmt.all();
      const matches = rows.filter(r => re.test(`${r.title}\n${r.author || ""}\n${r.content}`));
      lastRegexCount = matches.length;
    }
  } else {
    const stmt = db.prepare(`SELECT id, txt_path FROM books`);
    for (let i = 0; i < loops; i++) {
      const rows = stmt.all();
      let count = 0;
      for (const b of rows) {
        const text = fs.readFileSync(b.txt_path, "utf8");
        if (re.test(text)) count++;
      }
      lastRegexCount = count;
    }
  }
  const t3 = nowMs();

  res.json({
    loops,
    search: {
      q,
      totalMs: +(t1 - t0).toFixed(2),
      avgMs: +((t1 - t0) / loops).toFixed(2),
      ...lastSearch,
    },
    regex: {
      re: reStr,
      mode: regexMode,
      totalMs: +(t3 - t2).toFixed(2),
      avgMs: +((t3 - t2) / loops).toFixed(2),
      matches: lastRegexCount,
    },
    note: "Les temps incluent JS + SQLite + accès disque (regex full).",
  });
});

app.get("/api/books", (req, res) => {
  const idsStr = (req.query.ids || "").trim();
  if (!idsStr) return res.status(400).json({ error: "Missing ids" });

  const ids = idsStr
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n));

  if (ids.length === 0) return res.json({ books: [] });

  const placeholders = ids.map(() => "?").join(",");
  const rows = db.prepare(
    `SELECT id, title, author, word_count FROM books WHERE id IN (${placeholders})`
  ).all(...ids);

  // garder l'ordre demandé
  const map = new Map(rows.map(r => [r.id, r]));
  const ordered = ids.map(id => map.get(id)).filter(Boolean);

  res.json({ books: ordered });
});
app.get("/api/lev/top", (req, res) => {
  const limit = Number(req.query.limit || 50);
  const minCos = Number(req.query.minCos || 0.35);
  const maxLevNorm = Number(req.query.maxLevNorm || 0.55);

  const pairs = levStore.top({ limit, minCos, maxLevNorm });

  // hydrate avec titres/auteurs
  const ids = [...new Set(pairs.flatMap(p => [p.a, p.b]))];
  const placeholders = ids.map(() => "?").join(",");
  const books = ids.length
    ? db.prepare(`SELECT id, title, author, word_count FROM books WHERE id IN (${placeholders})`).all(...ids)
    : [];
  const byId = new Map(books.map(b => [b.id, b]));

  const out = pairs.map(p => ({
    ...p,
    A: byId.get(p.a) || { id: p.a, title: `#${p.a}`, author: null },
    B: byId.get(p.b) || { id: p.b, title: `#${p.b}`, author: null },
  }));

  res.json({ limit, minCos, maxLevNorm, count: out.length, pairs: out });
});
app.get("/api/doc/:id/sim", (req, res) => {
  const id = Number(req.params.id);
  const limit = Math.max(1, Math.min(50, Number(req.query.limit || 20)));

  const rows = db.prepare(`
    SELECT doc_id, other_id, cosine FROM doc_sim
    WHERE doc_id = ? OR other_id = ?
    ORDER BY cosine DESC
    LIMIT ?
  `).all(id, id, limit);

  const neighbors = rows.map(r => {
    const other = (r.doc_id === id) ? r.other_id : r.doc_id;
    return { other_id: other, cosine: r.cosine };
  });

  const ids = [id, ...neighbors.map(n => n.other_id)];
  const placeholders = ids.map(() => "?").join(",");
  const books = db.prepare(`SELECT id, title, author FROM books WHERE id IN (${placeholders})`).all(...ids);
  const byId = new Map(books.map(b => [b.id, b]));

  res.json({
    doc: byId.get(id) || { id },
    neighbors: neighbors.map(n => ({ ...n, book: byId.get(n.other_id) || { id: n.other_id } })),
  });
});

app.get("/api/centrality/top", (req, res) => {
  const limit = Math.max(1, Math.min(50, Number(req.query.limit || 10)));

  const ids = db.prepare(`SELECT id, title, author, word_count FROM books`).all();
  const scored = ids.map(b => ({ ...b, ...centralityStore.get(b.id) }));

  const byPR = [...scored].sort((a,b) => b.pagerank - a.pagerank).slice(0, limit);
  const byCl = [...scored].sort((a,b) => b.closeness - a.closeness).slice(0, limit);
  const byBt = [...scored].sort((a,b) => b.betweenness - a.betweenness).slice(0, limit);

  res.json({ limit, byPR, byCl, byBt });
});

app.get("/api/doc/:id/topterms", (req, res) => {
  const id = Number(req.params.id);
  const limit = Math.max(5, Math.min(50, Number(req.query.limit || 20)));

  const rows = db.prepare(`
    SELECT t.term, p.tf
    FROM postings p
    JOIN terms t ON t.term_id = p.term_id
    WHERE p.doc_id = ?
    ORDER BY p.tf DESC
    LIMIT ?
  `).all(id, limit);

  res.json({ id, limit, terms: rows });
});

app.get("/api/book/:id", (req, res) => {
  const id = Number(req.params.id);

  const row = db.prepare(`
    SELECT id, title, author, word_count, txt_path
    FROM books
    WHERE id = ?
  `).get(id);

  if (!row) return res.status(404).json({ error: "Book not found" });

  // extrait: on lit un bout du .txt (vite, sans tout charger)
  const fs = require("fs");
  let excerpt = "";
  try {
    const buf = fs.readFileSync(row.txt_path, "utf8");
    excerpt = buf.slice(0, 4000);
  } catch {
    excerpt = "";
  }

  res.json({
    id: row.id,
    title: row.title,
    author: row.author,
    word_count: row.word_count,
    excerpt,
  });
});

app.get("/api/terms", (req, res) => {
  const prefix = (req.query.prefix || "").trim();
  const limit = Math.max(1, Math.min(50, Number(req.query.limit || 20)));
  const suggestions = termTrieStore.suggest(prefix, limit);
  res.json({ prefix, limit, suggestions });
});

app.get("/api/patricia", (req, res) => {
  const prefix = req.query.prefix || "";
  const limit = Math.max(1, Math.min(50, Number(req.query.limit || 20)));
  const suggestions = patriciaStore.search(prefix, limit);
  res.json({ prefix, limit, suggestions });
});


const port = process.env.PORT || 3001;
app.listen(port, () => console.log("API running on port", port));
