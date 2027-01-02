// Each range is inclusive. Keep the queue beside the index so failed runs
// never advance the cursor. GitHub only exposes pages 1–10 of 100 results.
export interface Range {
  query: string;
  from: number;
  to: number;
  page: number;
}

const queries = [
  "topic:blood-lang", "topic:blood", "topic:blood-language",
  '"in Blood" in:description', '"to Blood" in:description',
  '"package.blood" in:readme', '"workspace.blood" in:readme',
];
const day = 86_400_000;
const date = (n: number) => new Date(n * day).toISOString().slice(0, 10);

export function nextRange(queue: Range[], now: number) {
  if (!queue.length) {
    for (const query of queries) {
      queue.push({ query, from: Date.UTC(2008, 0, 1) / day, to: Math.floor(now / day), page: 1 });
    }
  }
  const range = queue.shift()!;
  const q = `${range.query} created:${date(range.from)}..${date(range.to)}`;
  return { range, q };
}

export function advance(queue: Range[], range: Range, total: number) {
  const { from, to, page } = range;
  if (total > 1000 && from < to) {
    const mid = Math.floor((from + to) / 2);
    queue.push({ ...range, from: mid + 1, page: 1 }, { ...range, to: mid, page: 1 });
  } else if (page * 100 < Math.min(total, 1000)) {
    queue.push({ ...range, page: page + 1 });
  }
}
