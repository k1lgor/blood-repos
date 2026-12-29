# Performance and Blood feasibility review

Reviewed 29 December 2026 against `3c7fb328e2d1cf2817980d6015440d1ab4693d1a`.
Branch: `perf/stable-layout-and-repository-rows`.

## Decision

Keep the React/Vite frontend and Node API. The measured improvement comes from
stabilizing the loading layout and avoiding work for collapsed repository details.
A Blood implementation has not demonstrated a benefit for this application, so
this branch adds no Blood runtime, compiler dependency, or native/Wasm boundary.

The API gathers data through GitHub HTTP requests, deliberately paced searches,
and bounded concurrency. Its small manifest parser is not an established CPU
bottleneck. The frontend's filtering, counting, and sorting over the fixed
916-repository snapshot took about 0.9 ms without search and 10–13 ms with search
in a local Node microbenchmark (medians of 200 calls per query). These are not
browser timings. Converting that code to Blood would introduce interop and data
conversion work while leaving DOM layout, React rendering, and network waits.
Locale-aware sorting and existing search behavior would also need equivalent
implementations and cross-platform verification.

A Blood port was not implemented or benchmarked. A future CPU-heavy offline index
builder could be evaluated separately. A port
should first establish a hot function and beat the original on equivalent work,
including startup and conversion costs. No such result was found or claimed here.

## Changes

- Render a hidden statistics block while the first snapshot is pending, reserving
  its desktop and mobile line heights instead of inserting the block later.
- Reserve half a viewport for the results area so loading the first list does not
  push the indexing footer out of view.
- Mount row details when their native disclosure is opened, preserving keyboard
  operation while avoiding hidden metadata/topic elements in every closed row.
- Memoize repository rows and keep their topic callback stable, allowing unchanged
  rows to skip parent-driven rerenders.

Search/filter rules, sort order, initial page size, discovery signals, API schema,
cache policy, and refresh behavior are unchanged. No dependencies were added.

## Measured comparison

Both sides used production builds, the same saved public `/api/repos` response
(916 repositories, 774,411 decoded bytes), and a local fixture server. The baseline
build produced the same JavaScript and CSS asset hashes observed in production.
The server delayed the fixture by 1.2 seconds to expose loading transitions and
served compressed responses. Vercel analytics scripts were replaced with empty
scripts in the fixture, and no production refreshes or GitHub gathers were run.

Each viewport had three fresh-context runs per build, interleaved by build.
Chrome used 4× CPU slowdown, 150 ms emulated latency and 200,000 bytes/second
download throughput. Desktop was 1440 × 900; mobile was 390 × 844 at DPR 3.
The table gives medians. These are local lab results, not Speed Insights scores,
real-user percentiles, or a controlled physical-device benchmark.

| Measurement | Desktop baseline | Desktop branch | Mobile baseline | Mobile branch |
|---|---:|---:|---:|---:|
| Load CLS | 0.622 | 0.016 | 0.748 | 0.005 |
| Header-induced dashboard movement | 65.9 px | 0 px | 89.3 px | 0 px |
| Initial DOM elements | 2,562 | 1,766 | 2,562 | 1,766 |
| LCP | 4,708 ms | 4,504 ms | 1,832 ms | 1,676 ms |
| Worst sampled filter/search interaction | 520 ms | 520 ms | 512 ms | 408 ms |
| Longest task during filter/search | 442 ms | 377 ms | 436 ms | 292 ms |

The interaction sample clicked Packages and typed `browser`. The desktop timing
does not support a general interaction-latency improvement. Sample size is small
and host load varied. The strongest evidence is reproducible layout stability and
796 fewer initial DOM elements (31%). Desktop and mobile LCP elements can differ,
so their timings should not be compared to each other as device rankings.

## Validation and remaining work

Both the baseline and final branch passed `npm run typecheck` and `npm run build`.
Browser regression results and raw measurements are saved separately with the local
review artifacts.

The behavior checks compare rendered results with the existing filtering and
sorting contract, including all categories and sort modes, search, language and
star filters, pagination, native keyboard disclosures, topic selection and focus,
and preserving existing data after a failed refresh. Responsive checks cover
320, 360, 375, 390, 720, 768, 1024, and 1440 pixel widths. Hidden placeholder values
match the current summary's number widths so narrow-phone wrapping is reserved
before data arrives.

Expanded details move their rendering cost to the user's first disclosure open;
this intentionally trades eager hidden work for a small on-demand update. Rows
with unopened details no longer expose that hidden metadata to the browser's Find
command; the dashboard search still searches the original repository data. Rows
receive fresh objects when a new snapshot arrives. This does not add a periodic
timer for relative timestamps. The statistics reservation is sized for the current
copy and supported widths; changes to its text, typography, or much larger totals
should be checked for wrapping again.

No production deployment was made, and no prediction is made about the dashboard's
77 desktop or 95 mobile real-experience scores. After a reviewed deployment, compare
real-user scores over a comparable traffic period and repeat browser checks.
