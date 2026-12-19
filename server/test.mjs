// End-to-end API test against an in-memory store: `npm test`
import assert from "node:assert/strict";
import { handle } from "./app.mjs";

const mem = new Map();
const store = {
  get: async (k) => (mem.has(k) ? structuredClone(mem.get(k)) : null),
  set: async (k, v) => { mem.set(k, structuredClone(v)); },
  getBinary: async (k) => mem.get(k) || null,
  setBinary: async (k, v) => { mem.set(k, v); },
};
async function api(method, path, body, token) {
  const r = await handle(new Request("http://x/api" + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), store);
  const data = await r.json().catch(() => ({}));
  return { status: r.status, ...data };
}
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

let r = await api("GET", "/items");
assert.equal(r.status, 200); assert.ok(r.items.length >= 10, "seeded items");
assert.equal(r.items.find((i) => i.id === "i_powerbank").available, false, "power bank is borrowed");

// auth
r = await api("POST", "/auth/login", { email: "demo@borrowbox.app", password: "wrong" }); assert.equal(r.status, 401);
const demo = (await api("POST", "/auth/login", { email: "demo@borrowbox.app", password: "demo1234" })).token; assert.ok(demo);
const tasnim = (await api("POST", "/auth/login", { email: "tasnim@student.aiub.edu", password: "demo1234" })).token;
r = await api("POST", "/auth/signup", { name: "New User", email: "new@x.com", password: "secret1" }); assert.equal(r.status, 201);
const newbie = r.token;
r = await api("POST", "/auth/signup", { name: "Dup", email: "new@x.com", password: "secret1" }); assert.equal(r.status, 409);
r = await api("GET", "/me", null, newbie); assert.equal(r.user.name, "New User"); assert.equal(r.unreadNotes, 1);
r = await api("POST", "/me/verify", { email: "someone@gmail.com" }, newbie); assert.equal(r.status, 400);
r = await api("POST", "/me/verify", { email: "new@student.aiub.edu" }, newbie); assert.equal(r.user.verified, true);

// list an item with a photo
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
r = await api("POST", "/items", { title: "Desk Lamp", category: "household", condition: "Good", pricePerDay: 20, deposit: 200, exchange: ["meet"], photos: [png] }, newbie);
assert.equal(r.status, 201); const lamp = r.item; assert.ok(lamp.photos[0].startsWith("/api/photos/"));
const photo = await handle(new Request("http://x" + lamp.photos[0]), store); assert.equal(photo.status, 200);

// keyword alert fires on new listing
await api("POST", "/alerts", { query: "lamp" }, demo);
await api("POST", "/items", { title: "Reading Lamp", category: "household", condition: "Good", pricePerDay: 10, deposit: 100, exchange: ["meet"] }, newbie);
r = await api("GET", "/notifications", null, demo); assert.ok(r.notifications.some((n) => n.text.includes("Reading Lamp")));

// borrow flow: demo borrows the lamp
r = await api("POST", "/borrows/quote", { itemId: lamp.id, start: day(1), end: day(3), exchange: "meet" });
assert.equal(r.quote.days, 3); assert.equal(r.quote.total, 20 * 3 + 200 + 10);
r = await api("POST", "/borrows", { itemId: lamp.id, start: day(1), end: day(3), exchange: "rider", payMethod: "bkash", agree: true }, demo);
assert.equal(r.status, 400, "rider not offered");
r = await api("POST", "/borrows", { itemId: lamp.id, start: day(1), end: day(3), exchange: "meet", payMethod: "bkash", agree: true }, demo);
assert.equal(r.status, 201); const bid = r.borrow.id; assert.equal(r.borrow.status, "requested");
r = await api("POST", `/borrows/${bid}/action`, { action: "accept" }, demo); assert.equal(r.status, 409, "borrower cannot accept");
r = await api("POST", `/borrows/${bid}/action`, { action: "accept" }, newbie); assert.equal(r.borrow.status, "accepted");
r = await api("GET", "/items/" + lamp.id); assert.equal(r.item.available, false);
r = await api("POST", `/borrows/${bid}/action`, { action: "handover" }, demo); assert.equal(r.borrow.status, "active");
r = await api("POST", `/borrows/${bid}/action`, { action: "return" }, demo); assert.equal(r.borrow.status, "returned");
r = await api("POST", `/borrows/${bid}/review`, { stars: 5 }, demo); assert.equal(r.status, 409, "no rating before completion");
r = await api("POST", `/borrows/${bid}/action`, { action: "dispute", reason: "Scratch on base" }, newbie); assert.equal(r.borrow.status, "disputed");
r = await api("POST", `/borrows/${bid}/action`, { action: "resolve", ownerKeeps: 50 }, newbie);
assert.equal(r.borrow.status, "completed"); assert.equal(r.borrow.settlement.refunded, 150);
r = await api("POST", `/borrows/${bid}/review`, { stars: 4, text: "Nice" }, demo); assert.equal(r.status, 201);
r = await api("POST", `/borrows/${bid}/review`, { stars: 4 }, demo); assert.equal(r.status, 409);
r = await api("GET", "/items/" + lamp.id); assert.equal(r.item.available, true); assert.equal(r.item.owner.rating, 4);

// seeded flow: Tasnim accepts demo's Casio request, chat works
r = await api("POST", "/borrows/b_casio/action", { action: "accept" }, tasnim); assert.equal(r.borrow.status, "accepted");
r = await api("GET", "/conversations", null, demo); const c = r.conversations.find((x) => x.item?.id === "i_casio"); assert.ok(c);
r = await api("POST", `/conversations/${c.id}/messages`, { text: "See you at 9!" }, demo); assert.equal(r.status, 201);
r = await api("GET", `/conversations/${c.id}/messages`, null, tasnim); assert.ok(r.messages.some((m) => m.text === "See you at 9!")); assert.equal(r.borrow.status, "accepted");
r = await api("GET", `/conversations/${c.id}/messages`, null, newbie); assert.equal(r.status, 404, "outsiders can't read chats");

// owner can't delete an item with open borrow
r = await api("DELETE", "/items/i_casio", null, tasnim); assert.equal(r.status, 409);
r = await api("GET", "/users/u_tasnim"); assert.equal(r.user.ratingCount, 21);

console.log("All API tests passed ✔");
