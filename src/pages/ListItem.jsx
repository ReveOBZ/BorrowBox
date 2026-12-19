import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { FaCamera, FaXmark, FaCircleInfo } from "react-icons/fa6";
import { api, CATEGORIES, EXCHANGE, resizeImage, tk, useApp } from "../lib.jsx";

const blank = { title: "", category: "calculators", condition: "Like New", description: "", pricePerDay: 30, deposit: 500, exchange: ["meet", "public"], photos: [] };

export default function ListItem() {
  const { id } = useParams();
  const { user, notify } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!id) return;
    api("/items/" + id).then((r) => {
      if (r.item.ownerId !== user.id) { notify("You can only edit your own items", "err"); nav("/"); return; }
      setF(r.item);
    }).catch(() => nav("/"));
  }, [id]); // eslint-disable-line

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "number" ? +e.target.value : e.target.value });
  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 4 - f.photos.length);
    try { const urls = await Promise.all(files.map((x) => resizeImage(x))); setF((p) => ({ ...p, photos: [...p.photos, ...urls] })); }
    catch (x) { notify(x.message, "err"); }
    e.target.value = "";
  };
  const submit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const body = { title: f.title, category: f.category, condition: f.condition, description: f.description, pricePerDay: f.pricePerDay, deposit: f.deposit, exchange: f.exchange, photos: f.photos };
      const r = await api(id ? "/items/" + id : "/items", { method: id ? "PATCH" : "POST", body });
      notify(id ? "Listing updated" : "Your item is live!"); nav("/item/" + r.item.id);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const suggested = Math.round(f.pricePerDay * 15 / 50) * 50 || 100;

  return (
    <div className="page narrow">
      <Link to={id ? "/item/" + id : "/"} className="back">← Back</Link>
      <h1>{id ? "Edit listing" : "List an item"}</h1>
      <p className="muted">Lend things you rarely use and earn a small fee. Clear condition photos build trust and protect you if there’s a dispute.</p>
      <form className="card pad stack" onSubmit={submit}>
        <div className="field">Condition photos (up to 4)
          <div className="photo-row">
            {f.photos.map((p, i) => (
              <div key={i} className="photo-thumb"><img src={p} alt={"Photo " + (i + 1)} /><button type="button" onClick={() => setF({ ...f, photos: f.photos.filter((_, j) => j !== i) })} aria-label="Remove photo"><FaXmark /></button></div>
            ))}
            {f.photos.length < 4 && <label className="photo-add"><FaCamera /><span>Add photo</span><input type="file" accept="image/*" multiple onChange={addPhotos} hidden /></label>}
          </div>
        </div>
        <label className="field">Item name<input required minLength={3} maxLength={80} value={f.title} onChange={set("title")} placeholder="e.g. Casio fx-991EX Scientific Calculator" /></label>
        <div className="row gap wrap">
          <label className="field grow">Category
            <select value={f.category} onChange={set("category")}>{CATEGORIES.filter((c) => c.id !== "all").map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>
          </label>
          <label className="field grow">Condition
            <select value={f.condition} onChange={set("condition")}>{["Like New", "Good", "Fair"].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
        <label className="field">Description<textarea rows={3} maxLength={1000} value={f.description} onChange={set("description")} placeholder="Model, what’s included, any marks or wear…" /></label>
        <div className="row gap wrap">
          <label className="field grow">Lending fee per day (৳)<input type="number" min="0" max="5000" required value={f.pricePerDay} onChange={set("pricePerDay")} /></label>
          <label className="field grow">Refundable deposit (৳)<input type="number" min="0" max="50000" required value={f.deposit} onChange={set("deposit")} /></label>
        </div>
        <p className="tiny muted"><FaCircleInfo /> Most borrowers accept a deposit that matches the item’s value. For this fee, around {tk(suggested)} is typical.</p>
        <div className="field">Exchange methods you offer
          <div className="checks">
            {Object.entries(EXCHANGE).map(([k, v]) => (
              <label key={k}><input type="checkbox" checked={f.exchange.includes(k)} onChange={() => setF({ ...f, exchange: f.exchange.includes(k) ? f.exchange.filter((x) => x !== k) : [...f.exchange, k] })} /> {v.label}</label>
            ))}
          </div>
        </div>
        <p className="tiny muted">Your item is shown near {user.area}. Update your location from your profile.</p>
        {err && <div className="error">{err}</div>}
        <button className="btn primary lg wide" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Publish listing"}</button>
      </form>
    </div>
  );
}
