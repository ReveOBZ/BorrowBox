import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router-dom";
import { FaMagnifyingGlass, FaLocationDot, FaPlus, FaRegMessage, FaBell, FaBoxOpen, FaRightFromBracket, FaUser, FaArrowRightArrowLeft, FaCrosshairs } from "react-icons/fa6";
import { useApp, api, fmtWhen, DEFAULT_LOC } from "../lib.jsx";
import { Avatar, Modal } from "./ui.jsx";

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="BorrowBox home">
      <span className="logo-mark"><FaBoxOpen /></span> BorrowBox
    </Link>
  );
}

export default function Header({ radius, setRadius }) {
  const { user, counts, setAuthOpen, logout, loc, setLoc, refresh, notify } = useApp();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") || "");
  const [menu, setMenu] = useState(null); // "notes" | "user" | "loc"
  const [notes, setNotes] = useState([]);
  const nav = useNavigate();
  const ref = useRef();

  useEffect(() => setQ(params.get("q") || ""), [params]);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setMenu(null);
    document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close);
  }, []);

  const openNotes = async () => {
    if (menu === "notes") return setMenu(null);
    setMenu("notes");
    try { const r = await api("/notifications"); setNotes(r.notifications); if (counts.unreadNotes) { await api("/notifications/read", { method: "POST" }); refresh(); } } catch {}
  };
  const search = (e) => { e.preventDefault(); nav(q.trim() ? "/?q=" + encodeURIComponent(q.trim()) : "/"); };
  const useMyLocation = () => {
    if (!navigator.geolocation) return notify("Location isn’t available in this browser", "err");
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const l = { lat: p.coords.latitude, lng: p.coords.longitude, label: "My location" };
        setLoc(l); setMenu(null); notify("Showing items near you");
        if (user) api("/me", { method: "PATCH", body: { lat: l.lat, lng: l.lng } }).catch(() => {});
      },
      () => notify("Couldn’t get your location. Check browser permissions.", "err"),
      { timeout: 10000 }
    );
  };

  return (
    <header className="topbar" ref={ref}>
      <Logo />
      <form className="search" onSubmit={search} role="search">
        <FaMagnifyingGlass />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search calculators, chargers, books, tools…" aria-label="Search items" />
      </form>
      <div className="pop-wrap hide-sm">
        <button className="chip-btn" onClick={() => setMenu(menu === "loc" ? null : "loc")}><FaLocationDot /> {loc.label} · within {radius} km</button>
        {menu === "loc" && (
          <div className="popover" style={{ width: 280 }}>
            <label className="field">Search radius: <b>{radius} km</b>
              <input type="range" min="1" max="10" value={radius} onChange={(e) => setRadius(+e.target.value)} />
            </label>
            <button className="btn ghost sm wide" onClick={useMyLocation}><FaCrosshairs /> Use my current location</button>
            <button className="btn link sm wide" onClick={() => { setLoc(DEFAULT_LOC); setMenu(null); }}>Reset to Dhaka (AIUB)</button>
          </div>
        )}
      </div>
      <div className="top-actions">
        <button className="btn primary" onClick={() => (user ? nav("/list") : setAuthOpen("login"))}><FaPlus /> <span className="hide-sm">List an Item</span></button>
        {user ? (
          <>
            <NavLink to="/messages" className="icon-btn" aria-label="Messages"><FaRegMessage />{counts.unreadMessages > 0 && <i className="dot-count">{counts.unreadMessages}</i>}</NavLink>
            <div className="pop-wrap">
              <button className="icon-btn" onClick={openNotes} aria-label="Notifications"><FaBell />{counts.unreadNotes > 0 && <i className="dot" />}</button>
              {menu === "notes" && (
                <div className="popover notes">
                  <div className="pop-title">Notifications</div>
                  {notes.length === 0 && <p className="muted small pad">Nothing yet.</p>}
                  {notes.map((n) => (
                    <button key={n.id} className={"note " + (n.read ? "" : "unread")} onClick={() => { setMenu(null); n.link && nav(n.link); }}>
                      <span>{n.text}</span><span className="muted small">{fmtWhen(n.at)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="pop-wrap">
              <button className="avatar-btn" onClick={() => setMenu(menu === "user" ? null : "user")} aria-label="Account menu"><Avatar user={user} size={34} online={user.verified} /></button>
              {menu === "user" && (
                <div className="popover menu">
                  <div className="pop-title">{user.name}<div className="muted small">{user.email}</div></div>
                  <Link to="/profile" onClick={() => setMenu(null)}><FaUser /> My profile</Link>
                  <Link to="/borrows" onClick={() => setMenu(null)}><FaArrowRightArrowLeft /> Borrowing & lending</Link>
                  <Link to="/messages" onClick={() => setMenu(null)}><FaRegMessage /> Messages</Link>
                  <button onClick={() => { logout(); setMenu(null); nav("/"); }}><FaRightFromBracket /> Log out</button>
                </div>
              )}
            </div>
          </>
        ) : (
          <button className="btn ghost" onClick={() => setAuthOpen("login")}>Log in</button>
        )}
      </div>
    </header>
  );
}

export function AuthModal() {
  const { authOpen, setAuthOpen, login, signup, notify } = useApp();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!authOpen) return null;
  const isLogin = authOpen === "login";
  const submit = async (e, demo) => {
    e?.preventDefault(); setErr(""); setBusy(true);
    try {
      if (demo) await login("demo@borrowbox.app", "demo1234");
      else if (isLogin) await login(f.email, f.password);
      else await signup(f.name, f.email, f.password);
      setAuthOpen(null); notify(isLogin || demo ? "Welcome back!" : "Account created. Welcome to BorrowBox!");
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Modal title={isLogin ? "Log in to BorrowBox" : "Create your account"} onClose={() => setAuthOpen(null)} width={400}>
      <form onSubmit={submit} className="stack">
        {!isLogin && <label className="field">Full name<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>}
        <label className="field">Email<input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></label>
        <label className="field">Password<input required type="password" minLength={6} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={isLogin ? "current-password" : "new-password"} /></label>
        {err && <div className="error">{err}</div>}
        <button className="btn primary wide" disabled={busy}>{busy ? "Please wait…" : isLogin ? "Log in" : "Sign up"}</button>
        <button type="button" className="btn ghost wide" disabled={busy} onClick={(e) => submit(e, true)}>Try the demo account</button>
        <p className="small muted center">
          {isLogin ? "New to BorrowBox? " : "Already have an account? "}
          <button type="button" className="btn link" onClick={() => { setErr(""); setAuthOpen(isLogin ? "signup" : "login"); }}>{isLogin ? "Create an account" : "Log in"}</button>
        </p>
      </form>
    </Modal>
  );
}
