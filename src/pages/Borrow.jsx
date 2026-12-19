import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FaBell, FaLock, FaCircleCheck, FaCreditCard } from "react-icons/fa6";
import { api, EXCHANGE, PAY, tk, toISODate, useApp, fmtDate } from "../lib.jsx";
import { Avatar, ItemImage, Stars, Verified, useFetch, Empty, Modal } from "../components/ui.jsx";
import { EX_ICON } from "./Item.jsx";

const PAY_STYLE = { bkash: ["#e2136e", "b"], nagad: ["#f6921e", "N"], rocket: ["#8c3494", "R"], card: ["#475569", null] };
export function Stepper({ step }) {
  return (
    <ol className="stepper">
      {["Request", "Payment & Deposit", "Handover"].map((s, i) => (
        <li key={s} className={i + 1 < step ? "done" : i + 1 === step ? "on" : ""}><span>{i + 1 < step ? "✓" : i + 1}</span> {s}</li>
      ))}
    </ol>
  );
}

export default function Borrow() {
  const { id } = useParams();
  const { user, setAuthOpen, notify } = useApp();
  const nav = useNavigate();
  const { data, loading, error } = useFetch("/items/" + id, [id]);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const later = new Date(); later.setDate(later.getDate() + 3);
  const [start, setStart] = useState(toISODate(tomorrow));
  const [end, setEnd] = useState(toISODate(later));
  const [exchange, setExchange] = useState(null);
  const [pay, setPay] = useState("bkash");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const it = data?.item;
  const ex = exchange || (it && (it.exchange.includes("meet") ? "meet" : it.exchange[0]));
  const q = useMemo(() => {
    if (!it) return null;
    const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
    const fee = it.pricePerDay * Math.max(days, 0), delivery = ex === "rider" ? 60 : 0;
    return { days, fee, delivery, total: fee + it.deposit + 10 + delivery };
  }, [it, start, end, ex]);

  if (loading) return <div className="page"><div className="card skeleton tall" /></div>;
  if (error) return <div className="page"><Empty title="Item not found"><Link className="btn primary" to="/">Back</Link></Empty></div>;
  if (user && it.ownerId === user.id) return <div className="page"><Empty title="This is your own item"><Link className="btn primary" to={"/item/" + it.id}>View listing</Link></Empty></div>;

  const valid = q.days >= 1 && q.days <= 30 && agree;
  const submit = async () => {
    if (!user) return setAuthOpen("login");
    setErr(""); setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 900)); // simulated payment gateway
      await api("/borrows", { method: "POST", body: { itemId: it.id, start, end, exchange: ex, payMethod: pay, agree } });
      notify("Request sent! Your payment is held safely until the owner accepts.");
      nav("/borrows");
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="page borrow-page">
      <div className="borrow-head">
        <Link to={"/item/" + it.id} className="btn ghost sm">← Back to item</Link>
        <h1>Borrow &amp; Pay</h1>
        <Stepper step={2} />
      </div>
      {!it.available && <div className="error">This item is currently borrowed{it.borrowedUntil && " until " + fmtDate(it.borrowedUntil)}. <Link to={"/item/" + it.id}>Set an alert</Link> to know when it’s back.</div>}
      <div className="borrow-layout">
        <div className="stack">
          <section className="card pad">
            <div className="row between"><h3>Borrowing Period</h3><span className="pill blue">{q.days > 0 ? q.days + (q.days === 1 ? " day" : " days") : "–"}</span></div>
            <div className="dates">
              <label className="field">From<input type="date" value={start} min={toISODate(new Date())} onChange={(e) => { setStart(e.target.value); if (e.target.value > end) setEnd(e.target.value); }} /></label>
              <label className="field">To<input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
              <div className="field return-by">Return by<b>{fmtDate(Date.parse(end), { day: "numeric", month: "short", year: "numeric" })}, 8:00 PM</b></div>
            </div>
            {q.days > 30 && <div className="error small">You can borrow for up to 30 days.</div>}
            <p className="small muted"><FaBell /> You’ll get return reminders. You can request an extension in chat.</p>
          </section>

          <section className="card pad">
            <h3>How do you want to receive it?</h3>
            <div className="opt-grid">
              {Object.entries(EXCHANGE).map(([k, v]) => {
                const I = EX_ICON[k], ok = it.exchange.includes(k);
                return (
                  <label key={k} className={"opt " + (ex === k ? "on " : "") + (ok ? "" : "off")}>
                    <I />
                    <span className="grow"><b>{v.label}</b><span className="small muted">{!ok ? "Not offered by owner" : k === "rider" ? "+" + tk(60) : k === "meet" ? "Free · Recommended" : k === "pickup" ? "Campus locker · Free" : "Free"}</span></span>
                    <input type="radio" name="ex" disabled={!ok} checked={ex === k} onChange={() => setExchange(k)} />
                  </label>
                );
              })}
            </div>
          </section>

          <section className="card pad">
            <h3>Payment Method</h3>
            <div className="opt-grid">
              {Object.entries(PAY).map(([k, v]) => (
                <label key={k} className={"opt " + (pay === k ? "on" : "")}>
                  <span className="pay-logo" style={{ background: PAY_STYLE[k][0] }}>{PAY_STYLE[k][1] || <FaCreditCard />}</span>
                  <b className="grow">{v}</b>
                  <input type="radio" name="pay" checked={pay === k} onChange={() => setPay(k)} />
                </label>
              ))}
            </div>
            <p className="tiny muted">Demo prototype: payment is simulated and no real money is charged. No account or card numbers are asked for.</p>
          </section>

          <label className="card pad agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> I have checked the item’s condition photos and agree to return it in the same condition.</label>
        </div>

        <aside className="card pad summary">
          <ItemImage item={it} className="sum-img" />
          <div className="row between"><b>{it.title}</b><span className={"cond " + it.condition.replace(" ", "").toLowerCase()}>{it.condition}</span></div>
          <div className="small muted">Condition photos <FaCircleCheck className="green" /></div>
          <div className="owner-line static">
            <Avatar user={it.owner} size={30} />
            <div className="grow">
              <div className="row gap"><b>{it.owner.name}</b>{it.owner.verified && <Verified label="Verified ID" />}</div>
              <div className="tiny muted"><Stars value={it.owner.rating} /> · {it.owner.completedBorrows} borrows · {it.owner.onTimeRate ?? "–"}% on-time returns</div>
            </div>
          </div>
          <dl className="fees">
            <dt>Lending fee ({tk(it.pricePerDay)} × {Math.max(q.days, 0)} days)</dt><dd>{tk(q.fee)}</dd>
            <dt>Refundable security deposit</dt><dd>{tk(it.deposit)}</dd>
            {q.delivery > 0 && <><dt>Rider delivery</dt><dd>{tk(q.delivery)}</dd></>}
            <dt>Service fee</dt><dd>{tk(10)}</dd>
            <dt className="total">Total</dt><dd className="total">{tk(q.total)}</dd>
          </dl>
          <div className="note-green">Your {tk(it.deposit)} deposit is released after both of you confirm the item was returned in good condition.</div>
          <p className="tiny muted center">Problem with the item? Open a dispute within 48 hours.</p>
          {err && <div className="error small">{err}</div>}
          <p className="tiny muted center"><FaLock /> Payments and deposits are held securely by BorrowBox.</p>
          <button className="btn primary wide lg" disabled={!valid || busy || !it.available} onClick={submit}>
            {busy ? "Processing payment…" : `Pay ${tk(q.total)} & Confirm Borrow`}
          </button>
          {!agree && <p className="tiny muted center">Tick the condition checkbox to continue.</p>}
        </aside>
      </div>
      {busy && <Modal title={"Paying with " + PAY[pay]} onClose={() => {}}><div className="center pad"><div className="spinner" /><p>Holding {tk(q.total)} securely…</p></div></Modal>}
    </div>
  );
}
