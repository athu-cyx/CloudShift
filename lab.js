import { ready, suggest } from "./planner.js";
import {
  chaotic,
  isolate,
  baseline,
  scenario,
  replay,
  search,
  parseCSV,
  csv,
} from "./engine.js?v=5";
import { controls, paint, frame, solve, updateBase } from "./console.js?v=6";
const $ = (id) => document.getElementById(id),
  fmt = (n) => n.toLocaleString("en-US"),
  money = (n) => "$" + n.toFixed(2),
  time = (i) =>
    String(Math.floor(i / 60)).padStart(2, "0") +
    ":" +
    String(i % 60).padStart(2, "0");
let evidence,
  pendingPaint = 0;
let trace = scenario("db"),
  plan = { ...baseline, shards: 3, elastic: true },
  a,
  b,
  pos = 67,
  speed = 4,
  timer,
  mode = "demo",
  generation = 0,
  measurement = null;
const names = {
  education: "Results day",
  commerce: "Flash sale",
  inference: "Inference rush",
  streaming: "Premiere night",
  social: "Viral post",
};
const faults = {
  db: "Storage at 35%",
  cache: "Edge offline",
  node: "One replica down",
  none: "Normal",
};
function faultName(s) {
  return s
    .split("+")
    .map((f) => faults[f])
    .join(" + ");
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("runmap").textContent = "▷ Replay";
  $("play").textContent = "▷ Play";
}
function seek(n) {
  pos = Math.max(0, Math.min(trace.length - 1, n));
  $("scrub").value = pos;
  $("time").textContent = time(pos) + " / " + time(trace.length - 1);
  const x = a.rows[pos],
    y = b.rows[pos];
  $("strip").innerHTML = [
    ["Fault", faultName(x.fault)],
    ["Baseline queue", fmt(x.backlog)],
    ["Plan queue", fmt(y.backlog)],
    ["Plan replicas", y.live + " / " + y.active + " online"],
  ]
    .map(([k, v]) => "<span>" + k + "<b>" + v + "</b></span>")
    .join("");
  frame(x, y, pos, !!timer);
  const cursor = $("cursor");
  if (cursor)
    cursor.setAttribute(
      "transform",
      "translate(" + cursor.dataset.step * pos + ",0)",
    );
}
function chart() {
  if (!a) return;
  const w = $("chart").clientWidth,
    h = w < 460 ? 200 : 246,
    L = 43,
    R = w - 7,
    H = h - 29,
    dx = (R - L) / (trace.length - 1);
  const series = [
    a.rows.map((x) => x.rps),
    a.rows.map((x) => x.done),
    b.rows.map((x) => x.done),
  ];
  const max = Math.ceil(Math.max(1, ...series.flat()) / 400) * 400;
  const y = (n) => H - ((H - 16) * n) / max,
    X = (i) => L + i * dx;
  let html =
    '<svg role="img" aria-label="Incoming requests and completions per second" viewBox="0 0 ' +
    w +
    " " +
    h +
    '"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#ff7841" stop-opacity=".25"/><stop offset="1" stop-color="#ff7841" stop-opacity=".01"/></linearGradient></defs>';
  for (let i = 0; i <= 4; i++) {
    const value = (i * max) / 4;
    html +=
      '<path stroke="#ffffff14" d="M' +
      L +
      " " +
      y(value) +
      "H" +
      R +
      '"/><text x="0" y="' +
      (y(value) + 4) +
      '">' +
      value +
      "</text>";
    const t = Math.round((i * (trace.length - 1)) / 4);
    html +=
      '<text x="' +
      (X(t) - (i === 4 ? 34 : 14)) +
      '" y="' +
      (h - 6) +
      '">' +
      time(t) +
      "</text>";
  }
  trace.forEach((r, i) => {
    if (r.fault !== "none")
      html +=
        '<rect x="' +
        (X(i) - dx / 2) +
        '" y="10" height="' +
        (H - 10) +
        '" width="' +
        dx +
        '" fill="#ff784119"/>';
  });
  for (const i of [1, 2, 0]) {
    const line = series[i]
      .map((v, j) => (j ? "L" : "M") + X(j).toFixed(2) + " " + y(v).toFixed(2))
      .join("");
    if (i === 1)
      html +=
        '<path fill="url(#wash)" d="' +
        line +
        "L" +
        R +
        " " +
        H +
        "H" +
        L +
        'Z"/>';
    html +=
      '<path fill="none" stroke="' +
      ["#f6f1c8", "#ff8957", "#56e8d2"][i] +
      '" ' +
      (i === 0
        ? 'stroke-dasharray="4 5" stroke-width="1.4"'
        : 'stroke-width="2.5"') +
      ' d="' +
      line +
      '"/>';
  }
  $("chart").innerHTML =
    html +
    '<g id="cursor" data-step="' +
    dx +
    '"><path d="M' +
    L +
    " 8V" +
    H +
    '" stroke="white"/><circle cx="' +
    L +
    '" cy="9" r="4" fill="white"/></g></svg>';
  seek(pos);
}
function table(id, rows) {
  $(id).innerHTML = rows
    .map(
      (row) =>
        '<div class="row">' +
        row.map((v) => "<span>" + v + "</span>").join("") +
        "</div>",
    )
    .join("");
}
function refresh(
  message = "Manual candidate. Search to compare plans within the ceiling.",
) {
  generation++;
  $("why").textContent = "";
  a = replay({ ...baseline, profile: plan.profile }, trace);
  b = replay(plan, trace);
  $("name").textContent = names[plan.profile];
  $("desc").textContent =
    fmt(a.total) +
    " incoming requests over " +
    trace.length +
    " seconds. Can you keep the queue from expiring?";
  $("scrub").max = trace.length - 1;
  for (const k of ["replicas", "shards", "profile"]) $(k).value = plan[k];
  for (const k of ["cache", "elastic"]) $(k).checked = plan[k];
  $("rep").textContent = plan.replicas;
  $("sha").textContent = plan.shards;
  $("cap").textContent = "$" + $("budget").value;
  $("status").textContent =
    message + (b.cost > +$("budget").value ? " Over budget." : "");
  const metric = (name, f) => [name, f(a), f(b)];
  table("summary", [
    ["Metric", "Baseline", "Candidate"],
    metric("Completed", (x) => x.success.toFixed(2) + "%"),
    metric("Expired", (x) => fmt(x.dropped)),
    metric("Still queued", (x) => fmt(x.waiting)),
    metric("Peak queue", (x) => fmt(x.peakQueue)),
    metric("Cost / mo", (x) => money(x.cost)),
  ]);
  evidence = isolate(trace, a.plan);
  const max = Math.max(1, evidence.normalExpired, a.dropped);
  $("control").innerHTML = [
    ["No fault", evidence.normalExpired],
    ["As recorded", a.dropped],
  ]
    .map(
      ([name, n]) =>
        "<div>" +
        name +
        '<meter max="' +
        max +
        '" value="' +
        n +
        '"></meter><span>' +
        fmt(n) +
        "</span></div>",
    )
    .join("");
  $("effect").textContent =
    "Change in expiries with fault enabled: " +
    (evidence.additional > 0 ? "+" : "") +
    fmt(evidence.additional) +
    ". Pending at end: " +
    fmt(evidence.normalPending) +
    " without fault vs " +
    fmt(a.waiting) +
    " recorded.";
  const gain = b.served - a.served,
    delta = b.cost - a.cost;
  $("finding").textContent =
    fmt(Math.abs(gain)) +
    (gain < 0 ? " fewer" : " more") +
    " completions · " +
    money(Math.abs(delta)) +
    (delta < 0 ? " saved" : " extra") +
    " per modelled month.";
  $("finding").style.color = gain < 0 ? "#ff8957" : "";
  const fault = a.rows.find((x) => x.fault !== "none"),
    q = a.rows.find((x) => x.backlog),
    lost = a.rows.find((x) => x.loss),
    peak = a.rows.reduce((p, r) => (r.backlog > p.backlog ? r : p));
  const events = [
    [a.rows[0], "Trace starts"],
    [fault, fault && faultName(fault.fault)],
    [q, q?.limit + " queue starts"],
    [lost, "First expiry"],
    [peak.backlog ? peak : null, "Peak queue · " + fmt(peak.backlog)],
    [
      peak.backlog ? a.rows.find((x) => x.i > peak.i && !x.backlog) : null,
      "Queue drained",
    ],
  ]
    .filter((e) => e[0])
    .sort((u, v) => u[0].i - v[0].i);
  $("events").innerHTML = events
    .map(
      ([x, title]) =>
        '<button data-index="' +
        x.i +
        '"><b>' +
        time(x.i) +
        "</b>" +
        title +
        "</button>",
    )
    .join("");
  $("pulse").innerHTML = [
    ["Total requests", fmt(a.total), a.rows.map((x) => x.rps)],
    ["Completion", b.success.toFixed(2) + "%", b.rows.map((x) => x.done)],
    ["Expired", fmt(b.dropped), b.rows.map((x) => x.loss)],
    ["Model cost / mo", money(b.cost), b.rows.map((x) => x.active)],
  ]
    .map(([k, v, data]) => {
      const peak = Math.max(...data, 1);
      return (
        "<div><span>" +
        k +
        "</span><b>" +
        v +
        '</b><svg viewBox="0 0 80 32" aria-hidden="true"><polyline vector-effect="non-scaling-stroke" fill="none" stroke="currentColor" stroke-width="1.5" points="' +
        data
          .map((n, i) =>
            [(80 * i) / (data.length - 1), 30 - (27 * n) / peak].join(","),
          )
          .join(" ") +
        '"/></svg></div>'
      );
    })
    .join("");
  $("receipt").textContent = "";
  paint({ a, b, evidence, trace, budget: +$("budget").value, generation });
  chart();
}
$("events").onclick = (e) => {
  const button = e.target.closest("button");
  if (button) {
    stop();
    seek(+button.dataset.index);
    $("chart").scrollIntoView({ block: "center" });
  }
};
$("play").onclick = () => {
  if (timer) return stop();
  if (pos === trace.length - 1) seek(0);
  $("play").textContent = "Ⅱ Pause";
  $("runmap").textContent = "Ⅱ Pause";
  timer = setInterval(() => {
    seek(pos + 1);
    if (pos === trace.length - 1) stop();
  }, 1000 / speed);
};
$("speed").onclick = () => {
  const playing = !!timer;
  stop();
  speed = speed === 16 ? 1 : speed * 2;
  $("speed").textContent = speed + "×";
  if (playing) $("play").click();
};
$("scrub").oninput = (e) => {
  stop();
  seek(+e.target.value);
};
function point(e) {
  stop();
  const rect = $("chart").getBoundingClientRect();
  seek(
    Math.round(
      ((e.clientX - rect.left - 43) / (rect.width - 50)) * (trace.length - 1),
    ),
  );
}
$("chart").onpointerdown = point;
$("chart").onpointermove = (e) => {
  if (e.buttons === 1) point(e);
  const rect = $("chart").getBoundingClientRect(),
    x = e.clientX - rect.left;
  const i = Math.min(
    trace.length - 1,
    Math.max(
      0,
      Math.round(((x - 43) / (rect.width - 50)) * (trace.length - 1)),
    ),
  );
  const tip = $("tip");
  tip.hidden = false;
  tip.style.left = Math.max(0, Math.min(rect.width - 154, x + 12)) + "px";
  tip.innerHTML =
    "<b>" +
    time(i) +
    " · req/s</b><br>Incoming " +
    fmt(a.rows[i].rps) +
    "<br>Baseline " +
    fmt(a.rows[i].done) +
    "<br>Candidate " +
    fmt(b.rows[i].done);
};
$("chart").onpointerleave = $("chart").onpointerup = () => {
  $("tip").hidden = true;
};
new ResizeObserver(chart).observe($("chart"));
for (const k of ["profile", "replicas", "shards", "cache", "elastic", "budget"])
  $(k).oninput = (e) => {
    if (k === "budget") {
      $("cap").textContent = "$" + e.target.value;
    }
    if (k !== "budget")
      plan[k] =
        k === "profile"
          ? e.target.value
          : e.target.type === "checkbox"
            ? e.target.checked
            : +e.target.value;
    if (!pendingPaint)
      pendingPaint = requestAnimationFrame(() => {
        pendingPaint = 0;
        refresh();
      });
  };
