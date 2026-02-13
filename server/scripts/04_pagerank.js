const fs = require("fs");
const path = require("path");
const Graph = require("graphology");
const pagerank = require("graphology-metrics/centrality/pagerank");

const IN_GRAPH = path.resolve(__dirname, "../data/jaccard_graph.json");
const OUT_PR = path.resolve(__dirname, "../data/pagerank.json");

function main() {
  const { nodes, edges } = JSON.parse(fs.readFileSync(IN_GRAPH, "utf8"));

  const g = new Graph.UndirectedGraph();
  nodes.forEach((id) => g.addNode(String(id)));

  edges.forEach((e) => {
    const a = String(e.source);
    const b = String(e.target);
    // ajoute avec attribut weight
    if (!g.hasEdge(a, b)) g.addEdge(a, b, { weight: e.weight });
  });

  const pr = pagerank(g, {
    getEdgeWeight: (edgeKey) => g.getEdgeAttribute(edgeKey, "weight"),
  });

  fs.writeFileSync(OUT_PR, JSON.stringify(pr, null, 2), "utf8");
  console.log("Saved PageRank:", OUT_PR, "nodes:", Object.keys(pr).length);
}

main();
