# Contributing to Blood Repos 🩸

Thanks for helping improve [bloodrepos.dev](https://bloodrepos.dev/) — the
dashboard and index of the Blood ecosystem on GitHub. Bug reports, fixes,
design improvements and new sorting/filtering ideas are all welcome.

## How a repository ends up in the index

There is no single perfect signal for "this is a Blood project", so the
index combines several — and treats them as signals, not proof:

- **Verified root manifest** — a `package.blood` and/or `workspace.blood`
  in the repository root is the strongest signal, and it's what earns a
  repo its manifest badge. This check is root-only on purpose: it keeps
  the badge meaningful and unambiguous.
- **The `blood` topic** — discovery only, and noisy. Not every repo
  carrying the topic is actually Blood-related, so topic candidates are
  validated for `**/package.blood`, `**/workspace.blood` or `**/*.blood`
  evidence; topic-only false positives are removed and never indexed.
- **No star minimum** — brand-new 0-star projects match on any signal
  above; stars never gate inclusion.
- **Blood code** — a `package.blood` / `workspace.blood` manifest in a
  subdirectory, or `.blood` files anywhere in the repo. Discovery uses
  code-search sweeps partitioned by common subdirectory names (GitHub caps
  search at 1,000 results per query) plus git-tree verification.
- **"In Blood" / "to Blood" phrases** — weaker description phrases that
  only surface candidates; a repo still needs verified Blood code
  evidence to get in, so medical/metaphor noise stays out.
- **Blood tooling** — some genuine ecosystem projects contain no `.blood`
  files at all while their whole purpose is connected to the language —
  editors, converters, formatters, bindings, dashboards like this one.
  Those belong in the ecosystem too, even if they never earn a badge.

So if a Blood project is missing from the index, first check the easy
wins: a root or subdirectory manifest, or `.blood` files, get a repo
picked up automatically on the next refresh (the `blood` topic helps it
be discovered, but evidence is what gets it indexed). If it still doesn't fit — a tool with
no `.blood` files at all, or a quiet repo the recency sweeps haven't
reached — open an issue explaining how it connects to Blood, and curated
additions will be considered case by case. The same goes for a repo that
is in the index but clearly isn't Blood-related: tell us, and it will be
looked at.

## Getting started

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/k1lgor/blood-repos.git
cd blood-repos
npm ci
npm run dev
```

`npm run dev` serves the frontend and the real `/api/repos` handler together
on http://localhost:5173, exactly like production on Vercel. The first data
gather can take 15–30 seconds; after that the snapshot is cached.

### Optional: GITHUB_TOKEN

Without a token, GitHub repository search allows 10 requests/minute per IP;
with one, 30/minute (code search stays at 10/minute even with a token).
Create a fine-grained token with **no repository permissions**
(public read only) and put it in `.env.local` (gitignored) — see
`.env.example`. Never commit a token.

## Before you open a pull request

- Run `npm run build` — it typechecks and builds; both must pass.
- Keep the change focused. One fix or feature per PR is much easier to review
  than a bundle.
- For UI changes, include before/after screenshots (desktop and mobile if
  layout is affected). The design follows
  [blood-lang.org](https://blood-lang.org/): dark layout, Anton + OpenMono
  typography.
- Don't change the inclusion signals, the root-only manifest badge, the
  discovery searches, or the caching behaviour without discussing it in an
  issue first — those are the product, not implementation details.
- New dependencies need a reason in the PR description. Small and focused
  beats convenient.

## Commit messages

This repo uses [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(ui): match dashboard to blood-lang.org design
fix(api): skip private repos during gather
docs(readme): update live badge
```

`feat:`, `fix:`, `docs:`, `chore:` with a scope where useful.

## Pull requests

- Branch from `main`, describe what changed and why, and link any related
  issue.
- Preview deployments for forks need maintainer authorization on Vercel, so a
  preview link may not appear right away — screenshots in the PR help a lot.
- Merges are squash merges to `main`, which auto-deploys to
  [bloodrepos.dev](https://bloodrepos.dev/).

## Reporting bugs

Open an issue with what you expected, what happened instead, and — for data
problems — the repository name, whether it has the `blood` topic and/or a
root manifest, where its `.blood` files live if it has any, and how it
connects to Blood if that isn't obvious. That usually explains a missing
or extra entry.

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](LICENSE).
