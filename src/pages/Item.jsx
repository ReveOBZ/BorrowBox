import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FaLocationDot, FaBell, FaRegMessage, FaPen, FaPause, FaPlay, FaTrash, FaShieldHalved, FaTruckFast, FaHandshake, FaBuilding, FaBoxArchive } from "react-icons/fa6";
import { api, catOf, distanceKm, EXCHANGE, fmtDate, tk, useApp } from "../lib.jsx";
import { Avatar, ItemImage, Stars, Verified, useFetch, Empty } from "../components/ui.jsx";
import MapView from "../components/MapView.jsx";

export const EX_ICON = { rider: FaTruckFast, meet: FaHandshake, public: FaBuilding, pickup: FaBoxArchive };

export function OwnerTrust({ owner }) {
  if (!owner) return null;
  return (
    <div className="trust">
      <div className="row between"><b>Owner Trust</b>{owner.verified ? <Verified label="Verified ID" /> : <span className="muted small">Not verified</span>}</div>
      <dl>
        <dt>Rating</dt><dd><Stars value={owner.rating} count={owner.ratingCount} /></dd>
        <dt>Completed borrows</dt><dd>{owner.completedBorrows}</dd>
        <dt>On-time returns</dt><dd>{owner.onTimeRate != null ? owner.onTimeRate + "%" : "–"}</dd>
        <dt>Member since</dt><dd>{owner.memberSince}</dd>
      </dl>
    </div>
  );
}

export default function Item() {
  const { id } = useParams();
  const { user, loc, requireAuth, notify } = useApp();
  const nav = useNavigate();
  const { data, loading, error, reload } = useFetch("/items/" + id, [id]);
  const [photo, setPhoto] = useState(0);
  if (loading) return <div className="page"><div className="card skeleton tall" /></div>;
  if (error) return <div className="page"><Empty title="Item not found"><Link to="/" className="btn primary">Back to items</Link></Empty></div>;
  const it = data.item, mine = user && it.ownerId === user.id, d = distanceKm(loc, it);

  const message = requireAuth(async () => {
    try { const r = await api("/conversations", { method: "POST", body: { itemId: it.id } }); nav("/messages/" + r.conversation.id); }
    catch (e) { notify(e.message, "err"); }
  });
  const alert = requireAuth(async () => { await api("/alerts", { method: "POST", body: { itemId: it.id } }); notify("Alert set. We’ll tell you when it’s available."); });
  const pause = async () => { await api("/items/" + it.id, { method: "PATCH", body: { paused: !it.paused } }); reload(); notify(it.paused ? "Listing is live again" : "Listing paused"); };
  const remove = async () => {
    if (!confirm("Delete this listing? This can’t be undone.")) return;
    try { await api("/items/" + it.id, { method: "DELETE" }); notify("Listing deleted"); nav("/profile"); } catch (e) { notify(e.message, "err"); }
  };

  return (
    <div className="page item-page">
      <Link to="/" className="back">← Back to items</Link>
      <div className="item-layout">
        <section className="card pad">
          <div className="gallery">
            {it.photos?.length ? <div className="item-img big"><img src={it.photos[photo]} alt={it.title} /></div> : <ItemImage item={it} className="big" />}
            {it.photos?.length > 1 && (
              <div className="thumbs">{it.photos.map((p, i) => <button key={p} className={i === photo ? "on" : ""} onClick={() => setPhoto(i)}><img src={p} alt="" /></button>)}</div>
            )}
          </div>
          <div className="row between wrap">
            <span className="muted small">{catOf(it.category).label}</span>
            <span className={"cond " + it.condition.replace(" ", "").toLowerCase()}>{it.condition}</span>
          </div>
          <h1 className="item-h1">{it.title}</h1>
          <div className="row gap wrap">
            <span className="price big">{tk(it.pricePerDay)} <span className="muted small">/ day</span></span>
            <span className="pill">Refundable deposit {tk(it.deposit)}</span>
            {it.available ? <span className="avail">Available</span> : <span className="unavail">{it.paused ? "Paused by owner" : "Borrowed until " + fmtDate(it.borrowedUntil)}</span>}
          </div>
          <p className="muted"><FaLocationDot /> {it.area}{d != null && <> · {d.toFixed(1)} km away</>} · {it.borrowCount || 0} times borrowed</p>
          {it.description && <p className="desc">{it.description}</p>}
          <h3>Exchange options</h3>
          <div className="ex-list">
            {Object.keys(EXCHANGE).map((k) => { const I = EX_ICON[k]; const on = it.exchange.includes(k); return (
              <div key={k} className={"ex " + (on ? "" : "off")}><I /> {EXCHANGE[k].label}{k === "rider" && on && <span className="muted small"> · +{tk(60)}</span>}</div>
            ); })}
          </div>
          <h3>Location</h3>
          <MapView items={[it]} center={loc} height={240} />
          <p className="muted small">The exact meeting point is agreed in chat.</p>
        </section>

        <aside className="stack">
          <div className="card pad stack">
            {mine ? (
              <>
                <b>This is your listing</b>
                <Link to={"/edit/" + it.id} className="btn primary wide"><FaPen /> Edit listing</Link>
                <button className="btn ghost wide" onClick={pause}>{it.paused ? <><FaPlay /> Resume listing</> : <><FaPause /> Pause listing</>}</button>
                <button className="btn danger-ghost wide" onClick={remove}><FaTrash /> Delete</button>
              </>
            ) : (
              <>
                <button className="btn primary wide lg" disabled={!it.available} onClick={() => nav("/borrow/" + it.id)}>Request to Borrow</button>
                {!it.available && <button className="btn ghost wide" onClick={alert}><FaBell /> Notify me when available</button>}
                <button className="btn ghost wide" onClick={message}><FaRegMessage /> Message owner</button>
              </>
            )}
            <p className="small muted"><FaShieldHalved /> Payments and deposits are held by BorrowBox until both of you confirm the return.</p>
          </div>
          <div className="card pad">
            <Link to={"/user/" + it.owner.id} className="row gap owner-head">
              <Avatar user={it.owner} size={44} />
              <div><b>{it.owner.name}</b><div className="muted small">{it.owner.area}</div></div>
            </Link>
            <OwnerTrust owner={it.owner} />
          </div>
        </aside>
      </div>
    </div>
  );
}
