// Elements
export function element<T extends HTMLElement>(id: string): T {
  const result = document.getElementById(id);
  if (result === null) {
    throw new Error(`Missing element #${id}`);
  }
  return result as T;
}

export function externalLink(url: string, text: string): HTMLAnchorElement {
  const result = document.createElement("a");
  result.href = url;
  result.target = "_blank";
  result.rel = "noreferrer";
  result.textContent = text;
  return result;
}
