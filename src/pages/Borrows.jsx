import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FaArrowRightArrowLeft, FaStar, FaRegMessage, FaTriangleExclamation } from "react-icons/fa6";
import { api, EXCHANGE, PAY, fmtDate, fmtWhen, tk, useApp, usePoll } from "../lib.jsx";
import { Avatar, ItemImage, Modal, Empty } from "../components/ui.jsx";
import { Stepper } from "./Borrow.jsx";

export const STATUS = {
  requested: { label: "Waiting for owner", step: 2 },
  accepted: { label: "Accepted · arrange handover", step: 3 },
  active: { label: "Borrowed", step: 4 },
  returned: { label: "Returned · owner checking", step: 4 },
  completed: { label: "Completed", step: 4 },
  disputed: { label: "Dispute open", step: 4 },
  declined: { label: "Declined · refunded", step: 0 },
  cancelled: { label: "Cancelled · refunded", step: 0 },
};

export default function Borrows() {
  const { user, notify, refresh } = useApp();
  const [tab, setTab] = useState("borrowing");
  const [list, setList] = useState(null);
  const [modal, setModal] = useState(null);
  const load = async () => { try { const r = await api("/borrows"); setList(r.borrows); } catch (e) { notify(e.message, "err"); } };
  usePoll(load, 10000, []);

  const act = async (b, action, extra = {}, msg) => {
    try { await api(`/borrows/${b.id}/action`, { method: "POST", body: { action, ...extra } }); await load(); refresh(); notify(msg || "Updated"); setModal(null); }
    catch (e) { notify(e.message, "err"); }
  };
  const mine = (list || []).filter((b) => (tab === "borrowing" ? b.borrowerId === user.id : b.ownerId === user.id));
  const needsMe = (list || []).filter((b) => (b.ownerId === user.id && ["requested", "returned"].includes(b.status)) || (b.borrowerId === user.id && b.status === "active")).length;

  return (
    <div className="page">
      <div className="row between wrap gap">
        <h1>Borrowing &amp; Lending</h1>
        <div className="seg">
          <button className={tab === "borrowing" ? "on" : ""} onClick={() => setTab("borrowing")}>Items I borrow</button>
          <button className={tab === "lending" ? "on" : ""} onClick={() => setTab("lending")}>Items I lend</button>
        </div>
      </div>
      {needsMe > 0 && <div className="alert-bar"><FaTriangleExclamation /> {needsMe} borrow{needsMe > 1 ? "s need" : " needs"} your action.</div>}
      {list === null && <div className="card skeleton tall" />}
      {list && mine.length === 0 && (
        <Empty icon={FaArrowRightArrowLeft} title={tab === "borrowing" ? "You haven’t borrowed anything yet" : "No one has borrowed from you yet"}>
          {tab === "borrowing" ? <Link className="btn primary" to="/">Find items nearby</Link> : <Link className="btn primary" to="/list">List an item</Link>}
        </Empty>
      )}
      <div className="stack">
        {mine.map((b) => <BorrowCard key={b.id} b={b} me={user} act={act} setModal={setModal} onReviewed={load} />)}
      </div>
      {modal?.type === "dispute" && <DisputeModal b={modal.b} onClose={() => setModal(null)} act={act} />}
      {modal?.type === "resolve" && <ResolveModal b={modal.b} onClose={() => setModal(null)} act={act} />}
    </div>
  );
}

