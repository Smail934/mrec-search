class Node {
  constructor() {
    this.edges = new Map(); // label -> Node
    this.isWord = false;
  }
}

function lcp(a, b) {
  let i = 0;
  const n = Math.min(a.length, b.length);
  while (i < n && a[i] === b[i]) i++;
  return i;
}

class PatriciaTrie {
  constructor() {
    this.root = new Node();
  }

  insert(word) {
    let node = this.root;
    let w = word;

    while (w.length > 0) {
      // find edge starting same char
      let hitLabel = null;
      for (const label of node.edges.keys()) {
        if (label[0] === w[0]) { hitLabel = label; break; }
      }

      if (!hitLabel) {
        const child = new Node();
        child.isWord = true;
        node.edges.set(w, child);
        return;
      }

      const label = hitLabel;
      const child = node.edges.get(label);
      const k = lcp(label, w);

      if (k === label.length) {
        node = child;
        w = w.slice(k);
        if (w.length === 0) node.isWord = true;
        continue;
      }

      // split
      const common = label.slice(0, k);
      const labelRest = label.slice(k);
      const wRest = w.slice(k);

      const mid = new Node();
      node.edges.delete(label);
      node.edges.set(common, mid);

      mid.edges.set(labelRest, child);

      if (wRest.length === 0) {
        mid.isWord = true;
      } else {
        const newChild = new Node();
        newChild.isWord = true;
        mid.edges.set(wRest, newChild);
      }
      return;
    }
    node.isWord = true;
  }

  _collect(node, prefix, out, limit) {
    if (out.length >= limit) return;
    if (node.isWord) out.push(prefix);
    if (out.length >= limit) return;

    const labels = [...node.edges.keys()].sort();
    for (const label of labels) {
      if (out.length >= limit) break;
      this._collect(node.edges.get(label), prefix + label, out, limit);
    }
  }

  suggest(prefix, limit = 20) {
    let node = this.root;
    let p = prefix;

    while (p.length > 0) {
      let progressed = false;

      for (const [label, child] of node.edges.entries()) {
        const k = lcp(label, p);
        if (k === 0) continue;

        if (k === p.length) {
          // prefix ends inside label
          const out = [];
          // continue from child with remaining label
          this._collect(child, prefix + label.slice(k), out, limit);
          // out already includes full words
          return out;
        }

        if (k === label.length) {
          node = child;
          p = p.slice(k);
          progressed = true;
          break;
        }

        return [];
      }

      if (!progressed) return [];
    }

    const out = [];
    this._collect(node, prefix, out, limit);
    return out;
  }
}

module.exports = { PatriciaTrie };
