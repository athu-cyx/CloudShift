import {
  chaotic,
  regionSplit,
  estimate,
  replay,
  search,
  scenario,
  isolate,
  baseline,
} from "./engine.js?v=5";
import { land } from "./land.js";
const $ = (id) => document.getElementById(id),
  num = (n) => n.toLocaleString("en-US"),
  usd = (n) => "$" + n.toFixed(2),
  time = (i) => new Date(i * 1000).toISOString().slice(14, 19);
let state,
  original,
  offline = -1,
  position = 0,
  overlay = false,
  prior,
  replace,
  apply,
  scene = 0,
  clock,
  elapsed = 0,
  last = 0,
  playing = false,
  story;
const cities = ["Virginia", "London", "Mumbai", "Tokyo"],
  points = [
    [256, 116],
    [450, 84],
    [632, 165],
    [799, 123],
  ];
export function solve(...args) {
  return new Promise((resolve) => {
    let worker, timeout;
    const finish = (result) => {
      clearTimeout(timeout);
      worker?.terminate();
      resolve(result);
    };
    const fallback = () => finish(search(...args));
    try {
      worker = new Worker("./worker.js", { type: "module" });
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = fallback;
      timeout = setTimeout(fallback, 6000);
      worker.postMessage(args);
    } catch {
      fallback();
    }
  });
}
function globe() {
  return (
    '<svg class="earth" viewBox="0 0 900 370" aria-hidden="true"><path d="' +
    land +
    '" fill="#3a7469" stroke="#85ccbf" stroke-width=".95"/>' +
    points
      .map(
        ([x, y], i) =>
          '<g data-city="' +
          i +
          '"><path d="M' +
          x +
          " " +
          y +
          " Q" +
          (x + 465) / 2 +
          " " +
          (i === 1 ? 35 : 4) +
          ' 465 139" class="line"/><circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="16" opacity=".25"/><circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="7"/></g>',
      )
      .join("") +
    '<circle cx="465" cy="139" r="9" fill="white"/></svg>'
  );
}
export function frame(x, y, i, running) {
  position = i;
  const rates = regionSplit(x.rps, offline);
  $("maptime").textContent = time(i) + " · " + num(x.rps) + " req/s";
  cities.forEach((c, j) => {
    const el = $("region" + j);
    el.lastChild.textContent =
      j === offline ? "Diverted" : num(rates[j]) + " /s";
    el.setAttribute("aria-pressed", String(j === offline));
    const route = $("map").querySelector('[data-city="' + j + '"]');
    route.classList.toggle("lost", j === offline || !rates[j]);
    route.style.setProperty(
      "--flow",
      Math.max(0.45, 2 - rates[j] / 1000) + "s",
    );
  });
}
function costs() {
  const inputs = [...document.querySelectorAll("#pricing input")];
  const valid = inputs.every((el) => el.value !== "" && el.validity.valid);
  if (!valid) {
    $("saving").textContent =
      "Enter non-negative hourly rates up to $100 and 1–744 hours.";
    state.prices = null;
    cities.slice(0, 3).forEach((_, i) => ($("bill" + i).textContent = "—"));
    return;
  }
  const prices = (state.prices = estimate(
    state.b,
    +$("hours").value,
    inputs.slice(0, 3).map((x) => +x.value),
  ));
  const max = Math.max(...prices.map((x) => x.value)),
    min = Math.min(...prices.map((x) => x.value));
  prices.forEach(({ value }, i) => {
    $("bill" + i).textContent = usd(value);
    $("cost" + i).style.width = (max ? (100 * value) / max : 0) + "%";
  });
  $("saving").textContent =
    usd(max - min) + " spread per month at these inputs.";
}
export function paint(data) {
  state = data;
  costs();
  if (overlay) {
    const before = replay(state.b.plan, original);
    $("diff").textContent =
      "Candidate expiries · " +
      num(before.dropped) +
      " → " +
      num(state.b.dropped) +
      " with overlapping faults.";
  }
}
export function updateBase(rows) {
  original = rows;
  overlay = false;
  $("startSec").value = Math.floor(rows.length / 3);
  $("endSec").value = Math.round(rows.length * 0.53);
  $("startSec").max = rows.length - 1;
  $("endSec").max = rows.length;
  $("diff").textContent = "Only the chosen interval changes.";
}
function message(txt, mine = false) {
  const el = document.createElement("div");
  el.className = mine ? "mine" : "reply";
  el.textContent = txt;
  $("thread").append(el);
  while ($("thread").childElementCount > 18) $("thread").firstChild.remove();
  $("thread").scrollTop = $("thread").scrollHeight;
  return el;
}
async function ask(q) {
  if (!q.trim() || $("send").disabled) return;
  $("send").disabled = true;
  $("query").value = "";
  message(q, true);
  const box = message("Reviewing this trace…"),
    snapshot = state,
    at = position;
  try {
    const { answer } = await import("./neural.js");
    if (!snapshot.prices)
      throw Error("Check your cloud rates and hours first.");
    const payload = {
      ...snapshot,
      pos: at,
      uncached: replay({ ...snapshot.b.plan, cache: false }, snapshot.trace),
    };
    let response = answer(q, payload, prior);
    if (response.intent === "fix") {
      payload.best = (
        await solve(snapshot.trace, response.cap, snapshot.b.plan.profile)
      ).best;
      response = answer(q, payload, prior);
    }
    prior = response.intent;
    box.textContent = response.message;
    if (
      payload.best &&
      response.cap >= 80 &&
      response.cap <= 1450 &&
      response.cap % 10 === 0
    ) {
      const button = document.createElement("button");
      button.textContent = "Apply this plan ↗";
      button.onclick = () => {
        if (state !== snapshot) {
          button.textContent = "Trace changed · Ask again";
          return;
        }
        apply(payload.best, response.cap);
        button.textContent = "Applied";
        button.disabled = true;
        $("results").scrollIntoView({ block: "center" });
      };
      box.append(document.createElement("br"), button);
    }
  } catch (e) {
    box.textContent = e.message.includes("cloud rates")
      ? e.message
      : "Model could not load. Reload the page to retry.";
  } finally {
    $("send").disabled = false;
    $("thread").scrollTop = $("thread").scrollHeight;
  }
}
export function controls(rows, change, use) {
  replace = change;
  apply = use;
  updateBase(rows);
  $("map").innerHTML = globe();
  new IntersectionObserver(([entry]) =>
    $("map").classList.toggle("sleep", !entry.isIntersecting),
  ).observe($("map"));
  $("regions").innerHTML = cities
    .map((c, i) => '<button id="region' + i + '">' + c + "<b></b></button>")
    .join("");
  const reroute = (i) => {
    offline = offline === i ? -1 : i;
    $("routing").textContent =
      offline === -1
        ? "All four routes online · Simulated regional split."
        : cities[offline] +
          " diverted. Remaining regions share all demand. Total capacity stays fixed.";
    frame(state.a.rows[position], null, position);
  };
  cities.forEach((c, i) => ($("region" + i).onclick = () => reroute(i)));
  $("restore").onclick = () => reroute(-1);
  $("runmap").onclick = () => $("play").click();
  $("prices").innerHTML = ["AWS", "Azure", "GCP"]
    .map(
      (n, i) =>
        "<label>" +
        n +
        '<input aria-label="' +
        n +
        ' dollars per hour" type="number" step="any" min="0" max="100" value="' +
        [0.083, 0.096, 0.067][i] +
        '"><span>$/h</span><output id="bill' +
        i +
        '"></output></label><div class="costbar"><div id="cost' +
        i +
        '"></div></div>',
    )
    .join("");
  $("pricing").oninput = costs;
  $("chat").onsubmit = (e) => {
    e.preventDefault();
    ask($("query").value);
  };
  $("suggestions").onclick = (e) => {
    if (e.target.tagName === "BUTTON") ask(e.target.textContent);
  };
  $("inject").onclick = () => {
    const start = $("startSec").valueAsNumber,
      end = $("endSec").valueAsNumber;
    const settings = {
      start,
      end,
      node: $("failnode").checked,
      cache: $("failcache").checked,
      db: $("faildb").checked,
    };
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end <= start ||
      end > original.length ||
      !(settings.node || settings.cache || settings.db)
    ) {
      $("diff").textContent =
        "Select a fault and a valid interval from 0 to " +
        original.length +
        ".";
      return;
    }
    overlay = true;
    replace(chaotic(original, settings), start);
  };
  $("clean").onclick = () => {
    overlay = false;
    replace(original, 0);
    $("diff").textContent = "Restored the original trace.";
  };
  $("film").onclick = launch;
  $("prev").onclick = () => go(Math.max(0, scene - 1));
  $("next").onclick = () => go((scene + 1) % 5);
  $("exitFilm").onclick = () => $("screen").close();
  $("pauseFilm").onclick = () => {
    if (elapsed >= 6800) go(0);
    else pause(!playing);
  };
  $("screen").onclose = () => {
    pause(false);
    document.dispatchEvent(new Event("film"));
    $("frame").replaceChildren();
  };
  $("screen").onkeydown = (e) => {
    if (e.key === "ArrowRight") $("next").click();
    if (e.key === "ArrowLeft") $("prev").click();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && $("screen").open) pause(false);
  });
}
function pause(run) {
  cancelAnimationFrame(clock);
  playing = run;
  last = performance.now();
  $("screen").classList.toggle("paused", !run);
  $("pauseFilm").textContent = run
    ? "Pause"
    : elapsed >= 6800
      ? "Replay"
      : "Play";
  if (run) clock = requestAnimationFrame(tick);
}
function tick(t) {
  elapsed += Math.max(0, t - last);
  last = t;
  $("track").firstChild.style.transform =
    "scaleX(" + (scene + Math.min(elapsed / 6800, 1)) / 5 + ")";
  if (elapsed >= 6800) {
    if (scene === 4) pause(false);
    else go(scene + 1);
    return;
  }
  clock = requestAnimationFrame(tick);
}
function curve(rows, key, color) {
  return (
    '<polyline fill="none" stroke="' +
    color +
    '" stroke-width="4" pathLength="1" points="' +
    rows.map((r, i) => i * 5 + "," + (325 - r[key] * 0.065)).join(" ") +
    '"/>'
  );
}
function go(index) {
  scene = index;
  elapsed = 0;
  const [title, number, copy, art] = story[index];
  $("frame").innerHTML =
    '<article><div class="visual">' +
    art +
    '</div><div class="narrative"><small>0' +
    (index + 1) +
    " / 05　 •　 SIMULATED REPLAY</small><h2>" +
    title +
    "</h2><strong>" +
    number +
    "</strong><p>" +
    copy +
    "</p></div></article>";
  $("next").textContent = scene === 4 ? "Replay ↻" : "Next →";
  $("prev").disabled = index === 0;
  $("track").firstChild.style.transform = "scaleX(" + scene / 5 + ")";
  pause(!matchMedia("(prefers-reduced-motion:reduce)").matches);
}
async function launch() {
  if ($("play").textContent.includes("Pause")) $("play").click();
  $("film").disabled = true;
  const rows = scenario("db"),
    a = replay(baseline, rows),
    e = isolate(rows, baseline);
  const b = (await solve(rows, 310, "education")).best;
  $("film").disabled = false;
  const graph = (run) =>
    '<svg viewBox="0 0 900 360">' +
    curve(rows, "rps", "#c2fcf2") +
    curve(run.rows, "done", "#67ffe6") +
    "</svg>";
  const bars = (run) =>
    '<div class="towers">' +
    Array.from(
      { length: 30 },
      (_, i) =>
        '<i style="--h:' +
        Math.max(5, run.rows[i * 6].backlog / 65) +
        "%;--i:" +
        i +
        '"></i>',
    ).join("") +
    "</div>";
  story = [
    [
      "Results day",
      num(a.total),
      "Three minutes of traffic. Four simulated regions. One exam portal.",
      globe(),
    ],
    [
      "The first warning",
      "00:30",
      "The queue grows fifteen seconds before storage slows. Purple is demand. Mint is completed work.",
      graph(a),
    ],
    [
      "Remove the fault",
      num(e.normalExpired),
      "Requests still expire without the slowdown. The fault accounts for " +
        num(e.additional) +
        " additional expiries.",
      bars(replay(baseline, scenario("none"))),
    ],
    [
      "Search 288 policies",
      b.plan.shards + " shards",
      "The best plan under $310 keeps " +
        b.plan.replicas +
        " replicas and a warm cache. Capacity costs " +
        usd(b.cost) +
        " per modelled month.",
      graph(b),
    ],
    [
      "The trade-off",
      b.success.toFixed(2) + "%",
      "Completion rose from " +
        a.success.toFixed(2) +
        "%. " +
        num(b.dropped) +
        " requests still expired. Try the same plan against a cache failure.",
      globe(),
    ],
  ];
  $("screen").showModal();
  document.dispatchEvent(new Event("film"));
  go(0);
}
