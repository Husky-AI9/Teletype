// Character error rate for the modem lab (design.md, Decision 8).

/** Levenshtein edit distance (insert, delete, substitute; each costs 1). */
export function levenshtein(a: string, b: string): number {
  const x = [...a], y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}

/** Edit distance divided by the sent length. An empty sent text scores 0 only against an empty result. */
export function cer(sent: string, received: string): number {
  const n = [...sent].length;
  if (n === 0) return received.length === 0 ? 0 : 1;
  return levenshtein(sent, received) / n;
}
