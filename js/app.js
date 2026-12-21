import { seedFiles } from '../data/index.js';
import { h, openSheet, showToast } from './dom.js';
import { cleanNumber, exportJson, mergeLists, mergeSeed, readJsonText, sameName } from './lists.js';
import { palettes, themeVars } from './palettes.js';
import { newId, pickEpisode } from './random.js';
import { clearReel, drift, reelMode, spin } from './reel.js';
import { loadState, saveState } from './storage.js';

const $ = (selector) => document.querySelector(selector);
const darkTheme = matchMedia('(prefers-color-scheme: dark)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let state = { shows: [], seen: {}, prefs: { show: 'all', skip: true, palette: 'forest' } };
let resultId = null; // the episode shown under the reel
let lastPickId = null;
let reelSelection; // the selection the reel was last drawn for

// ---- State ----

/** Updates the screen first, then saves. If saving fails, puts everything back and says so. */
function update(changes) {
  const before = state;
  state = { ...state, ...changes };
  render();
  try {
    saveState(before, state);
    return true;
  } catch (error) {
    console.error(error);
    state = before;
    render();
    showToast("Couldn't save that, so it's been undone. The browser's storage may be full or turned off.");
    return false;
  }
}

const updatePrefs = (changes) => update({ prefs: { ...state.prefs, ...changes } });

const updateShow = (id, changes) =>
  update({ shows: state.shows.map((show) => (show.id === id ? { ...show, ...changes } : show)) });

function updateEpisode(id, changes) {
  const { show } = findEpisode(id);
  const episodes = show.episodes.map((episode) => (episode.id === id ? { ...episode, ...changes } : episode));
  return updateShow(show.id, { episodes });
}

function findEpisode(id) {
  for (const show of state.shows) {
    const episode = show.episodes.find((item) => item.id === id);
    if (episode) return { show, episode };
  }
  return null;
}

/** 'all', a show's id, or null when there are no shows. */
function selection() {
  const { shows, prefs } = state;
  if (prefs.show === 'all' && shows.length > 1) return 'all';
  return (shows.find((show) => show.id === prefs.show) ?? shows[0])?.id ?? null;
}

const selectedShows = () => state.shows.filter((show) => ['all', show.id].includes(selection()));
const selectedItems = () => selectedShows().flatMap((show) => show.episodes.map((episode) => ({ show, episode })));
const drawPool = () => selectedItems().filter(({ episode }) => !(state.prefs.skip && episode.listened));

// ---- Drawing the screen ----

const plural = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;
const joinDetails = (...parts) => parts.filter(Boolean).join(' · ');

function formatDate(date) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!parts) return date;
  const options = { day: 'numeric', month: 'short', year: 'numeric' };
  return new Date(parts[1], parts[2] - 1, parts[3]).toLocaleDateString(undefined, options);
}

/** Show name (if asked for), number and date on one line. */
const episodeDetails = ({ show, episode }, withShow) =>
  joinDetails(withShow && show.name, episode.number !== undefined && `Episode ${episode.number}`, episode.date && formatDate(episode.date));

function render() {
  renderTheme();
  const selected = selection();
  const pool = drawPool();
  renderReel(selected, pool);
  $('#show-button').replaceChildren(h('span', {}, selected === 'all' ? 'All shows' : (selectedShows()[0]?.name ?? 'No shows')));
  $('#skip input').checked = state.prefs.skip;
  $('#pick').disabled = !pool.length || reelMode() === 'spin';
  renderResult(pool);
  renderAddForm(selected);
  renderRows();
}

function renderTheme() {
  const palette = state.prefs.palette in palettes ? state.prefs.palette : 'forest';
  const vars = themeVars(palette, darkTheme.matches);
  for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
  $('meta[name="theme-color"]').content = vars['--bg'];
}

