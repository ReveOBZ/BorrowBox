import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FaMagnifyingGlass, FaPaperPlane, FaLock, FaFlag, FaArrowLeft, FaCircleCheck, FaLocationDot, FaRegMessage, FaFaceSmile, FaCheck } from "react-icons/fa6";
import { api, distanceKm, fmtTime, fmtWhen, tk, useApp, usePoll } from "../lib.jsx";
import { Avatar, ItemImage, Modal, Stars, Verified, Empty, shortName } from "../components/ui.jsx";
import { OwnerTrust } from "./Item.jsx";
import { STATUS } from "./Borrows.jsx";

const QUICK = ["Is it available?", "Can we meet at the main gate?", "Thanks! 🙂", "On my way"];

export default function Messages() {
  const { id } = useParams();
  const { user, refresh, notify, loc } = useApp();
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [tab, setTab] = useState("all");
  const [filter, setFilter] = useState("");
  const [thread, setThread] = useState(null);
  const [text, setText] = useState("");
  const [report, setReport] = useState(false);
  const endRef = useRef();
  const lastCount = useRef(0);

  usePoll(async () => { try { const r = await api("/conversations"); setList(r.conversations); } catch {} }, 8000, []);
  usePoll(async () => {
    if (!id) { setThread(null); return; }
    try {
      const r = await api(`/conversations/${id}/messages`);
      setThread(r);
      if (r.messages.length !== lastCount.current) { lastCount.current = r.messages.length; refresh(); }
    } catch (e) { notify(e.message, "err"); nav("/messages"); }
  }, 4000, [id]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [thread?.messages?.length]);

  const shown = useMemo(() => (list || []).filter((c) => (tab === "all" || c.role === tab) && (!filter || (c.other?.name + " " + c.item?.title).toLowerCase().includes(filter.toLowerCase()))), [list, tab, filter]);
  const send = async (e, body = text) => {
    e?.preventDefault();
    if (!body.trim()) return;
    setText("");
    try {
      const r = await api(`/conversations/${id}/messages`, { method: "POST", body: { text: body } });
      setThread((t) => ({ ...t, messages: [...t.messages, r.message] }));
      setList((l) => l?.map((c) => (c.id === id ? { ...c, lastText: body, lastAt: Date.now() } : c)));
    } catch (x) { notify(x.message, "err"); setText(body); }
  };

  const c = thread?.conversation, item = c?.item, b = thread?.borrow;
  let lastDay = "";
  return (
    <div className={"messages " + (id ? "has-thread" : "")}>
      <aside className="convos">
        <h2>Messages</h2>
        <div className="search small"><FaMagnifyingGlass /><input placeholder="Search conversations…" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
        <div className="seg wide">
          {["all", "borrowing", "lending"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
        {list === null && <p className="muted small pad">Loading…</p>}
        {list && shown.length === 0 && <p className="muted small pad">No conversations yet. Message an owner from any item.</p>}
        {shown.map((x) => (
          <Link key={x.id} to={"/messages/" + x.id} className={"convo " + (x.id === id ? "on" : "")}>
            <Avatar user={x.other} size={36} online={x.other?.verified} />
            <div className="grow min0">
              <div className="row between"><b className="ellipsis">{x.other?.name}</b><span className="muted tiny">{fmtWhen(x.lastAt)}</span></div>
              <div className="row between gap"><span className="muted small ellipsis">{x.lastText || "Say hello 👋"}</span>{x.unread > 0 && <i className="count-pill">{x.unread}</i>}</div>
            </div>
            {x.item && <ItemImage item={x.item} className="convo-thumb" />}
          </Link>
        ))}
      </aside>

      <section className="thread">
        {!id && <Empty icon={FaRegMessage} title="Your messages">Choose a conversation to start chatting.</Empty>}
        {id && !thread && <p className="muted pad">Loading…</p>}
        {thread && (
          <>
            <div className="thread-head">
              <button className="icon-btn show-sm" onClick={() => nav("/messages")} aria-label="Back"><FaArrowLeft /></button>
              <Link to={"/user/" + c.other.id}><Avatar user={c.other} size={36} online /></Link>
              <div className="grow">
                <div className="row gap"><b>{c.other.name}</b>{c.other.verified && <Verified label="Verified ID" />}<Stars value={c.other.rating} /></div>
                <span className="tiny online">Online</span>
              </div>
              <button className="btn ghost sm" onClick={() => setReport(true)}><FaFlag /> Report user</button>
            </div>
            <div className="safety"><FaLock /> Keep payments and chats inside BorrowBox. Never share OTPs or send money outside the app.</div>
            <div className="msgs">
              {thread.messages.map((m) => {
                const day = new Date(m.at).toDateString();
                const sep = day !== lastDay ? (lastDay = day, <div className="day-sep" key={"d" + m.id}><span>{day === new Date().toDateString() ? "Today" : fmtWhen(m.at)}</span></div>) : null;
                if (m.kind === "system") return [sep, (
                  <div key={m.id} className="sys-msg"><FaCircleCheck /> <span>{m.text}</span> <Link to="/borrows">View request</Link></div>
                )];
                const mine = m.senderId === user.id;
                return [sep, (
                  <div key={m.id} className={"bubble-row " + (mine ? "mine" : "")}>
                    <div className="bubble">{m.text}</div>
                    <span className="tiny muted">{fmtTime(m.at)} {mine && <FaCheck />}</span>
                  </div>
                )];
              })}
              <div ref={endRef} />
            </div>
            <div className="quick">{QUICK.map((q) => <button key={q} onClick={() => send(null, q)}>{q}</button>)}</div>
            <form className="composer" onSubmit={send}>
              <FaFaceSmile className="muted" />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" aria-label="Message" maxLength={1000} />
              <button className="send" aria-label="Send" disabled={!text.trim()}><FaPaperPlane /></button>
            </form>
          </>
        )}
      </section>

      {thread && item && (
        <aside className="item-panel">
          <h3>Item Details</h3>
          <Link to={"/item/" + item.id}><ItemImage item={item} className="panel-img" /></Link>
          <div className="row between"><b>{item.title}</b><span className={"cond " + item.condition.replace(" ", "").toLowerCase()}>{item.condition}</span></div>
          <div className="row between"><span className="price">{tk(item.pricePerDay)} / day</span><span className="muted small">Deposit {tk(item.deposit)}</span></div>
          <span className="muted small"><FaLocationDot /> {distanceKm(loc, item)?.toFixed(1)} km away</span>
          <OwnerTrust owner={item.owner} />
          {b && !["declined", "cancelled"].includes(b.status) && (
            <div className="status-box">Request {fmtWhen(b.createdAt)}: <b className={"st " + b.status}>{STATUS[b.status]?.label}</b> <Link to="/borrows">Manage →</Link></div>
          )}
          {c.role === "borrowing" && (!b || ["declined", "cancelled", "completed"].includes(b.status)) && (
            <Link to={"/borrow/" + item.id} className={"btn primary wide lg " + (item.available ? "" : "disabled")}>Request to Borrow</Link>
          )}
        </aside>
      )}
      {report && <ReportModal user={c.other} onClose={() => setReport(false)} />}
    </div>
  );
}

function ReportModal({ user, onClose }) {
  const { notify } = useApp();
  const [reason, setReason] = useState("Suspicious behaviour");
  const [details, setDetails] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    try { await api("/reports", { method: "POST", body: { userId: user.id, reason: reason + (details ? ": " + details : "") } }); notify("Report sent. Thank you."); onClose(); }
    catch (x) { notify(x.message, "err"); }
  };
  return (
    <Modal title={"Report " + shortName(user.name)} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {["Suspicious behaviour", "Asked to pay outside the app", "Item not as described", "Rude or unsafe", "Other"].map((r) => (
          <label key={r} className="radio-row"><input type="radio" checked={reason === r} onChange={() => setReason(r)} /> {r}</label>
        ))}
        <label className="field">Details (optional)<textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} /></label>
        <button className="btn primary wide">Send report</button>
      </form>
    </Modal>
  );
}
