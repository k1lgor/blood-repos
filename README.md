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
- **Published index** — GitHub Actions updates the registry every six hours.
  The dashboard reads [the latest snapshot](https://bloodrepos.dev/api/repos).
  Refresh checks for a newer publication without launching a search.

## Architecture

The Vite and React dashboard uses a read-only Node endpoint on Vercel.
The scheduled job and the dashboard share the TypeScript snapshot format.

1. The **Publish Blood index** workflow loads the last published index and search
   queue from the `blood-index` branch. On the first run it uses the bundled
   `registry/` seed. The seed contains the 1,033 repos published on January 2,
   2027 at 14:44 UTC plus `its-ernest/redd`, verified separately against its
   root manifest and recursive tree.
2. `api/_lib/gather.ts` runs up to 23 repository and 8 code searches before
   retries. It checks recent creations and the description phrase "for Blood"
   on the blood-lang topic. Four searches advance the saved queue of topic,
   README and phrase queries. Ranges over 1,000 matches split into smaller
   creation dates. Each page holds up to 100 matches. A single day with over
   1,000 matches still exceeds GitHub's limit. Search rankings can shift.
3. Repository IDs deduplicate candidates. New and changed projects are checked
   for manifests and code. Previously verified unchanged projects reuse their
   evidence for up to a week between checks. Each run also revisits up to 100
   projects missing from search results. Metadata failures and inconclusive
   tree reads preserve previous evidence. Deleted or private repositories and
   confirmed negatives leave the index. The remaining core quota limits tree
   and metadata requests, so discovery is progressive and coverage varies.
4. A failed or incomplete search aborts publication. A successful run commits
   `index.json` and `state.json` together on the data branch. The workflow never
   pushes generated updates to main. Check the Actions log for publication errors.
5. `api/repos.ts` reads the public branch via raw GitHub. Normal responses use
   a five-minute CDN cache. `?refresh=1` skips that cache, but raw GitHub may
   briefly lag behind a publish. A failed read returns a warning and the latest
   warm copy or bundled seed with `no-store`. The seed can be older than the
   current registry.

## Local development

Use Node.js 24 and npm.

```bash
npm ci
npm run dev
npm run typecheck
node --import tsx --test tests/index.test.mjs
npm run build
```

Open http://localhost:5173. No GitHub token is needed to serve the dashboard.
To exercise discovery separately, set a public-read-only token in the shell as
`GITHUB_TOKEN` and run `node --import tsx server/publish.ts` in a disposable
checkout. This replaces the two local registry files on success.

## Deployment

Deploy main to Vercel with the Vite preset. No Vercel cron or storage service
is needed. Enable GitHub Actions and allow the workflow to write the
`blood-index` branch. The workflow runs on relevant changes to main, every
six hours, or manually on main. It defaults to the Actions token. If code
search is unavailable or the core quota is too low, configure an Actions
secret named `BLOOD_SEARCH_TOKEN` with public read access only.
Check the first successful publication and compare its timestamp with
`/api/repos?refresh=1`.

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
