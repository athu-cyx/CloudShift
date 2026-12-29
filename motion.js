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
function draw(){
 g.clearRect(0,0,w,h)
 const mobile=w<725,scale=mobile?Math.min(w/825,.62):Math.min(w/1320,1.05)
 g.save()
 g.translate(w*(mobile?.87:.645)+px*10,(mobile?193:210)+py*6)
 g.scale(scale,scale)
 const pt=(x,y,z=0)=>[(x-y)*.866,(x+y)*.4-z]
 function line(coords,col,l=1,fill){
 g.beginPath();coords.forEach((v,i)=>g[i?'lineTo':'moveTo'](...pt(...v)))
 if(fill){g.closePath();g.fillStyle=fill;g.fill()}
 g.strokeStyle=col;g.lineWidth=l;g.stroke()
 }
 for(let i=-540;i<=540;i+=36){
 line([[i,-640],[i,640]],'#22665920')
 line([[-640,i],[640,i]],'#22665920')
 }
 const nodes=[[-145,10,3],[0,-145,2],[148,-60,2],[64,125,2],[0,0,5]]
 for(let k=0;k<4;k++){
 const [x,y]=nodes[k]
 line([[x,y],[x,0],[0,0]],'#168474',2)
 const p=(t*.5+k*.33)%1
 g.beginPath();g.arc(...pt(x*Math.min(1,2-2*p),y*Math.max(0,1-2*p)),5,0,2*Math.PI);g.fillStyle='#ff602d';g.fill()
 }
 function tile(x,y,z,r,d,fire){
 const corners=[[x-r,y-r,z],[x+r,y-r,z],[x+r,y+r,z],[x-r,y+r,z]],top=corners.map(([a,b])=>[a,b,z+d])
 for(let i=1;i<3;i++){
 line([corners[i],corners[i+1],top[i+1],top[i]],'#093f3c',1,fire?(i===1?'#cf4414':'#f65c21'):(i===1?'#0a3f3e':'#126561'))
 for(let j=0;j<3;j++)line([[x-r+7+6*j,y+r,z+5],[x-r+10+6*j,y+r,z+5]],'#92f6cb',2)
 }
 line(top,'#0e4844',1,fire?'#ff9863':'#a3dfcd')
 line(top.map(([a,b,c])=>[x+(a-x)*.72,y+(b-y)*.72,c]),fire?'#fff4cb':'#25776c',1.4,fire?'#f96023':'#71c1ae')
 }
 nodes.sort((a,b)=>a[0]+a[1]-b[0]-b[1]).forEach(([x,y,n],i)=>{
 if(mobile&&n!==5)return
 const r=n===5?41:25
 tile(x,y,0,r+6,5,false)
 for(let j=0;j<n;j++)tile(x,y,9+j*(n===5?19:16)+Math.sin(t*1.7+i+j*.33)*3,r,12,n===5&&j===4)
 })
 g.restore()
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
