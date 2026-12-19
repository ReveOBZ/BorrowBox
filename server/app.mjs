// BorrowBox API — one request handler used by the Netlify Function (production)
// and by server/dev.mjs (local development). Storage is a tiny key/value
// interface: { get(key) -> object|null, set(key, object), getBinary, setBinary }.
import crypto from "node:crypto";
import { seedData } from "./seed.mjs";

const SERVICE_FEE = 10;
const RIDER_FEE = 60;
const EXCHANGES = ["rider", "meet", "public", "pickup"];
const PAY_METHODS = ["bkash", "nagad", "rocket", "card"];
const CATEGORIES = ["calculators", "chargers", "books", "powerbanks", "tools", "sports", "household"];
const CONDITIONS = ["Like New", "Good", "Fair"];
const DISPUTE_WINDOW_MS = 48 * 3600 * 1000;
const DAY = 86400000;

// ---------- small helpers ----------
const uid = (p) => p + "_" + crypto.randomBytes(6).toString("hex");
const now = () => Date.now();
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const str = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => (typeof v === "number" ? v : Number(v));
const b64url = (buf) => Buffer.from(buf).toString("base64url");

function hashPassword(pw, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(pw, salt, 32).toString("hex");
  return { salt, hash };
}
function checkPassword(pw, salt, hash) {
  const h = crypto.scryptSync(pw, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return h.length === expected.length && crypto.timingSafeEqual(h, expected);
}

// ---------- database (collections stored as JSON blobs) ----------
const COLLECTIONS = ["users", "items", "conversations", "messages", "borrows", "reviews", "notifications", "alerts", "reports"];

async function openDb(store) {
  let meta = await store.get("meta");
  if (!meta) {
    const data = seedData(hashPassword);
    for (const c of COLLECTIONS) await store.set("col_" + c, data[c] || []);
    meta = { seededAt: now(), secret: crypto.randomBytes(32).toString("hex") };
    await store.set("meta", meta);
  }
  const cache = {};
  const dirty = new Set();
  return {
    meta,
    async col(name) {
      if (!cache[name]) cache[name] = (await store.get("col_" + name)) || [];
      return cache[name];
    },
    touch(name) { dirty.add(name); },
    async flush() { for (const n of dirty) await store.set("col_" + n, cache[n]); dirty.clear(); },
  };
}

// ---------- auth tokens ----------
function secretOf(db) { return process.env.AUTH_SECRET || db.meta.secret; }
function signToken(db, userId) {
  const payload = b64url(JSON.stringify({ uid: userId, exp: now() + 30 * DAY }));
  const sig = b64url(crypto.createHmac("sha256", secretOf(db)).update(payload).digest());
  return payload + "." + sig;
}
function readToken(db, token) {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expect = b64url(crypto.createHmac("sha256", secretOf(db)).update(payload).digest());
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString());
    return p.exp > now() ? p.uid : null;
  } catch { return null; }
}

// ---------- view helpers ----------
function userStats(u, reviews, borrows) {
  const got = reviews.filter((r) => r.toId === u.id);
  const ratingCount = (u.seed?.ratingCount || 0) + got.length;
  const ratingSum = (u.seed?.rating || 0) * (u.seed?.ratingCount || 0) + got.reduce((a, r) => a + r.stars, 0);
  const done = borrows.filter((b) => b.status === "completed" && (b.ownerId === u.id || b.borrowerId === u.id));
  const asBorrower = done.filter((b) => b.borrowerId === u.id);
  const onTimeNew = asBorrower.filter((b) => b.returnedAt && b.returnedAt <= b.end + DAY).length;
  const seedBorrows = u.seed?.borrows || 0;
  const seedOnTime = seedBorrows * (u.seed?.onTime || 0) / 100;
  const totalBorrows = seedBorrows + done.length;
  const onTimeBase = seedBorrows + asBorrower.length;
  return {
    rating: ratingCount ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
    ratingCount,
    completedBorrows: totalBorrows,
    onTimeRate: onTimeBase ? Math.round(((seedOnTime + onTimeNew) / onTimeBase) * 100) : null,
  };
}
function publicUser(u, reviews, borrows) {
  if (!u) return null;
  return { id: u.id, name: u.name, verified: !!u.verified, area: u.area, memberSince: new Date(u.createdAt).getFullYear(),
    avatarColor: u.avatarColor, bio: u.bio || "", ...userStats(u, reviews, borrows) };
}
function privateUser(u, reviews, borrows) {
  return { ...publicUser(u, reviews, borrows), email: u.email, verifiedEmail: u.verifiedEmail || null, lat: u.lat, lng: u.lng, favorites: u.favorites || [] };
}
const OPEN_BORROW = ["requested", "accepted", "active", "returned", "disputed"];

