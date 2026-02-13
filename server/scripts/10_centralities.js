const fs = require("fs");
const path = require("path");
const db = require("../src/db");
const Graph = require("graphology");
const pagerank = require("graphology-metrics/centrality/pagerank");
const closeness = require("graphology-metrics/centrality/closeness");
const betweenness = require("graphology-metrics/centrality/betweenness");

const OUT = path.resolve(__dirname, "../data/centralities.json");

function main() {
  const nodes = db.prepare(`SELECT id FROM books`).all().map(r => String(r.id));
  const edges = db.prepare(`SELECT doc_id, other_id, cosine FROM doc_sim`).all();

  const g = new Graph.UndirectedGraph();
  nodes.forEach(n => g.addNode(n));

  edges.forEach(e => {
    const a = String(e.doc_id);
    const b = String(e.other_id);
    if (!g.hasEdge(a,b)) g.addEdge(a,b, { weight: e.cosine });
  });

  console.log("Graph:", g.order, "nodes,", g.size, "edges");

  const pr = pagerank(g, { getEdgeWeight: (edgeKey) => g.getEdgeAttribute(edgeKey, "weight") });

  // closeness / betweenness: lourd si graphe très dense, mais avec TOP_K ça reste ok
  const cl = closeness(g);
  const bt = betweenness(g);

  fs.writeFileSync(OUT, JSON.stringify({ pagerank: pr, closeness: cl, betweenness: bt }, null, 2), "utf8");
  console.log("Saved:", OUT);
}

main();
