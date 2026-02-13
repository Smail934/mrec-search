const fs = require("fs");
const path = require("path");
const { PatriciaTrie } = require("./patricia");

let trie = null;

function load() {
  // On réutilise les termes de l'index inversé (super cohérent)
  const termsPath = path.join(__dirname, "..", "..", "data", "terms.json");

  if (!fs.existsSync(termsPath)) {
    console.warn("patriciaStore: terms.json not found:", termsPath);
    trie = new PatriciaTrie();
    return;
  }

  const terms = JSON.parse(fs.readFileSync(termsPath, "utf8"));
  trie = new PatriciaTrie();

  for (const t of terms) trie.insert(String(t).toLowerCase());

  console.log("Patricia trie loaded terms:", terms.length);
}

function search(prefix, limit = 20) {
  if (!trie) load();
  const p = String(prefix || "").toLowerCase().trim();
  if (!p) return [];
  return trie.suggest(p, limit);
}

module.exports = { load, search };
