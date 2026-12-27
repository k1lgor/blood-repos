/**
 * Local dev server: Vite in middleware mode + the real /api/repos handler,
 * so `npm run dev` serves frontend and API together on one port, exactly
 * like Vercel will. Run via tsx (see package.json "dev" script).
 */
import { createServer } from "node:http";
import { createServer as createViteServer } from "vite";
import handler from "../api/repos.js";

const port = Number(process.env.PORT ?? 5173);

const vite = await createViteServer({
  server: { middlewareMode: true },
  appType: "spa",
});

const server = createServer((req, res) => {
  if (req.url?.startsWith("/api/repos")) {
    void handler(req, res);
    return;
  }
  vite.middlewares(req, res, () => {
    res.statusCode = 404;
    res.end("Not found");
  });
});

server.listen(port, () => {
  console.log(`\n  blood-repos dev server`);
  console.log(`  ➜  Local:   http://localhost:${port}/`);
  console.log(`  ➜  API:     http://localhost:${port}/api/repos\n`);
});
