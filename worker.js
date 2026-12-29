import { search } from "./engine.js?v=5";
self.onmessage = ({ data }) => self.postMessage(search(...data));
