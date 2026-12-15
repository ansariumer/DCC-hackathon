import { useEffect, useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { ArrowRight, Search, SlidersHorizontal } from "lucide-react";
import Navbar from "./components/Navbar";
import SchemeModal from "./components/SchemeModal";
import EligibilityFlow from "./components/EligibilityFlow";
import TrackApplicationPage from "./pages/TrackApplicationPage";
import NotFoundPage from "./pages/NotFoundPage";
import { getSchemes } from "./services/api";

function HomePage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [flowScheme, setFlowScheme] = useState(null);
  const [application, setApplication] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getSchemes({ search, category, limit: 50 })
      .then((payload) => active && setSchemes(payload.data.schemes))
      .catch((requestError) => active && setError(requestError.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [search, category]);

  const categories = ["Students", "Farmers", "Senior Citizens", "Women", "General", "Employment"];

  if (application) {
    return (
      <main className="page-container">
        <section className="success-card">
          <span className="success-mark">✓</span>
          <p className="eyebrow">Application submitted</p>
          <h1>Your application has been received</h1>
          <p>Save this unique application ID to track your demo application.</p>
          <strong className="application-id">{application.applicationId}</strong>
          <p>Status: <strong>{application.status}</strong></p>
          <Link className="primary-button" to="/track">Track this application</Link>
        </section>
      </main>
    );
  }

  if (flowScheme) {
    return (
      <main className="page-container">
        <EligibilityFlow scheme={flowScheme} onBack={() => setFlowScheme(null)} onApplied={setApplication}/>
      </main>
    );
  }

  return (
    <main>
      <section className="hero">
        <div>
          <p className="eyebrow">Illustrative welfare assistance</p>
          <h1>Find welfare schemes you may be eligible for</h1>
          <p>Browse demo schemes, check your information against transparent rules, and track an application.</p>
        </div>
        <div className="hero-search">
          <Search size={20}/>
          <input aria-label="Search schemes" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by scheme, benefit, or category"/>
        </div>
      </section>
      <section className="catalogue">
        <div className="filter-row" aria-label="Scheme category filters">
          <button type="button" className={!category ? "active" : ""} onClick={() => setCategory("")}>All schemes</button>
          {categories.map((item) => <button type="button" key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <div className="section-heading">
          <div><p className="eyebrow">Scheme catalogue</p><h2>Explore available support</h2></div>
          <span><SlidersHorizontal size={16}/> {schemes.length} result(s)</span>
        </div>
        {loading && <div className="loading-state">Loading schemes...</div>}
        {!loading && error && <p className="api-error" role="alert">{error}</p>}
        {!loading && !error && schemes.length === 0 && (
          <div className="empty-state"><Search size={30}/><h3>No schemes match</h3><p>Try a different search or category.</p></div>
        )}
        {!loading && !error && schemes.length > 0 && (
          <div className="scheme-grid">
            {schemes.map((scheme) => (
              <article className="scheme-card" key={scheme._id}>
                <span className="category-pill">{scheme.category}</span>
                <h3>{scheme.name}</h3>
                <p>{scheme.shortDescription}</p>
                <ul>{(scheme.benefits || []).slice(0, 2).map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
                <button className="card-action" type="button" onClick={() => setSelected(scheme)}>View Details <ArrowRight size={16}/></button>
              </article>
            ))}
          </div>
        )}
        <div className="track-banner"><div><strong>Already applied?</strong><p>Enter your application ID for the latest status.</p></div><Link className="primary-button" to="/track">Track Application</Link></div>
      </section>
      <SchemeModal scheme={selected} onClose={() => setSelected(null)} onCheckEligibility={(scheme) => { setSelected(null); setFlowScheme(scheme); }}/>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Navbar/>
      <Routes>
        <Route path="/" element={<HomePage/>}/>
        <Route path="/track" element={<TrackApplicationPage/>}/>
        <Route path="*" element={<NotFoundPage/>}/>
      </Routes>
    </BrowserRouter>
  );
}