$("case").onchange = (e) => {
  trace = scenario(e.target.value);
  updateBase(trace);
  $("kind").textContent = "SIMULATION";
  stop();
  pos = 67;
  refresh();
};
$("reset").onclick = () => {
  plan = { ...baseline, profile: plan.profile };
  stop();
  pos = 0;
  refresh("Candidate matches baseline.");
};
$("opt").onclick = async () => {
  const id = generation;
  $("opt").disabled = true;
  let result;
  try {
    result = await solve(trace, +$("budget").value, plan.profile);
  } catch {
    $("status").textContent = "Search failed. Retry.";
    return;
  } finally {
    $("opt").disabled = false;
  }
  if (generation !== id) return;
  const { best, eligible } = result;
  if (best) plan = best.plan;
  refresh(
    best
      ? eligible + " of 288 within budget. Ranked by completions, then cost."
      : "No affordable candidate. Raise the ceiling.",
  );
};
function download(name, content) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("sample").onclick = () => download("traffic.csv", csv(trace));
$("export").onclick = () =>
  download(
    "incident.json",
    JSON.stringify(
      {
        version: 5,
        simulation: true,
        evidence,
        trace,
        baseline: a,
        candidate: b,
        ceiling: +$("budget").value,
        localExperiment: measurement,
      },
      null,
      2,
    ),
  );
