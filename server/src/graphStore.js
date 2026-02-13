const fs = require("fs");
const path = require("path");

const GRAPH_PATH = path.resolve(__dirname, "../data/jaccard_graph.json");
const PR_PATH = path.resolve(__dirname, "../data/pagerank.json");

let graph = { nodes: [], edges: [] };
let pr = {};
let adj = new Map();

function load() {
  if (!fs.existsSync(GRAPH_PATH) || !fs.existsSync(PR_PATH)) {
    console.warn("Graph/PageRank missing. Run: npm run graph && npm run pagerank");
    graph = { nodes: [], edges: [] };
    pr = {};
    adj = new Map();
    return;
  }

  graph = JSON.parse(fs.readFileSync(GRAPH_PATH, "utf8"));
  pr = JSON.parse(fs.readFileSync(PR_PATH, "utf8"));

  // adjacency map: id -> [{id, w}]
  adj = new Map();
  for (const id of graph.nodes) adj.set(String(id), []);
  for (const e of graph.edges) {
    const a = String(e.source);
    const b = String(e.target);
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ id: b, w: e.weight });
    adj.get(b).push({ id: a, w: e.weight });
  }

  console.log(`GraphStore loaded: nodes=${graph.nodes.length} edges=${graph.edges.length}`);
}

function getPageRank(id) {
  return pr[String(id)] || 0;
}

function neighbors(seedIds) {
  const seed = new Set(seedIds.map(String));
  const scores = new Map(); // id -> score

  for (const s of seed) {
    const list = adj.get(s) || [];
    for (const n of list) {
      if (seed.has(n.id)) continue;

      // Score suggestion = similarité + boost PageRank
      const score = n.w + 0.25 * getPageRank(n.id);
      const prev = scores.get(n.id) || 0;
      if (score > prev) scores.set(n.id, score);
    }
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, score]) => ({
      id: Number(id),
      score,
      pagerank: getPageRank(id),
    }));
}

module.exports = { load, getPageRank, neighbors };
