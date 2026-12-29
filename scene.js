// Orthographic camera in world space. A small canvas keeps the lab usable on integrated graphics.
const canvas = document.querySelector("#world"),
  ctx = canvas.getContext("2d");
const map = canvas.closest(".map"),
  view = document.querySelector("#view"),
  freeze = document.querySelector("#freeze");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let state,
  angle = -0.23,
  held,
  visible = true,
  paused = reduced.matches,
  clock = 0,
  last = 0,
  frame,
  impact = -10;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export function updateScene(next) {
  if (next.outage && !state?.outage) impact = clock;
  state = next;
  sync();
}
function sync() {
  const flat = map.classList.contains("flat");
  view.textContent = flat ? "3D view" : "2D map";
  freeze.textContent = paused ? "Play motion" : "Pause motion";
  const svg = document.querySelector("#graph");
  if (paused || !flat) svg.pauseAnimations();
  else svg.unpauseAnimations();
  cancelAnimationFrame(frame);
  if (!state || flat || !visible || document.hidden) return;
  last = performance.now();
  draw();
  if (!paused) frame = requestAnimationFrame(tick);
}
function tick(now) {
  if (now - last >= 33) {
    clock += Math.min(0.1, (now - last) / 1000);
    last = now;
    draw();
  }
  frame = requestAnimationFrame(tick);
}
view.onclick = () => {
  map.classList.toggle("flat");
  sync();
};
freeze.onclick = () => {
  paused = !paused;
  sync();
};
reduced.addEventListener("change", () => {
  paused = reduced.matches;
  sync();
});
document.addEventListener("visibilitychange", sync);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  sync();
}).observe(map);
new ResizeObserver(sync).observe(canvas);
canvas.onpointerdown = (e) => {
  held = [e.clientX, angle];
  canvas.setPointerCapture(e.pointerId);
};
canvas.onlostpointercapture = () => (held = null);
function turn(a) {
  angle = Math.max(-0.5, Math.min(0.5, a));
  draw();
}
canvas.onpointermove = (e) => {
  if (held) turn(held[1] + (e.clientX - held[0]) * 0.006);
};
canvas.onkeydown = (e) => {
  if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    turn(angle + (e.key === "ArrowLeft" ? -0.08 : 0.08));
  }
};
function draw() {
  if (!state) return;
  const { stats, colors, names, r, replicas, shards, outage } = state;
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 1.5);
  if (!w || !h) return;
  if (
    canvas.width !== Math.round(w * d) ||
    canvas.height !== Math.round(h * d)
  ) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const small = w < 600,
    scale = small ? Math.min(w / 335, h / 355) : Math.min(w / 735, h / 340);
  const theta = angle * (small ? 0.38 : 1) + 0.035 * Math.sin(clock * 0.65),
    c = Math.cos(theta),
    s = Math.sin(theta);
  const project = ([x, y, z]) => [
    w / 2 + scale * (x * c - z * s),
    h / 2 + scale * ((x * s + z * c) * 0.48 - y * 0.88),
  ];
  function line(points, color, width = 1, fill) {
    ctx.beginPath();
    points.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...project(p)));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  for (let i = -540; i <= 540; i += 36) {
    line(
      [
        [i, 0, -540],
        [i, 0, 540],
      ],
      "#29516a55",
    );
    line(
      [
        [-540, 0, i],
        [540, 0, i],
      ],
      "#29516a55",
    );
  }
  const positions = small
    ? [
        [-75, 0, -140],
        [75, 0, -140],
        [75, 0, 169],
        [-75, 0, 169],
      ]
    : [
        [-264, 0, 22],
        [-88, 0, -22],
        [88, 0, 22],
        [264, 0, -22],
      ];
  function dot(p, col, radius) {
    ctx.beginPath();
    ctx.arc(...project(p), radius, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  }
  const traffic = [
    r.load,
    r.load - r.cached,
    Math.min(r.app, r.load - r.cached),
  ];
  traffic.forEach((flow, i) => {
    const a = positions[i],
      b = positions[i + 1],
      col = colors[i + 1];
    line([a, b], "#122831", 8);
    line([a, b], col + "88", 2);
    if (flow)
      for (let k = 0; k < Math.min(9, Math.ceil(flow / 500) + 1); k++) {
        const f = (clock * (0.32 + flow / 8500) + k * 0.38197) % 1;
        const p = mix(a, b, f);
        dot(p, col + "33", 7);
        dot(p, col, 2.6);
      }
  });
  function slab([x, y, z], radius, height, col) {
    const ring = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => [x + u * radius, y, z + v * radius]);
    const lid = ring.map(([a, b, c]) => [a, b + height, c]);
    for (const j of [2, s < 0 ? 3 : 1]) {
      const k = (j + 1) % 4;
      line(
        [ring[j], ring[k], lid[k], lid[j]],
        col + "99",
        1,
        j === 2 ? "#142939" : "#0a131e",
      );
      line([mix(ring[j], lid[j], 0.35), mix(ring[k], lid[k], 0.35)], col, 1.5);
    }
    line(lid, col, 1, "#203744");
    line(lid, col, 1, col + "20");
  }
  positions.forEach(([x, y, z], i) => {
    const col = colors[i],
      count = [2, 3, replicas, shards][i],
      height = Math.min(12, 62 / count);
    slab([x, -6, z], 40, 6, col);
    for (let j = 0; j < count; j++) {
      const dead = outage && i === 2 && j === count - 1;
      const lift = dead ? 8 + Math.max(0, 1 - (clock - impact) * 2) * 10 : 0;
      slab(
        [x, 5 + j * height + lift, z],
        i === 1 ? 26 - j * 4 : 25,
        height * 0.68,
        dead ? "#ff665c" : outage && i === 2 ? "#81ccff" : col,
      );
    }
    const [a, b] = project([x, 0, z]);
    const labelX = Math.max(57, Math.min(w - 57, a)),
      labelY = Math.min(h - 24, b + 42 * scale);
    ctx.textAlign = "center";
    ctx.font = "600 13px system-ui";
    ctx.fillStyle = "#f5fbff";
    ctx.fillText(names[i], labelX, labelY, 110);
    ctx.font = "12px system-ui";
    ctx.fillStyle = col;
    ctx.fillText(stats[i], labelX, labelY + 17, 110);
  });
}
