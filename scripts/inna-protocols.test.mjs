import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = new URL('../sites/inna-volos/', import.meta.url);
const served = new URL('../public/inna-volos/', import.meta.url);
const html = await readFile(new URL('protocols.html', source), 'utf8');
const script = await readFile(new URL('protocols.js', source), 'utf8');
const decode = value => value.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
const records = [...html.matchAll(/<li class="topic-item" id="topic-(\d+)" data-topic-number="(\d+)" data-topic-title="([^"]*)" data-topic-sphere="([^"]*)">/g)]
  .map(([, id, number, title, sphere]) => ({ id, number, title: decode(title), sphere }));
const spheres = [...html.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)]
  .map(([, value, textContent]) => ({ value, textContent: decode(textContent) }));

class Element {
  constructor(attributes = {}, textContent = '') {
    this.attributes = attributes;
    this.textContent = textContent;
    this.value = '';
    this.hidden = false;
    this.checked = false;
    this.children = [];
    this.events = new Map();
    this.queries = new Map();
    this.queryLists = new Map();
    this.classes = new Set();
    this.classList = { toggle: (name, enabled) => enabled ? this.classes.add(name) : this.classes.delete(name) };
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  setAttribute(name, value) { this.attributes[name] = value; }
  querySelector(selector) { return this.queries.get(selector) ?? null; }
  querySelectorAll(selector) { return this.queryLists.get(selector) ?? []; }
  addEventListener(name, callback) { this.events.set(name, callback); }
  append(...children) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  focus() { this.focused = true; }
  select() { this.selected = true; }
  async fire(name) { await this.events.get(name)?.({ preventDefault() {} }); }
}

function setup({ clipboardFails = false, clipboardMissing = false } = {}) {
  const controls = new Element();
  controls.hidden = true;
  const search = new Element();
  const sphere = new Element();
  sphere.options = spheres;
  const count = new Element();
  const empty = new Element();
  const reset = new Element();
  const groupElements = spheres.filter(({ value }) => value).map(({ value }) => new Element({ 'data-topic-group': value }));
  const topics = records.map(record => {
    const row = new Element({ 'data-topic-number': record.number, 'data-topic-title': record.title, 'data-topic-sphere': record.sphere });
    const checkbox = new Element();
    row.queries.set('input[type="checkbox"]', checkbox);
    return { ...record, row, checkbox };
  });
  const catalog = new Element();
  for (const [selector, element] of [
    ['[data-catalog-controls]', controls], ['#topic-search', search], ['#topic-sphere', sphere],
    ['#topic-results', count], ['[data-no-results]', empty], ['[data-search-reset]', reset],
  ]) catalog.queries.set(selector, element);
  catalog.queryLists.set('[data-topic-group]', groupElements);
  catalog.queryLists.set('[data-topic-number]', topics.map(topic => topic.row));
  const document = new Element();
  document.body = new Element();
  document.createElement = () => new Element();
  document.queries.set('[data-protocol-catalog]', catalog);
  const selection = {};
  for (const [name, selector] of [
    ['bar', '[data-selection-bar]'], ['count', '[data-selection-count]'], ['list', '[data-selected-list]'],
    ['clear', '[data-selection-clear]'], ['copy', '[data-copy-selection]'], ['feedback', '[data-selection-feedback]'],
    ['fallback', '[data-copy-fallback]'], ['textarea', '[data-copy-text]'],
  ]) {
    selection[name] = new Element();
    document.queries.set(selector, selection[name]);
  }
  selection.bar.hidden = true;
  const copied = [];
  const navigator = clipboardMissing ? {} : { clipboard: { async writeText(value) {
    if (clipboardFails) throw new Error('Permission denied');
    copied.push(value);
  } } };
  runInNewContext(script, { document, navigator }, { timeout: 1000 });
  return { controls, search, sphere, count, empty, reset, topics, groups: groupElements, selection, copied, document,
    visible: () => topics.filter(topic => !topic.row.hidden).map(topic => Number(topic.number)),
    async select(number, checked = true) {
      const topic = topics.find(item => Number(item.number) === number);
      topic.checkbox.checked = checked;
      await topic.checkbox.fire('change');
    },
  };
}

test('all 120 unique topics are static, grouped, and linked to the approved personal contact', () => {
  assert.equal(records.length, 120);
  assert.deepEqual(records.map(record => Number(record.number)), Array.from({ length: 120 }, (_, index) => index + 1));
  assert.ok(records.every(record => record.id === record.number));
  assert.equal(new Set(records.map(record => record.title)).size, 120);
  assert.equal(spheres.filter(sphere => sphere.value).length, 13);
  assert.ok(records.slice(0, 60).every(record => record.sphere !== 'other'));
  assert.ok(records.slice(60).every(record => record.sphere === 'other'));
  assert.equal(records[48].title, 'Реактивність vs авторство');
  assert.equal(records[64].title, 'Конфлікт із середовищем');
  assert.match(html, /<noscript>[\s\S]*напишіть Інні[\s\S]*<\/noscript>/);
  assert.match(html, /https:\/\/www\.instagram\.com\/innayvolos/);
  assert.doesNotMatch(html, /https:\/\/t\.me\/|Telegram/i);
  assert.doesNotMatch(html, /neuroprocess_inna|class="[^\"]*\breveal\b/);
});

test('standalone source and public assets are identical', async () => {
  for (const name of ['protocols.html', 'protocols.css', 'protocols.js']) {
    assert.deepEqual(await readFile(new URL(name, source)), await readFile(new URL(name, served)), `${name} differs`);
  }
});

test('Ukrainian search handles case, apostrophe variants, NBSP and combined sphere filtering', async () => {
  const page = setup();
  assert.equal(page.controls.hidden, false);
  page.search.value = 'САМООЦІНКА';
  await page.search.fire('input');
  assert.deepEqual(page.visible(), [33]);
  page.search.value = "КАР'ЄРА";
  await page.search.fire('input');
  assert.deepEqual(page.visible(), [31, 32, 33, 34, 35]);
  page.search.value = '  СВОЄЇ\u00a0СИЛИ  ';
  await page.search.fire('input');
  assert.deepEqual(page.visible(), [104]);
  page.search.value = '49';
  await page.search.fire('input');
  assert.deepEqual(page.visible(), [49]);
  page.search.value = 'дозвіл';
  page.sphere.value = 'finances';
  await page.sphere.fire('change');
  assert.deepEqual(page.visible(), [22]);
  assert.equal(page.count.textContent, 'Показано 1 із 120 тем');
});

test('empty search state is safe and reset restores all topics and groups', async () => {
  const page = setup();
  page.search.value = '<img src=x onerror=alert(1)>';
  await page.search.fire('input');
  assert.deepEqual(page.visible(), []);
  assert.equal(page.empty.hidden, false);
  assert.ok(page.groups.every(group => group.hidden));
  assert.equal(page.count.textContent, 'Показано 0 із 120 тем');
  page.sphere.value = 'other';
  await page.reset.fire('click');
  assert.equal(page.search.value, '');
  assert.equal(page.sphere.value, '');
  assert.equal(page.search.focused, true);
  assert.equal(page.visible().length, 120);
  assert.ok(page.groups.every(group => !group.hidden));
  assert.equal(page.empty.hidden, true);
});

test('selection is capped at three and survives filtering without sending messages', async () => {
  const page = setup();
  await page.select(1);
  await page.select(22);
  await page.select(104);
  await page.select(120);
  assert.equal(page.topics[119].checkbox.checked, false);
  assert.equal(page.selection.list.children.length, 3);
  assert.match(page.selection.feedback.textContent, /до трьох тем/);
  assert.equal(page.selection.bar.hidden, false);
  page.search.value = '49';
  await page.search.fire('input');
  assert.equal(page.selection.list.children.length, 3);
  await page.reset.fire('click');
  await page.selection.copy.fire('click');
  assert.equal(page.copied.length, 1);
  assert.equal(page.copied[0], 'Вітаю, Інно! Хочу обговорити такі теми для сесії:\n1. Самоцінність і гідність\n22. Дозвіл мати більше\n104. Прийняття своєї сили');
  await page.selection.list.children[1].children[0].fire('click');
  assert.equal(page.topics[21].checkbox.checked, false);
  assert.equal(page.selection.list.children.length, 2);
  await page.selection.clear.fire('click');
  assert.equal(page.selection.bar.hidden, true);
  assert.ok(page.topics.every(topic => !topic.checkbox.checked));
});

for (const clipboardOptions of [{ clipboardFails: true }, { clipboardMissing: true }]) {
  test(`clipboard fallback remains usable: ${JSON.stringify(clipboardOptions)}`, async () => {
    const page = setup(clipboardOptions);
    await page.select(65);
    await page.selection.copy.fire('click');
    assert.equal(page.selection.fallback.hidden, false);
    assert.match(page.selection.textarea.value, /65\. Конфлікт із середовищем/);
    assert.equal(page.selection.textarea.focused, true);
    assert.equal(page.selection.textarea.selected, true);
  });
}

test('removing a selected topic hidden by filters keeps keyboard focus on a visible control', async () => {
  const page = setup();
  await page.select(1);
  await page.select(22);
  page.search.value = '49';
  await page.search.fire('input');
  await page.selection.list.children[0].children[0].fire('click');
  assert.equal(page.selection.copy.focused, true);
  assert.notEqual(page.topics[0].checkbox.focused, true);
  await page.selection.list.children[0].children[0].fire('click');
  assert.equal(page.search.focused, true);
  assert.equal(page.selection.bar.hidden, true);
});
