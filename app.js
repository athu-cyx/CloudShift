import {ready,suggest} from "./planner.js";
import { updateScene } from "./scene.js?v=6";
import { simulate, optimize, profiles } from "./sim.js";
const $ = (id) => document.getElementById(id);
let base,
  plan,
  mode,
  load = 1400,
  outage = false,
  initialLoad = load,
  previous;
const media = matchMedia("(max-width:620px)"),
  still = matchMedia("(prefers-reduced-motion:reduce)");
const fmt = (n) => n.toLocaleString("en-US");
function graph(r) {
  const compact = media.matches;
  const [unit, db, hit, api, store] = profiles[plan.profile];
  const green = "#baff75",
    blue = "#81ccff",
    red = "#ff927e",
    dim = "#688294";
  const nodes = compact
    ? [
        [89, 63],
        [291, 63],
        [291, 221],
        [89, 221],
      ]
    : [
        [84, 160],
        [261, 160],
        [438, 160],
        [615, 160],
      ];
  const names = ["Clients", plan.cache ? "Edge cache" : "Gateway", api, store];
  const stats = [
    fmt(load) + " req/s",
    fmt(r.cached) + " hits/s",
    r.live + " / " + plan.replicas + " online",
    plan.shards + " shard" + (plan.shards === 1 ? "" : "s"),
  ];
  const icons = [
    "M-13 -11h26v17h-26z M0 6v5M-7 11H7",
    "M-13 0L0 -12 13 0 0 12Z M-13 6L0 18 13 6",
    "M-13 -12h26v9h-26z M-13 3h26v9h-26z M-8 -8h2 M-8 8h2",
    "M-12 -9a12 4 0 0 0 24 0a12 4 0 0 0 -24 0v18a12 4 0 0 0 24 0v-18 M-12 0a12 4 0 0 0 24 0",
  ];
  const colors = [
    blue,
    plan.cache ? green : dim,
    outage || load - r.cached > r.app ? red : blue,
    Math.min(r.app, load - r.cached) > r.data ? red : green,
  ];
  const svg = $("graph");
  svg.setAttribute("viewBox", compact ? "0 0 380 290" : "0 0 700 330");
  let out = "";
  nodes.slice(1).forEach(([x, y], i) => {
    const [a, b] = nodes[i],
      path = "M" + a + " " + b + "L" + x + " " + y;
    const flow = [load, load - r.cached, Math.min(load - r.cached, r.app)][i];
    out += '<path d="' + path + '" stroke="#435c57" stroke-width="2"/>';
    if (flow && !still.matches)
      for (let k = 0; k < 3; k++)
        out +=
          '<circle r="3" fill="' +
          colors[i + 1] +
          '"><animateMotion path="' +
          path +
          '" dur="' +
          (1.9 - Math.min(1, flow / 2000)) +
          's" begin="-' +
          k * 0.37 +
          's" repeatCount="indefinite"/></circle>';
  });
  nodes.forEach(([x, y], i) => {
    const c = colors[i];
    out +=
      '<g transform="translate(' +
      x +
      " " +
      y +
      ')" text-anchor="middle"><rect x="-68" y="-56" width="136" height="112" rx="15" fill="#142824" stroke="' +
      c +
      '" stroke-opacity=".65"/><path transform="translate(0 -25)" d="' +
      icons[i] +
      '" fill="none" stroke="' +
      c +
      '" stroke-width="2" stroke-linejoin="round"/><text y="14" fill="white" font-size="15" font-weight="bold">' +
      names[i] +
      '</text><text y="36" font-size="13" fill="' +
      c +
      '">' +
      stats[i] +
      "</text></g>";
  });
  // Only static labels, bounded numeric values and internal SVG paths are rendered here.
  svg.innerHTML = out;
  updateScene({
    stats,
    colors,
    names,
    r,
    replicas: plan.replicas,
    shards: plan.shards,
    outage,
  });
}
function render() {
  const r = simulate(plan, load, outage);
  $("title").textContent = plan.title;
  $("state").textContent = r.loss
    ? "● OVERLOAD"
    : outage
      ? "● DEGRADED"
      : "● HEALTHY";
  $("state").classList.toggle("bad", !!r.loss || outage);
  $("num").textContent = fmt(load);
  $("rep").textContent = plan.replicas;
  $("sha").textContent = plan.shards;
  $("cache").checked = plan.cache;
  $("load").value = load;
  for (const k of ["replicas", "shards"]) $(k).value = plan[k];
  $("outage").setAttribute("aria-pressed", String(outage));
  $("outage").textContent = outage ? "Restore node" : "Disable 1 node";
  $("served").textContent = fmt(r.served);
  $("loss").textContent = fmt(r.loss);
  $("success").textContent = r.success.toFixed(1) + "%";
  $("price").textContent = "$" + fmt(r.monthly);
  $("loss").classList.toggle("bad", !!r.loss);
  $("source").textContent =
    { demo: "PRESET", device:"DEVICE",ollama: "OLLAMA", openai: "OPENAI" }[mode] +
    " / INITIAL PLAN";
  $("reason").textContent = base.reason;
  $("review").textContent =
    (r.loss
      ? r.bottleneck +
        " limits throughput. " +
        (r.bottleneck === "Compute"
          ? "Add replicas or restore a node. "
          : "Add a shard. ")
      : "All requests fit the current model. ") +
    fmt(r.cached) +
    " cached reads/s. Origin capacity is " +
    fmt(Math.min(r.app, r.data)) +
    " requests/s.";
  $("delta").textContent = previous
    ? "Before → after optimization: " +
      previous.success.toFixed(1) +
      "% → " +
      r.success.toFixed(1) +
      "% served, $" +
      previous.monthly +
      " → $" +
      r.monthly +
      "/mo."
    : "";
  const [unit, db, hit] = profiles[plan.profile];
  $("math").textContent =
    "Each live replica serves " +
    unit +
    " requests/s. Each shard handles " +
    db +
    "/s. Cache serves up to " +
    Math.round(hit * 100) +
    "% of traffic, capped at 2,400/s. Origin throughput is the smaller of compute and storage capacity. Monthly units: $12 gateway, $18 cache, $40/shard and $" +
    (plan.profile === "inference" ? 95 : 24) +
    "/replica, including disabled replicas.";
  graph(r);
}
function reset() {
  previous = null;
  plan = { ...base };
  load = initialLoad;
  outage = false;
  render();
}
async function build(demo) {
  const prompt = $("idea").value.trim();
  if (!prompt) return;
  const requested = load;
  $("generate").disabled = true;
  document
    .querySelectorAll(".examples button")
    .forEach((b) => (b.disabled = true));
  $("notice").textContent = "Designing architecture…";
  try {
    const result=await suggest(prompt,requested,!demo&&canAI)
    base = result.plan;
    mode = result.mode;
    initialLoad = requested;
    reset();
    $("notice").textContent =
      mode === "demo"
        ? "Preset simulation · Rule-based starting plan. Try a traffic spike, then optimize."
        : mode +
          " generated this starting plan. Performance and costs are simulated.";
  } catch (e) {
    $("notice").textContent = e.message + " Previous plan retained.";
  } finally {
    $("generate").disabled = false;
    document
      .querySelectorAll(".examples button")
      .forEach((b) => (b.disabled = false));
  }
}
document.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  build(false);
};
document.querySelectorAll(".examples button").forEach(
  (b) =>
    (b.onclick = () => {
      $("idea").value = b.textContent;
      build(true);
    }),
);
for (const key of ["load", "replicas", "shards", "cache"])
  $(key).oninput = (e) => {
    previous = null;
    if (key === "load") load = +e.target.value;
    else plan[key] = key === "cache" ? e.target.checked : +e.target.value;
    render();
  };
$("reset").onclick = reset;
$("spike").onclick = () => {
  previous = null;
  load = Math.min(5000, load * 3);
  render();
};
$("outage").onclick = () => {
  previous = null;
  outage = !outage;
  render();
};
$("balance").onclick = () => {
  previous = simulate(plan, load, outage);
  plan = optimize(plan, load, outage).plan;
  render();
};
$("export").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          {
            simulation: true,
            mode,
            base,
            initialLoad,
            plan,
            outage,
            previous,
            result: simulate(plan, load, outage),
            assumptions: $("math").textContent,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
  );
  a.download = "cloudshift-report.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
for (const q of [media, still]) q.onchange = () => plan && render();
let canAI=await ready();
document.querySelector("main").inert = true;
await build(true);
document.querySelector("main").inert = false;
$("generate").textContent=canAI?"Generate on device ↗":"Build preset ↗"
$("notice").textContent=canAI?"Preset loaded · Submit for on-device AI.":"Preset mode · Keyword rules run in your browser."
