// Spike harness (T1). T8 replaces this with the real app entry.
// Exposes Mermaid and the pinned selectors so e2e specs can drive them via page.evaluate.
import mermaid from 'mermaid';
import * as selectors from './mermaidSelectors';

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });

declare global {
  interface Window {
    __mde: { mermaid: typeof mermaid; selectors: typeof selectors };
  }
}

window.__mde = { mermaid, selectors };