/** Resets the reel when the selection changes or the episode it landed on is gone. */
function renderReel(selected, pool) {
  if (reelSelection !== selected) {
    reelSelection = selected;
    resultId = null;
    clearReel();
  }
  if (!findEpisode(resultId)) resultId = null;
  if (reelMode() === 'spin' || resultId) return;
  if (!pool.length) clearReel();
  else if (reelMode() !== 'drift') drift(pool);
}

function renderResult(pool) {
  const found = findEpisode(resultId);
  const content = [];

  if (found) {
    const { id, title, description, listened, url } = found.episode;
    const toggle = () => {
      updateEpisode(id, { listened: !listened });
      $('#result button')?.focus({ preventScroll: true });
    };
    content.push(
      h('p', {}, episodeDetails(found, true)),
      h('h2', {}, title),
      description && h('p', { className: 'description' }, description),
      h(
        'div',
        { className: 'actions' },
        h('button', { type: 'button', onclick: toggle }, listened ? '✓ Listened' : 'Mark as listened'),
        url?.startsWith('https://') &&
          h(
            'a',
            { className: 'button', href: url, target: '_blank', rel: 'noopener' },
            url.startsWith('https://open.spotify.com/') ? 'Open in Spotify' : 'Open episode'
          )
      ),
      !pool.length && h('p', {}, "You've listened to everything here.")
    );
  } else if (!state.shows.length) {
    content.push(h('h2', {}, 'No shows yet'), h('p', {}, 'Import a list, or add a show from the menu at the top.'));
  } else if (!selectedItems().length) {
    content.push(h('h2', {}, 'No episodes in this list yet'));
  } else if (!pool.length) {
    content.push(h('h2', {}, "You've listened to everything here"));
  } else if (reelMode() !== 'spin') {
    content.push(h('p', {}, `Press Pick for a random episode from ${plural(pool.length, 'episode')}.`));
  }
  $('#result').replaceChildren(...content.filter(Boolean));
}

function renderAddForm(selected) {
  const form = $('#add');
  const { show } = form.elements;
  const chosen = show.value;
  form.hidden = !selected;
  show.hidden = selected !== 'all';
  show.replaceChildren(...selectedShows().map(({ id, name }) => h('option', { value: id }, name)));
  if (selectedShows().some(({ id }) => id === chosen)) show.value = chosen;
}

function renderRows() {
  const query = $('#search').value.trim().toLowerCase();
  const items = selectedItems();
  const matches = items.filter(({ episode }) =>
    [episode.number, episode.title, episode.description].some((value) => String(value ?? '').toLowerCase().includes(query))
  );
  const listened = items.filter(({ episode }) => episode.listened).length;

  $('#count').textContent = joinDetails(
    plural(items.length, 'episode'),
    listened > 0 && `${listened.toLocaleString()} listened`,
    query && `${matches.length.toLocaleString()} found`
  );
  $('#search').hidden = !items.length;
  $('#rows').replaceChildren(...matches.map(episodeRow));
}

function episodeRow(item) {
  const { id, title, listened } = item.episode;
  const tick = (event) => {
    updateEpisode(id, { listened: event.target.checked });
    $(`[data-id="${id}"]`)?.focus({ preventScroll: true }); // the rows were just redrawn
  };
  return h(
    'li',
    {},
    h(
      'label',
      { className: 'tick' },
      h('input', { type: 'checkbox', checked: Boolean(listened), 'data-id': id, 'aria-label': `Listened to ${title}`, onchange: tick })
    ),
    h('div', { className: 'about' }, title, h('small', {}, episodeDetails(item, selection() === 'all'))),
    h('button', { type: 'button', 'aria-label': `Edit ${title}`, onclick: () => openEpisode(id) }, 'Edit'),
    h('button', { type: 'button', className: 'remove', 'aria-label': `Remove ${title}`, onclick: () => removeEpisode(id) }, 'Remove')
  );
}

// ---- Picking ----

