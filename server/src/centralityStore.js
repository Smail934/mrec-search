const fs = require("fs");
const path = require("path");

const PATH_C = path.resolve(__dirname, "../data/centralities.json");
let C = { pagerank: {}, closeness: {}, betweenness: {} };

function load() {
  if (!fs.existsSync(PATH_C)) {
    console.warn("centralities.json missing. Run: npm run centrality");
    return;
  }
  C = JSON.parse(fs.readFileSync(PATH_C, "utf8"));
  console.log("Centralities loaded:", Object.keys(C.pagerank || {}).length);
}

function get(id) {
  const k = String(id);
  return {
    pagerank: C.pagerank?.[k] || 0,
    closeness: C.closeness?.[k] || 0,
    betweenness: C.betweenness?.[k] || 0,
  };
}

module.exports = { load, get };