async function read(el) {
  const file = el.files[0];
  el.value = "";
  if (!file || file.size > 64000) throw Error("Choose a file under 64 KB.");
  return file.text();
}
$("csv").onchange = async (e) => {
  try {
    trace = parseCSV(await read(e.target));
    updateBase(trace);
    $("case").selectedIndex = -1;
    $("kind").textContent = "IMPORTED TRACE · SIMULATION";
    $("error").textContent = "CSV loaded. View the updated replay above.";
    stop();
    pos = 0;
    refresh();
  } catch (e) {
    $("error").textContent = e.message;
  }
};
$("report").onchange = async (e) => {
  try {
    const sample = e.target.id === "example";
    const { runs } = sample
      ? {
          runtime: "v24.24.0",
          runs: [
            {
              slots: 2,
              requests: 120,
              ok: 40,
              rejected: 80,
              p95AcceptedMs: 50.97,
              elapsedMs: 999,
            },
            {
              slots: 6,
              requests: 120,
              ok: 80,
              rejected: 40,
              p95AcceptedMs: 57.5,
              elapsedMs: 953,
            },
            {
              slots: 10,
              requests: 120,
              ok: 120,
              rejected: 0,
              p95AcceptedMs: 49.34,
              elapsedMs: 955,
            },
          ],
        }
      : JSON.parse(await read(e.target));
    $("origin").textContent = sample
      ? "Recorded example · Node 24 on loopback"
      : "Imported file · Local benchmark";
    if (
      !Array.isArray(runs) ||
      runs.length !== 3 ||
      !runs.every(
        (r, i) =>
          r.slots === [2, 6, 10][i] &&
          r.requests === 120 &&
          [r.ok, r.rejected].every((n) => Number.isInteger(n) && n >= 0) &&
          r.ok + r.rejected === 120 &&
          Number.isFinite(r.p95AcceptedMs) &&
          r.p95AcceptedMs >= 0,
      )
    )
      throw Error();
    measurement = runs.map(({ slots, ok, rejected, p95AcceptedMs }) => ({
      slots,
      ok,
      rejected,
      p95AcceptedMs,
    }));
    $("bars").innerHTML = measurement
      .map(
        (r) =>
          "<div><b>" +
          r.slots +
          ' slots</b><span><i style="width:' +
          (100 * r.ok) / 120 +
          '%"></i></span>' +
          r.ok +
          " accepted</div>",
      )
      .join("");
    table("measured", [
      ["Pool", "HTTP 503", "p95 accepted"],
      ...measurement.map((x) => [
        x.slots + " slots",
        x.rejected + " / 120",
        x.p95AcceptedMs + " ms",
      ]),
    ]);
  } catch {
    $("bars").textContent = "";
    $("origin").textContent = "";
    measurement = null;
    $("measured").textContent =
      "Use the benchmark.json produced by npm run bench.";
  }
};
$("example").onclick = $("report").onchange;
$("ai").onclick = async () => {
  const id = generation,
    started = performance.now();
  $("receipt").textContent = "";
  $("ai").disabled = true;
  $("why").textContent = "Preparing candidate…";
  try {
    const result = await suggest(
      $("idea").value,
      Math.max(...trace.map((r) => r.rps)),
      mode === "device",
    );
    if (id !== generation) {
      $("why").textContent = "Settings changed. Submit again for this trace.";
      return;
    }

    const p = result.plan;
    plan = {
      replicas: p.replicas,
      shards: p.shards,
      cache: p.cache,
      profile: p.profile,
      elastic: false,
    };
    refresh(
      (result.mode === "demo" ? "Preset" : result.mode) +
        " candidate applied. Both runs use " +
        p.profile +
        ".",
    );
    $("receipt").textContent =
      (result.mode === "demo"
        ? "PRESET · No AI"
        : result.mode.toUpperCase() +
          " · " +
          ((performance.now() - started) / 1000).toFixed(1) +
          "s") +
      " · " +
      p.replicas +
      " replicas · " +
      p.shards +
      " shards · " +
      b.success.toFixed(2) +
      "% completed";
    $("why").textContent =
      (result.fallback ? "Device model unavailable. Using preset. " : "") +
      p.reason;
  } catch (e) {
    $("why").textContent = e.message;
  } finally {
    $("ai").disabled = false;
  }
};
controls(
  trace,
  (rows, i) => {
    stop();
    trace = rows;
    pos = i;
    refresh("Replay updated. Search again to optimize against these faults.");
  },
  (best, budget) => {
    plan = best.plan;
    $("budget").value = budget;
    refresh("Applied Copilot recommendation.");
  },
);
refresh("Try the same traffic with more storage and delayed autoscaling.");
mode = (await ready()) ? "device" : "demo";
$("provider").textContent =
  mode === "device"
    ? "On-device AI available. Input stays in your browser."
    : "Preset mode · Keyword rules run here. On-device AI requires a compatible installed browser model.";
