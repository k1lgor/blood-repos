# Blood Repos 🩸 — Blood Language GitHub Dashboard & Package Index

[![Live on Vercel](https://img.shields.io/badge/live-bloodrepos.dev-8f0f1d)](https://bloodrepos.dev/)
[![GitHub stars](https://img.shields.io/github/stars/k1lgor/blood-repos?style=flat&color=b3122a)](https://github.com/k1lgor/blood-repos/stargazers)
[![Built with Vite + React + TypeScript](https://img.shields.io/badge/Vite%20%2B%20React%20%2B%20TypeScript-0c0406)](https://bloodrepos.dev/)

**Live dashboard: [bloodrepos.dev](https://bloodrepos.dev/)**

**Blood Repos** is a bloody-themed dashboard and index of the
[Blood programming language](https://github.com/topics/blood) ecosystem on GitHub.
It discovers repositories through GitHub topic search (`topic:blood`, `topic:blood-lang`,
`topic:blood-language`), README mentions of `package.blood` / `workspace.blood`,
"in Blood" / "to Blood" description phrases
(kept only when verified Blood code backs them up), and code-search sweeps for
manifests and `.blood`
files anywhere in a repo, then cross-checks every candidate against reality: a repo
only earns its manifest badge if a verified `package.blood` and/or `workspace.blood`
manifest actually exists in the repository root. The `blood` topic alone is noisy —
plenty of repos carry the tag without being Blood projects at all — so topic
search is discovery only: every candidate must show evidence
(`**/package.blood`, `**/workspace.blood` or `**/*.blood`) to be indexed,
and topic-only false positives are removed.

![Blood Repos — Blood language GitHub dashboard](public/og.png)

## Features

- **Verified Blood manifests** — root-only `package.blood` and `workspace.blood` checks
  earn a repo its manifest badge, with workspace members parsed for display. The badge
  is deliberately strict; ecosystem projects without a root manifest are a separate
  question (see [How a repository ends up in the index](#how-a-repository-ends-up-in-the-index)).
- **GitHub discovery** — server-side GitHub searches across `topic:blood`,
  `topic:blood-lang`, `topic:blood-language`, `package.blood` / `workspace.blood`
  README mentions and `"to Blood"` / `"in Blood"`
  `in:description` phrase searches (paginated, no star minimum; the phrases
  only discover candidates — verified Blood code decides), plus partitioned,
  rotating code-search sweeps for subdirectory manifests and `.blood` files,
  merged and deduplicated.
- **Rich sorting** — stars, forks, watchers, open issues, repository size, stars + forks,
  recently pushed, recently updated, newest created, name and owner, either direction,
  plus one-click quick sorts (top starred, fresh pushes, newest, most forked).
- **Filtering & search** — repo-set filters (all / topic:blood / package.blood /
  workspace.blood / topic + manifest / Blood code), full-text search over name, description, topics and
  workspace members, language filter with counts, minimum-stars presets, hide
  forks/archived toggles.
- **Responsive dashboard** — expandable repository details and a dark layout based on
  [blood-lang.org](https://blood-lang.org/). Anton and OpenMono are served locally
  with their OFL licenses in `public/fonts/`.
- **Server-side data pipeline** — a Vercel serverless function gathers and caches the
  snapshot (6-hour CDN cache + daily cron refresh), so visitors never burn GitHub API
  rate limits. The raw snapshot is public JSON at
  [`/api/repos`](https://bloodrepos.dev/api/repos).

## Tech stack

Vite + React + TypeScript frontend, a Node serverless API (`api/repos.ts`) on Vercel,
GitHub Search + raw-content APIs as the data source. No database — the gathered snapshot
uses Vercel Runtime Cache, warm instance memory and the CDN.

## Architecture

```
index.html              Vite entry page (SEO meta, Open Graph, JSON-LD, noscript fallback)
public/                 og.png, favicon/icons, robots.txt, sitemap.xml, web manifest
src/
  main.tsx              React root
  App.tsx               State, data loading, page composition
  theme.css             Dashboard layout, typography and theme
  components/           Header, StatStrip, LanguagePills,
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

1. `GET /api/repos` gathers candidates server-side from GitHub searches:
   `topic:blood` (stars/forks/updated/newest-180d), `"package.blood" in:readme` and
   `"workspace.blood" in:readme` (stars/updated), `topic:blood-lang`,
   `topic:blood-language`, and phrase searches (`"to Blood"` / `"in Blood"`,
   both `in:description`, paginated by stars, run first) — plus, when
   `GITHUB_TOKEN` is set, code-search sweeps (`filename:package.blood`,
   `filename:workspace.blood`, `extension:blood`, most recently indexed first).
   GitHub caps every search at its first 1,000 results while the
   `package.blood` pool alone is ~18k files, so manifest sweeps are also
   partitioned by common subdirectory names (`path:app`, `path:examples`, …),
   each partition getting its own 1,000-result window; partitions rotate per
   6-hour slot within a bounded call budget (at most 18 repository searches
   and 8 code searches per refresh — repository search allows 30/min
   authenticated, but code search is its own bucket at only 10/min), and
   previously found Blood-code repos are carried over
   between rotations.
2. Candidates are deduplicated by repo id, then verified: **root-only** checks for
   `package.blood` (HEAD) and `workspace.blood` (GET + workspace-member parsing) via
   `raw.githubusercontent.com`, and — with a token — a recursive git-tree check for
   subdirectory manifests and `.blood` files (previous verdicts are reused when a
   repo hasn't been pushed to since). The manifest badge is root-only on purpose, so
   it stays meaningful and unambiguous.
3. Repos are kept on evidence only — a verified root manifest, a subdirectory
   manifest, or any `.blood` files. The `blood` topic and "in Blood" / "to Blood"
   phrases are discovery signals only; they surface candidates for the
   verification in step 2 but never keep a repo on their own, so topic-only
   false positives are removed. No star minimum: brand-new 0-star projects
   match too.
4. Only warning-free gathers replace the saved index. The CDN caches clean responses
   for the remainder of the six-hour window with up to 24 hours of stale revalidation. A daily Vercel cron
   hits `/api/repos?refresh=1`. Forced refreshes are rate-guarded to once per 5 minutes.
5. The frontend only fetches `/api/repos` — visitors never burn GitHub rate limits.

On warnings or errors, serve the previous clean index with its original timestamp
and a warning. These responses bypass the CDN. The next request after five minutes
retries on that instance. Without a saved index, production returns an uncached 503.
Local and preview builds can show partial data for development without a token.
Inconclusive manifest checks keep their previous verdict.

## Local development

```bash
npm install
npm run dev        # http://localhost:5173/  (frontend + /api/repos together)
```

`npm run dev` runs `server/dev.ts` via tsx: Vite in middleware mode for the frontend,
with `/api/repos` mounted from the exact same handler Vercel runs. No `vercel dev` needed.

Other scripts: `npm run build`, `npm run preview`, `npm run typecheck`.

### GITHUB_TOKEN (optional locally)

Without a token, GitHub repository search allows 10 requests/minute per IP; with
one, 30/minute. Code search is a separate, tighter bucket: 10/minute even with a
token, which is why the sweeps are budgeted to at most 8 calls per refresh.
The token also enables the code-search sweeps and git-tree verification (code search
requires authentication); without it those signals are skipped gracefully and the
only root-manifest evidence can keep a repo (topic/phrase candidates without
a root manifest drop, since subdirectory/`.blood` evidence needs the token).
Create a fine-grained token with **no repository permissions** (public read only) and set:

```bash
# .env.local (gitignored) for local dev, or Vercel project env vars in production
GITHUB_TOKEN=github_pat_...
```

See `.env.example`. The token is only used server-side in `api/_lib/gather.ts`.

## Deploying to Vercel

1. Import this repo in Vercel (framework preset: Vite — `vercel.json` already declares it).
2. Add the production `GITHUB_TOKEN` environment variable.
3. Deploy. `api/repos.ts` becomes a Node serverless function (60s max duration);
   the daily cron in `vercel.json` (`0 6 * * *` UTC) refreshes the snapshot.
   Cron jobs on the Hobby plan run once per day, which matches this schedule.

Vercel Runtime Cache can reuse a successful gather across cold starts in the same
region. Entries can be evicted. A cold cache needs a successful gather to populate it.
Configure GITHUB_TOKEN in production because missing credentials produce warnings.

## How a repository ends up in the index

There is no single perfect signal for "this is a Blood project", so the index
combines several discovery signals — but evidence decides inclusion. A verified
root `package.blood` and/or `workspace.blood` is the strongest signal and earns
the manifest badge; that check is root-only on purpose. The `blood` topic is
useful for discovery but noisy — not every repo carrying it is actually
Blood-related — so every topic candidate is validated for
`**/package.blood`, `**/workspace.blood` or `**/*.blood`, and topic-only
false positives are removed. A repo also gets in
by keeping a `package.blood` /
`workspace.blood` manifest in a subdirectory, or by containing `.blood` files at
all — with no star minimum, so newly created projects are not filtered out. The
code-search sweeps behind the subdirectory/`.blood`-file signals work around
GitHub's 1,000-result search cap with rotating subdirectory partitions, and
"in Blood" / "to Blood" description phrases feed candidates into git-tree
verification — but a quiet repo in an unusual directory layout can still be
missed until a rotation or a push surfaces it.

Some genuine ecosystem projects still fit no signal neatly: no `.blood` files at
all while the project's whole purpose is connected to the language (editors,
converters, bindings, dashboards). Those belong in the ecosystem too, even
without a manifest badge. If a Blood
project is missing from the index — or a listed repo clearly isn't Blood-related —
open an issue; curated additions and removals are considered case by case. See
[CONTRIBUTING.md](CONTRIBUTING.md) for details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) — including how repositories end up
in the index, and what to do if a Blood project is missing from it.

## License

[MIT](LICENSE) © k1lgor. The gathered repository data comes from the public
GitHub API and belongs to its respective owners. Fonts are licensed separately
under the OFL — see `public/fonts/`.
