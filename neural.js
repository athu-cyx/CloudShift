import M from "./weights.js";
const dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0);
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const argmax = (x) => x.indexOf(Math.max(...x));
export function classify(text) {
  const input = M.idf.map(() => 0);
  for (const w of text.toLowerCase().match(/[a-z0-9]+/g) || [])
    if (Object.hasOwn(M.vocab, w)) input[M.vocab[w]]++;
  const x = input.map((n, i) => (n ? (1 + Math.log(n)) * M.idf[i] : 0));
  const norm = Math.hypot(...x);
  if (!norm) return "help";
  const scores = M.coef.map((row, i) => dot(row, x) / norm + M.bias[i]);
  return M.classes[argmax(scores)];
}
// PyTorch GRU gate order: reset, update, candidate. No remote inference.
export function decode(tag) {
  const [embed, W, U, B, D, V, C] = M.weights;
  const n = V[0].length,
    context = M.tags.map((t) => +(t === tag)),
    tokens = [];
  let h = new Array(n).fill(0),
    word = "<start>";
  for (let step = 0; step < 44; step++) {
    const input = embed[M.words.indexOf(word)].concat(context);
    const a = W.map((r, i) => dot(r, input) + B[i]),
      b = U.map((r, i) => dot(r, h) + D[i]);
    h = h.map((v, i) => {
      const r = sigmoid(a[i] + b[i]),
        z = sigmoid(a[i + n] + b[i + n]);
      return z * v + (1 - z) * Math.tanh(a[i + 2 * n] + r * b[i + 2 * n]);
    });
    word = M.words[argmax(V.map((r, i) => dot(r, h) + C[i]))];
    if (word === "<end>") return tokens.join(" ").replace(/ ([.,])/g, "$1");
    tokens.push(word);
  }
  throw Error("Incomplete generation");
}
export function answer(question, state, previous) {
  const { a, b, evidence, pos, prices, budget } = state;
  const numeric = question.match(
    /(?:\$|under |budget |below |within |limit )\s*(\d{1,6})/i,
  );
  let intent = classify(question);
  if (numeric && (!/cost|bill/i.test(question) || previous === "fix"))
    intent = "fix";
  if (
    intent === "help" &&
    previous &&
    /^(why|explain|and|more|aur)/i.test(question)
  )
    intent = previous === "fix" ? "why" : previous;
  const cap = numeric ? +numeric[1] : budget;
  const now = b.rows[pos],
    first = a.rows.find((r) => r.backlog),
    expiry = a.rows.find((r) => r.loss);
  const stamp = (r) =>
    r
      ? new Date(r.i * 1000).toISOString().slice(14, 19)
      : "no point in this trace";
  const pct = (v) => v.success.toFixed(2) + "%",
    usd = (v) => "$" + v.toFixed(2);
  const price = [...prices].sort((x, y) => x.value - y.value)[0];
  const vars = {
    base: pct(a),
    rate: pct(b),
    old: a.dropped,
    loss: b.dropped,
    pending: b.waiting,
    first: stamp(first),
    expiry: stamp(expiry),
    limit: first
      ? first.limit + " capacity was lower than demand"
      : "All arrivals fit",
    time: stamp(now),
    load: now.rps,
    online: now.live,
    queue: now.backlog,
    budget: usd(cap),
    cost: usd(b.cost),
    diff: usd(Math.abs(b.cost - budget)),
    vendor: price.name,
    price: usd(price.value),
    clean: evidence.normalExpired,
    floor: b.plan.replicas,
    hits: b.rows.reduce((n, r) => n + r.cached, 0),
  };
  let tags = [intent];
  if (intent === "fix") {
    const best = state.best;
    if (!best) tags = ["poor"];
    else
      Object.assign(vars, {
        rep: best.plan.replicas,
        sh: best.plan.shards,
        policy:
          (best.plan.cache ? "cache on" : "cache off") +
          (best.plan.elastic ? " with autoscaling" : " with fixed capacity"),
        best: pct(best),
        bill: usd(best.cost),
      });
  }
  if (intent === "why") tags.push(first ? first.limit.toLowerCase() : "clear");
  if (intent === "cost") tags.push(b.cost > budget ? "over" : "under");
  if (intent === "cache") vars.uncached = pct(state.uncached);
  const message = tags
    .map(decode)
    .join(" ")
    .replace(/@(\w+)/g, (_, key) => String(vars[key]));
  return { message, intent, cap };
}
