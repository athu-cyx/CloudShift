const $ = (id) => document.getElementById(id),
  sky = $("sky"),
  g = sky.getContext("2d");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let paused = reduced.matches,
  frame,
  last = 0,
  t = 0,
  w,
  h,
  px = 0,
  py = 0,
  targetX = 0,
  targetY = 0;
const stars = Array.from({ length: 220 }, () => [
  Math.random(),
  Math.random(),
  Math.random(),
]);
// Layered procedural eclipse and terrain. No video downloads or external assets.
function draw() {
  const phone = w < 720,
    x = w * (phone ? 0.84 : 0.715) + px * 13,
    r = Math.min(w * 0.148, h * 0.27),
    y = Math.max(101 + r, h * (phone ? 0.37 : 0.438)) + py * 7;
  g.fillStyle = "#080812";
  g.fillRect(0, 0, w, h);
  const fill = (x, y, r, stops) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([k, c]) => grad.addColorStop(k, c));
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  fill(x, y, r * 3.7, [
    [0, "#9974ff"],
    [0.3, "#573bb6"],
    [0.65, "#241658"],
    [1, "#180e3400"],
  ]);
  stars.forEach(([u, v, a]) => {
    g.fillStyle =
      "rgba(235,227,255," +
      (0.45 + 0.32 * Math.sin(3 * a + t * 1.6 + u * 18)) +
      ")";
    g.fillRect(u * w + px * a * 14, v * 0.86 * h, a * 1.7, a * 1.7);
  });
  g.save();
  g.translate(x, y);
  g.rotate(-0.22);
  g.scale(1, 0.165);
  fill(0, 0, r * 2.9, [
    [0, "#fff7ff"],
    [0.49, "#c3adffbb"],
    [1, "#b167ff00"],
  ]);
  g.restore();
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.shadowColor = "#cdafff";
  g.shadowBlur = 25;
  g.fillStyle = "#161029";
  g.fill();
  g.shadowBlur = 0;
  g.clip();
  fill(x - r * 0.38, y - r * 0.35, r * 1.56, [
    [0, "#070812"],
    [0.62, "#171234"],
    [0.87, "#513595"],
    [1, "#d1a7ff"],
  ]);
  g.restore();
  g.save();
  g.translate(x, y);
  g.rotate(-0.22);
  for (let k = 0; k < 7; k++) {
    g.beginPath();
    g.ellipse(
      0,
      0,
      r * (1.6 + k * 0.074),
      r * (0.17 + k * 0.009),
      0,
      -0.34,
      Math.PI + 0.34,
    );
    g.strokeStyle = [
      "#f6eaff",
      "#b9b1ff99",
      "#fff4",
      "#f5aaff66",
      "#ffffff33",
      "#fff2",
      "#ccc2ff33",
    ][k];
    g.lineWidth = k === 0 ? 1.8 : 1;
    g.stroke();
  }
  const f = (t * 0.45) % (Math.PI * 2);
  if (f < Math.PI)
    fill(Math.cos(f) * 1.6 * r, Math.sin(f) * r * 0.17, 12, [
      [0, "#fff"],
      [0.2, "#fff9ec"],
      [1, "#ffafff00"],
    ]);
  g.restore();
  for (let j = 0; j < 22; j++) {
    const z = j / 21;
    g.beginPath();
    for (let i = 0; i <= w + 8; i += 8) {
      const u = i / w,
        phase = u * 13 + 0.8 * z + px * 0.18;
      const v =
        h *
        (0.613 +
          0.33 * z +
          0.053 * Math.sin(phase + t * 0.32) +
          0.045 * Math.cos(u * 21 - z * 5 + t * 0.23) +
          0.018 * Math.sin(phase * 3 + z * 4 - t * 0.32) -
          0.17 * Math.abs(u - 0.68) * 2);
      if (i === 0) g.moveTo(i, v);
      else g.lineTo(i, v);
    }
    g.lineTo(w + 8, h);
    g.lineTo(0, h);
    g.fillStyle =
      "rgb(" + (45 - z * 36) + "," + (30 - z * 21) + "," + (96 - z * 76) + ")";
    g.fill();
    g.strokeStyle =
      "rgba(165,142,255," +
      (0.15 + 0.4 * (1 - z) * (0.5 + 0.5 * Math.cos(j * 0.35 - t))) +
      ")";
    g.lineWidth = 0.85;
    g.stroke();
  }
}
function run(now) {
  if (now - last > 49) {
    t += Math.min(0.08, (now - last) / 1000);
    last = now;
    px += (targetX - px) * 0.09;
    py += (targetY - py) * 0.09;
    draw();
  }
  frame = requestAnimationFrame(run);
}
function sync() {
  cancelAnimationFrame(frame);
  if (
    !paused &&
    !document.querySelector("#screen[open]") &&
    !document.hidden &&
    scrollY < h + 80
  )
    frame = requestAnimationFrame(run);
  document.body.classList.toggle("still", paused);
  $("motion").textContent = paused ? "▷" : "Ⅱ";
  $("motion").title = paused
    ? "Enable background motion"
    : "Pause background motion";
  $("motion").setAttribute("aria-label", $("motion").title);
}
function size() {
  const ratio = Math.min(devicePixelRatio, 1.15);
  w = sky.clientWidth;
  h = sky.clientHeight;
  sky.width = w * ratio;
  sky.height = h * ratio;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
  sync();
}
new ResizeObserver(size).observe(sky);
$("motion").onclick = () => {
  paused = !paused;
  sync();
};
reduced.onchange = () => {
  paused = reduced.matches;
  sync();
};
document.onvisibilitychange = sync;
document.addEventListener("film", sync);
document.addEventListener("pointermove", (e) => {
  if (paused || e.pointerType === "touch") return;
  targetX = e.clientX / w - 0.5;
  targetY = e.clientY / h - 0.5;
  for (const el of [
    e.target.closest("button,.file"),
    e.target.closest(".surface,.panel"),
  ]) {
    if (!el) continue;
    const b = el.getBoundingClientRect();
    el.style.setProperty("--mx", e.clientX - b.left + "px");
    el.style.setProperty("--my", e.clientY - b.top + "px");
  }
});
const sections = [...document.querySelectorAll("#rail a")],
  blocks = document.querySelectorAll(".surface,.panel,details");