async function pick() {
  const pool = drawPool();
  if (!pool.length || reelMode() === 'spin') return;
  const winner = pickEpisode(pool, lastPickId);
  lastPickId = winner.episode.id;
  resultId = null;
  scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  const landing = spin(pool, winner);
  $('#pick').disabled = true;
  $('#result').replaceChildren();

  if (!(await landing)) return;
  resultId = winner.episode.id;
  render();
  if (!reducedMotion.matches) $('#result').animate([{ opacity: 0 }, { opacity: 1 }], 350);
}

// ---- Episodes ----

/** Reads a form's fields by name. Blank ones come back as undefined. */
function readForm(form) {
  const values = {};
  for (const [name, value] of new FormData(form)) values[name] = value.trim() || undefined;
  if (values.number) values.number = cleanNumber(values.number);
  return values;
}

function addEpisode(event) {
  event.preventDefault();
  const form = event.target;
  const { title, number, show: chosenId } = readForm(form);
  if (!title) return;
  const show = state.shows.find(({ id }) => id === (selection() === 'all' ? chosenId : selection()));
  const episode = { id: newId(), title, ...(number !== undefined && { number }) };
  if (!updateShow(show.id, { episodes: [...show.episodes, episode] })) return;
  form.elements.title.value = '';
  form.elements.number.value = '';
  showToast(`Added to ${show.name}.`);
}

function removeEpisode(id) {
  const { show, episode } = findEpisode(id);
  const index = show.episodes.indexOf(episode);
  if (!updateShow(show.id, { episodes: show.episodes.filter((item) => item !== episode) })) return;
  showToast(`Removed "${episode.title}".`, () => {
    const current = state.shows.find((item) => item.id === show.id);
    if (current) updateShow(show.id, { episodes: current.episodes.toSpliced(index, 0, episode) });
  });
}

function openEpisode(id) {
  const { episode } = findEpisode(id);
  const field = (label, name, props = {}, tag = 'input') => h('label', {}, label, h(tag, { ...props, name, value: episode[name] ?? '' }));
  const error = h('p', { className: 'error', role: 'alert' });
  const save = (event) => {
    event.preventDefault();
    const values = readForm(event.target);
    if (!values.title) return (error.textContent = 'Give the episode a title.');
    if (values.url && !values.url.startsWith('https://')) return (error.textContent = 'The link needs to start with https://');
    // The date box is blank if it couldn't read the saved date, so don't wipe a date nobody touched.
    if ((values.date ?? '') === shownDate) values.date = episode.date;
    close();
    updateEpisode(id, values);
  };
  const form = h(
    'form',
    { onsubmit: save },
    field('Title', 'title'),
    field('Number', 'number'),
    field('Date', 'date', { type: 'date' }),
    field('Link', 'url', { inputMode: 'url', placeholder: 'https://' }),
    field('Description', 'description', { rows: 4 }, 'textarea'),
    error,
    h('button', {}, 'Save')
  );
  const shownDate = form.elements.date.value;
  const remove = () => {
    close();
    removeEpisode(id);
  };
  const close = openSheet('Edit episode', [form, h('button', { type: 'button', className: 'danger', onclick: remove }, 'Remove episode')]);
}

// ---- Shows ----

function openShowPicker() {
  const option = (id, name, count) => {
    const choose = () => {
      close();
      updatePrefs({ show: id });
    };
    const props = { type: 'button', className: 'quiet', 'aria-pressed': String(selection() === id), onclick: choose };
    return h('button', props, h('span', {}, name), h('span', {}, count.toLocaleString()));
  };
  const openEditor = (show) => {
    close();
    openShow(show);
  };
  const total = state.shows.reduce((sum, show) => sum + show.episodes.length, 0);

  const close = openSheet('Shows', [
    state.shows.length > 1 && h('div', { className: 'line' }, option('all', 'All shows', total)),
    ...state.shows.map((show) =>
      h(
        'div',
        { className: 'line' },
        option(show.id, show.name, show.episodes.length),
        h('button', { type: 'button', className: 'quiet', 'aria-label': `Edit ${show.name}`, onclick: () => openEditor(show) }, 'Edit')
      )
    ),
    h('button', { type: 'button', onclick: () => openEditor() }, 'Add show'),
  ]);
}

