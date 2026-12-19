// Netlify Function: every /api/* request lands here.
// Data is kept in Netlify Blobs (built into every Netlify site, no setup needed).
import { getStore } from "@netlify/blobs";
import { handle } from "../../server/app.mjs";

function blobStore() {
  const s = getStore({ name: "borrowbox", consistency: "strong" });
  return {
    get: (key) => s.get(key, { type: "json" }),
    set: (key, value) => s.setJSON(key, value),
    async getBinary(key) {
      const r = await s.getWithMetadata(key, { type: "arrayBuffer" });
      return r ? { data: r.data, type: r.metadata?.type } : null;
    },
    setBinary: (key, { data, type }) => s.set(key, data, { metadata: { type } }),
  };
}

export default async (request) => handle(request, blobStore());

export const config = { path: "/api/*" };
