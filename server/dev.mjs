// Local API server for development: `npm run dev:api` (then `npm run dev` in another terminal).
// Stores data as files in ./.data so you can test without Netlify.
import http from "node:http";
import { handle } from "./app.mjs";
import { fileStore } from "./store-file.mjs";

const PORT = process.env.PORT || 8787;
http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request("http://localhost" + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
  const response = await handle(request, fileStore);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => console.log(`BorrowBox API on http://localhost:${PORT}`));