/** Adds a show, or renames or deletes the one it's given. */
function openShow(show) {
  const error = h('p', { className: 'error', role: 'alert' });
  const save = (event) => {
    event.preventDefault();
    const { name } = readForm(event.target);
    if (!name) return (error.textContent = 'Give the show a name.');
    if (state.shows.some((item) => item.id !== show?.id && sameName(item.name, name))) {
      return (error.textContent = 'You already have a show with that name.');
    }
    close();
    if (show) return updateShow(show.id, { name });
    const added = { id: newId(), name, episodes: [] };
    update({ shows: [...state.shows, added], prefs: { ...state.prefs, show: added.id } });
  };
  const remove = () => {
    close();
    deleteShow(show.id);
  };
  const close = openSheet(show ? 'Edit show' : 'Add show', [
    h('form', { onsubmit: save }, h('label', {}, 'Name', h('input', { name: 'name', value: show?.name ?? '' })), error, h('button', {}, 'Save')),
    show && h('button', { type: 'button', className: 'danger', onclick: remove }, 'Delete show'),
  ]);
}

function deleteShow(id) {
  const index = state.shows.findIndex((show) => show.id === id);
  const show = state.shows[index];
  if (!update({ shows: state.shows.toSpliced(index, 1) })) return;
  showToast(`Deleted ${show.name}.`, () => update({ shows: state.shows.toSpliced(index, 0, show) }));
}

// ---- Import and export ----

function openImport() {
  const files = h('input', { type: 'file', accept: '.json,application/json', multiple: true });
  const pasted = h('textarea', { rows: 5, placeholder: '["Episode one", "Episode two"]' });
  const preview = h('div', { className: 'preview', role: 'status' });

  const check = async () => {
    const lists = [];
    let skipped = 0;
    let source = '';
    try {
      const sources = await Promise.all([...files.files].map(async (file) => [file.name, await file.text()]));
      if (pasted.value.trim()) sources.push(['Pasted list', pasted.value]);
      if (!sources.length) throw new Error('Choose a file or paste a list first.');
      for (const [name, text] of sources) {
        source = `${name}: `;
        const found = readJsonText(text, name.replace(/\.json$/i, ''));
        lists.push(...found.lists);
        skipped += found.skipped;
      }
    } catch (error) {
      preview.replaceChildren(h('p', { className: 'error' }, `${source}${error.message} Nothing was imported.`));
      return;
    }
    preview.replaceChildren(
      ...lists.map(({ name, episodes }) => {
        const exists = state.shows.some((show) => sameName(show.name, name));
        return h('p', {}, h('strong', {}, name), `: ${plural(episodes.length, 'episode')}, ${exists ? 'added to the show you have' : 'new show'}`);
      }),
      h('p', { className: 'note', hidden: !skipped }, `Skipping ${plural(skipped, 'item')} with no title or number.`),
      h('button', { type: 'button', onclick: () => finish(lists, skipped) }, 'Import')
    );
  };

  const finish = (lists, skipped) => {
    const { shows, added, updated, duplicates } = mergeLists(state.shows, lists);
    close();
    if (!update({ shows })) return;
    showToast(`${added.toLocaleString()} added, ${updated.toLocaleString()} updated, ${(duplicates + skipped).toLocaleString()} skipped.`);
  };

  files.addEventListener('change', check);
  pasted.addEventListener('input', () => preview.replaceChildren()); // the preview is out of date now
  const close = openSheet('Import', [
    h('label', {}, 'Choose .json files', files),
    h('label', {}, 'Or paste a list', pasted),
    h('button', { type: 'button', className: 'quiet', onclick: check }, 'Check list'),
    preview,
  ]);
}

