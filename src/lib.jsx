import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { FaCalculator, FaPlug, FaBook, FaBatteryFull, FaScrewdriverWrench, FaFutbol, FaHouse, FaTableCells } from "react-icons/fa6";

// ---------- API client ----------
const TOKEN_KEY = "bb_token";
function getToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} }

export async function api(path, { method = "GET", body } = {}) {
  const token = getToken();
  const res = await fetch("/api" + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
  return data;
}

// ---------- constants ----------
export const CATEGORIES = [
  { id: "all", label: "All", icon: FaTableCells },
  { id: "calculators", label: "Calculators", icon: FaCalculator, color: "#2563eb" },
  { id: "chargers", label: "Chargers & Cables", icon: FaPlug, color: "#0891b2" },
  { id: "books", label: "Books", icon: FaBook, color: "#7c3aed" },
  { id: "powerbanks", label: "Power Banks", icon: FaBatteryFull, color: "#16a34a" },
  { id: "tools", label: "Tools", icon: FaScrewdriverWrench, color: "#ea580c" },
  { id: "sports", label: "Sports Equipment", icon: FaFutbol, color: "#db2777" },
  { id: "household", label: "Household", icon: FaHouse, color: "#0d9488" },
];
export const catOf = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
export const EXCHANGE = {
  rider: { label: "Rider delivery", short: "Rider", fee: 60 },
  meet: { label: "Meet the owner", short: "Meet owner", fee: 0 },
  public: { label: "Meet at a public location", short: "Public spot", fee: 0 },
  pickup: { label: "Pickup/drop-off station", short: "Pickup hub", fee: 0 },
};
export const PAY = { bkash: "bKash", nagad: "Nagad", rocket: "Rocket", card: "Debit/Credit Card" };
export const DEFAULT_LOC = { lat: 23.8223, lng: 90.4276, label: "Dhaka" };

export const tk = (n) => "৳" + Number(n || 0).toLocaleString("en-IN");
export const fmtDate = (ms, opts = { day: "numeric", month: "short" }) => new Date(ms).toLocaleDateString("en-GB", opts);
export const fmtTime = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export function fmtWhen(ms) {
  const d = new Date(ms), n = new Date();
  if (d.toDateString() === n.toDateString()) return fmtTime(ms);
  const y = new Date(n); y.setDate(n.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  if (n - d < 6 * 86400000) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return fmtDate(ms);
}
export function distanceKm(a, b) {
  if (!a || !b) return null;
  const R = 6371, toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
export const toISODate = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };

// resize an image file in the browser to keep uploads small
export function resizeImage(file, max = 900) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => reject(new Error("Couldn’t read that image"));
    img.src = URL.createObjectURL(file);
  });
}

// ---------- app state (auth, location, toasts, badge counts) ----------
const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [counts, setCounts] = useState({ unreadMessages: 0, unreadNotes: 0 });
  const [toast, setToast] = useState(null);
  const [loc, setLocState] = useState(() => {
    try { return JSON.parse(localStorage.getItem("bb_loc")) || DEFAULT_LOC; } catch { return DEFAULT_LOC; }
  });
  const [authOpen, setAuthOpen] = useState(null); // null | "login" | "signup"
  const toastTimer = useRef();

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setReady(true); return null; }
    try {
      const r = await api("/me");
      setUser(r.user); setCounts({ unreadMessages: r.unreadMessages || 0, unreadNotes: r.unreadNotes || 0 });
      if (!r.user) setToken(null);
      return r.user;
    } catch { return null; } finally { setReady(true); }
  }, []);

  useEffect(() => { refresh(); const t = setInterval(() => getToken() && refresh(), 15000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => { if (user && !localStorage.getItem("bb_loc")) setLocState({ lat: user.lat, lng: user.lng, label: user.area?.split(",")[0] || "Dhaka" }); }, [user]);

  const notify = useCallback((text, kind = "ok") => {
    setToast({ text, kind }); clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  const login = async (email, password) => { const r = await api("/auth/login", { method: "POST", body: { email, password } }); setToken(r.token); await refresh(); return r.user; };
  const signup = async (name, email, password) => { const r = await api("/auth/signup", { method: "POST", body: { name, email, password } }); setToken(r.token); await refresh(); return r.user; };
  const logout = () => { setToken(null); setUser(null); setCounts({ unreadMessages: 0, unreadNotes: 0 }); };
  const setLoc = (l) => { setLocState(l); try { localStorage.setItem("bb_loc", JSON.stringify(l)); } catch {} };
  // run an action that needs login; opens the login dialog if signed out
  const requireAuth = (fn) => (...args) => { if (!user) { setAuthOpen("login"); return; } return fn(...args); };

  return (
    <AppCtx.Provider value={{ user, setUser, ready, refresh, counts, login, signup, logout, loc, setLoc, toast, notify, authOpen, setAuthOpen, requireAuth }}>
      {children}
    </AppCtx.Provider>
  );
}

// small polling hook
export function usePoll(fn, ms, deps = []) {
  useEffect(() => {
    let alive = true;
    const run = () => alive && fn();
    run();
    const t = setInterval(run, ms);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
