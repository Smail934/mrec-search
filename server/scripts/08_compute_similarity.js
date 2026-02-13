require("dotenv").config();
const db = require("../src/db");

const TOP_M_TERMS = 80;   // termes utilisés pour générer des candidats
const TOP_K_NEI = 20;     // voisins gardés par doc
const MIN_COS = 0.15;     // seuil "plagiat/similarité" à ajuster

function main() {
  db.exec(`DELETE FROM doc_sim;`);

  const N = db.prepare(`SELECT COUNT(*) AS n FROM books`).get().n;
  console.log("N docs:", N);

  // df par term_id
  const dfRows = db.prepare(`
    SELECT term_id, COUNT(*) AS df
    FROM postings
    GROUP BY term_id
  `).all();
  const df = new Map(dfRows.map(r => [r.term_id, r.df]));

  // postings by doc
  const docs = db.prepare(`SELECT doc_id, doc_len FROM doc_stats`).all().map(r => r.doc_id);

  const docTermsStmt = db.prepare(`
    SELECT p.term_id, p.tf
    FROM postings p
    WHERE p.doc_id = ?
  `);

  const postingsByTermStmt = db.prepare(`
    SELECT doc_id, tf
    FROM postings
    WHERE term_id = ?
  `);

  const insertSim = db.prepare(`
    INSERT OR REPLACE INTO doc_sim(doc_id, other_id, cosine)
    VALUES (?,?,?)
  `);

  const tx = db.transaction(() => {
    let done = 0;

    for (const docId of docs) {
      const terms = docTermsStmt.all(docId);

      // tf-idf weights du doc
      const weights = [];
      let normA2 = 0;

      for (const t of terms) {
        const dfi = df.get(t.term_id) || 1;
        const idf = Math.log((N + 1) / (dfi + 1)) + 1;
        const w = t.tf * idf;
        weights.push({ term_id: t.term_id, w, tf: t.tf, idf });
        normA2 += w * w;
      }
      const normA = Math.sqrt(normA2) || 1;

      // prend top M termes pour générer candidats
      weights.sort((a,b) => b.w - a.w);
      const top = weights.slice(0, TOP_M_TERMS);

      // accumulate dot products sur candidats
      const dot = new Map(); // otherDoc -> dot
      const normB2 = new Map(); // approx via tfidf partiel (suffisant pour ranking)

      for (const t of top) {
        const post = postingsByTermStmt.all(t.term_id);
        for (const p of post) {
          const other = p.doc_id;
          if (other === docId) continue;

          const wB = p.tf * t.idf; // utilise même idf
          dot.set(other, (dot.get(other) || 0) + t.w * wB);
          normB2.set(other, (normB2.get(other) || 0) + wB * wB);
        }
      }

      // cosine
      const sims = [];
      for (const [other, dprod] of dot.entries()) {
        const nb = Math.sqrt(normB2.get(other) || 1);
        const cos = dprod / (normA * nb);
        if (cos >= MIN_COS) sims.push({ other, cos });
      }

      sims.sort((a,b) => b.cos - a.cos);
      const topK = sims.slice(0, TOP_K_NEI);

      // stocke doc_id < other_id pour éviter doublons symétriques
      for (const s of topK) {
        const a = Math.min(docId, s.other);
        const b = Math.max(docId, s.other);
        insertSim.run(a, b, s.cos);
      }

      done++;
      if (done % 50 === 0) console.log("Sim computed for:", done);
    }
  });

  tx();
  console.log("DONE ✅ doc_sim built (sparse).");
}

main();
