import { Routes, Route, NavLink } from "react-router-dom";
import SearchPage from "./pages/SearchPage.jsx";
import DocPage from "./pages/DocPage.jsx";
import AnalysisPage from "./pages/AnalysisPage.jsx";
import "./App.css";

export default function App() {
  return (
    <div className="app-layout">
      {/* BARRE DE NAVIGATION (Compacte & Fixe) */}
      <nav className="navbar">
        <div className="navbar-content">
          {/* Logo / Marque */}
          <div className="nav-brand">
            <div className="logo-square">M</div>
            <div>
              <div className="brand-name">MREC.Engine</div>
              <div className="brand-tag">v1.0 • IR System</div>
            </div>
          </div>

          {/* Liens de navigation */}
          <div className="nav-links">
            <NavLink 
              to="/" 
              className={({ isActive }) => isActive ? "nav-item active" : "nav-item"}
            >
              🔍 Recherche
            </NavLink>
            <NavLink 
              to="/analysis" 
              className={({ isActive }) => isActive ? "nav-item active" : "nav-item"}
            >
              📊 Analyses
            </NavLink>
          </div>
        </div>
      </nav>

      {/* CONTENU DES PAGES */}
      <main className="main-content">
        <Routes>
          <Route path="/" element={<SearchPage />} />
          <Route path="/doc/:id" element={<DocPage />} />
          <Route path="/analysis" element={<AnalysisPage />} />
        </Routes>
      </main>
    </div>
  );
}