import { profiles, simulate } from "./sim.js";
export const baseline = {
  profile: "education",
  replicas: 3,
  shards: 1,
  cache: true,
  elastic: false,
};
export function scenario(id) {
  return Array.from({ length: 180 }, (_, i) => {
    const event = i >= 45 && i < 110,
      peak = i >= 30 && i < 128;
    const wave =
      Math.sin(i * 0.19) * 170 +
      Math.sin(i * 0.93) * 62 +
      Math.cos(i * 0.33) * 105;
    const rps = Math.round(
      (peak ? 3100 : 950) + wave + (i >= 60 && i < 79 ? 1100 : 0),
    );
    return { rps, fault: event ? id : "none" };
  });
}
export function parseCSV(raw) {
  const [header, ...lines] = raw.trim().split(/\r?\n/);
  if (header.trim() !== "rps,fault" || lines.length < 10 || lines.length > 600)
    throw Error("Use rps,fault with 10–600 one-second rows.");
  return lines.map((l, i) => {
    if (
      !/^\d{1,5},(none|(?:node|cache|db)(?:\+(?:node|cache|db)){0,2})$/.test(
        l.trim(),
      )
    )
      throw Error("Invalid row " + (i + 2));
    const [n, fault] = l.trim().split(",");
    if (new Set(fault.split("+")).size !== fault.split("+").length)
      throw Error("Duplicate fault");
    if (+n > 10000) throw Error("Maximum 10,000 requests/s at row " + (i + 2));
    return { rps: +n, fault };
  });
}
export const csv = (rows) =>
  "rps,fault\n" + rows.map((r) => r.rps + "," + r.fault).join("\n");
export function replay(plan, trace) {
  const [unit, db, hit] = profiles[plan.profile];
  const fixed = simulate(plan, 1).monthly;
  let active = plan.replicas,
    pending = 0,
    ready = -1,
    cool = 0,
    total = 0,
    dropped = 0,
    served = 0,
    peakQueue = 0,
    cost = 0;
  const queue = [],
    rows = [];
  for (const [i, { rps, fault }] of trace.entries()) {
    if (i === ready) {
      active = pending;
      pending = 0;
      cool = 0;
    }
    const live = active - Number(fault.includes("node"));
    const cached =
      plan.cache && !fault.includes("cache")
        ? Math.min(2400, Math.floor(hit * rps))
        : 0;
    const origin = rps - cached;
    const compute = live * unit,
      storage = Math.floor(
        plan.shards * db * (fault.includes("db") ? 0.35 : 1),
      );
    let capacity = Math.min(compute, storage);
    let loss = 0,
      done = cached;
    // A cohort may be served on arrival or during either of the next two ticks.
    while (queue.length && i - queue[0].t > 2) loss += queue.shift().n;
    if (origin) queue.push({ t: i, n: origin });
    for (; capacity && queue.length; ) {
      const used = Math.min(capacity, queue[0].n);
      queue[0].n -= used;
      capacity -= used;
      done += used;
      if (!queue[0].n) queue.shift();
    }
    const backlog = queue.reduce((n, r) => n + r.n, 0);
    peakQueue = Math.max(peakQueue, backlog);
    total += rps;
    served += done;
    dropped += loss;
    cost +=
      fixed +
      (active - plan.replicas) * (plan.profile === "inference" ? 95 : 24);
    rows.push({
      i,
      rps,
      fault,
      live,
      active,
      compute,
      storage,
      cached,
      done,
      loss,
      backlog,
      limit: backlog ? (compute <= storage ? "Compute" : "Storage") : "Clear",
    });
    if (plan.elastic && !pending) {
      const wanted = Math.min(
        12,
        Math.max(
          plan.replicas,
          Math.ceil(origin / (0.8 * unit)) + Number(fault.includes("node")),
        ),
      );
      if (wanted > active) {
        pending = wanted;
        ready = i + 10;
        cool = 0;
      } else if (wanted < active) {
        if (++cool >= 30) {
          active--;
          cool = 0;
        }
      } else cool = 0;
    }
  }
  const waiting = total - dropped - served;
  return {
    plan,
    rows,
    served,
    dropped,
    total,
    waiting,
    peakQueue,
    cost: cost / trace.length,
    success: total ? (100 * served) / total : 100,
  };
}
export function search(trace, budget, profile) {
  let best = null,
    eligible = 0;
  for (let replicas = 1; replicas <= 12; replicas++)
    for (let shards = 1; shards <= 6; shards++)
      for (const cache of [false, true])
        for (const elastic of [false, true]) {
          const x = replay(
            { profile, replicas, shards, cache, elastic },
            trace,
          );
          if (x.cost > budget) continue;
          eligible++;
          if (
            !best ||
            x.served > best.served ||
            (x.served === best.served && x.cost < best.cost)
          )
            best = x;
        }
  return { best, eligible };
}
// Hold arrivals and the baseline policy fixed. Only the injected fault changes.
export function isolate(trace, plan) {
  const normal = replay(
    plan,
    trace.map(({ rps }) => ({ rps, fault: "none" })),
  );
  const affected = replay(plan, trace);
  return {
    normalExpired: normal.dropped,
    affectedExpired: affected.dropped,
    additional: affected.dropped - normal.dropped,
    normalPending: normal.waiting,
    affectedPending: affected.waiting,
  };
}

export function chaotic(trace, options) {
  return trace.map((r, i) => {
    const faults = ["node", "cache", "db"].filter(
      (k) =>
        r.fault.includes(k) ||
        (options[k] && i >= options.start && i < options.end),
    );
    return { ...r, fault: faults.join("+") || "none" };
  });
}
export function regionSplit(rate, offline) {
  const weights = [34, 24, 26, 16].map((n, i) => (i === offline ? 0 : n));
  const sum = weights.reduce((a, b) => a + b);
  let total = 0;
  return weights.map(
    (n) =>
      Math.round((rate * (total += n)) / sum) -
      Math.round((rate * (total - n)) / sum),
  );
}
export function estimate(run, hours, rates) {
  const avg = run.rows.reduce((s, x) => s + x.active, 0) / run.rows.length;
  return ["AWS", "Azure", "GCP"].map((name, i) => ({
    name,
    value: avg * hours * rates[i],
  }));
}
