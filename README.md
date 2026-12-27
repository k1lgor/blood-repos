# blood-repos 🩸

A bloody-themed dashboard of the [Blood](https://github.com/topics/blood) ecosystem on GitHub.

**Live:** https://k1lgor.github.io/blood-repos/ (deployed by GitHub Actions on every push to `main`)

The `blood` topic is noisy — plenty of repos carry the tag without being Blood projects at all.
This dashboard cross-checks the tag against reality: a repo only earns its badge if it actually
ships a Blood manifest in its root.

## What it shows

- **Candidates** gathered from GitHub search:
  - `topic:blood` — top results by stars, forks, recent updates, and newest creation
  - `topic:blood-lang` and `topic:blood-language` — top results by stars
  - All merged and deduplicated by `owner/repo`
- **Stats**: repos gathered, total `topic:blood` repos on GitHub, and how many gathered repos
  have a root `package.blood` / `workspace.blood`
- **Filters**: set chips (All / `topic:blood` / `package.blood` / `workspace.blood` /
  Both manifests), text search, language, minimum stars, hide forks, hide archived
- **Sorting**: stars, forks, watchers, open issues, size, stars + forks, recently pushed,
  recently updated, newest created, name, owner — ascending or descending
- **Per repo**: avatar, linked `owner/repo`, description, language, stars/forks/watchers/issues,
  size, pushed/created dates, topics, and manifest badges linking straight to the file

## How detection works (root-only rule)

For every candidate repo, the dashboard sends a `HEAD` request to:

```
https://raw.githubusercontent.com/{owner}/{repo}/{default_branch}/package.blood
https://raw.githubusercontent.com/{owner}/{repo}/{default_branch}/workspace.blood
```

- `200` → the manifest exists in the repo root, badge earned
- `404` → no root manifest
- Anything else (throttling, network hiccup) is retried a couple of times before giving up

**Subdirectories are deliberately not checked.** A `package.blood` buried in a subfolder does
not count — root `package.blood` or root `workspace.blood` only. Workspace-style repos are
covered by their root `workspace.blood`.

Checks run with limited concurrency (8 at a time) so the raw CDN doesn't get hammered.

## Running it

No build step, no dependencies — it's one `index.html` with inline CSS/JS
(plus Google Fonts for the bloody typography).

- **Locally**: just open `index.html` in a browser, or serve the folder with any static server:

  ```sh
  python3 -m http.server 8000
  # then open http://localhost:8000
  ```

- **GitHub Pages**: enable Pages for this repo (Settings → Pages → deploy from branch, root
  folder) and it works as-is. Note that Pages availability for private repos depends on your
  GitHub plan.

Everything runs client-side in the visitor's browser — there is no backend and no token.

## Rate limits & caching

GitHub's unauthenticated Search API allows **10 searches per minute** per IP. A full refresh
uses 6 searches, spaced out to stay polite. If the limit is exhausted, the dashboard says so
clearly (including when it resets) and keeps showing any cached data.

Results are cached in `localStorage` for **6 hours**, so reloads don't burn rate limit.
The **Refresh** button forces a fresh pull.

## Theme

Near-black maroon, crimson accents, blood dripping from the header, and appropriately
unhinged fonts: Nosifer for the BLOOD headline, Cinzel for headings and numbers,
Spectral for body text, IBM Plex Mono for repo data.
