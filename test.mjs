import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baseline,
  replay,
  search,
  isolate,
  scenario,
  parseCSV,
  csv,
  chaotic,
  estimate,
  regionSplit,
} from "./engine.js";
import { classify, decode, answer } from "./neural.js";
import M from "./weights.js";
const original = scenario("db"),
  trace = chaotic(original, { node: true, cache: true, start: 60, end: 95 }),
  a = replay(baseline, original),
  b = search(original, 310, "education").best;
test("original model still reproducible", () => {
  assert.equal(a.dropped, 84729);
  assert.equal(b.dropped, 12481);
  assert.equal(b.cost, 302);
});
test("faults overlap and clear", () => {
  assert.equal(original[67].fault, "db");
  assert.equal(trace[67].fault, "node+cache+db");
  assert.equal(trace[95].fault, "db");
  const r = replay(baseline, trace).rows[67];
  assert.deepEqual([r.live, r.cached, r.storage], [2, 0, 217]);
});
test("CSV round trip", () => {
  assert.deepEqual(parseCSV(csv(trace)), trace);
  assert.throws(() => parseCSV(csv(trace).replace("node+cache", "node+node")));
});
test("conservation across every second", () => {
  let n = 0;
  for (const r of replay(baseline, trace).rows) {
    n += r.rps - r.done - r.loss;
    assert.equal(r.backlog, n);
  }
});
test("routing conserves all demand", () => {
  for (let n = 0; n <= 10000; n += 7)
    for (let i = -1; i < 4; i++) {
      let shares = regionSplit(n, i);
      assert.equal(
        shares.reduce((x, y) => x + y),
        n,
      );
      if (i >= 0) assert.equal(shares[i], 0);
    }
});
test("compute pricing", () =>
  assert.equal(estimate(a, 10, [1, 2, 3])[2].value, 90));
test("budget bounds", () =>
  assert.equal(search(trace, 1, "education").best, null));
test("sequence decoder completes every topic", () => {
  for (const tag of M.tags) assert.ok(decode(tag).endsWith("."));
});
for (const [q, k] of [
  ["why did the queue form", "why"],
  ["current load now", "now"],
  ["cloud costs", "cost"],
  ["how do I fix it", "fix"],
  ["what if no fault", "fault"],
  ["abhi kya hai", "now"],
  ["cache benefit", "cache"],
  ["compare plans", "compare"],
  ["scaling delay", "scale"],
])
  test(q, () => assert.equal(classify(q), k));
test("answers grounded with the actual budget", () => {
  const r = answer("best plan under $310", {
    a,
    b,
    best: b,
    pos: 0,
    budget: 310,
    prices: estimate(b, 730, [1, 2, 3]),
    evidence: isolate(original, baseline),
  });
  assert.match(r.message, /96.92%/);
  assert.match(r.message, /302.00/);
  assert.doesNotMatch(r.message, /undefined|@/);
});