function itemView(item, ctx) {
  const open = ctx.borrows.find((b) => b.itemId === item.id && ["accepted", "active", "returned", "disputed"].includes(b.status));
  return { ...item, available: !open && !item.paused, borrowedUntil: open ? open.end : null,
    owner: publicUser(ctx.users.find((u) => u.id === item.ownerId), ctx.reviews, ctx.borrows) };
}
function notify(db, notes, userId, text, link) {
  notes.unshift({ id: uid("n"), userId, text, link: link || null, at: now(), read: false });
  if (notes.length > 2000) notes.length = 2000;
  db.touch("notifications");
}

// lazy, time-based housekeeping: return reminders, auto-complete after dispute window
function housekeeping(db, ctx) {
  let changed = false;
  for (const b of ctx.borrows) {
    if (b.status === "active" && !b.reminderSent && b.end - now() < DAY) {
      b.reminderSent = true; changed = true;
      const item = ctx.items.find((i) => i.id === b.itemId);
      notify(db, ctx.notes, b.borrowerId, `Return reminder: “${item?.title}” is due back ${new Date(b.end).toDateString()}.`, "/borrows");
    }
    if (b.status === "returned" && now() - b.returnedAt > DISPUTE_WINDOW_MS) {
      b.status = "completed"; b.depositReleased = true; b.timeline.push({ status: "completed", at: now(), note: "Auto-confirmed after 48 hours" });
      changed = true;
      notify(db, ctx.notes, b.borrowerId, `Your ৳${b.deposit} deposit was released.`, "/borrows");
    }
  }
  if (changed) db.touch("borrows");
}

function addSystemMessage(db, ctx, itemId, a, b, text) {
  let c = ctx.convos.find((x) => x.itemId === itemId && x.participants.includes(a) && x.participants.includes(b));
  if (!c) { c = { id: uid("c"), itemId, participants: [a, b], createdAt: now(), lastAt: now(), lastText: "", unread: {} }; ctx.convos.push(c); }
  ctx.msgs.push({ id: uid("m"), convoId: c.id, senderId: null, kind: "system", text, at: now() });
  c.lastAt = now(); c.lastText = text;
  for (const p of c.participants) c.unread[p] = (c.unread[p] || 0) + 1;
  db.touch("conversations"); db.touch("messages");
}

