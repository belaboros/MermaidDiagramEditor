const FRONT_MATTER = /^\s*---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
const DIRECTIVE = /%%\{[\s\S]*?\}%%/g;

export function stripHeaders(text: string): string {
  return text.replace(FRONT_MATTER, '').replace(DIRECTIVE, '');
}

export function hasAcceptedExtension(name: string): boolean {
  return /\.(mmd|mermaid)$/i.test(name);
}
