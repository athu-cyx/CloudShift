export const profiles = {
  streaming: [520, 800, 0.85, "Video catalog", "Object store"],
  commerce: [320, 550, 0.45, "Checkout", "Orders SQL"],
  education: [440, 620, 0.65, "Exam service", "Results SQL"],
  inference: [90, 400, 0.25, "AI workers", "Vector index"],
  social: [380, 700, 0.55, "Feed service", "Post store"],
};
export function simulate(p, load, outage = false) {
  const [unit, db, hit] = profiles[p.profile];
  // A warm cache bypasses both application instances and the store.
  const cached = p.cache ? Math.min(Math.floor(load * hit), 2400) : 0;
  const live = Math.max(0, p.replicas - Number(outage));
  const app = unit * live,
    data = db * p.shards;
  const served = cached + Math.min(load - cached, app, data);
  const bottleneck = app <= data ? "Compute" : "Storage";
  const monthly =
    p.replicas * (p.profile === "inference" ? 95 : 24) +
    p.shards * 40 +
    (p.cache ? 18 : 0) +
    12;
  return {
    load,
    live,
    served,
    cached,
    monthly,
    app,
    data,
    loss: load - served,
    bottleneck,
    success: (100 * served) / load,
  };
}
export function optimize(p, load, outage) {
  const options = [];
  for (let replicas = 1; replicas <= 12; replicas++)
    for (let shards = 1; shards <= 6; shards++)
      for (const cache of [false, true]) {
        const plan = { ...p, replicas, shards, cache };
        options.push({ plan, ...simulate(plan, load, outage) });
      }
  return options.sort((a, b) => a.loss - b.loss || a.monthly - b.monthly)[0];
}
