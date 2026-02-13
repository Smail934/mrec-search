require("dotenv").config();
const fs = require("fs");
const db = require("../src/db");

const STOP = new Set([
  "the","and","of","to","a","in","is","it","that","as","with","for","was","were","be","by","on",
  "not","he","she","they","we","you","i","his","her","their","our","your","at","from","or","but",
  "an","this","which","who","whom","what","when","where","why","how","all","any","no","so","if",
  "then","than"
]);

const MAX_TERMS_PER_DOC = 800;     // IMPORTANT pour éviter explosion
const BATCH_POSTINGS = 2000;       // batch insert

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length >= 3 && w.length <= 25 && !STOP.has(w));
}

function main() {
  // rebuild clean
  db.exec(`
    DELETE FROM postings;
    DELETE FROM doc_stats;
    -- terms peut rester (évite de regénérer si tu relances), sinon décommente:
    -- DELETE FROM terms;
  `);

  const docs = db.prepare(`SELECT id, txt_path FROM books`).all();
  console.log("Docs:", docs.length);

  const insTerm = db.prepare(`INSERT OR IGNORE INTO terms(term) VALUES (?)`);
  const getTermId = db.prepare(`SELECT term_id FROM terms WHERE term = ?`);

  const insPosting = db.prepare(`INSERT OR REPLACE INTO postings(term_id, doc_id, tf) VALUES (?,?,?)`);
  const insStats = db.prepare(`INSERT OR REPLACE INTO doc_stats(doc_id, doc_len) VALUES (?,?)`);

  const tx = db.transaction(() => {
    let done = 0;

    for (const d of docs) {
      const text = fs.readFileSync(d.txt_path, "utf8");
      const toks = tokenize(text);

      // TF map
      const tf = new Map();
      for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);

      // limite aux termes les plus fréquents du doc
      const topTerms = [...tf.entries()]
        .sort((a,b) => b[1] - a[1])
        .slice(0, MAX_TERMS_PER_DOC);

      insStats.run(d.id, toks.length);

      let batchCount = 0;

      for (const [term, freq] of topTerms) {
        insTerm.run(term);
        const termId = getTermId.get(term).term_id;
        insPosting.run(termId, d.id, freq);

        batchCount++;
        // (batchCount utilisé surtout si tu changes plus tard vers insertMany)
        if (batchCount >= BATCH_POSTINGS) batchCount = 0;
      }

      done++;
      if (done % 50 === 0) console.log("Indexed:", done);
    }
  });

  tx();
  console.log("DONE ✅ Inverted index built (limited terms/doc).");

  const nTerms = db.prepare(`SELECT COUNT(*) AS n FROM terms`).get().n;
  const nPost = db.prepare(`SELECT COUNT(*) AS n FROM postings`).get().n;
  console.log("Terms:", nTerms, "Postings:", nPost);

  // --- Export vers JSON pour Patricia ---
  const rows = db.prepare(`SELECT term FROM terms`).all();
  const allTerms = rows.map(r => r.term);

  fs.writeFileSync("data/terms.json", JSON.stringify(allTerms));
  console.log("terms.json written:", allTerms.length);

}

main();
