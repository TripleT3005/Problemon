// Elements
export function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (result === null) {
    throw new Error(`Missing element #${id}`);
  }
  return result as T;
}

/** Replaces the children and gives the focus back to the control with the same focus key, which would lose it otherwise. */
export function replaceKeepingFocus(container: HTMLElement, children: readonly Node[]): void {
  const focused = document.activeElement;
  const focusKey = focused instanceof HTMLElement && container.contains(focused) ? focused.dataset["focusKey"] : undefined;
  container.replaceChildren(...children);
  if (focusKey !== undefined) {
    [...container.querySelectorAll<HTMLElement>("[data-focus-key]")]
      .find((control) => control.dataset["focusKey"] === focusKey)
      ?.focus({ preventScroll: true });
  }
}

export function externalLink(url: string, text: string): HTMLAnchorElement {
  const result = document.createElement("a");
  result.href = url;
  result.target = "_blank";
  result.rel = "noreferrer";
  result.textContent = text;
  return result;
}
