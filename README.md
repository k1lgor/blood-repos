# blood-repos 🩸

A bloody-themed dashboard of the [Blood](https://github.com/topics/blood) ecosystem on GitHub.

The `blood` topic is noisy — plenty of repos carry the tag without being Blood projects at all.
This dashboard cross-checks the tag against reality: a repo only earns its manifest badge if it
actually ships a Blood manifest in its root.

This is the multi-file Vercel version (Vite + React + TypeScript frontend, serverless API),
ported from the original single-file dashboard.

## Architecture

```
index.html              Vite entry page
src/
  main.tsx              React root
  App.tsx               State, data loading, page composition
  theme.css             Bloody theme (light bone default, dark via prefers-color-scheme)
  components/           Header, BloodDrips, StatStrip, LanguagePills,
                        Controls, RepoRow, Footer
  lib/
    types.ts            Repo / Totals / Snapshot (shared with the API)
    format.ts           Number/date/size/language-color formatting
    filtering.ts        Pure filter/sort/search logic
api/
  repos.ts              GET /api/repos — cached snapshot, ?refresh=1 forces regather
  _lib/gather.ts        GitHub discovery + root-manifest verification
server/dev.ts           Local dev server (Vite middleware + the real API handler)
vercel.json             Vite framework, function duration, daily cron refresh
```

### Data flow

1. `GET /api/repos` gathers candidates server-side from 10 GitHub searches:
   `topic:blood` (stars/forks/updated/newest-180d), `"package.blood" in:readme` and
   `"workspace.blood" in:readme` (stars/updated), `topic:blood-lang`, `topic:blood-language`.
2. Candidates are deduplicated by repo id, then verified: **root-only** checks for
   `package.blood` (HEAD) and `workspace.blood` (GET + workspace-member parsing) via
   `raw.githubusercontent.com`. Subdirectories are deliberately not checked.
3. Only repos with the `blood` topic or a verified root manifest are kept.
4. The snapshot is cached in memory per warm instance (6h TTL) and at the CDN via
   `Cache-Control: s-maxage=21600, stale-while-revalidate=86400`. A daily Vercel cron
   hits `/api/repos?refresh=1`. Forced refreshes are rate-guarded to once per 5 minutes.
5. The frontend only fetches `/api/repos` — visitors never burn GitHub rate limits.

Partial search failures are tolerated (warnings are returned in the snapshot);
inconclusive manifest checks keep their previous verdict.

## Local development

```bash
npm install
npm run dev        # http://localhost:5173/  (frontend + /api/repos together)
```

`npm run dev` runs `server/dev.ts` via tsx: Vite in middleware mode for the frontend,
with `/api/repos` mounted from the exact same handler Vercel runs. No `vercel dev` needed.

Other scripts: `npm run build`, `npm run preview`, `npm run typecheck`.

### Optional: GITHUB_TOKEN

Without a token, GitHub search allows 10 requests/minute per IP; with one, 30/minute.
Create a fine-grained token with **no repository permissions** (public read only) and set:

```bash
# .env.local (gitignored) for local dev, or Vercel project env vars in production
GITHUB_TOKEN=github_pat_...
```

See `.env.example`. The token is only used server-side in `api/_lib/gather.ts`.

## Deploying to Vercel

1. Import this repo in Vercel (framework preset: Vite — `vercel.json` already declares it).
2. Optionally add the `GITHUB_TOKEN` environment variable.
3. Deploy. `api/repos.ts` becomes a Node serverless function (60s max duration);
   the daily cron in `vercel.json` (`0 6 * * *` UTC) refreshes the snapshot.
   Cron jobs on the Hobby plan run once per day, which matches this schedule.

Note: the in-memory cache is per warm instance — cold starts regather (paced searches
plus manifest checks, roughly 15–30s without a token). CDN caching means most visitors
never wait for that.

## The root-only rule

A manifest badge is earned only by `package.blood` and/or `workspace.blood` verified in
the repo root. Workspace members are parsed for display and search only; member
subdirectories are never checked for manifests.
