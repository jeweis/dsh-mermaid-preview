import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import rendererSource from '#mermaid-renderer';
import { createFrameRenderer } from './frame-renderer.js';
import en from '../locale/en.json';
import zh from '../locale/zh.json';
import css from './style.css';
import { clampZoom, pngBlob, saveBlob, svgDocument } from './export.js';
import { createRenderQueue } from './render-queue.js';

const ID = 'dsh-mermaid-preview';
const enqueueRender = createRenderQueue();

function useSvgImage(svg) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    setImage({ svg, url });
    return () => URL.revokeObjectURL(url);
  }, [svg]);
  return image?.svg === svg ? image.url : undefined;
}

function rendererHost(engine) {
  return function RendererHost() {
    const frame = useRef(null);
    useEffect(() => engine.attach(frame.current), []);
    // A separate document keeps Mermaid's measuring SVGs out of the chat's
    // styles and MutationObservers. It has no visible controls or Host access.
    return <div aria-hidden="true" style={{ position: 'fixed', width: 0, height: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <iframe ref={frame} sandbox="allow-scripts" title="Mermaid rendering engine" tabIndex={-1}
        style={{ width: 1000, height: 1000, border: 0, visibility: 'hidden' }} />
    </div>;
  };
}

function Button({ children, ...props }) {
  return <button type="button" {...props}>{children}</button>;
}

function Viewer({ imageUrl, t, onClose }) {
  const dialog = useRef(null);
  const viewport = useRef(null);
  const drag = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  useEffect(() => {
    const element = viewport.current;
    const wheel = event => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setZoom(z => clampZoom(z * Math.exp(-event.deltaY * 0.002)));
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);
  function reset() { setZoom(1); setOffset({ x: 0, y: 0 }); }
  function stopDrag(event) {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  return <dialog ref={dialog} className="dsh-mm-dialog dsh-mm" aria-label={t('expand')}
    onClose={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dsh-mm-modal">
      <div className="dsh-mm-toolbar">
        <strong>Mermaid</strong><span className="dsh-mm-spacer" />
        <Button aria-label={t('zoomOut')} onClick={() => setZoom(z => clampZoom(z / 1.25))} disabled={zoom <= 0.25}>−</Button>
        <output aria-live="polite">{Math.round(zoom * 100)}%</output>
        <Button aria-label={t('zoomIn')} onClick={() => setZoom(z => clampZoom(z * 1.25))} disabled={zoom >= 8}>+</Button>
        <Button onClick={reset}>{t('reset')}</Button>
        <Button autoFocus onClick={onClose}>{t('close')}</Button>
      </div>
      <div ref={viewport} className="dsh-mm-viewport" tabIndex={0} aria-label={t('hint')}
        onKeyDown={event => {
          const step = event.shiftKey ? 100 : 30;
          const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
          if (moves[event.key]) {
            event.preventDefault();
            const [x, y] = moves[event.key];
            setOffset(p => ({ x: p.x + x, y: p.y + y }));
          } else if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(z => clampZoom(z * 1.25)); }
          else if (event.key === '-') { event.preventDefault(); setZoom(z => clampZoom(z / 1.25)); }
          else if (event.key === '0') { event.preventDefault(); reset(); }
        }}
        onPointerDown={event => {
          if (event.button !== 0) return;
          drag.current = { x: event.clientX - offset.x, y: event.clientY - offset.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => { if (drag.current) setOffset({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y }); }}
        onPointerUp={stopDrag} onPointerCancel={stopDrag}>
        <img className="dsh-mm-large-svg" src={imageUrl} alt="Mermaid" draggable={false}
          style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} />
      </div>
      <div className="dsh-mm-hint">{t('hint')}</div>
    </div>
  </dialog>;
}

function createFence(ctx, engine) {
  const t = ctx.locale.bind(ID);
  const subscribeLocale = fn => ctx.locale.subscribe(fn);
  const localeRevision = () => ctx.locale.getSnapshot().revision;
  const subscribeTheme = fn => ctx.on('theme/change', fn);
  const colorScheme = () => ctx.theme.getTheme().active.colorScheme;
  return function MermaidFence({ code, streaming, children }) {
    useSyncExternalStore(subscribeLocale, localeRevision);
    // Only a change of diagram palette requires another layout. Host snapshots
    // also change for font preferences, token layers, and registry updates.
    const theme = useSyncExternalStore(subscribeTheme, colorScheme);
    const root = useRef(null);
    const generation = useRef(0);
    const [mode, setMode] = useState('preview');
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const [busy, setBusy] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [retry, setRetry] = useState(0);
    const visibleSvg = !streaming && result?.code === code && result?.theme === theme ? result.svg : '';
    const imageUrl = useSvgImage(visibleSvg);
    useEffect(() => {
      const current = ++generation.current;
      setError('');
      setFeedback('');
      setExpanded(false);
      if (streaming || !code.trim()) return;
      let disposed = false;
      const started = performance.now();
      const isCurrent = () => !disposed && current === generation.current;
      enqueueRender(`${theme}\0${code}`, () => engine.render(code, theme === 'dark'), isCurrent).then(svg => {
        if (isCurrent()) setResult({ svg, code, theme, durationMs: performance.now() - started });
      }).catch(reason => {
        if (!disposed && current === generation.current) {
          setResult(null);
          setError(String(reason?.message || reason).slice(0, 1200));
        }
      });
      return () => { disposed = true; };
    }, [code, streaming, theme, retry]);
    async function action(operation) {
      setBusy(true);
      setFeedback('');
      try { setFeedback(await operation()); }
      catch (reason) { setFeedback(`${t('actionError')}: ${String(reason?.message || reason).slice(0, 240)}`); }
      finally { setBusy(false); }
    }
    function download(extension) {
      action(async () => {
        const blob = extension === 'png' ? await pngBlob(visibleSvg) : new Blob([svgDocument(visibleSvg).text], { type: 'image/svg+xml;charset=utf-8' });
        saveBlob(blob, extension, root.current);
        return t('downloaded');
      });
    }
    return <section ref={root} className="dsh-mm" aria-label="Mermaid">
      <style>{css}</style>
      <div className="dsh-mm-card">
        <div className="dsh-mm-toolbar">
          <strong>Mermaid</strong>
          <div className="dsh-mm-tabs" role="group" aria-label="Mermaid">
            <Button aria-pressed={mode === 'preview'} onClick={() => setMode('preview')}>{t('preview')}</Button>
            <Button aria-pressed={mode === 'source'} onClick={() => setMode('source')}>{t('source')}</Button>
          </div>
          <span className="dsh-mm-spacer" />
          <Button disabled={busy} onClick={() => action(async () => {
            await navigator.clipboard.writeText(code); return t('copied');
          })}>{t('copy')}</Button>
          <Button disabled={!visibleSvg || busy} onClick={() => download('svg')}>{t('svg')}</Button>
          <Button disabled={!visibleSvg || busy} onClick={() => download('png')}>{t('png')}</Button>
          <Button disabled={!imageUrl} onClick={() => setExpanded(true)}>{t('expand')}</Button>
        </div>
        {mode === 'source' || streaming || error ? <>
          {streaming && <p className="dsh-mm-notice" role="status">{t('streaming')}</p>}
          {error && <div className="dsh-mm-error" role="alert">
            <div>{t('renderError')} <Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button></div>
            <pre>{error}</pre>
          </div>}
          {children || <pre className="dsh-mm-source"><code>{code}</code></pre>}
        </> : visibleSvg && imageUrl ? <button type="button" className="dsh-mm-preview" aria-label={t('expand')} onClick={() => setExpanded(true)}>
          <img className="dsh-mm-svg" src={imageUrl} alt="Mermaid" draggable={false} />
        </button> : <p className="dsh-mm-notice" role="status">{code.trim() ? t('loading') : t('empty')}</p>}
        {visibleSvg && <div className="dsh-mm-notice">{t('rendered')} · {(result.durationMs / 1000).toFixed(2)} s</div>}
        {feedback && <div className="dsh-mm-notice" role="status">{feedback}</div>}
      </div>
      {expanded && imageUrl && <Viewer imageUrl={imageUrl} t={t} onClose={() => setExpanded(false)} />}
    </section>;
  };
}

export function apply(ctx) {
  const engine = createFrameRenderer(rendererSource);
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: `${ID}/renderer`, order: -100,
  }, rendererHost(engine)));
  ctx.effect(() => ctx.locale.register(ID, 'en', Object.fromEntries(Object.entries(en).filter(([key]) => key !== 'meta'))));
  ctx.effect(() => ctx.locale.register(ID, 'zh', Object.fromEntries(Object.entries(zh).filter(([key]) => key !== 'meta'))));
  ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
    name: 'conversation.chat.markdown.fence', key: 'mermaid', id: `${ID}/fence`, order: 10,
  }, createFence(ctx, engine)));
}
export const inject = ['slots', 'locale', 'theme'];
