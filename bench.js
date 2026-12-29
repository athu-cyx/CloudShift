// Bounded, loopback-only experiment. The target cannot be configured.
import http from "node:http";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { writeFile } from "node:fs/promises";
export async function measure(slots) {
  let active = 0;
  const srv = http.createServer(async (req, res) => {
    if (active >= slots) {
      res.writeHead(503);
      res.end();
      return;
    }
    active++;
    await sleep(45);
    active--;
    res.end("ok");
  });
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  const target = "http://127.0.0.1:" + srv.address().port;
  const latencies = [];
  try {
    const start = performance.now();
    for (let batch = 0; batch < 20; batch++) {
      await Promise.all(
        Array.from({ length: batch < 5 || batch >= 15 ? 2 : 10 }, async () => {
          const t = performance.now(),
            res = await fetch(target, { signal: AbortSignal.timeout(3000) });
          await res.text();
          if (res.ok) latencies.push(performance.now() - t);
          else if (res.status !== 503) throw Error("Unexpected HTTP status");
        }),
      );
    }
    latencies.sort((a, b) => a - b);
    return {
      slots,
      requests: 120,
      ok: latencies.length,
      rejected: 120 - latencies.length,
      p95AcceptedMs:
        +latencies[Math.ceil(0.95 * latencies.length) - 1].toFixed(2),
      elapsedMs: Math.round(performance.now() - start),
    };
  } finally {
    srv.close();
    srv.closeAllConnections();
  }
}
if (import.meta.main) {
  const runs = [];
  for (const n of [2, 6, 10]) runs.push(await measure(n));
  console.table(runs);
  await writeFile(
    "benchmark.json",
    JSON.stringify({ runtime: process.version, runs }, null, 2),
  );
  console.log(
    "Saved benchmark.json • import in Incident lab → Local experiment",
  );
}
