// Dedicated, sandboxed rendering document. This is a geometry engine, not a
// second application UI: it receives only the fence text and light/dark mode.
import mermaid from 'mermaid';
import DOMPurify from 'dompurify';

const token = window.__DSH_MERMAID_TOKEN__;
let sequence = 0;
let tail = Promise.resolve();
const send = message => parent.postMessage({ ...message, token }, '*');
window.addEventListener('message', event => {
  const message = event.data;
  if (event.source !== parent || message?.token !== token || message.type !== 'render' || typeof message.code !== 'string' || !Number.isSafeInteger(message.id)) return;
  const task = tail.then(async () => {
    const start = performance.now();
    const container = document.createElement('div');
    document.body.append(container);
    try {
      mermaid.initialize({
        startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true,
        maxTextSize: 100000, theme: message.dark ? 'dark' : 'default', htmlLabels: false,
        themeCSS: '', flowchart: { htmlLabels: false },
        secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'htmlLabels', 'flowchart', 'themeCSS', 'dompurifyConfig'],
      });
      const { svg } = await mermaid.render(`dsh-mermaid-${++sequence}`, message.code, container);
      const clean = DOMPurify.sanitize(svg, {
        USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['style'],
        FORBID_TAGS: ['foreignObject', 'a', 'image'], FORBID_ATTR: ['href', 'xlink:href', 'target'],
      });
      send({ type: 'result', id: message.id, svg: clean, durationMs: performance.now() - start });
    } catch (error) {
      send({ type: 'error', id: message.id, error: String(error?.message || error).slice(0, 1200) });
    } finally {
      container.remove();
    }
  });
  tail = task.catch(() => {});
});
send({ type: 'ready' });
