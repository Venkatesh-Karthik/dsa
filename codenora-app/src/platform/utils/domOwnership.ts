/**
 * SMART ZERO Platform — DOM Ownership Utilities
 * Ensures strict compliance with ownerDocument and ownerWindow guidelines.
 */

export interface DomOwnershipProps {
  ownerDocument?: Document;
  ownerWindow?: Window;
}

export function resolveDomOwnership(
  element?: HTMLElement | null,
  propsDoc?: Document,
  propsWin?: Window,
): { doc: Document; win: Window } {
  const doc =
    propsDoc ||
    element?.ownerDocument ||
    (typeof document !== "undefined" ? document : ({} as Document));

  const win =
    propsWin ||
    doc?.defaultView ||
    (typeof window !== "undefined" ? window : ({} as Window));

  return { doc, win };
}
