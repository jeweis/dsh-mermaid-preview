export function rendererDocument(source, token) {
  // Only build-time JavaScript goes in this document. User-authored Mermaid is
  // transported by structured messages and can never terminate this script.
  const bootstrap = `window.__DSH_MERMAID_TOKEN__=${JSON.stringify(token)};\n${source}`.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'"><style>html,body{margin:0;width:1000px;font-family:Arial,sans-serif}</style><body><script>${bootstrap}</script></body>`;
}

// Side effects begin at attach(), owned by the rendering seat's React effect.
export function createFrameRenderer(source) {
  let frame;
  let detach;
  let requestId = 0;
  let ready;
  let mountedResolve;
  const mounted = new Promise(resolve => { mountedResolve = resolve; });
  const pending = new Map();
  const token = crypto.randomUUID();
  function attach(element) {
    if (detach) detach();
    frame = element;
    let resolveReady;
    let rejectReady;
    ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
    ready.catch(() => {});
    const startupTimer = setTimeout(() => rejectReady(new Error('Mermaid renderer did not start within 20 seconds')), 20000);
    const receive = event => {
      const message = event.data;
      if (event.source !== element.contentWindow || message?.token !== token) return;
      if (message.type === 'ready') {
        clearTimeout(startupTimer);
        resolveReady();
        return;
      }
      const request = pending.get(message.id);
      if (!request || !['result', 'error'].includes(message.type)) return;
      pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.type === 'result' && typeof message.svg === 'string') request.resolve(message.svg);
      else request.reject(new Error(String(message.error || 'Rendering failed')));
    };
    window.addEventListener('message', receive);
    element.srcdoc = rendererDocument(source, token);
    mountedResolve();
    const cleanup = () => {
      clearTimeout(startupTimer);
      window.removeEventListener('message', receive);
      const error = new DOMException('Renderer disposed', 'AbortError');
      rejectReady(error);
      for (const request of pending.values()) {
        clearTimeout(request.timer);
        request.reject(error);
      }
      pending.clear();
      if (frame === element) frame = undefined;
      if (detach === cleanup) detach = undefined;
    };
    detach = cleanup;
    return cleanup;
  }
  async function render(code, dark) {
    await mounted;
    await ready;
    if (!frame?.contentWindow) throw new Error('Mermaid renderer is unavailable');
    const id = ++requestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Mermaid rendering exceeded 30 seconds. Try a smaller diagram.'));
      }, 30000);
      pending.set(id, { resolve, reject, timer });
      try { frame.contentWindow.postMessage({ type: 'render', token, id, code, dark }, '*'); }
      catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
    });
  }
  return { attach, render };
}
