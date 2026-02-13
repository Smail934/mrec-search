require("dotenv").config();
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = process.env.DB_PATH || "./data/db/library.sqlite";
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

db.function('regexp', (pattern, text) => {
  if (!text) return 0;
  try {
    const regex = new RegExp(pattern, 'i'); // 'i' pour insensible à la casse
    return regex.test(text) ? 1 : 0;
  } catch (e) {
    return 0;
  }
});

db.exec(`
CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT,
  txt_path TEXT NOT NULL,
  word_count INTEGER NOT NULL
);

CREATE VIRTUAL TABLE IF NOT EXISTS books_fts USING fts5(
  title,
  author,
  content,
  book_id UNINDEXED
);
-- Dictionnaire de termes
CREATE TABLE IF NOT EXISTS terms (
  term_id INTEGER PRIMARY KEY,
  term TEXT NOT NULL UNIQUE
);

-- Postings: (terme -> documents)
CREATE TABLE IF NOT EXISTS postings (
  term_id INTEGER NOT NULL,
  doc_id INTEGER NOT NULL,
  tf INTEGER NOT NULL,
  PRIMARY KEY (term_id, doc_id)
);

CREATE INDEX IF NOT EXISTS idx_postings_doc ON postings(doc_id);
CREATE INDEX IF NOT EXISTS idx_postings_term ON postings(term_id);

-- Stats documents
CREATE TABLE IF NOT EXISTS doc_stats (
  doc_id INTEGER PRIMARY KEY,
  doc_len INTEGER NOT NULL
);

-- Similarité (matrice sparse): topK par doc (doc_id < other_id)
CREATE TABLE IF NOT EXISTS doc_sim (
  doc_id INTEGER NOT NULL,
  other_id INTEGER NOT NULL,
  cosine REAL NOT NULL,
  PRIMARY KEY (doc_id, other_id)
);
CREATE INDEX IF NOT EXISTS idx_doc_sim_doc ON doc_sim(doc_id);
`);

module.exports = db;