// ---------- main handler ----------
export async function handle(request, store) {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)/, "") || "/";
    const method = request.method.toUpperCase();
    const seg = path.split("/").filter(Boolean);

    // photos are served raw (no DB load needed)
    if (method === "GET" && seg[0] === "photos" && seg[1]) {
      const bin = await store.getBinary("photo_" + seg[1].replace(/[^a-z0-9_]/gi, ""));
      if (!bin) return new Response("Not found", { status: 404 });
      return new Response(bin.data, { headers: { "content-type": bin.type || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
    }

    const db = await openDb(store);
    let body = {};
    if (["POST", "PATCH", "PUT", "DELETE"].includes(method)) {
      const text = await request.text();
      if (text.length > 3_000_000) fail(413, "Request too large");
      try { body = text ? JSON.parse(text) : {}; } catch { fail(400, "Invalid JSON"); }
    }
    const auth = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const users = await db.col("users");
    const meId = readToken(db, auth);
    const me = meId ? users.find((u) => u.id === meId) : null;
    const needMe = () => me || fail(401, "Please log in first");

    const ctx = { users, items: await db.col("items"), borrows: await db.col("borrows"), reviews: await db.col("reviews"),
      convos: await db.col("conversations"), msgs: await db.col("messages"), notes: await db.col("notifications"),
      alerts: await db.col("alerts"), reports: await db.col("reports") };
    housekeeping(db, ctx);

    const result = await route(method, seg, url, body, { db, ctx, me, needMe, store });
    await db.flush();
    return result;
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong" }, 500);
  }
}

async function route(method, seg, url, body, { db, ctx, me, needMe, store }) {
  const { users, items, borrows, reviews, convos, msgs, notes, alerts } = ctx;
  const R = (m, ...parts) => method === m && parts.length === seg.length && parts.every((p, i) => p === "*" || p === seg[i]);

  // ----- health -----
  if (R("GET", "health")) return json({ ok: true });

  // ----- auth -----
  if (R("POST", "auth", "signup")) {
    const name = str(body.name, 60), email = str(body.email, 120).toLowerCase(), pw = typeof body.password === "string" ? body.password : "";
    if (name.length < 2) fail(400, "Please enter your name");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, "Please enter a valid email");
    if (pw.length < 6) fail(400, "Password must be at least 6 characters");
    if (users.some((u) => u.email === email)) fail(409, "An account with this email already exists");
    const { salt, hash } = hashPassword(pw);
    const colors = ["#2563eb", "#0ea5e9", "#7c3aed", "#db2777", "#ea580c", "#059669"];
    const u = { id: uid("u"), name, email, salt, hash, createdAt: now(), avatarColor: colors[users.length % colors.length],
      verified: false, area: "Kuratoli, Dhaka", lat: 23.8223, lng: 90.4276, favorites: [] };
    users.push(u); db.touch("users");
    notify(db, notes, u.id, "Welcome to BorrowBox! Verify your university email to get the Verified ID badge.", "/profile");
    return json({ token: signToken(db, u.id), user: privateUser(u, reviews, borrows) }, 201);
  }
  if (R("POST", "auth", "login")) {
    const email = str(body.email, 120).toLowerCase();
    const u = users.find((x) => x.email === email);
    if (!u || typeof body.password !== "string" || !checkPassword(body.password, u.salt, u.hash)) fail(401, "Wrong email or password");
    return json({ token: signToken(db, u.id), user: privateUser(u, reviews, borrows) });
  }

  // ----- me -----
  if (R("GET", "me")) {
    if (!me) return json({ user: null });
    const unreadMessages = convos.filter((c) => c.participants.includes(me.id)).reduce((a, c) => a + (c.unread[me.id] || 0), 0);
    const unreadNotes = notes.filter((n) => n.userId === me.id && !n.read).length;
    return json({ user: privateUser(me, reviews, borrows), unreadMessages, unreadNotes });
  }
  if (R("PATCH", "me")) {
    needMe();
    if (body.name !== undefined) { const n = str(body.name, 60); if (n.length < 2) fail(400, "Name too short"); me.name = n; }
    if (body.bio !== undefined) me.bio = str(body.bio, 300);
    if (body.area !== undefined) me.area = str(body.area, 80);
    if (body.lat !== undefined && body.lng !== undefined) {
      const lat = num(body.lat), lng = num(body.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) { me.lat = lat; me.lng = lng; }
    }
    db.touch("users");
    return json({ user: privateUser(me, reviews, borrows) });
  }
  if (R("POST", "me", "verify")) {
    needMe();
    const email = str(body.email, 120).toLowerCase();
    if (!/^[^@\s]+@([a-z0-9-]+\.)*(edu|edu\.bd|ac\.bd|ac\.uk)$/.test(email) && !email.endsWith("@student.aiub.edu") && !email.endsWith("@aiub.edu"))
      fail(400, "Use a university email (for example …@student.aiub.edu)");
    me.verified = true; me.verifiedEmail = email; db.touch("users");
    notify(db, notes, me.id, "Your identity is verified. Your listings now show the Verified ID badge.", "/profile");
    return json({ user: privateUser(me, reviews, borrows) });
  }

  // ----- users -----
  if (R("GET", "users", "*")) {
    const u = users.find((x) => x.id === seg[1]) || fail(404, "User not found");
    return json({
      user: publicUser(u, reviews, borrows),
      items: items.filter((i) => i.ownerId === u.id && !i.deleted).map((i) => itemView(i, ctx)),
      reviews: reviews.filter((r) => r.toId === u.id).sort((a, b) => b.at - a.at).slice(0, 20)
        .map((r) => ({ ...r, from: publicUser(users.find((x) => x.id === r.fromId), reviews, borrows) })),
    });
  }

  // ----- items -----
  if (R("GET", "items")) {
    return json({ items: items.filter((i) => !i.deleted).map((i) => itemView(i, ctx)) });
  }
  if (R("GET", "items", "*")) {
    const it = items.find((i) => i.id === seg[1] && !i.deleted) || fail(404, "Item not found");
    return json({ item: itemView(it, ctx) });
  }
  if (R("POST", "items")) {
    needMe();
    const it = await validateItem(body, {}, store);
    Object.assign(it, { id: uid("i"), ownerId: me.id, createdAt: now(), lat: me.lat + (Math.random() - 0.5) * 0.004, lng: me.lng + (Math.random() - 0.5) * 0.004, area: me.area });
    items.unshift(it); db.touch("items");
    // keyword alerts
    const text = (it.title + " " + it.category).toLowerCase();
    for (const a of alerts) if (a.kind === "keyword" && a.userId !== me.id && text.includes(a.query.toLowerCase()))
      notify(db, notes, a.userId, `New nearby listing matches your alert “${a.query}”: ${it.title}.`, "/item/" + it.id);
    return json({ item: itemView(it, ctx) }, 201);
  }
  if (R("PATCH", "items", "*")) {
    needMe();
    const it = items.find((i) => i.id === seg[1] && !i.deleted) || fail(404, "Item not found");
    if (it.ownerId !== me.id) fail(403, "Only the owner can edit this item");
    const upd = await validateItem({ ...it, ...body }, it, store);
    Object.assign(it, upd);
    if (body.paused !== undefined) it.paused = !!body.paused;
    db.touch("items");
    return json({ item: itemView(it, ctx) });
  }
  if (R("DELETE", "items", "*")) {
    needMe();
    const it = items.find((i) => i.id === seg[1] && !i.deleted) || fail(404, "Item not found");
    if (it.ownerId !== me.id) fail(403, "Only the owner can delete this item");
    if (borrows.some((b) => b.itemId === it.id && OPEN_BORROW.includes(b.status))) fail(409, "This item has an open borrow. Finish it first.");
    it.deleted = true; db.touch("items");
    return json({ ok: true });
  }
  if (R("POST", "favorites", "*")) {
    needMe();
    const f = me.favorites || (me.favorites = []);
    const i = f.indexOf(seg[1]);
    if (i >= 0) f.splice(i, 1); else f.push(seg[1]);
    db.touch("users");
    return json({ favorites: f });
  }

  // ----- alerts -----
  if (R("GET", "alerts")) { needMe(); return json({ alerts: alerts.filter((a) => a.userId === me.id) }); }
  if (R("POST", "alerts")) {
    needMe();
    let a;
    if (body.itemId) {
      const it = items.find((i) => i.id === body.itemId) || fail(404, "Item not found");
      if (alerts.some((x) => x.userId === me.id && x.itemId === it.id)) return json({ ok: true, duplicate: true });
      a = { id: uid("a"), userId: me.id, kind: "item", itemId: it.id, query: it.title, at: now() };
    } else {
      const q = str(body.query, 60); if (q.length < 2) fail(400, "Enter what you are looking for");
      a = { id: uid("a"), userId: me.id, kind: "keyword", query: q, at: now() };
    }
    alerts.push(a); db.touch("alerts");
    return json({ alert: a }, 201);
  }
  if (R("DELETE", "alerts", "*")) {
    needMe();
    const i = alerts.findIndex((a) => a.id === seg[1] && a.userId === me.id);
    if (i >= 0) { alerts.splice(i, 1); db.touch("alerts"); }
    return json({ ok: true });
  }

  // ----- notifications -----
  if (R("GET", "notifications")) { needMe(); return json({ notifications: notes.filter((n) => n.userId === me.id).slice(0, 50) }); }
  if (R("POST", "notifications", "read")) {
    needMe(); notes.forEach((n) => { if (n.userId === me.id) n.read = true; }); db.touch("notifications");
    return json({ ok: true });
  }

  // ----- conversations -----
  const convoView = (c) => {
    const otherId = c.participants.find((p) => p !== me.id);
    const it = items.find((i) => i.id === c.itemId);
    return { id: c.id, lastAt: c.lastAt, lastText: c.lastText, unread: c.unread[me.id] || 0,
      role: it && it.ownerId === me.id ? "lending" : "borrowing",
      other: publicUser(users.find((u) => u.id === otherId), reviews, borrows), item: it ? itemView(it, ctx) : null };
  };
  if (R("GET", "conversations")) {
    needMe();
    return json({ conversations: convos.filter((c) => c.participants.includes(me.id)).sort((a, b) => b.lastAt - a.lastAt).map(convoView) });
  }
  if (R("POST", "conversations")) {
    needMe();
    const it = items.find((i) => i.id === body.itemId && !i.deleted) || fail(404, "Item not found");
    if (it.ownerId === me.id) fail(400, "This is your own item");
    let c = convos.find((x) => x.itemId === it.id && x.participants.includes(me.id) && x.participants.includes(it.ownerId));
    if (!c) { c = { id: uid("c"), itemId: it.id, participants: [me.id, it.ownerId], createdAt: now(), lastAt: now(), lastText: "", unread: {} }; convos.push(c); db.touch("conversations"); }
    return json({ conversation: convoView(c) });
  }
  if (R("GET", "conversations", "*", "messages")) {
    needMe();
    const c = convos.find((x) => x.id === seg[1] && x.participants.includes(me.id)) || fail(404, "Conversation not found");
    if (c.unread[me.id]) { c.unread[me.id] = 0; db.touch("conversations"); }
    const borrow = borrows.filter((b) => b.itemId === c.itemId && c.participants.includes(b.borrowerId) && c.participants.includes(b.ownerId)).sort((a, b) => b.createdAt - a.createdAt)[0];
    return json({ conversation: convoView(c), messages: msgs.filter((m) => m.convoId === c.id), borrow: borrow || null });
  }
  if (R("POST", "conversations", "*", "messages")) {
    needMe();
    const c = convos.find((x) => x.id === seg[1] && x.participants.includes(me.id)) || fail(404, "Conversation not found");
    const text = str(body.text, 1000);
    if (!text) fail(400, "Message is empty");
    const m = { id: uid("m"), convoId: c.id, senderId: me.id, kind: "text", text, at: now() };
    msgs.push(m); c.lastAt = m.at; c.lastText = text;
    const other = c.participants.find((p) => p !== me.id);
    c.unread[other] = (c.unread[other] || 0) + 1;
    db.touch("messages"); db.touch("conversations");
    return json({ message: m }, 201);
  }

  // ----- reports -----
  if (R("POST", "reports")) {
    needMe();
    const target = users.find((u) => u.id === body.userId) || fail(404, "User not found");
    ctx.reports.push({ id: uid("r"), by: me.id, userId: target.id, reason: str(body.reason, 500), at: now() }); db.touch("reports");
    notify(db, notes, me.id, `Thanks. Your report about ${target.name} was received and will be reviewed.`, null);
    return json({ ok: true }, 201);
  }

  // ----- borrows -----
  const borrowView = (b) => ({ ...b, item: (() => { const it = items.find((i) => i.id === b.itemId); return it ? itemView(it, ctx) : null; })(),
    borrower: publicUser(users.find((u) => u.id === b.borrowerId), reviews, borrows), owner: publicUser(users.find((u) => u.id === b.ownerId), reviews, borrows),
    myReview: me ? reviews.find((r) => r.borrowId === b.id && r.fromId === me.id) || null : null });

  if (R("GET", "borrows")) {
    needMe();
    return json({ borrows: borrows.filter((b) => b.borrowerId === me.id || b.ownerId === me.id).sort((a, b) => b.createdAt - a.createdAt).map(borrowView) });
  }
  if (R("GET", "borrows", "*")) {
    needMe();
    const b = borrows.find((x) => x.id === seg[1] && (x.borrowerId === me.id || x.ownerId === me.id)) || fail(404, "Borrow not found");
    return json({ borrow: borrowView(b) });
  }
  if (R("POST", "borrows", "quote")) {
    const q = quote(body, items);
    return json({ quote: q });
  }
  if (R("POST", "borrows")) {
    needMe();
    const it = items.find((i) => i.id === body.itemId && !i.deleted) || fail(404, "Item not found");
    if (it.ownerId === me.id) fail(400, "You can’t borrow your own item");
    if (it.paused) fail(409, "The owner has paused this listing");
    if (borrows.some((b) => b.itemId === it.id && ["accepted", "active", "returned", "disputed"].includes(b.status))) fail(409, "This item is currently borrowed. Set an alert to know when it’s back.");
    if (borrows.some((b) => b.itemId === it.id && b.borrowerId === me.id && b.status === "requested")) fail(409, "You already have a pending request for this item");
    if (!PAY_METHODS.includes(body.payMethod)) fail(400, "Choose a payment method");
    if (body.agree !== true) fail(400, "Please confirm you checked the condition photos");
    const q = quote(body, items);
    const b = { id: uid("b"), itemId: it.id, borrowerId: me.id, ownerId: it.ownerId, start: q.start, end: q.end, days: q.days,
      exchange: q.exchange, payMethod: body.payMethod, fee: q.fee, deposit: q.deposit, serviceFee: q.serviceFee, deliveryFee: q.deliveryFee, total: q.total,
      status: "requested", paymentHeld: true, createdAt: now(), timeline: [{ status: "requested", at: now(), note: `Paid ৳${q.total} by ${body.payMethod} (held by BorrowBox)` }] };
    borrows.push(b); db.touch("borrows");
    const span = `${fmtDate(b.start)}–${fmtDate(b.end)}`;
    addSystemMessage(db, ctx, it.id, me.id, it.ownerId, `Borrow request sent · ${span} · Status: Waiting for owner`);
    notify(db, notes, it.ownerId, `${me.name} wants to borrow “${it.title}” (${span}). Accept or decline.`, "/borrows");
    return json({ borrow: borrowView(b) }, 201);
  }
  if (R("POST", "borrows", "*", "action")) {
    needMe();
    const b = borrows.find((x) => x.id === seg[1] && (x.borrowerId === me.id || x.ownerId === me.id)) || fail(404, "Borrow not found");
    const it = items.find((i) => i.id === b.itemId);
    const isOwner = b.ownerId === me.id, isBorrower = b.borrowerId === me.id;
    const other = isOwner ? b.borrowerId : b.ownerId;
    const a = body.action;
    const step = (status, note, msg) => {
      b.status = status; b.timeline.push({ status, at: now(), note: note || null });
      if (msg) addSystemMessage(db, ctx, b.itemId, b.borrowerId, b.ownerId, msg);
      db.touch("borrows");
    };
    if (a === "accept" && isOwner && b.status === "requested") {
      if (borrows.some((x) => x.id !== b.id && x.itemId === b.itemId && ["accepted", "active", "returned", "disputed"].includes(x.status))) fail(409, "This item is already lent out");
      step("accepted", "Owner accepted", "Owner accepted the request · Next: handover");
      // decline other pending requests for the same item
      for (const x of borrows) if (x.id !== b.id && x.itemId === b.itemId && x.status === "requested") {
        x.status = "declined"; x.paymentHeld = false; x.timeline.push({ status: "declined", at: now(), note: "Item lent to someone else · full refund" });
        notify(db, notes, x.borrowerId, `Your request for “${it?.title}” was declined. ৳${x.total} refunded.`, "/borrows");
      }
      notify(db, notes, other, `${me.name} accepted your request for “${it?.title}”. Arrange the handover in chat.`, "/borrows");
    } else if (a === "decline" && isOwner && b.status === "requested") {
      b.paymentHeld = false; step("declined", "Owner declined · full refund", "Owner declined the request · Full refund issued");
      notify(db, notes, other, `Your request for “${it?.title}” was declined. ৳${b.total} refunded.`, "/borrows");
    } else if (a === "cancel" && isBorrower && ["requested", "accepted"].includes(b.status)) {
      b.paymentHeld = false; step("cancelled", "Cancelled by borrower · full refund", "Borrower cancelled · Full refund issued");
      notify(db, notes, other, `${me.name} cancelled the borrow of “${it?.title}”.`, "/borrows");
    } else if (a === "handover" && b.status === "accepted") {
      b.handedOverAt = now();
      step("active", isOwner ? "Owner confirmed handover" : "Borrower confirmed receipt", "Item handed over · Enjoy, and return it on time!");
      notify(db, notes, other, `Handover of “${it?.title}” confirmed. Due back ${fmtDate(b.end)}.`, "/borrows");
    } else if (a === "return" && isBorrower && b.status === "active") {
      b.returnedAt = now();
      step("returned", "Borrower returned the item", "Item returned · Owner has 48 hours to check the condition");
      notify(db, notes, other, `${me.name} returned “${it?.title}”. Confirm the condition to release the deposit.`, "/borrows");
    } else if (a === "confirm" && isOwner && b.status === "returned") {
      b.depositReleased = true; b.paymentHeld = false; it && (it.borrowCount = (it.borrowCount || 0) + 1); db.touch("items");
      step("completed", "Condition confirmed · deposit released", `Return confirmed · ৳${b.deposit} deposit released`);
      notify(db, notes, other, `Return confirmed. Your ৳${b.deposit} deposit was released. Leave a rating for ${me.name}!`, "/borrows");
      // item-availability alerts
      for (const al of alerts) if (al.kind === "item" && al.itemId === b.itemId) {
        notify(db, notes, al.userId, `“${it?.title}” is available again nearby.`, "/item/" + b.itemId);
      }
    } else if (a === "dispute" && isOwner && b.status === "returned") {
      if (now() - b.returnedAt > DISPUTE_WINDOW_MS) fail(409, "The 48-hour dispute window has closed");
      b.dispute = { reason: str(body.reason, 500) || "Condition issue", at: now() };
      step("disputed", "Owner opened a dispute: " + b.dispute.reason, "Dispute opened · BorrowBox support will review the condition photos");
      notify(db, notes, other, `A dispute was opened about “${it?.title}”: ${b.dispute.reason}`, "/borrows");
    } else if (a === "resolve" && b.status === "disputed") {
      const keep = Math.max(0, Math.min(b.deposit, Math.round(num(body.ownerKeeps) || 0)));
      if (!isOwner) fail(403, "Only the owner can propose a settlement");
      b.settlement = { ownerKeeps: keep, refunded: b.deposit - keep }; b.depositReleased = true; b.paymentHeld = false;
      it && (it.borrowCount = (it.borrowCount || 0) + 1); db.touch("items");
      step("completed", `Dispute settled · owner keeps ৳${keep}, ৳${b.deposit - keep} refunded`, `Dispute settled · ৳${b.deposit - keep} of the deposit refunded`);
      notify(db, notes, other, `Dispute settled: ৳${b.deposit - keep} of your deposit was refunded.`, "/borrows");
    } else {
      fail(409, "That action isn’t possible right now");
    }
    return json({ borrow: borrowView(b) });
  }
  if (R("POST", "borrows", "*", "review")) {
    needMe();
    const b = borrows.find((x) => x.id === seg[1] && (x.borrowerId === me.id || x.ownerId === me.id)) || fail(404, "Borrow not found");
    if (b.status !== "completed") fail(409, "You can rate after the borrow is completed");
    if (reviews.some((r) => r.borrowId === b.id && r.fromId === me.id)) fail(409, "You already rated this borrow");
    const stars = Math.round(num(body.stars));
    if (!(stars >= 1 && stars <= 5)) fail(400, "Choose 1 to 5 stars");
    const toId = b.ownerId === me.id ? b.borrowerId : b.ownerId;
    const r = { id: uid("rv"), borrowId: b.id, fromId: me.id, toId, stars, text: str(body.text, 500), at: now() };
    reviews.push(r); db.touch("reviews");
    notify(db, notes, toId, `${me.name} rated you ${stars}★.`, "/profile");
    return json({ review: r }, 201);
  }

  fail(404, "Not found");
}

