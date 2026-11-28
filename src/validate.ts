import { hasAcceptedExtension } from './headers';
import { FLOWCHART_TYPE, PLAIN_RECT_SHAPE, type DiagramModel } from './model';

export type RefusalReason =
  | 'extension'
  | 'parse'
  | 'not-flowchart'
  | 'subgraph'
  | 'styling'
  | 'linkstyle'
  | 'click'
  | 'shape'
  | 'render';

export type Refusal = { reason: RefusalReason; message: string };

export function extensionRefusal(name: string): Refusal | null {
  if (hasAcceptedExtension(name)) return null;
  return {
    reason: 'extension',
    message: `File "${name}" is not supported; open a .mmd or .mermaid file.`,
  };
}

export function parseRefusal(error: string): Refusal {
  return { reason: 'parse', message: `The diagram could not be parsed: ${error}` };
}

export function renderRefusal(): Refusal {
  return { reason: 'render', message: 'The diagram could not be displayed.' };
}

export function validate(model: DiagramModel): Refusal | null {
  if (model.type !== FLOWCHART_TYPE) {
    return {
      reason: 'not-flowchart',
      message: `Diagram type "${model.type}" is not supported; only flowcharts can be opened.`,
    };
  }
  if (model.flags.subgraphs) {
    return { reason: 'subgraph', message: 'Subgraphs are not supported.' };
  }
  if (model.flags.styling) {
    return { reason: 'styling', message: 'Styling (style, classDef, class) is not supported.' };
  }
  if (model.flags.linkStyle || model.edges.some((e) => e.hasStyleProps)) {
    return { reason: 'linkstyle', message: 'Edge styling (linkStyle or edge properties) is not supported.' };
  }
  if (model.flags.clicks) {
    return { reason: 'click', message: 'Click interactions are not supported.' };
  }
  const bad = model.nodes.find((n) => n.shape !== PLAIN_RECT_SHAPE);
  if (bad) {
    return {
      reason: 'shape',
      message: `Node "${bad.id}" has shape "${bad.shape}"; only plain rectangles ([text]) are supported.`,
    };
  }
  return null;
}
