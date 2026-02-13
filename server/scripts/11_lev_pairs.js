require("dotenv").config();
const fs = require("fs");
const levenshtein = require("fast-levenshtein");
const db = require("../src/db");

const COS_TH = 0.35;          // seuil plagiat candidat
const MAX_PAIRS = 5000;       // limite de sécurité
const SLICE_CHARS = 12000;    // compare sur extrait (sinon trop lourd)

function main() {
  const pairs = db.prepare(`
    SELECT doc_id, other_id, cosine
    FROM doc_sim
    WHERE cosine >= ?
    ORDER BY cosine DESC
    LIMIT ?
  `).all(COS_TH, MAX_PAIRS);

  const getPath = db.prepare(`SELECT txt_path FROM books WHERE id = ?`);

  const out = [];
  let done = 0;

  for (const p of pairs) {
    const aPath = getPath.get(p.doc_id)?.txt_path;
    const bPath = getPath.get(p.other_id)?.txt_path;
    if (!aPath || !bPath) continue;

    const A = fs.readFileSync(aPath, "utf8").slice(0, SLICE_CHARS);
    const B = fs.readFileSync(bPath, "utf8").slice(0, SLICE_CHARS);

    const d = levenshtein.get(A, B);
    const norm = d / Math.max(A.length, B.length);

    out.push({ a: p.doc_id, b: p.other_id, cosine: p.cosine, lev: d, lev_norm: norm });

    done++;
    if (done % 100 === 0) console.log("Levenshtein done:", done);
  }

  fs.writeFileSync("./data/lev_results.json", JSON.stringify(out, null, 2), "utf8");
  console.log("Saved data/lev_results.json", "pairs:", out.length);
}

main();
