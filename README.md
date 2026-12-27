# blood-repos 🩸

A bloody-themed dashboard of the [Blood](https://github.com/topics/blood) ecosystem on GitHub —
the standalone, GitHub Pages twin of Plamen's Muse Blood dashboard. Same look, same data rules,
same sorting; this one runs entirely in the visitor's browser.

**Live:** https://k1lgor.github.io/blood-repos/ (deployed by GitHub Actions on every push to `main`)

The `blood` topic is noisy — plenty of repos carry the tag without being Blood projects at all.
This dashboard cross-checks the tag against reality: a repo only earns its manifest badge if it
actually ships a Blood manifest in its root.

## What it shows

- **Headline stats**: total `topic:blood` repos on GitHub (with how many were gathered here),
  verified root `package.blood` count, verified root `workspace.blood` count, repos stored
  (with stars-in-view), plus top-8 clickable language pills
- **Candidates** gathered from 10 GitHub searches, merged and deduplicated by repo id:
  - `topic:blood` by stars, forks, recent updates, and newest in the last 180 days
  - `"package.blood" in:readme` and `"workspace.blood" in:readme` by stars and updates
    (README-mention totals are shown in the footer)
  - `topic:blood-lang` and `topic:blood-language` by stars
- **Set filters**: All / `topic:blood` / `package.blood` / `workspace.blood` /
  topic + manifest (topic **and** a verified root manifest), each with counts
- **More filters**: text search (name, owner, description, topics, workspace members),
  language (with counts), minimum stars, hide forks (off by default),
  hide archived (on by default)
- **Sorting**: stars, forks, watchers, open issues, size, stars + forks, recently pushed,
  recently updated, newest created, name, owner — ascending or descending, with quick-sort buttons
- **Per repo** (flat rows, no cards): rank, linked `owner/repo`, badges
  (red `topic:blood`, amber `package.blood ✓`, violet `workspace.blood ✓`), description,
  compact stars/forks/watchers/issues, language, fresh-push relative time, created date,
  size, license, manifest links, workspace members, and clickable topic chips
- Pagination: 60 rows at a time, "Show 60 more"

## How detection works (root-only rule)

For every candidate repo, the dashboard checks exactly two root paths:

```
HEAD https://raw.githubusercontent.com/{owner}/{repo}/HEAD/package.blood
GET  https://raw.githubusercontent.com/{owner}/{repo}/HEAD/workspace.blood
```

- `200` → the manifest exists in the repo root, badge earned
- `404` → no root manifest
- Anything else (throttling, network hiccup) is retried; if it stays inconclusive, the
  previous cached verdict is kept instead of flipping to "no"

**Subdirectories are deliberately not checked.** A `package.blood` buried in a subfolder does
not count — root `package.blood` or root `workspace.blood` only. Workspace members are parsed
from `workspace.blood` for display and search only; their manifests are never checked.
A repo is kept only if it carries the `blood` topic **or** a verified root manifest.

Checks run with limited concurrency (12 at a time) so the raw CDN doesn't get hammered.

## Running it

No build step, no dependencies — one `index.html` with inline CSS/JS
(plus Google Fonts for the bloody typography: Nosifer on the headline's "Blood",
Cinzel headings/numbers, Spectral body, IBM Plex Mono repo data; light bone theme with a
dark variant via `prefers-color-scheme`).

- **Locally**: just open `index.html` in a browser, or serve the folder with any static server:

  ```sh
  python3 -m http.server 8000
  # then open http://localhost:8000
  ```

- **GitHub Pages**: `.github/workflows/pages.yml` deploys `index.html` on every push to `main`
  (and via manual dispatch). Note that Pages availability for private repos depends on your
  GitHub plan.

Everything runs client-side in the visitor's browser — there is no backend and no token.

## Rate limits & caching

GitHub's unauthenticated Search API allows **10 searches per minute** per IP. A full refresh
uses exactly 10 searches, paced ~1.2s apart, with backoff on `403`/`429`. Partial failures are
tolerated — you get everything that did come back, with a banner saying so. If the limit is
fully exhausted, the dashboard says so clearly (including when it resets) and keeps showing
the previous data.

Results are cached in `localStorage` (`blood-repos-cache-v2`) for **6 hours**, so reloads don't
burn rate limit. The **Refresh** button forces a fresh pull; a failed refresh never blanks
the dashboard.
