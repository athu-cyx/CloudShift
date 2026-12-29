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

## V5 · Test an incident

- **Watch demo** opens a silent 34-second walkthrough calculated from the default exam trace. Pause, step or exit without replacing the current scenario. Reduced motion starts in manual mode.
- **Global traffic** allocates the current simulated second across Virginia, London, Mumbai and Tokyo. Divert any one route and observe demand conservation. The map is a visual allocation model. It does not measure live traffic or simulate inter-region latency.
- **Chaos** overlays an outage, cache bypass and storage degradation independently or together. The start second is inclusive and the end is exclusive. Applying again rebuilds from the underlying trace. CSV accepts combinations like node+cache+db.
- **Cost comparison** uses editable example hourly rates and average active replicas. It is independent of the optimizer’s fictional monthly ceiling. Enter comparable regional instance prices before interpreting the difference. It does not query provider billing APIs.
- **Incident Copilot** runs entirely in the browser. A TF-IDF logistic classifier routes short questions to nine topics. A compact PyTorch-trained word-level GRU generates constrained descriptions with metric placeholders that the simulator fills. Try “why did requests expire?” and “best plan under $310”. The answer is specific to the current trace. Recommendations are applied only on request. The model has limited vocabulary and can misunderstand unfamiliar questions. It is not a general-purpose LLM. The separate Architect tool retains its optional browser model and preset fallback.

## Reproduction

Run `node --test test.mjs` on Node 24. Tests cover queue conservation, overlap, CSV, regional diversion, prices, model decoding and question routing. The routing tests are smoke tests, not accuracy estimates.

To retrain, install PyTorch 2.6 and scikit-learn 1.8 in a Python 3.12 virtual environment and run `python train.py`. The script uses 129 handcrafted questions and 16 short domain sequences to regenerate weights.js. There is no visitor training data. Compare regenerated outputs with the tests. Exact weights can vary by platform.

Map outlines adapted from [world-atlas 2](https://github.com/topojson/world-atlas), using Natural Earth public-domain 1:110m land data. The static site fetches modules from its own origin. Search runs in a worker when supported.
