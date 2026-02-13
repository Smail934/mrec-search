const db = require("./db");
const { PatriciaTrie } = require("./patricia");

let trie = null;

function load() {
  trie = new PatriciaTrie();
  const rows = db.prepare(`SELECT term FROM terms`).all();
  for (const r of rows) trie.insert(r.term);
  console.log("Patricia trie loaded terms:", rows.length);
}

function suggest(prefix, limit = 20) {
  if (!trie) return [];
  const p = (prefix || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!p) return [];
  return trie.suggest(p, limit);
}

module.exports = { load, suggest };