function fmtDate(ms) { return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }

function quote(body, items) {
  const it = items.find((i) => i.id === body.itemId && !i.deleted) || fail(404, "Item not found");
  const start = Date.parse(body.start), end = Date.parse(body.end);
  if (!Number.isFinite(start) || !Number.isFinite(end)) fail(400, "Choose borrowing dates");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (start < today.getTime() - DAY) fail(400, "Start date is in the past");
  const days = Math.round((end - start) / DAY) + 1;
  if (days < 1) fail(400, "Return date must be after the start date");
  if (days > 30) fail(400, "You can borrow for up to 30 days");
  const exchange = EXCHANGES.includes(body.exchange) ? body.exchange : "meet";
  if (!it.exchange.includes(exchange)) fail(400, "The owner doesn’t offer that exchange method");
  const fee = it.pricePerDay * days, deliveryFee = exchange === "rider" ? RIDER_FEE : 0;
  return { start, end: end + 20 * 3600 * 1000, days, exchange, fee, deposit: it.deposit, serviceFee: SERVICE_FEE, deliveryFee,
    total: fee + it.deposit + SERVICE_FEE + deliveryFee, pricePerDay: it.pricePerDay };
}

async function validateItem(body, prev, store) {
  const title = str(body.title, 80);
  if (title.length < 3) fail(400, "Give your item a name");
  if (!CATEGORIES.includes(body.category)) fail(400, "Choose a category");
  if (!CONDITIONS.includes(body.condition)) fail(400, "Choose the condition");
  const pricePerDay = Math.round(num(body.pricePerDay)), deposit = Math.round(num(body.deposit));
  if (!(pricePerDay >= 0 && pricePerDay <= 5000)) fail(400, "Price per day must be between ৳0 and ৳5,000");
  if (!(deposit >= 0 && deposit <= 50000)) fail(400, "Deposit must be between ৳0 and ৳50,000");
  const exchange = Array.isArray(body.exchange) ? body.exchange.filter((e) => EXCHANGES.includes(e)) : [];
  if (!exchange.length) fail(400, "Pick at least one exchange method");
  // photos: keep existing URLs, store new data-URL uploads as blobs
  const photos = [];
  for (const p of (Array.isArray(body.photos) ? body.photos : []).slice(0, 4)) {
    if (typeof p !== "string") continue;
    if (p.startsWith("/api/photos/")) { photos.push(p); continue; }
    const m = p.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) continue;
    const buf = Buffer.from(m[2], "base64");
    if (buf.length > 700_000) fail(413, "Each photo must be under 700 KB");
    const id = uid("p");
    await store.setBinary("photo_" + id, { data: buf, type: m[1] });
    photos.push("/api/photos/" + id);
  }
  return { title, category: body.category, condition: body.condition, description: str(body.description, 1000),
    pricePerDay, deposit, exchange, photos, borrowCount: prev.borrowCount || 0, paused: !!prev.paused };
}
