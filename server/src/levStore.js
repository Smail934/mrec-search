const fs = require("fs");
const path = require("path");

const LEV_PATH = path.resolve(__dirname, "../data/lev_results.json");
let rows = [];

function load() {
  if (!fs.existsSync(LEV_PATH)) {
    console.warn("lev_results.json missing. Run: npm run lev");
    rows = [];
    return;
  }
  rows = JSON.parse(fs.readFileSync(LEV_PATH, "utf8"));
  console.log("Levenshtein loaded:", rows.length);
}

function top({ limit = 50, maxLevNorm = 0.55, minCos = 0.35 } = {}) {
  limit = Math.max(1, Math.min(200, Number(limit)));
  maxLevNorm = Number(maxLevNorm);
  minCos = Number(minCos);

  return rows
    .filter(r => r.cosine >= minCos && r.lev_norm <= maxLevNorm)
    .sort((a, b) => (b.cosine - a.cosine) || (a.lev_norm - b.lev_norm))
    .slice(0, limit);
}

module.exports = { load, top };
