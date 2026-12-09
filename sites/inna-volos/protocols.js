(() => {
  'use strict';

  const catalog = document.querySelector('[data-protocol-catalog]');
  if (!catalog) return;
  const controls = catalog.querySelector('[data-catalog-controls]');
  const search = catalog.querySelector('#topic-search');
  const sphere = catalog.querySelector('#topic-sphere');
  const count = catalog.querySelector('#topic-results');
  const empty = catalog.querySelector('[data-no-results]');
  const reset = catalog.querySelector('[data-search-reset]');
  const groups = [...catalog.querySelectorAll('[data-topic-group]')];
  const topics = [...catalog.querySelectorAll('[data-topic-number]')];
  if (!controls || !search || !sphere || !count || !empty || !reset || !topics.length) return;

  const normalize = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('uk-UA').replace(/[’ʼ'\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
  const sphereNames = new Map([...sphere.options].map(option => [option.value, option.textContent]));
  const indexed = topics.map(element => ({
    element,
    number: element.getAttribute('data-topic-number'),
    title: element.getAttribute('data-topic-title'),
    sphere: element.getAttribute('data-topic-sphere'),
    checkbox: element.querySelector('input[type="checkbox"]'),
    text: normalize(element.getAttribute('data-topic-number') + ' ' + element.getAttribute('data-topic-title') + ' '
      + sphereNames.get(element.getAttribute('data-topic-sphere'))),
  }));

  function filterTopics() {
    const tokens = normalize(search.value).split(' ').filter(Boolean);
    const activeSphere = sphere.value;
    let visible = 0;
    for (const topic of indexed) {
      const matches = (!activeSphere || topic.sphere === activeSphere)
        && tokens.every(token => topic.text.includes(token));
      topic.element.hidden = !matches;
      if (matches) visible += 1;
    }
    for (const group of groups) {
      group.hidden = !indexed.some(topic => topic.sphere === group.getAttribute('data-topic-group') && !topic.element.hidden);
    }
    count.textContent = 'Показано ' + visible + ' із ' + topics.length + ' тем';
    empty.hidden = visible !== 0;
  }

  controls.hidden = false;
  controls.addEventListener('submit', event => event.preventDefault());
  search.addEventListener('input', filterTopics);
  sphere.addEventListener('change', filterTopics);
  reset.addEventListener('click', () => {
    search.value = '';
    sphere.value = '';
    filterTopics();
    search.focus();
  });

  const bar = document.querySelector('[data-selection-bar]');
  const selectionCount = document.querySelector('[data-selection-count]');
  const selectedList = document.querySelector('[data-selected-list]');
  const clear = document.querySelector('[data-selection-clear]');
  const copy = document.querySelector('[data-copy-selection]');
  const feedback = document.querySelector('[data-selection-feedback]');
  const fallback = document.querySelector('[data-copy-fallback]');
  const fallbackText = document.querySelector('[data-copy-text]');
  if (!bar || !selectionCount || !selectedList || !clear || !copy || !feedback || !fallback || !fallbackText) return;
  document.body.classList.toggle('catalog-ready', true);
  const selected = new Map();

  const selectionText = () => 'Вітаю, Інно! Хочу обговорити такі теми для сесії:\n'
    + [...selected.values()].map(topic => topic.number + '. ' + topic.title).join('\n');

  function renderSelection() {
    bar.hidden = selected.size === 0;
    document.body.classList.toggle('has-topic-selection', selected.size > 0);
    selectionCount.textContent = 'Обрано ' + selected.size + ' із 3 тем';
    selectedList.replaceChildren();
    for (const topic of selected.values()) {
      const item = document.createElement('li');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Прибрати тему ' + topic.title);
      const label = document.createElement('span');
      label.textContent = topic.number + '. ' + topic.title;
      const symbol = document.createElement('span');
      symbol.textContent = '×';
      symbol.setAttribute('aria-hidden', 'true');
      remove.append(label, symbol);
      remove.addEventListener('click', () => {
        selected.delete(topic.number);
        topic.checkbox.checked = false;
        renderSelection();
        if (!topic.element.hidden) topic.checkbox.focus();
        else if (selected.size) copy.focus();
        else search.focus();
      });
      item.append(remove);
      selectedList.append(item);
    }
    fallback.hidden = true;
    feedback.textContent = 'Скопіюйте обрані теми та надішліть їх Інні.';
  }

  for (const topic of indexed) {
    if (!topic.checkbox) continue;
    topic.checkbox.addEventListener('change', () => {
      if (topic.checkbox.checked && !selected.has(topic.number) && selected.size >= 3) {
        topic.checkbox.checked = false;
        feedback.textContent = 'Можна обрати до трьох тем. Приберіть одну, щоб додати іншу.';
        return;
      }
      if (topic.checkbox.checked) selected.set(topic.number, topic);
      else selected.delete(topic.number);
      renderSelection();
    });
  }
  clear.addEventListener('click', () => {
    for (const topic of selected.values()) topic.checkbox.checked = false;
    selected.clear();
    renderSelection();
    search.focus();
  });
  copy.addEventListener('click', async () => {
    if (!selected.size) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(selectionText());
      feedback.textContent = 'Скопійовано. Вставте текст у повідомлення Інні.';
    } catch {
      fallback.hidden = false;
      fallbackText.value = selectionText();
      fallbackText.focus();
      fallbackText.select();
      feedback.textContent = 'Скопіюйте текст нижче й надішліть його Інні.';
    }
  });
})();
