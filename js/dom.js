/** Builds an element. Text is always added as text, never as HTML, because lists can come from anywhere. */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (key in element) element[key] = value;
    else element.setAttribute(key, value);
  }
  element.append(...children.flat().filter(Boolean));
  return element;
}

/** Opens a modal sheet and returns a function that closes it. */
export function openSheet(title, content, className = '') {
  const dialog = h('dialog', { className: `sheet ${className}`, 'aria-label': title });
  const close = () => dialog.close();
  dialog.append(
    h('header', {}, h('h2', {}, title), h('button', { type: 'button', className: 'quiet', onclick: close }, 'Close')),
    h('div', { className: 'sheet-body' }, content)
  );
  // The dialog's content covers it completely, so a click on the dialog itself is a click on the backdrop.
  dialog.addEventListener('click', (event) => event.target === dialog && close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return close;
}

const toast = document.querySelector('#toast');
let toastTimer;

export function showToast(message, undo) {
  clearTimeout(toastTimer);
  const hide = () => toast.replaceChildren();
  const undoButton = undo && h('button', { type: 'button', onclick: () => { hide(); undo(); } }, 'Undo');
  toast.replaceChildren(h('div', {}, h('span', {}, message), undoButton));
  toastTimer = setTimeout(hide, undo ? 9000 : 5000);
}