$("ai").textContent =
  mode === "device" ? "Generate on device ↗" : "Try preset candidate ↗";
$("brief").onclick = () =>
  download(
    "incident-review.md",
    `# CloudShift · ${names[plan.profile]}

## Experiment
I replayed ${fmt(a.total)} requests across ${trace.length} one-second intervals using a deterministic queue model. The first queue formed at ${a.rows.some((x) => x.backlog) ? time(a.rows.find((x) => x.backlog).i) : "no point in this trace"}. The baseline has three replicas, one storage shard and caching.

## Controlled comparison
${$("effect").textContent} Without injected faults the baseline dropped ${fmt(evidence.normalExpired)} requests.

## Candidate
${plan.replicas} minimum replicas, ${plan.shards} shards, cache ${plan.cache ? "on" : "off"}, autoscaling ${plan.elastic ? "on" : "off"}.

| Metric | Baseline | Candidate |
|---|---:|---:|
| Completed | ${a.served} | ${b.served} |
| Expired | ${a.dropped} | ${b.dropped} |
| Pending | ${a.waiting} | ${b.waiting} |
| Modelled monthly cost | ${money(a.cost)} | ${money(b.cost)} |

${$("finding").textContent} Budget ceiling ${money(+$("budget").value)}. ${b.cost > +$("budget").value ? "Candidate exceeds ceiling." : "Candidate fits ceiling."}

## Limits
The simulation uses fixed service rates, warm public cache assumptions and a two-second queue deadline. Costs are fictional. A trace-specific winner needs validation on unseen traffic. The exported JSON includes per-second results and parameters.
`,
  );
