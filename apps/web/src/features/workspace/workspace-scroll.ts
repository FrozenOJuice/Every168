/** Domain pages scroll their main pane; standalone pages retain document scrolling. */
function scroller(element?: HTMLElement) {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    if (
      /(auto|scroll)/.test(getComputedStyle(node).overflowY) &&
      node.scrollHeight > node.clientHeight
    )
      return node;
  }
  return document.querySelector<HTMLElement>(
    ".domain-workspace > .domain-main",
  );
}

export function workspaceScrollTop() {
  return scroller()?.scrollTop ?? window.scrollY;
}

export function scrollWorkspaceTo(top: number) {
  (scroller() ?? window).scrollTo({ top, behavior: "instant" });
}

export function scrollWorkspaceBy(top: number, element?: HTMLElement) {
  (scroller(element) ?? window).scrollBy({ top, behavior: "instant" });
}
