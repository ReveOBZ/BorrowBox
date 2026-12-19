import { useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { FaBell, FaList, FaMap, FaStar, FaMagnifyingGlass, FaSliders } from "react-icons/fa6";
import { CATEGORIES, EXCHANGE, api, distanceKm, useApp, tk } from "../lib.jsx";
import { ItemCard, Empty, useFetch } from "../components/ui.jsx";
import MapView from "../components/MapView.jsx";

const initialFilters = { maxPrice: 300, maxDeposit: 5000, minRating: 0, exchange: [], verifiedOnly: false, availableOnly: false };

export default function Home({ radius, setRadius }) {
  const { loc, requireAuth, notify } = useApp();
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") || "").toLowerCase();
  const cat = params.get("cat") || "all";
  const [f, setF] = useState(initialFilters);
  const [view, setView] = useState("list");
  const [sort, setSort] = useState("nearest");
  const [showFilters, setShowFilters] = useState(false);
  const { data, loading, error } = useFetch("/items", []);

  const items = useMemo(() => {
    let list = (data?.items || []).map((i) => ({ ...i, dist: distanceKm(loc, i) }));
    list = list.filter((i) =>
      (cat === "all" || i.category === cat) &&
      (!q || (i.title + " " + i.description + " " + i.category).toLowerCase().includes(q)) &&
      (i.dist == null || i.dist <= radius) &&
      i.pricePerDay <= f.maxPrice && i.deposit <= f.maxDeposit &&
      (f.minRating === 0 || (i.owner?.rating || 0) >= f.minRating) &&
      (f.exchange.length === 0 || f.exchange.some((e) => i.exchange.includes(e))) &&
      (!f.verifiedOnly || i.owner?.verified) && (!f.availableOnly || i.available));
    const by = { nearest: (a, b) => a.dist - b.dist, newest: (a, b) => b.createdAt - a.createdAt, cheapest: (a, b) => a.pricePerDay - b.pricePerDay, rating: (a, b) => (b.owner?.rating || 0) - (a.owner?.rating || 0) };
    return list.sort(by[sort]);
  }, [data, cat, q, radius, f, sort, loc]);

  const counts = useMemo(() => {
    const c = {}; (data?.items || []).forEach((i) => { c[i.category] = (c[i.category] || 0) + 1; }); c.all = data?.items?.length || 0; return c;
  }, [data]);
  const alertTarget = (data?.items || []).find((i) => !i.available && (cat === "all" || i.category === cat));
  const setAlert = requireAuth(async (body, label) => {
    try { await api("/alerts", { method: "POST", body }); notify(`Alert set. We’ll notify you about ${label}.`); }
    catch (e) { notify(e.message, "err"); }
  });
  const setCat = (id) => { const p = new URLSearchParams(params); id === "all" ? p.delete("cat") : p.set("cat", id); setParams(p); };
  const toggleEx = (e) => setF({ ...f, exchange: f.exchange.includes(e) ? f.exchange.filter((x) => x !== e) : [...f.exchange, e] });

  return (
    <div className="home">
      <aside className={"sidebar " + (showFilters ? "open" : "")}>
        <div className="side-label">Categories</div>
        <nav className="cats">
          {CATEGORIES.map((c) => (
            <button key={c.id} className={cat === c.id ? "active" : ""} onClick={() => setCat(c.id)}>
              <c.icon /> <span>{c.label}</span> <span className="count">{counts[c.id] || 0}</span>
            </button>
          ))}
        </nav>
        <div className="side-label">Filters</div>
        <label className="field small">Distance (0–10 km) <b className="push">{radius} km</b>
          <input type="range" min="1" max="10" value={radius} onChange={(e) => setRadius(+e.target.value)} />
        </label>
        <div className="row gap">
          <label className="field small grow">Max price / day
            <select value={f.maxPrice} onChange={(e) => setF({ ...f, maxPrice: +e.target.value })}>
              {[30, 50, 100, 200, 300].map((v) => <option key={v} value={v}>{v === 300 ? "Any" : "≤ " + tk(v)}</option>)}
            </select>
          </label>
          <label className="field small grow">Max deposit
            <select value={f.maxDeposit} onChange={(e) => setF({ ...f, maxDeposit: +e.target.value })}>
              {[500, 1000, 2000, 5000].map((v) => <option key={v} value={v}>{v === 5000 ? "Any" : "≤ " + tk(v)}</option>)}
            </select>
          </label>
        </div>
        <div className="field small">Minimum rating
          <div className="rating-pick">
            {[0, 4, 4.5].map((r) => (
              <button key={r} className={f.minRating === r ? "on" : ""} onClick={() => setF({ ...f, minRating: r })}>{r === 0 ? "Any" : <><FaStar /> {r}+</>}</button>
            ))}
          </div>
        </div>
        <div className="field small">Exchange method
          <div className="checks">
            {Object.entries(EXCHANGE).map(([k, v]) => (
              <label key={k}><input type="checkbox" checked={f.exchange.includes(k)} onChange={() => toggleEx(k)} /> {v.short}</label>
            ))}
          </div>
        </div>
        <label className="toggle"><span>Verified owners only</span><input type="checkbox" checked={f.verifiedOnly} onChange={(e) => setF({ ...f, verifiedOnly: e.target.checked })} /><i /></label>
        <label className="toggle"><span>Available now</span><input type="checkbox" checked={f.availableOnly} onChange={(e) => setF({ ...f, availableOnly: e.target.checked })} /><i /></label>
        <button className="btn link sm" onClick={() => setF(initialFilters)}>Reset filters</button>
      </aside>

      <main className="feed">
        {alertTarget && (
          <div className="alert-bar">
            <FaBell /> <span>Get notified when <b>{alertTarget.title}</b> becomes available nearby.</span>
            <button className="btn link sm push" onClick={() => setAlert({ itemId: alertTarget.id }, alertTarget.title)}>Set alert</button>
          </div>
        )}
        <div className="feed-head">
          <h1>{q ? <>Results for “{params.get("q")}”</> : cat === "all" ? "Newly Listed Near You" : CATEGORIES.find((c) => c.id === cat)?.label}</h1>
          <div className="row gap">
            <button className="btn ghost sm show-sm" onClick={() => setShowFilters(!showFilters)}><FaSliders /> Filters</button>
            <div className="seg">
              <button className={view === "list" ? "on" : ""} onClick={() => setView("list")}><FaList /> List</button>
              <button className={view === "map" ? "on" : ""} onClick={() => setView("map")}><FaMap /> Map</button>
            </div>
            <select className="sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
              <option value="nearest">Sort by: Nearest</option><option value="newest">Newest</option>
              <option value="cheapest">Lowest price</option><option value="rating">Top rated</option>
            </select>
          </div>
        </div>
        {loading && <div className="grid">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="card skeleton" />)}</div>}
        {error && <div className="error">Couldn’t load items: {error}</div>}
        {!loading && !error && items.length === 0 && (
          <Empty icon={FaMagnifyingGlass} title="No items match">
            <p className="muted">Try a wider distance or fewer filters{q && <>, or get an alert when someone lists “{params.get("q")}”</>}.</p>
            {q && <button className="btn primary" onClick={() => setAlert({ query: params.get("q") }, "“" + params.get("q") + "”")}><FaBell /> Alert me</button>}
          </Empty>
        )}
        {!loading && items.length > 0 && (view === "list"
          ? <div className="grid">{items.map((i) => <ItemCard key={i.id} item={i} />)}</div>
          : <MapView items={items} center={loc} radius={radius} />)}
        {!loading && <p className="muted small center foot-note">{items.length} item{items.length === 1 ? "" : "s"} within {radius} km · <Link to="/how-it-works">How BorrowBox keeps you safe</Link></p>}
      </main>
    </div>
  );
}