async function shareFile(name, json) {
  const fileName = `${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.json`;
  const file = new File([json], fileName, { type: 'application/json' });
  // Sharing needs https, so on the local server this downloads the file instead.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // they closed the share menu
    }
  }
  const link = h('a', { href: URL.createObjectURL(file), download: fileName });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

async function copyText(button, text) {
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // The clipboard needs https too. This older way works on the local server.
    const box = h('textarea', { value: text });
    button.after(box);
    box.select();
    copied = document.execCommand('copy');
    box.remove();
  }
  button.textContent = copied ? 'Copied' : "Couldn't copy";
}

function openOptions() {
  const exportRow = (label, fileName, shows, all) =>
    h(
      'div',
      { className: 'line' },
      h('button', { type: 'button', onclick: () => shareFile(fileName, exportJson(shows, all)) }, label),
      h(
        'button',
        { type: 'button', className: 'quiet', 'aria-label': `Copy: ${label}`, onclick: (event) => copyText(event.currentTarget, exportJson(shows, all)) },
        'Copy'
      )
    );

  const tiles = Object.entries(palettes).map(([id, palette]) => {
    const choose = () => {
      updatePrefs({ palette: id });
      tiles.forEach((tile) => tile.setAttribute('aria-pressed', String(tile.value === state.prefs.palette)));
    };
    const colors = [palette.card1, palette.card2, palette.card3, palette.highlight];
    const style = `background: ${palette.bg}; color: ${themeVars(id, false)['--text']}`;
    return h(
      'button',
      { type: 'button', value: id, 'aria-pressed': String(state.prefs.palette === id), style, onclick: choose },
      palette.name,
      h('span', {}, ...colors.map((color) => h('i', { style: `background: ${color}` })))
    );
  });

  const [show] = selectedShows();
  openSheet(
    'Options',
    [
      h('h3', {}, 'Export'),
      h('p', { className: 'note' }, 'Your lists are only saved in this browser. An export is your backup, and how you move them to another device.'),
      show && selection() !== 'all' && exportRow(`Export ${show.name}`, show.name, [show], false),
      state.shows.length > 1 && exportRow('Export all shows', 'all shows', state.shows, true),
      h('h3', {}, 'Colours'),
      h('div', { className: 'palettes' }, tiles),
    ],
    'drawer'
  );
}

// ---- Start ----

/** Adds anything new from the bundled files. A file that can't be loaded is reported and tried again next time. */
async function loadSeeds() {
  const responses = await Promise.allSettled(seedFiles.map((file) => fetch(`data/${file}`).then((response) => response.json())));
  let { shows, seen } = state;
  responses.forEach(({ value, reason }, i) => {
    try {
      if (reason) throw reason;
      ({ shows, seen } = mergeSeed(shows, seen, seedFiles[i], value));
    } catch (error) {
      console.error(seedFiles[i], error);
      showToast(`Couldn't load ${seedFiles[i]}.`);
    }
  });
  if (seen !== state.seen) update({ shows, seen });
}

$('#pick').addEventListener('click', pick);
$('#show-button').addEventListener('click', openShowPicker);
$('#import-button').addEventListener('click', openImport);
$('#options-button').addEventListener('click', openOptions);
$('#skip input').addEventListener('change', (event) => updatePrefs({ skip: event.target.checked }));
$('#add').addEventListener('submit', addEpisode);
$('#search').addEventListener('input', renderRows);
darkTheme.addEventListener('change', renderTheme);

renderTheme();
try {
  state = loadState();
  if (state.shows.length) render();
  await loadSeeds();
  render();
  // Another tab changed something, so pick up its version.
  addEventListener('storage', () => {
    state = loadState();
    render();
  });
} catch (error) {
  console.error(error);
  $('#pick').disabled = true;
  $('#result').replaceChildren(h('h2', {}, "Couldn't open your saved lists"), h('p', {}, 'Nothing has been changed. Try reloading the page.'));
}
