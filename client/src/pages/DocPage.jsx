import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import axios from "axios";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

const API = "http://localhost:3001";

function fmt(n) { return typeof n === "number" ? n.toFixed(4) : ""; }

export default function DocPage() {
  const { id } = useParams();
  const [book, setBook] = useState(null);
  const [neighbors, setNeighbors] = useState(null);
  const [topTerms, setTopTerms] = useState(null);
  
  useEffect(() => {
    (async () => {
      try {
        const [b, n, t] = await Promise.all([
          axios.get(`${API}/api/book/${id}`),
          axios.get(`${API}/api/doc/${id}/sim`, { params: { limit: 12 } }),
          axios.get(`${API}/api/doc/${id}/topterms`, { params: { limit: 15 } }),
        ]);
        setBook(b.data);
        setNeighbors(n.data);
        setTopTerms(t.data);
      } catch (e) { console.error(e); }
    })();
  }, [id]);

  if (!book || !neighbors || !topTerms) return <div className="container">Chargement...</div>;

  const tfData = topTerms.terms.map(x => ({ term: x.term, tf: x.tf }));
  
  // Custom Tooltip pour Recharts pour matcher le style
  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div style={{ background: '#fff', padding: '10px', border: '1px solid #e2e8f0', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
          <p style={{ margin: 0, fontWeight: 700 }}>{label}</p>
          <p style={{ margin: 0, color: '#2563eb' }}>Fréquence: {payload[0].value}</p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="container">
      <div className="header" style={{textAlign: 'left', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div>
           <div style={{color: '#64748b', fontWeight: 600, marginBottom: 5}}>Document #{book.id}</div>
           <h1 className="title" style={{fontSize: '2.5rem', marginBottom: 10}}>{book.title}</h1>
           <div className="subtitle" style={{margin: 0}}>{book.author || "Auteur inconnu"} • {book.word_count} mots</div>
        </div>
        <Link to="/" className="btn-primary" style={{textDecoration: 'none'}}>← Retour Recherche</Link>
      </div>

      <div className="grid" style={{gridTemplateColumns: '2fr 1fr', gap: 30}}>
        
        {/* COLONNE GAUCHE: Stats & Texte */}
        <div style={{display: 'flex', flexDirection: 'column', gap: 30}}>
          
          <div className="panel">
            <h3 className="section-title">📊 Top Termes (TF)</h3>
            <div style={{ height: 300, width: "100%" }}>
              <ResponsiveContainer>
                <BarChart data={tfData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="term" tick={{fontSize: 12}} interval={0} />
                  <YAxis tick={{fontSize: 12}} />
                  <Tooltip content={<CustomTooltip />} cursor={{fill: '#f1f5f9'}} />
                  <Bar dataKey="tf" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="panel">
            <h3 className="section-title">📄 Extrait du contenu</h3>
            <div className="book-text" style={{maxHeight: 500, overflowY: 'auto', background: '#f8fafc', padding: 20, borderRadius: 8}}>
              {(book.excerpt || "").slice(0, 5000)}
            </div>
          </div>

        </div>

        {/* COLONNE DROITE: Voisins */}
        <div className="panel" style={{height: 'fit-content'}}>
           <h3 className="section-title">Voisins (Cosine Sim)</h3>
           <div className="cards-list">
             {neighbors.neighbors.map((n) => (
               <Link key={n.other_id} to={`/doc/${n.other_id}`} style={{textDecoration: 'none'}}>
                 <div className="book-card" style={{padding: 16, marginBottom: 0}}>
                    <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: 6}}>
                       <span style={{fontSize: '0.8rem', fontWeight: 700, color: '#2563eb'}}>#{n.other_id}</span>
                       <span style={{fontSize: '0.8rem', background: '#dbeafe', color: '#1e40af', padding: '2px 8px', borderRadius: 4}}>
                         Cos: {fmt(n.cosine)}
                       </span>
                    </div>
                    <div style={{fontWeight: 600, color: '#1e293b', fontSize: '0.95rem', lineHeight: 1.3}}>
                       {n.book?.title || `Doc ${n.other_id}`}
                    </div>
                 </div>
               </Link>
             ))}
           </div>
        </div>

      </div>
    </div>
  );
}