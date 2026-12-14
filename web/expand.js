// Tapping the map or the photograph opens it big.
//
// Both are small on a phone because the card has to hold them beside everything
// else, and both are worth looking at properly. So each one is a button: it
// opens as a sheet over the page, and closes on a tap anywhere, on Escape, or
// on a close button. No chrome on the picture itself: the sheet is the page
// darkened, and the thing you tapped, at the size the screen allows.

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};

let open = null;

/** Close the sheet if one is open. */
export function closeSheet() {
  if (!open) return;
  const { sheet, restoreFocus } = open;
  open = null;
  sheet.classList.remove('is-open');
  document.body.classList.remove('sheet-open');
  setTimeout(() => sheet.remove(), 180);
  restoreFocus?.focus?.({ preventScroll: true });
}

/**
 * Make an element open as a sheet when it is tapped.
 * `what` is the words for the screen reader, e.g. "the map".
 * `options.caption` is a function returning a node to sit under the enlarged
 * thing - a photograph's caption and its credit belong with the picture, not
 * back on the page it was opened from.
 */
export function expandable(element, what, options = {}) {
  if (!element) return element;
  element.classList.add('expandable');
  element.setAttribute('role', 'button');
  element.setAttribute('tabindex', '0');
  element.setAttribute('aria-label', `Open ${what} bigger`);

  const openIt = () => {
    closeSheet();

    const sheet = el('div', 'sheet');
    // It is a dialog over the page, so it says so, and the page behind it is
    // not reachable while it is open.
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', `${what}, bigger`);
    const body = el('div', 'sheet-body');
    const copy = element.cloneNode(true);
    copy.removeAttribute('role');
    copy.removeAttribute('tabindex');
    copy.removeAttribute('aria-label');
    copy.classList.remove('expandable');
    copy.classList.add('sheet-thing');
    // The sheet sizes its own panel, and the thing inside it fills the panel
    // rather than the window. Sizing the copy to 100vw put the picture outside
    // the box that was meant to hold it: the frame ended up narrower than the
    // picture, with the picture bleeding past its rounded corners.
    if (copy.tagName.toLowerCase() === 'svg') {
      copy.style.width = '100%';
      copy.style.height = 'auto';
      copy.style.maxHeight = '76vh';
    }
    if (copy.tagName.toLowerCase() === 'img') {
      copy.style.width = '100%';
      copy.style.maxWidth = '100%';
      copy.style.maxHeight = '72vh';
      copy.style.objectFit = 'contain';
      copy.style.borderRadius = '14px';
    }
    const caption = typeof options.caption === 'function' ? options.caption() : null;
    if (caption) {
      const figure = el('div', 'sheet-figure');
      figure.append(copy, caption);
      body.append(figure);
    } else {
      body.append(copy);
    }
    const close = el('button', 'sheet-close', 'Close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    sheet.append(body, close);
    document.body.append(sheet);
    document.body.classList.add('sheet-open');
    requestAnimationFrame(() => sheet.classList.add('is-open'));

    sheet.addEventListener('click', (event) => {
      // Anything but the thing itself closes it, so a tap beside the picture
      // does what a person expects.
      if (event.target.closest('.sheet-thing') && event.target.tagName !== 'IMG') return;
      closeSheet();
    });
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      closeSheet();
    });
    // Tab stays inside: the sheet has one control, so Tab and Shift-Tab keep
    // the focus on it rather than walking off into a page nobody can see.
    sheet.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      event.preventDefault();
      close.focus({ preventScroll: true });
    });
    open = { sheet, restoreFocus: element };
    close.focus({ preventScroll: true });
  };

  element.addEventListener('click', openIt);
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openIt();
    }
  });
  return element;
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSheet();
});
