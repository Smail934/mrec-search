require("dotenv").config();
const fs = require("fs");
const path = require("path");
const db = require("../src/db");

const OUT_GRAPH = path.resolve(__dirname, "../data/jaccard_graph.json");

const TOP_N = 200;
const JACCARD_THRESHOLD = 0.12; // ajuste après test
const MAX_DOCS = 300; // pour démarrer (après tu montes)

const STOPWORDS = new Set([
  "the","and","of","to","a","in","is","it","that","as","with","for","was","were","be","by","on","not",
  "he","she","they","we","you","i","his","her","their","our","your","at","from","or","but","an","this",
  "which","who","whom","what","when","where","why","how","all","any","no","so","if","then","than"
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOPWORDS.has(w));
}

function topNSet(words, n) {
  const freq = new Map();
  for (const w of words) freq.set(w, (freq.get(w) || 0) + 1);
  const sorted = [...freq.entries()].sort((a,b) => b[1]-a[1]).slice(0, n).map(x => x[0]);
  return new Set(sorted);
}

function jaccard(A, B) {
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

function main() {
  const rows = db.prepare(`
    SELECT b.id, b.txt_path
    FROM books b
    ORDER BY b.id
    LIMIT ?
  `).all(MAX_DOCS);

  console.log("Building signatures for docs:", rows.length);

  const sig = new Map(); // id -> Set
  for (const r of rows) {
    const text = fs.readFileSync(r.txt_path, "utf8");
    const words = tokenize(text);
    sig.set(r.id, topNSet(words, TOP_N));
  }

  console.log("Computing edges...");
  const nodes = rows.map(r => r.id);
  const edges = [];

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j];
      const s = jaccard(sig.get(a), sig.get(b));
      if (s >= JACCARD_THRESHOLD) {
        edges.push({ source: a, target: b, weight: s });
      }
    }
    if ((i+1) % 25 === 0) console.log(`...processed ${i+1}/${nodes.length}`);
  }

  fs.writeFileSync(OUT_GRAPH, JSON.stringify({ nodes, edges }, null, 2), "utf8");
  console.log("Saved graph:", OUT_GRAPH, "edges:", edges.length);
}

main();