const observer = new IntersectionObserver(
  (entries) =>
    entries.forEach(({ target, isIntersecting }) =>
      target.classList.toggle("seen", isIntersecting),
    ),
  { rootMargin: "40px 0px" },
);
blocks.forEach((el) => {
  el.classList.add("reveal");
  observer.observe(el);
});
let off = false;
function scrollUpdate() {
  const ratio = Math.min(
    1,
    scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight),
  );
  $("progress").style.transform = "scaleX(" + ratio + ")";
  document.body.style.setProperty("--pct", ratio * 100 + "%");
  const out = scrollY >= h + 80;
  if (out !== off) {
    off = out;
    sync();
  }
  if (!out && !paused)
    sky.style.transform = "translateY(" + scrollY * 0.21 + "px)";
  let active = sections
    .filter(
      (a) =>
        document.querySelector(a.hash).getBoundingClientRect().top <
        innerHeight * 0.38,
    )
    .pop();
  if (ratio > 0.99) active = sections.at(-1);
  sections.forEach((a) => a.classList.toggle("here", a === active));
}
let queued = false;
window.addEventListener(
  "scroll",
  () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(() => {
        scrollUpdate();
        queued = false;
      });
    }
  },
  { passive: true },
);
$("help")?.addEventListener("click", () => $("guide").showModal());
function sliders() {
  document
    .querySelectorAll("input[type=range]")
    .forEach((input) =>
      input.style.setProperty(
        "--fill",
        ((+input.value - input.min) / ((+input.max || 100) - input.min)) * 100 +
          "%",
      ),
    );
}
document.addEventListener("input", sliders);
document.addEventListener("click", sliders);
new MutationObserver(sliders).observe($("time") || $("state"), {
  childList: true,
});
size();
scrollUpdate();
sliders();
