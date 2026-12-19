import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaStar, FaCircleCheck, FaHeart, FaRegHeart, FaXmark, FaLocationDot, FaCamera } from "react-icons/fa6";
import { catOf, tk, distanceKm, initials, useApp, api, fmtDate } from "../lib.jsx";

export function Avatar({ user, size = 32, online }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: user?.avatarColor || "#94a3b8" }}>
      {initials(user?.name)}
      {online && <i className="avatar-dot" />}
    </span>
  );
}

export const Verified = ({ label = "Verified" }) => (
  <span className="badge-verified"><FaCircleCheck /> {label}</span>
);

export function Stars({ value, count }) {
  if (value == null) return <span className="muted small">New</span>;
  return <span className="stars"><FaStar /> {value.toFixed(1)}{count != null && <span className="muted"> ({count} reviews)</span>}</span>;
}

export function ItemImage({ item, className = "" }) {
  const cat = catOf(item.category);
  const Icon = cat.icon;
  if (item.photos?.length) return <div className={"item-img " + className}><img src={item.photos[0]} alt={item.title} loading="lazy" /></div>;
  return (
    <div className={"item-img placeholder " + className} style={{ "--c": cat.color }} role="img" aria-label={item.title}>
      <Icon />
    </div>
  );
}

export function Modal({ title, onClose, children, width = 440 }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: width }} role="dialog" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><FaXmark /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  return <div className={"toast " + toast.kind}>{toast.text}</div>;
}

export function ItemCard({ item }) {
  const { loc, user, setUser, requireAuth, notify } = useApp();
  const nav = useNavigate();
  const d = distanceKm(loc, item);
  const fav = user?.favorites?.includes(item.id);
  const mine = user && item.ownerId === user.id;
  const toggleFav = requireAuth(async (e) => {
    e.preventDefault();
    const r = await api("/favorites/" + item.id, { method: "POST" });
    setUser({ ...user, favorites: r.favorites });
  });
  const message = requireAuth(async () => {
    try { const r = await api("/conversations", { method: "POST", body: { itemId: item.id } }); nav("/messages/" + r.conversation.id); }
    catch (e) { notify(e.message, "err"); }
  });
  return (
    <article className="card item-card">
      <Link to={"/item/" + item.id} className="item-card-img">
        <ItemImage item={item} />
        <button className={"fav " + (fav ? "on" : "")} onClick={toggleFav} aria-label="Save item">{fav ? <FaHeart /> : <FaRegHeart />}</button>
      </Link>
      <div className="item-card-body">
        <div className="row between">
          <span className="small muted">{item.photos?.length ? <><FaCamera /> Condition photos ✓</> : "Condition photos ✓"}</span>
          <span className={"cond " + item.condition.replace(" ", "").toLowerCase()}>{item.condition}</span>
        </div>
        <Link to={"/item/" + item.id} className="item-title">{item.title}</Link>
        <div className="row between">
          <span className="price">{tk(item.pricePerDay)} <span className="muted small">/ day</span></span>
          <span className="small muted">Deposit {tk(item.deposit)}</span>
        </div>
        <div className="row between">
          <span className="small muted"><FaLocationDot /> {d != null ? d.toFixed(1) + " km away" : item.area}</span>
          {item.available ? <span className="avail">Available</span> : <span className="unavail">{item.paused ? "Paused" : "Borrowed until " + fmtDate(item.borrowedUntil)}</span>}
        </div>
        <Link to={"/user/" + item.owner?.id} className="owner-line">
          <Avatar user={item.owner} size={22} />
          <span className="owner-name">{shortName(item.owner?.name)}</span>
          {item.owner?.verified && <Verified />}
          <span className="push"><Stars value={item.owner?.rating} /></span>
        </Link>
        <div className="small muted">{item.owner?.completedBorrows || 0} {item.owner?.completedBorrows === 1 ? "borrow" : "borrows"} · {item.owner?.onTimeRate ?? "–"}% on-time returns</div>
        {mine ? (
          <div className="row gap"><Link className="btn ghost sm grow" to={"/edit/" + item.id}>Edit listing</Link></div>
        ) : (
          <div className="row gap">
            <button className="btn ghost sm" onClick={message}>Message</button>
            <button className="btn primary sm grow" onClick={() => nav("/borrow/" + item.id)} disabled={!item.available}>Request to Borrow</button>
          </div>
        )}
      </div>
    </article>
  );
}
export const shortName = (n = "") => { const p = n.split(" "); return p.length > 1 ? p[0] + " " + p[1][0] + "." : n; };

export function Empty({ icon: Icon, title, children }) {
  return <div className="empty">{Icon && <Icon />}<h3>{title}</h3>{children}</div>;
}

export function useFetch(path, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const load = async () => {
    try { const d = await api(path); set({ data: d, error: null, loading: false }); }
    catch (e) { set({ data: null, error: e.message, loading: false }); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { set((s) => ({ ...s, loading: true })); load(); }, deps);
  return { ...state, reload: load };
}
