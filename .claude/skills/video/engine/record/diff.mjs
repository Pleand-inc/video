// Finds what two rows have in common: the longest run that both share, then the same to the left and to the right of it.
// It gives the answers of Python's difflib.SequenceMatcher without its junk rule, which the records were made with before.
export class Matcher {
  constructor(a, b) {
    this.a = [...a];
    this.b = [...b];
    this.places = new Map(); // what stands in b -> where
    this.b.forEach((x, j) => { if (this.places.has(x)) this.places.get(x).push(j); else this.places.set(x, [j]); });
  }

  longest(fromA, toA, fromB, toB) {
    let best = [fromA, fromB, 0], runs = new Map(); // runs: end in b -> length of the run that ends there
    for (let i = fromA; i < toA; i++) {
      const next = new Map();
      for (const j of this.places.get(this.a[i]) ?? []) {
        if (j < fromB) continue;
        if (j >= toB) break;
        const n = (runs.get(j - 1) ?? 0) + 1;
        next.set(j, n);
        if (n > best[2]) best = [i - n + 1, j - n + 1, n];
      }
      runs = next;
    }
    return best;
  }

  blocks() {
    const open = [[0, this.a.length, 0, this.b.length]], found = [];
    while (open.length) {
      const [fromA, toA, fromB, toB] = open.pop(), [i, j, n] = this.longest(fromA, toA, fromB, toB);
      if (!n) continue;
      found.push([i, j, n]);
      if (fromA < i && fromB < j) open.push([fromA, i, fromB, j]);
      if (i + n < toA && j + n < toB) open.push([i + n, toA, j + n, toB]);
    }
    const joined = [];
    for (const [i, j, n] of found.sort((x, y) => x[0] - y[0])) {
      const last = joined.at(-1);
      if (last && last[0] + last[2] === i && last[1] + last[2] === j) last[2] += n; else joined.push([i, j, n]);
    }
    return [...joined, [this.a.length, this.b.length, 0]];
  }

  // { same, a: [from, to], b: [from, to] } from the first to the last place.
  steps() {
    let i = 0, j = 0;
    const out = [];
    for (const [a, b, n] of this.blocks()) {
      if (i < a || j < b) out.push({ same: false, a: [i, a], b: [j, b] });
      i = a + n; j = b + n;
      if (n) out.push({ same: true, a: [a, i], b: [b, j] });
    }
    return out;
  }

  // 1 when both are the same, 0 when they share nothing.
  ratio() {
    const length = this.a.length + this.b.length;
    return length ? 2 * this.blocks().reduce((sum, [, , n]) => sum + n, 0) / length : 1;
  }
}
