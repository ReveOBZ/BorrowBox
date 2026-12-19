// Demo data created the first time the API runs on an empty store.
// Demo login: demo@borrowbox.app / demo1234 (other seeded users share the same password).
const BASE = { lat: 23.8223, lng: 90.4276 }; // Kuratoli, Dhaka (near AIUB)
const DAY = 86400000;

function at(km, bearingDeg) {
  const b = (bearingDeg * Math.PI) / 180;
  return { lat: BASE.lat + (km / 111) * Math.cos(b), lng: BASE.lng + (km / (111 * Math.cos((BASE.lat * Math.PI) / 180))) * Math.sin(b) };
}

export function seedData(hashPassword) {
  const t = Date.now();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d0 = today.getTime();
  const { salt, hash } = hashPassword("demo1234");
  const U = (id, name, email, color, area, km, brg, seed, extra = {}) => ({
    id, name, email, salt, hash, avatarColor: color, area, ...at(km, brg), verified: true, verifiedEmail: email,
    createdAt: Date.parse(seed.since || "2025-03-01"), favorites: [], seed, ...extra,
  });
  const users = [
    U("u_demo", "Arif Khan", "demo@borrowbox.app", "#2563eb", "Kuratoli, Dhaka", 0, 0, { since: "2026-01-10" }, { verified: false, verifiedEmail: null, lat: BASE.lat, lng: BASE.lng, bio: "CSE student at AIUB. Happy to lend my gadgets." }),
    U("u_tasnim", "Tasnim Rahman", "tasnim@student.aiub.edu", "#0ea5e9", "Kuratoli, Dhaka", 1.2, 40, { rating: 4.8, ratingCount: 21, borrows: 32, onTime: 98, since: "2025-02-11" }, { bio: "EEE student. My calculators are always charged and clean." }),
    U("u_rafiq", "Rafiq Hasan", "rafiq@student.aiub.edu", "#7c3aed", "Nikunja 2, Dhaka", 0.8, 120, { rating: 4.9, ratingCount: 30, borrows: 41, onTime: 100, since: "2025-01-20" }),
    U("u_nadia", "Nadia Islam", "nadia@student.aiub.edu", "#db2777", "Bashundhara, Dhaka", 1.5, 220, { rating: 4.7, ratingCount: 14, borrows: 19, onTime: 95, since: "2025-05-02" }),
    U("u_kamal", "Kamal Uddin", "kamal@student.aiub.edu", "#ea580c", "Khilkhet, Dhaka", 2.1, 300, { rating: 4.8, ratingCount: 19, borrows: 27, onTime: 96, since: "2025-04-18" }),
    U("u_tariq", "Tariq Mahmud", "tariq@student.aiub.edu", "#059669", "Uttara, Dhaka", 2.8, 0, { rating: 4.6, ratingCount: 9, borrows: 12, onTime: 92, since: "2025-07-30" }),
  ];
  const I = (id, ownerId, title, category, condition, pricePerDay, deposit, km, brg, exchange, description, borrowCount = 0, daysAgo = 1) => ({
    id, ownerId, title, category, condition, pricePerDay, deposit, ...at(km, brg), area: users.find((u) => u.id === ownerId).area,
    exchange, description, photos: [], borrowCount, createdAt: t - daysAgo * DAY,
  });
  const ALL = ["rider", "meet", "public", "pickup"];
  const items = [
    I("i_casio", "u_tasnim", "Casio fx-991EX Scientific Calculator", "calculators", "Like New", 30, 500, 1.2, 40, ALL, "ClassWiz model allowed in most university exams. Battery and solar panel work perfectly. Comes with the hard cover.", 32, 0.2),
    I("i_charger", "u_rafiq", "65W USB-C Laptop Charger", "chargers", "Like New", 40, 800, 0.8, 120, ["meet", "public", "pickup"], "Works with most USB-C laptops and phones. 1.8 m cable.", 41, 0.5),
    I("i_textbook", "u_nadia", "Engineering Mathematics Textbook", "books", "Good", 25, 400, 1.5, 220, ["meet", "public"], "K.A. Stroud, 7th edition. A few highlighted pages, no missing pages.", 19, 1),
    I("i_powerbank", "u_kamal", "20000mAh Power Bank", "powerbanks", "Like New", 50, 1000, 2.1, 300, ALL, "Fast charging, two USB-A and one USB-C port.", 27, 1.5),
    I("i_drill", "u_rafiq", "Bosch Cordless Drill", "tools", "Like New", 150, 3200, 1.8, 160, ["meet", "pickup"], "18V drill with two batteries and a bit set. Perfect for project work.", 12, 2),
    I("i_football", "u_kamal", "Size 5 Match Football", "sports", "Good", 35, 350, 0.8, 330, ["meet", "public"], "Inflated and ready to play.", 9, 2.5),
    I("i_cable", "u_tasnim", "100W Braided USB-C Cable (2m)", "chargers", "Like New", 20, 250, 0.5, 60, ALL, "Supports 100W fast charging and data.", 15, 3),
    I("i_badminton", "u_nadia", "Yonex Badminton Set", "sports", "Good", 80, 1200, 2.4, 250, ["meet", "public"], "Two rackets and a tube of shuttlecocks.", 8, 3),
    I("i_ti84", "u_tariq", "TI-84 Plus Graphing Calculator", "calculators", "Good", 45, 900, 2.8, 0, ["meet", "rider"], "Great for statistics and calculus courses.", 6, 4),
    I("i_arduino", "u_rafiq", "Arduino Uno Starter Kit", "tools", "Good", 60, 1500, 0.8, 120, ["meet", "pickup"], "Uno board, breadboard, sensors, jumper wires and LEDs.", 10, 5),
    I("i_clrs", "u_tasnim", "Introduction to Algorithms (CLRS)", "books", "Good", 30, 600, 1.2, 40, ["meet", "public", "pickup"], "3rd edition hardcover.", 7, 6),
    I("i_multimeter", "u_kamal", "Digital Multimeter", "tools", "Like New", 40, 700, 2.1, 300, ["meet", "public"], "Auto-ranging, with probes and spare battery.", 5, 7),
    I("i_ricecooker", "u_nadia", "1.8L Rice Cooker", "household", "Good", 50, 1000, 1.5, 220, ["meet", "rider"], "Clean and working, ideal for hostel events.", 4, 8),
    I("i_bat", "u_tariq", "English Willow Cricket Bat", "sports", "Good", 70, 1500, 2.8, 0, ["meet", "public"], "Knocked in and oiled. Short handle.", 11, 9),
    I("i_mouse", "u_demo", "Logitech Wireless Mouse", "household", "Like New", 15, 300, 0, 0, ["meet", "public", "pickup"], "Silent clicks, includes the USB receiver.", 2, 3),
  ];
  const tl = (status, offset, note) => ({ status, at: t + offset, note: note || null });
  const borrows = [
    { id: "b_pb", itemId: "i_powerbank", borrowerId: "u_tariq", ownerId: "u_kamal", start: d0 - 2 * DAY, end: d0 + 3 * DAY + 20 * 3600000, days: 6,
      exchange: "meet", payMethod: "bkash", fee: 300, deposit: 1000, serviceFee: 10, deliveryFee: 0, total: 1310, status: "active", paymentHeld: true,
      createdAt: t - 3 * DAY, handedOverAt: t - 2 * DAY, timeline: [tl("requested", -3 * DAY), tl("accepted", -2.9 * DAY), tl("active", -2 * DAY)] },
    { id: "b_bad", itemId: "i_badminton", borrowerId: "u_rafiq", ownerId: "u_nadia", start: d0 - DAY, end: d0 + 5 * DAY + 20 * 3600000, days: 7,
      exchange: "public", payMethod: "nagad", fee: 560, deposit: 1200, serviceFee: 10, deliveryFee: 0, total: 1770, status: "active", paymentHeld: true,
      createdAt: t - 2 * DAY, handedOverAt: t - DAY, timeline: [tl("requested", -2 * DAY), tl("accepted", -1.9 * DAY), tl("active", -DAY)] },
    { id: "b_casio", itemId: "i_casio", borrowerId: "u_demo", ownerId: "u_tasnim", start: d0 + DAY, end: d0 + 3 * DAY + 20 * 3600000, days: 3,
      exchange: "meet", payMethod: "bkash", fee: 90, deposit: 500, serviceFee: 10, deliveryFee: 0, total: 600, status: "requested", paymentHeld: true,
      createdAt: t - 3600000 * 2, timeline: [tl("requested", -3600000 * 2, "Paid ৳600 by bkash (held by BorrowBox)")] },
    { id: "b_mouse", itemId: "i_mouse", borrowerId: "u_nadia", ownerId: "u_demo", start: d0 + DAY, end: d0 + 2 * DAY + 20 * 3600000, days: 2,
      exchange: "public", payMethod: "nagad", fee: 30, deposit: 300, serviceFee: 10, deliveryFee: 0, total: 340, status: "requested", paymentHeld: true,
      createdAt: t - 3600000, timeline: [tl("requested", -3600000, "Paid ৳340 by nagad (held by BorrowBox)")] },
    { id: "b_book", itemId: "i_textbook", borrowerId: "u_demo", ownerId: "u_nadia", start: d0 - 9 * DAY, end: d0 - 5 * DAY + 20 * 3600000, days: 5,
      exchange: "meet", payMethod: "rocket", fee: 125, deposit: 400, serviceFee: 10, deliveryFee: 0, total: 535, status: "completed", paymentHeld: false, depositReleased: true,
      createdAt: t - 10 * DAY, handedOverAt: t - 9 * DAY, returnedAt: t - 5.2 * DAY,
      timeline: [tl("requested", -10 * DAY), tl("accepted", -9.8 * DAY), tl("active", -9 * DAY), tl("returned", -5.2 * DAY), tl("completed", -5 * DAY, "Condition confirmed · deposit released")] },
  ];
  const conversations = [], messages = [];
  const convo = (id, itemId, a, b, list, unreadFor) => {
    const c = { id, itemId, participants: [a, b], createdAt: t - DAY, lastAt: 0, lastText: "", unread: {} };
    list.forEach(([who, text, ago, kind]) => {
      const m = { id: id + "_" + messages.length, convoId: id, senderId: kind === "system" ? null : who, kind: kind || "text", text, at: t - ago };
      messages.push(m); c.lastAt = m.at; c.lastText = text;
    });
    if (unreadFor) c.unread[unreadFor[0]] = unreadFor[1];
    conversations.push(c);
  };
  const H = 3600000;
  convo("c_tasnim", "i_casio", "u_demo", "u_tasnim", [
    ["u_demo", "Hi Tasnim! Is your Casio fx-991EX available tomorrow for my engineering exam?", 2.4 * H],
    ["u_tasnim", "Yes, it’s available! Battery and display are both in great shape.", 2.3 * H],
    ["u_demo", "Awesome, thank you! Can we meet at the main university gate around 9:00 AM?", 2.1 * H],
    [null, "Borrow request sent · Status: Waiting for owner", 2 * H, "system"],
    ["u_tasnim", "Yes, it’s available! Battery is full too 🙂", 1.5 * H],
  ], ["u_demo", 2]);
  convo("c_rafiq", "i_charger", "u_demo", "u_rafiq", [
    ["u_demo", "Is the charger free this weekend?", 26 * H],
    ["u_rafiq", "65W charger is ready at gate 2 whenever you need it.", 25 * H],
  ], ["u_demo", 1]);
  convo("c_nadia", "i_textbook", "u_demo", "u_nadia", [
    ["u_demo", "Returning the book today, thanks so much!", 5.3 * DAY],
    [null, "Return confirmed · ৳400 deposit released", 5 * DAY, "system"],
    ["u_nadia", "Returned on time, thank you!", 5 * DAY - H],
  ]);
  convo("c_tariq", "i_bat", "u_demo", "u_tariq", [
    ["u_demo", "Could I see the bat before borrowing?", 7 * DAY],
    ["u_tariq", "Sure. Bat oiled and packed.", 7 * DAY - H],
  ]);
  convo("c_mouse", "i_mouse", "u_nadia", "u_demo", [
    ["u_nadia", "Hi Arif, could I borrow your mouse for a two-day lab?", 1.2 * H],
    [null, "Borrow request sent · Status: Waiting for owner", H, "system"],
  ], ["u_demo", 1]);
  const notifications = [
    { id: "n_1", userId: "u_demo", text: "Nadia Islam wants to borrow “Logitech Wireless Mouse”. Accept or decline.", link: "/borrows", at: t - H, read: false },
    { id: "n_2", userId: "u_demo", text: "Welcome to BorrowBox! Verify your university email to get the Verified ID badge.", link: "/profile", at: t - 3 * DAY, read: false },
  ];
  return { users, items, conversations, messages, borrows, reviews: [], notifications, alerts: [], reports: [] };
}
