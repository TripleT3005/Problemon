// Tabs
/** Shows one panel of settings at a time; the address keeps the chosen tab, so that it survives a reload. */
export function bindTabs(tabList: HTMLElement): void {
  const tabs = [...tabList.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const select = (chosen: HTMLButtonElement): void => {
    for (const tab of tabs) {
      const selected = tab === chosen;
      tab.setAttribute("aria-selected", String(selected));
      // Only the chosen tab is part of the tab order; the arrow keys reach the others.
      tab.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      if (panel !== null) {
        panel.hidden = !selected;
      }
    }
  };
  const choose = (tab: HTMLButtonElement | undefined): void => {
    if (tab !== undefined) {
      select(tab);
      tab.focus();
      history.replaceState(null, "", `#${tabName(tab)}`);
    }
  };
  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => choose(tab));
    tab.addEventListener("keydown", (event) => {
      const target = tabTarget(event.key, index, tabs.length);
      if (target !== null) {
        event.preventDefault();
        choose(tabs[target]);
      }
    });
  }
  const first = tabs.find((tab) => `#${tabName(tab)}` === location.hash) ?? tabs[0];
  if (first !== undefined) {
    select(first);
  }
}

/** The tab a key leads to, from the last one on to the first and back; null for all other keys. */
export function tabTarget(key: string, index: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
      return (index + 1) % count;
    case "ArrowLeft":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

function tabName(tab: HTMLButtonElement): string {
  return tab.id.replace(/^tab-/, "");
}
