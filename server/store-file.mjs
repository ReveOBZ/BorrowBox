// File-based store for local development (data lives in ./.data)
import fs from "node:fs";
import path from "node:path";

const DIR = path.resolve(".data");
fs.mkdirSync(DIR, { recursive: true });
const file = (k) => path.join(DIR, k.replace(/[^a-z0-9_]/gi, "_"));

export const fileStore = {
  async get(k) { try { return JSON.parse(fs.readFileSync(file(k) + ".json", "utf8")); } catch { return null; } },
  async set(k, v) { fs.writeFileSync(file(k) + ".json", JSON.stringify(v)); },
  async getBinary(k) {
    try { return { data: fs.readFileSync(file(k) + ".bin"), type: fs.readFileSync(file(k) + ".type", "utf8") }; } catch { return null; }
  },
  async setBinary(k, { data, type }) { fs.writeFileSync(file(k) + ".bin", data); fs.writeFileSync(file(k) + ".type", type); },
};

