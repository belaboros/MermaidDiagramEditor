// App entry. Also exposes `window.__mde` for the e2e specs (spike/view drive the modules directly;
// smoke drives the live app through `__mde.app`).
import mermaid from 'mermaid';
import * as selectors from './mermaidSelectors';
import { parseModel, renderView } from './mermaidAdapter';
import { DiagramView } from './view';
import { stripHeaders } from './headers';
import { translatePath } from './geometry';
import { createApp, type App } from './app';

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });

/**
 * TEST SEAM (e2e only): a spec's addInitScript may set `window.__mdeTest.wrapRenderView` before
 * this bundle runs to wrap the real renderView. Absent in production, so nothing changes there.
 */
interface TestSeam {
  wrapRenderView?: (real: typeof renderView) => typeof renderView;
}

const seam = (window as Window & { __mdeTest?: TestSeam }).__mdeTest;
const app = createApp(document.getElementById('app')!, {
  renderView: seam?.wrapRenderView ? seam.wrapRenderView(renderView) : renderView,
});

const hook = { mermaid, selectors, parseModel, renderView, DiagramView, stripHeaders, translatePath, app };

declare global {
  interface Window {
    __mde: typeof hook & { app: App };
  }
}

window.__mde = hook;
