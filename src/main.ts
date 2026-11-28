// Spike harness (T1). T8 replaces this with the real app entry.
// Exposes Mermaid, the pinned selectors and the T6 view API so e2e specs can drive them via page.evaluate.
import mermaid from 'mermaid';
import * as selectors from './mermaidSelectors';
import { parseModel, renderView } from './mermaidAdapter';
import { DiagramView } from './view';
import { stripHeaders } from './headers';
import { translatePath } from './geometry';

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });

const hook = { mermaid, selectors, parseModel, renderView, DiagramView, stripHeaders, translatePath };

declare global {
  interface Window {
    __mde: typeof hook;
  }
}

window.__mde = hook;
