import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { FaCircleCheck, FaPlus, FaBell, FaTrash, FaHeart, FaPen, FaCrosshairs } from "react-icons/fa6";
import { api, useApp, fmtWhen } from "../lib.jsx";
import { Avatar, ItemCard, Stars, Verified, useFetch, Empty } from "../components/ui.jsx";

function Header({ u }) {
  return (
    <div className="card pad profile-head">
      <Avatar user={u} size={72} />
      <div className="grow">
        <div className="row gap wrap"><h1>{u.name}</h1>{u.verified && <Verified label="Verified ID" />}</div>
        <p className="muted">{u.area} · Member since {u.memberSince}</p>
        {u.bio && <p>{u.bio}</p>}
      </div>
      <div className="stat-row">
        <div><b><Stars value={u.rating} /></b><span>{u.ratingCount} reviews</span></div>
        <div><b>{u.completedBorrows}</b><span>completed borrows</span></div>
        <div><b>{u.onTimeRate != null ? u.onTimeRate + "%" : "–"}</b><span>on-time returns</span></div>
      </div>
    </div>
  );
}

export function UserProfile() {
  const { id } = useParams();
  const { data, loading, error } = useFetch("/users/" + id, [id]);
  if (loading) return <div className="page"><div className="card skeleton tall" /></div>;
  if (error) return <div className="page"><Empty title="User not found" /></div>;
  return (
    <div className="page">
      <Header u={data.user} />
      <h2>Listings</h2>
      {data.items.length ? <div className="grid">{data.items.map((i) => <ItemCard key={i.id} item={i} />)}</div> : <p className="muted">No listings yet.</p>}
      <h2>Reviews</h2>
      {data.reviews.length ? data.reviews.map((r) => (
        <div key={r.id} className="card pad review"><Avatar user={r.from} size={28} /><div><b>{r.from?.name}</b> <span className="stars">{"★".repeat(r.stars)}</span><div>{r.text}</div><span className="tiny muted">{fmtWhen(r.at)}</span></div></div>
      )) : <p className="muted">No written reviews yet.</p>}
    </div>
  );
}

export default function Profile() {
  const { user, setUser, notify, setLoc } = useApp();
  const { data, reload } = useFetch("/users/" + user.id, [user.id]);
  const items = useFetch("/items", []);
  const alerts = useFetch("/alerts", []);
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: user.name, bio: user.bio, area: user.area });
  const [vEmail, setVEmail] = useState("");

  const save = async (e) => {
    e.preventDefault();
    try { const r = await api("/me", { method: "PATCH", body: f }); setUser(r.user); setEdit(false); reload(); notify("Profile saved"); } catch (x) { notify(x.message, "err"); }
  };
  const verify = async (e) => {
    e.preventDefault();
    try { const r = await api("/me/verify", { method: "POST", body: { email: vEmail } }); setUser(r.user); reload(); notify("You’re verified!"); } catch (x) { notify(x.message, "err"); }
  };
  const locate = () => navigator.geolocation?.getCurrentPosition(async (p) => {
    const r = await api("/me", { method: "PATCH", body: { lat: p.coords.latitude, lng: p.coords.longitude } });
    setUser(r.user); setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, label: "My location" }); notify("Location updated");
  }, () => notify("Couldn’t get your location", "err"));
  const delAlert = async (id) => { await api("/alerts/" + id, { method: "DELETE" }); alerts.reload(); };
  const favs = (items.data?.items || []).filter((i) => user.favorites?.includes(i.id));

  return (
    <div className="page">
      {data && <Header u={data.user} />}
      <div className="profile-grid">
        <section className="card pad stack">
          <div className="row between"><h3>Account</h3>{!edit && <button className="btn ghost sm" onClick={() => setEdit(true)}><FaPen /> Edit</button>}</div>
          {edit ? (
            <form className="stack" onSubmit={save}>
              <label className="field">Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
              <label className="field">Area<input value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></label>
              <label className="field">Bio<textarea rows={2} value={f.bio || ""} onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
              <div className="row gap"><button className="btn primary sm">Save</button><button type="button" className="btn ghost sm" onClick={() => setEdit(false)}>Cancel</button></div>
            </form>
          ) : (
            <dl className="kv"><dt>Email</dt><dd>{user.email}</dd><dt>Area</dt><dd>{user.area}</dd></dl>
          )}
          <button className="btn ghost sm" onClick={locate}><FaCrosshairs /> Set my location from this device</button>
        </section>
        <section className="card pad stack">
          <h3>Identity verification</h3>
          {user.verified ? (
            <p className="green"><FaCircleCheck /> Verified with {user.verifiedEmail}. Your listings and chats show the Verified ID badge.</p>
          ) : (
            <form className="stack" onSubmit={verify}>
              <p className="small muted">72.5% of people in our survey want verified users. Verify with your university email to earn the badge.</p>
              <input type="email" required placeholder="you@student.aiub.edu" value={vEmail} onChange={(e) => setVEmail(e.target.value)} />
              <button className="btn primary sm">Verify</button>
              <p className="tiny muted">Prototype: verification is instant. A live version would send a confirmation code to this email.</p>
            </form>
          )}
        </section>
        <section className="card pad stack">
          <h3><FaBell /> My alerts</h3>
          {(alerts.data?.alerts || []).length === 0 && <p className="small muted">No alerts. Set one from an unavailable item or an empty search.</p>}
          {(alerts.data?.alerts || []).map((a) => (
            <div key={a.id} className="row between"><span>{a.kind === "item" ? "Back in stock: " : "New listing: "}<b>{a.query}</b></span><button className="icon-btn" onClick={() => delAlert(a.id)} aria-label="Delete alert"><FaTrash /></button></div>
          ))}
        </section>
      </div>
      <div className="row between"><h2>My listings</h2><Link to="/list" className="btn primary sm"><FaPlus /> List an item</Link></div>
      {data?.items.length ? <div className="grid">{data.items.map((i) => <ItemCard key={i.id} item={i} />)}</div> : <p className="muted">You haven’t listed anything yet.</p>}
      <h2><FaHeart /> Saved items</h2>
      {favs.length ? <div className="grid">{favs.map((i) => <ItemCard key={i.id} item={i} />)}</div> : <p className="muted">Tap the heart on any item to save it.</p>}
    </div>
  );
}
