import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import axios from "axios";

const API = "http://localhost:3001";

function fmtScore(n) {
  if (typeof n !== "number") return "";
  return n.toFixed(4);
}

export default function SearchPage() {
  // États de recherche
  const [q, setQ] = useState("whale");
  const [mode, setMode] = useState("search"); 
  const [loading, setLoading] = useState(false);
  
  // États pour l'autocomplétion
  const [auto, setAuto] = useState([]); // Liste des mots suggérés
  const [showAuto, setShowAuto] = useState(false); // Afficher/Cacher le menu
  
  // États de données (Résultats)
  const [results, setResults] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [count, setCount] = useState(0);

  // État de la Modale (Pop-up)
  const [selectedBook, setSelectedBook] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);

  // Référence pour détecter les clics en dehors de l'autocomplétion
  const searchContainerRef = useRef(null);

  // --- 1. GESTION DE L'AUTOCOMPLETION ---
  useEffect(() => {
    // Si on est en mode Regex ou si le mot est trop court, on nettoie
    if (mode === "regex" || q.trim().length < 2) {
      setAuto([]);
      setShowAuto(false);
      return;
    }

    // Debounce pour ne pas spammer le serveur à chaque lettre
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${API}/api/terms`, { 
          params: { prefix: q, limit: 10 } 
        });
        setAuto(res.data.suggestions || []);
        setShowAuto(true);
      } catch (e) {
        console.error("Erreur autocomplétion:", e);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [q, mode]);

  // Fermer l'autocomplétion si on clique ailleurs
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setShowAuto(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- 2. LOGIQUE METIER (Recherche) ---

  async function fetchBookDetails(ids) {
    if (!ids || ids.length === 0) return [];
    try {
      const res = await axios.get(`${API}/api/books`, { params: { ids: ids.join(",") } });
      return res.data.books || [];
    } catch (e) { return []; }
  }

  async function runSearch(queryOverride) {
    // Si une suggestion est cliquée, on utilise queryOverride, sinon l'état q
    const queryToUse = queryOverride || q;
    
    // Fermer l'autocomplétion et lancer le chargement
    setShowAuto(false);
    if (queryOverride) setQ(queryOverride); // Mettre à jour l'input si clic suggestion

    setLoading(true);
    setResults([]);
    setSuggestions([]);
    
    try {
      let res;
      if (mode === "search") {
        res = await axios.get(`${API}/api/search`, { params: { q: queryToUse } });
      } else {
        res = await axios.get(`${API}/api/search/regex`, { params: { re: queryToUse, mode: "index" } });
      }

      const data = res.data;
      setCount(data.count);
      setResults(data.results || []);

      if (data.suggestions && data.suggestions.length > 0) {
        const rawIds = data.suggestions.map(s => (typeof s === 'object' ? s.id || s.other_id : s));
        const hydratedSuggestions = await fetchBookDetails(rawIds);
        setSuggestions(hydratedSuggestions);
      }
    } catch (e) { 
      console.error(e); 
    } finally { 
      setLoading(false); 
    }
  }

  async function openBookModal(id) {
    setModalLoading(true);
    setSelectedBook({ id, title: "Chargement...", excerpt: "" });
    try {
      const res = await axios.get(`${API}/api/book/${id}`);
      setSelectedBook(res.data);
    } catch (e) { alert("Erreur chargement livre"); } finally { setModalLoading(false); }
  }

  // --- RENDU ---

  return (
    <div className="container">
      <header className="header">
        <h1 className="title">MREC.Engine</h1>
        <p className="subtitle">Information Retrieval & Plagiarism Detection</p>
      </header>

      {/* BARRE DE RECHERCHE */}
      <div className="panel search-panel" style={{overflow: 'visible'}}> {/* overflow visible pour le dropdown */}
        <div className="search-bar-row" ref={searchContainerRef} style={{position: 'relative'}}>
           <select className="mode-select" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="search">Search</option>
            <option value="regex">RegEx</option>
          </select>
          
          <input
            className="main-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => auto.length > 0 && setShowAuto(true)}
            onKeyDown={(e) => e.key === "Enter" && runSearch()}
            placeholder={mode === 'search' ? "Query..." : "RegEx pattern..."}
            autoComplete="off"
          />
          
          <button className="btn-primary" onClick={() => runSearch()} disabled={loading}>
            {loading ? "..." : "Go"}
          </button>

          {/* MENU DEROULANT D'AUTOCOMPLETION */}
          {showAuto && auto.length > 0 && (
            <div className="autocomplete-dropdown">
              {auto.map((word) => (
                <div 
                  key={word} 
                  className="autocomplete-item"
                  onClick={() => runSearch(word)}
                >
                  {word}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="content-grid">
        <div className="results-column">
          {results.length > 0 && (
            <>
              <h3 className="section-title">Results ({count})</h3>
              <div className="cards-list">
                {results.map((book) => (
                  <div key={book.id} className="book-card" onClick={() => openBookModal(book.id)}>
                    <div className="card-header">
                      <h4 className="book-title">{book.title}</h4>
                      {book.score && <span className="score-tag">Score: {fmtScore(book.score)}</span>}
                    </div>
                    <div className="book-meta">
                      <span>✍️ {book.author || "Unknown"}</span>
                      <span>📄 {book.word_count} words</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <aside className="suggestions-column">
          {suggestions.length > 0 && (
            <div className="panel sticky-panel">
              <h3 className="section-title">Books Suggestions</h3>
              <div className="suggestions-list">
                {suggestions.map((s) => (
                  <div key={s.id} className="suggestion-item" onClick={() => openBookModal(s.id)}>
                    <div className="sug-icon">🔗</div>
                    <div className="sug-content">
                      <div className="sug-title">{s.title}</div>
                      <div className="sug-author">{s.author || "Unknown"}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {selectedBook && (
        <div className="modal-overlay" onClick={() => setSelectedBook(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{selectedBook.title}</h2>
                <div className="modal-subtitle">ID #{selectedBook.id} • {selectedBook.author}</div>
              </div>
              
              <div style={{display: 'flex', gap: '10px', alignItems: 'center'}}>
                <Link 
                  to={`/doc/${selectedBook.id}`} 
                  className="btn-primary"
                  style={{fontSize: '0.9rem', padding: '8px 16px', textDecoration: 'none'}}
                >
                  Voir l'analyse complète →
                </Link>
                <button className="btn-close" onClick={() => setSelectedBook(null)}>×</button>
              </div>
              

            </div>
            <div className="modal-body">
              {modalLoading ? <div className="loading-spinner">Loading...</div> : (
                <pre className="book-text">{(selectedBook.excerpt || "").slice(0, 5000)}</pre>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}