function BorrowCard({ b, me, act, setModal, onReviewed }) {
  const nav = useNavigate();
  const isOwner = b.ownerId === me.id;
  const other = isOwner ? b.borrower : b.owner;
  const st = STATUS[b.status];
  const chat = async () => { const r = await api("/conversations", { method: "POST", body: { itemId: b.itemId } }).catch(() => null); if (r) nav("/messages/" + r.conversation.id); };
  const chatAsOwner = async () => {
    const r = await api("/conversations").catch(() => null);
    const c = r?.conversations.find((c) => c.item?.id === b.itemId && c.other?.id === other.id);
    nav(c ? "/messages/" + c.id : "/messages");
  };
  const overdue = b.status === "active" && Date.now() > b.end;
  return (
    <article className="card pad borrow-card">
      <div className="bc-top">
        <Link to={"/item/" + b.itemId}><ItemImage item={b.item || { category: "household", photos: [] }} className="bc-img" /></Link>
        <div className="grow min0">
          <div className="row between wrap gap">
            <Link to={"/item/" + b.itemId} className="item-title">{b.item?.title || "Item"}</Link>
            <span className={"st " + b.status}>{st.label}</span>
          </div>
          <div className="row gap small muted wrap">
            <Avatar user={other} size={20} /> {isOwner ? "Borrower" : "Owner"}: <Link to={"/user/" + other?.id}><b>{other?.name}</b></Link>
            <span>· {fmtDate(b.start)} → {fmtDate(b.end)} ({b.days} day{b.days > 1 ? "s" : ""})</span>
            <span>· {EXCHANGE[b.exchange]?.short}</span>
          </div>
          <div className="row gap small wrap">
            <span>Fee <b>{tk(b.fee)}</b></span><span>Deposit <b>{tk(b.deposit)}</b></span>
            {b.deliveryFee > 0 && <span>Delivery <b>{tk(b.deliveryFee)}</b></span>}
            <span>Total <b>{tk(b.total)}</b> via {PAY[b.payMethod]}</span>
            {b.paymentHeld && <span className="pill">Held by BorrowBox</span>}
            {b.settlement && <span className="pill">Owner kept {tk(b.settlement.ownerKeeps)} · {tk(b.settlement.refunded)} refunded</span>}
            {overdue && <span className="pill red">Overdue</span>}
          </div>
        </div>
      </div>
      {st.step > 0 && <Stepper step={st.step} />}
      <details className="timeline"><summary className="small muted">Timeline</summary>
        <ul>{b.timeline.map((t, i) => <li key={i}><b>{STATUS[t.status]?.label || t.status}</b> <span className="muted">· {fmtWhen(t.at)}{t.note ? " · " + t.note : ""}</span></li>)}</ul>
      </details>
      <div className="row gap wrap actions">
        <button className="btn ghost sm" onClick={isOwner ? chatAsOwner : chat}><FaRegMessage /> Chat</button>
        {isOwner && b.status === "requested" && <>
          <button className="btn primary sm" onClick={() => act(b, "accept", {}, "Request accepted. Arrange the handover in chat.")}>Accept</button>
          <button className="btn danger-ghost sm" onClick={() => act(b, "decline", {}, "Declined. The borrower was refunded.")}>Decline</button>
        </>}
        {!isOwner && ["requested", "accepted"].includes(b.status) && <button className="btn danger-ghost sm" onClick={() => confirm("Cancel and get a full refund?") && act(b, "cancel", {}, "Cancelled. Full refund issued.")}>Cancel request</button>}
        {b.status === "accepted" && <button className="btn primary sm" onClick={() => act(b, "handover", {}, "Handover confirmed")}>{isOwner ? "I handed it over" : "I received the item"}</button>}
        {!isOwner && b.status === "active" && <button className="btn primary sm" onClick={() => act(b, "return", {}, "Marked as returned. The owner will confirm the condition.")}>I returned the item</button>}
        {isOwner && b.status === "returned" && <>
          <button className="btn primary sm" onClick={() => act(b, "confirm", {}, "Return confirmed. Deposit released.")}>Item is fine · release deposit</button>
          <button className="btn danger-ghost sm" onClick={() => setModal({ type: "dispute", b })}>Open dispute</button>
        </>}
        {isOwner && b.status === "disputed" && <button className="btn primary sm" onClick={() => setModal({ type: "resolve", b })}>Settle dispute</button>}
        {!isOwner && b.status === "returned" && <span className="small muted">The owner has 48 hours to check the item; then your deposit is released automatically.</span>}
        {!isOwner && b.status === "disputed" && <span className="small muted">Dispute: {b.dispute?.reason}. Discuss it in chat; the owner proposes a settlement.</span>}
      </div>
      {b.status === "completed" && !b.myReview && <ReviewForm b={b} other={other} onDone={onReviewed} />}
      {b.myReview && <p className="small muted">You rated {other?.name} {"★".repeat(b.myReview.stars)}{b.myReview.text && ` · “${b.myReview.text}”`}</p>}
    </article>
  );
}

function ReviewForm({ b, other, onDone }) {
  const { notify } = useApp();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const send = async (e) => {
    e.preventDefault();
    try { await api(`/borrows/${b.id}/review`, { method: "POST", body: { stars, text } }); notify("Thanks for your rating!"); onDone(); } catch (x) { notify(x.message, "err"); }
  };
  return (
    <form className="review-form" onSubmit={send}>
      <span className="small">Rate {other?.name}:</span>
      <span className="star-pick">{[1, 2, 3, 4, 5].map((s) => <button type="button" key={s} className={s <= stars ? "on" : ""} onClick={() => setStars(s)} aria-label={s + " stars"}><FaStar /></button>)}</span>
      <input className="grow" placeholder="Add a short comment (optional)" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
      <button className="btn primary sm" disabled={!stars}>Submit</button>
    </form>
  );
}

function DisputeModal({ b, onClose, act }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title="Open a dispute" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); act(b, "dispute", { reason }, "Dispute opened"); }}>
        <p className="small muted">Describe what’s wrong. Compare with the condition photos taken at handover. The deposit stays held until you settle.</p>
        <textarea rows={4} required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The screen has a new scratch" />
        <button className="btn primary wide">Open dispute</button>
      </form>
    </Modal>
  );
}

function ResolveModal({ b, onClose, act }) {
  const [keep, setKeep] = useState(Math.round(b.deposit / 4));
  return (
    <Modal title="Settle the dispute" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); act(b, "resolve", { ownerKeeps: keep }, "Dispute settled"); }}>
        <label className="field">Amount you keep for the damage: <b>{tk(keep)}</b>
          <input type="range" min="0" max={b.deposit} step="10" value={keep} onChange={(e) => setKeep(+e.target.value)} />
        </label>
        <p className="small muted">{tk(b.deposit - keep)} goes back to the borrower. Agree on this in chat first.</p>
        <button className="btn primary wide">Settle and close</button>
      </form>
    </Modal>
  );
}
