import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";

const API = "http://localhost:3001";

function fmt(n, k = 5) {
  if (typeof n !== "number") return "";
  return n.toFixed(k);
}

export default function AnalysisPage() {
  const [centrality, setCentrality] = useState(null);
  const [lev, setLev] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [cRes, lRes] = await Promise.all([
          axios.get(`${API}/api/centrality/top`, { params: { limit: 10 } }),
          axios.get(`${API}/api/lev/top`, { params: { limit: 15, minCos: 0.35, maxLevNorm: 0.45 } }),
        ]);
        setCentrality(cRes.data);
        setLev(lRes.data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="container"><div className="panel">Chargement des analyses...</div></div>;

  return (
    <div className="container">
      <header className="header">
        <h1 className="title">Analyses du Corpus</h1>
        <p className="subtitle">Centralités de graphe & Détection de Plagiat</p>
        <Link to="/" className="btn-primary" style={{textDecoration: 'none', display: 'inline-block', marginTop: 20}}>
          ← Retour à la recherche
        </Link>
      </header>

      {/* SECTION 1: CENTRALITES (3 Colonnes) */}
      <h2 className="section-title" style={{marginTop: 40}}>🏆 Top Centralités (Graphe)</h2>
      <div className="grid-3">
        
        {/* PageRank */}
        <div className="panel">
          <div className="badge-header" style={{background: '#dbeafe', color: '#1e40af'}}>PageRank</div>
          <div className="list-clean">
            {centrality?.byPR.map((b, i) => (
              <div key={"pr" + b.id} className="list-row">
                <span className="rank-number">#{i+1}</span>
                <div style={{flex: 1}}>
                  <Link className="row-link" to={`/doc/${b.id}`}>{b.title}</Link>
                </div>
                <span className="metric-value">{fmt(b.pagerank)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Closeness */}
        <div className="panel">
          <div className="badge-header" style={{background: '#fce7f3', color: '#9d174d'}}>Closeness</div>
          <div className="list-clean">
            {centrality?.byCl.map((b, i) => (
              <div key={"cl" + b.id} className="list-row">
                <span className="rank-number">#{i+1}</span>
                <div style={{flex: 1}}>
                  <Link className="row-link" to={`/doc/${b.id}`}>{b.title}</Link>
                </div>
                <span className="metric-value">{fmt(b.closeness)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Betweenness */}
        <div className="panel">
          <div className="badge-header" style={{background: '#ffedd5', color: '#9a3412'}}>Betweenness</div>
          <div className="list-clean">
            {centrality?.byBt.map((b, i) => (
              <div key={"bt" + b.id} className="list-row">
                <span className="rank-number">#{i+1}</span>
                <div style={{flex: 1}}>
                  <Link className="row-link" to={`/doc/${b.id}`}>{b.title}</Link>
                </div>
                <span className="metric-value">{fmt(b.betweenness)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* SECTION 2: PLAGIAT */}
      <h2 className="section-title" style={{marginTop: 60}}>⚠️ Paires Suspectes (Similarité & Levenshtein)</h2>
      <div className="panel">
        <div className="hint-text" style={{marginBottom: 20}}>
          Filtres appliqués: Cosine ≥ {lev?.minCos} et Levenshtein Norm ≤ {lev?.maxLevNorm}
        </div>
        
        <div className="grid-2">
          {lev?.pairs.map((p, idx) => (
            <div key={idx} className="suspicious-card">
               <div className="suspicious-header">
                  <span className="badge-warn">Cosine: {fmt(p.cosine, 3)}</span>
                  <span className="badge-err">Lev: {p.lev}</span>
               </div>
               
               <div className="comparison-row">
                  <div className="doc-box">
                    <span className="doc-label">Document A</span>
                    <Link to={`/doc/${p.A.id}`} className="doc-link">{p.A.title}</Link>
                    <div className="doc-sub">#{p.A.id} • {p.A.author}</div>
                  </div>
                  
                  <div className="vs-divider">VS</div>

                  <div className="doc-box">
                    <span className="doc-label">Document B</span>
                    <Link to={`/doc/${p.B.id}`} className="doc-link">{p.B.title}</Link>
                    <div className="doc-sub">#{p.B.id} • {p.B.author}</div>
                  </div>
               </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}