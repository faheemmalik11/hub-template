function findSingleOnboardingTarget(target: string): HTMLElement | null {
  const matches = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  for (const element of matches) {
    if (element.getClientRects().length > 0) return element;
  }
  return matches[0] ?? null;
}

export function findOnboardingTarget(target: string): HTMLElement | null {
  const found = target
    .split("|")
    .map((alternative) => findSingleOnboardingTarget(alternative))
    .filter((element): element is HTMLElement => element !== null);
  return found.find((element) => element.getClientRects().length > 0) ?? found[0] ?? null;
}

/**
 * Several elements sharing one `data-tour` value (a step that spotlights more than one field at
 * once, e.g. two share inputs in different table rows) spotlight as a single box, the union of
 * every visible match's bounding rect, rather than only the first match found.
 */
export function unionOnboardingTargetRect(dataTourValue: string): DOMRect | null {
  const matches = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-tour="${dataTourValue}"]`),
  ).filter((element) => element.getClientRects().length > 0);
  if (matches.length === 0) return null;
  const boxes = matches.map((element) => element.getBoundingClientRect());
  const top = Math.min(...boxes.map((box) => box.top));
  const left = Math.min(...boxes.map((box) => box.left));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  const right = Math.max(...boxes.map((box) => box.right));
  return new DOMRect(left, top, right - left, bottom - top);
}
