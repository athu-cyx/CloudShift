# CloudShift
[Launch the incident lab](https://athu-cyx.github.io/CloudShift/) · [3D Studio](https://athu-cyx.github.io/CloudShift/studio.html)

Replay the same arrivals with and without a fault. Compare a baseline to a recovery policy under an illustrative cost ceiling. The simulator searches 288 configurations by completed requests, breaking ties by cost.

## Try it
On Results day, jump to 00:30 and then 00:45. The queue forms before the storage slowdown. Compare expiries in the controlled replay, then search at $310. The default trace goes from 79.06% to 96.92% completed at a modelled $302 per month. Test the winner against a cache blackout before drawing conclusions.

The 3D Studio evaluates an independent snapshot with 144 static configurations. The lab uses a FIFO queue, a two-second grace period and delayed scaling. Neither provisions cloud resources. Costs and example traffic are synthetic.

## Run locally
Serve this folder with `python -m http.server 8000 --bind 127.0.0.1` and visit http://127.0.0.1:8000. No login or package installation is needed. For a measured concurrency experiment run `node bench.js` with Node 24.2 or newer and import benchmark.json. The script uses temporary loopback servers with a 45 ms simulated handler. The sample is a recorded run, not visitor telemetry.

## Planning and privacy
The public build uses the browser LanguageModel API only if a model is already available. DEVICE labels validated model output. PRESET labels keyword rules. No hosted inference endpoint or personal Ollama instance is connected. Imported traces and prompts are processed locally.
