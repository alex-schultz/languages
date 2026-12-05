(() => {
'use strict';

/* ------------------------------------------------------------------ helpers */

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

/** replaceChildren that skips null/false, so `cond && node` works. */
function put(node, ...kids) {
  node.replaceChildren(...kids.flat().filter(c => c != null && c !== false));
}

function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Segmented control. options: [[value, label], ...]. `wrap.set(v)` moves the selection silently. */
function seg(label, options, value, onChange) {
  const wrap = el('div', { class: 'seg', role: 'group', 'aria-label': label });
  wrap.set = v => {
    for (const b of wrap.children) {
      const on = b.dataset.v === v;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    }
  };
  for (const [v, text] of options) {
    wrap.append(el('button', { type: 'button', 'data-v': v, onclick: () => { wrap.set(v); onChange(v); } }, text));
  }
  wrap.set(value);
  return wrap;
}

/** Dropdown menu. options: [[value, label], ...]. `sel.set(v)` moves the selection silently. */
function dropdown(label, options, value, onChange) {
  const sel = el('select', { class: 'select', 'aria-label': label,
    // Hand focus back to the page afterwards, so the keyboard shortcuts keep working.
    onchange: () => { onChange(sel.value); sel.blur(); } },
    options.map(([v, text]) => el('option', { value: v }, text)));
  sel.set = v => { sel.value = v; };
  sel.set(value);
  return sel;
}

function control(label, node) {
  return el('label', { class: 'control' }, el('span', {}, label), node);
}

/** localStorage that never throws (private windows, blocked storage). */
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(`languages.${key}`)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(`languages.${key}`, JSON.stringify(value)); } catch { /* study on without saving */ }
  },
};

/* --------------------------------------------------------------------- data */

const { categories: CATEGORIES, languages: LANGUAGES } = window.PHRASES;
const BY_ID = new Map(LANGUAGES.map(l => [l.id, l]));

/** Phrases marked known, per language: { hebrew: Set(12, 40, ...) }. */
const known = (() => {
  const saved = store.get('known', {});
  const sets = new Map(LANGUAGES.map(l => [l.id, new Set(saved[l.id] ?? [])]));
  const save = () => store.set('known', Object.fromEntries([...sets].map(([id, set]) => [id, [...set]])));
  return {
    has: (lang, n) => sets.get(lang.id).has(n),
    count: lang => sets.get(lang.id).size,
    toggle(lang, n) { const set = sets.get(lang.id); if (!set.delete(n)) set.add(n); save(); },
    clear(lang) { sets.get(lang.id).clear(); save(); },
  };
})();

/* ------------------------------------------------------------------- speech */

/** Reads phrases aloud with voices installed on this computer. Never uses online voices. */
const speech = (() => {
  const synth = window.speechSynthesis;
  let voices = [];
  const listeners = new Set();
  const load = () => { voices = synth.getVoices().filter(v => v.localService); listeners.forEach(fn => fn()); };
  if (synth) { load(); synth.addEventListener?.('voiceschanged', load); }

  function voiceFor(lang) {
    const norm = v => v.lang.replace('_', '-').toLowerCase();
    const want = lang.tag.toLowerCase(), prefix = want.split('-')[0];
    return voices.find(v => norm(v) === want) ?? voices.find(v => norm(v).startsWith(prefix)) ?? null;
  }

  /** Drop what should not be read aloud: "(any time)" asides and the "..." fill-in-the-blank marks. */
  function lines(text) {
    const out = text.split('\n')
      .map(l => l.replace(/\([^)]*\)|（[^）]*）/g, '').replace(/\.{3}|…/g, '').trim())
      .filter(Boolean);
    return [...new Set(out)];
  }

  return {
    available: lang => !!voiceFor(lang),
    onChange: fn => listeners.add(fn),
    stop() { synth?.cancel(); },
    say(lang, text) {
      const voice = voiceFor(lang);
      if (!voice) return;
      synth.cancel();
      for (const line of lines(text)) {
        const u = new SpeechSynthesisUtterance(line);
        u.voice = voice; u.lang = voice.lang; u.rate = 0.8;
        synth.speak(u);
      }
    },
  };
})();

/* --------------------------------------------------------------- flashcards */

/** What each register label means, shown beside the card. */
const REGISTERS = {
  'Any setting': 'Works with anyone, in any situation.',
  'Formal': 'For strangers, staff, older people and work.',
  'Polite': 'Standard polite speech between adults who are not close.',
  'Informal': 'For friends, family and people who have invited it.',
};
const registerOf = p => p.reg ?? 'Any setting';

/** Shrink long phrases so they fit the card. CJK glyphs are about twice as wide as Latin ones. */
function sizeClass(text) {
  const rows = text.split('\n');
  const width = Math.max(...rows.map(r => [...r].reduce((w, ch) => w + (/[　-鿿가-힯]/.test(ch) ? 2 : 1), 0)));
  if (width > 24 || rows.length > 2) return ' s';
  if (width > 12 || rows.length > 1) return ' m';
  return '';
}

function cardsView(root) {
  const saved = store.get('settings', {});
  const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
  const s = {
    lang: BY_ID.get(location.hash.slice(1)) ?? BY_ID.get(saved.lang) ?? LANGUAGES[0],
    category: pick(saved.category, ['all', ...CATEGORIES.map((_, i) => String(i))], 'all'),
    front: pick(saved.front, ['native', 'english', 'phonetic', 'random'], 'native'),
    order: pick(saved.order, ['shuffled', 'numbered'], 'shuffled'),
    pool: pick(saved.pool, ['all', 'learning'], 'all'),
    deck: [], i: 0, flipped: false,
  };

  const front = el('div', { class: 'face front' });
  const back = el('div', { class: 'face back' });
  const card = el('button', { class: 'card', type: 'button', 'aria-label': 'Flip card', onclick: flip },
    el('div', { class: 'card-inner' }, front, back));
  const bar = el('i');
  const count = el('span', { class: 'count' });
  const tally = el('div', { class: 'tally' });
  const guide = el('details', { class: 'guide' });
  const usage = el('aside', { class: 'usage', 'aria-live': 'polite' });
  const prevBtn = el('button', { class: 'btn', type: 'button', onclick: () => go(-1) }, '← Prev');
  const nextBtn = el('button', { class: 'btn', type: 'button', onclick: () => go(1) }, 'Next →');
  const flipBtn = el('button', { class: 'btn primary', type: 'button', onclick: flip }, 'Flip');
  const speakBtn = el('button', { class: 'btn', type: 'button', onclick: speak }, '🔊 Speak');
  const knownBtn = el('button', { class: 'btn', type: 'button', onclick: toggleKnown });
  const langSeg = dropdown('Language', LANGUAGES.map(l => [l.id, l.name]), s.lang.id, v => setLang(BY_ID.get(v)));

  const current = () => s.deck[s.i];

  /** keep: stay on the same phrase number if it is still in the deck (used when switching language). */
  function build(keep) {
    const n = keep === true && s.order === 'numbered' ? current()?.p.n : null;
    let items = s.lang.phrases;
    if (s.category !== 'all') items = items.filter(p => p.cat === +s.category);
    if (s.pool === 'learning') items = items.filter(p => !known.has(s.lang, p.n));
    if (s.order === 'shuffled') items = shuffle(items);
    const faces = ['native', 'english', 'phonetic'];
    s.deck = items.map(p => ({ p, face: s.front === 'random' ? faces[Math.floor(Math.random() * 3)] : s.front }));
    s.i = Math.max(0, s.deck.findIndex(c => c.p.n === n));
    store.set('settings', { lang: s.lang.id, category: s.category, front: s.front, order: s.order, pool: s.pool });
    history.replaceState(null, '', `#${s.lang.id}`);
    speech.stop();
    show();
  }

  function setLang(lang) {
    s.lang = lang;
    langSeg.set(lang.id);
    put(guide,
      el('summary', {}, `${lang.name}: etiquette and pronunciation guide`),
      lang.usage.length > 0 && el('h3', {}, 'Formal, informal, and who is speaking'),
      lang.usage.length > 0 && el('ul', {}, lang.usage.map(line => el('li', {}, line))),
      el('h3', {}, 'Pronunciation'),
      el('ul', {}, lang.guide.map(line => el('li', {}, line))));
    build(true);
  }

  function meta(p) {
    return el('div', { class: 'meta' },
      el('span', {}, `#${p.n} · ${CATEGORIES[p.cat]}`),
      known.has(s.lang, p.n) && el('span', { class: 'tick' }, '✓ Known'));
  }

  function nativeText(p, cls) {
    return el('div', { class: cls + sizeClass(p.native), lang: s.lang.tag, dir: 'auto' }, p.native);
  }

  function fillFront({ p, face }) {
    const lang = s.lang;
    const body = {
      english: () => [
        el('div', { class: 'kind' }, registerOf(p) === 'Any setting' ? 'English' : `English · ${registerOf(p)} form`),
        el('div', { class: 'big' + sizeClass(p.en) }, p.en),
        p.sit && el('div', { class: 'sense' }, `(${p.sit})`),
        el('div', { class: 'sub' }, `How do you say it in ${lang.name}?`),
      ],
      native: () => [
        el('div', { class: 'kind' }, lang.name),
        nativeText(p, 'big'),
        el('div', { class: 'sub' }, 'How is it pronounced, and what does it mean?'),
      ],
      phonetic: () => [
        el('div', { class: 'kind' }, lang.phonLabel),
        el('div', { class: 'big' + (sizeClass(p.phon) || ' m') }, p.phon),
        p.like && el('div', { class: 'like' }, el('b', {}, 'Sounds like'), p.like),
        el('div', { class: 'sub' }, `What does it mean, and how is it written in ${lang.name}?`),
      ],
    }[face]();
    put(front, meta(p), body, el('div', { class: 'hint' }, 'Click or press Space to flip'));
  }

  /** The answer side always shows native spelling, phonetics and English; usage sits beside the card. */
  function fillBack({ p }) {
    put(back,
      meta(p),
      el('div', { class: 'kind' }, `${s.lang.name} · ${registerOf(p)}`),
      nativeText(p, 'big'),
      el('div', { class: 'phon' + (p.phon.length > 30 ? ' s' : '') }, p.phon),
      p.like && el('div', { class: 'like' }, el('b', {}, 'Sounds like'), p.like),
      el('div', { class: 'rule' }),
      el('div', { class: 'eng' }, p.en),
      p.sit && el('div', { class: 'sense' }, `(${p.sit})`),
    );
  }

  function show() {
    // Snap back to the front without animating, so the next answer never flashes by.
    s.flipped = false;
    card.classList.add('no-anim');
    card.classList.remove('flipped');
    const c = current();
    if (c) {
      fillFront(c);
      fillBack(c);
    } else {
      put(front,
        el('div', { class: 'kind' }, 'All done'),
        el('div', { class: 'big m' }, 'Nothing left to learn here'),
        el('div', { class: 'sub' }, 'Every phrase in this set is marked known. Switch Cards to All, or pick another category.'));
      put(back);
    }
    void card.offsetWidth;
    card.classList.remove('no-anim');
    const total = s.deck.length;
    count.textContent = total ? `${s.i + 1} / ${total}` : '0 / 0';
    bar.style.width = total ? `${((s.i + 1) / total) * 100}%` : '0';
    prevBtn.disabled = s.i === 0;
    nextBtn.disabled = s.i >= total - 1;
    card.disabled = flipBtn.disabled = !c;
    refresh();
  }

  /** Beside the card: when the phrase fits, and the other ways to say it. Hidden until the flip. */
  function fillUsage() {
    const c = current(), lang = s.lang;
    if (!c) return put(usage);
    if (!s.flipped) {
      const n = c.p.alts?.length ?? 0;
      return put(usage,
        el('h2', {}, 'Usage'),
        el('p', { class: 'muted' }, n ? `Flip the card to see when to use it and ${n} related ${n === 1 ? 'phrase' : 'phrases'}.`
          : 'Flip the card to see when to use it.'));
    }
    const reg = registerOf(c.p), voice = speech.available(lang);
    const alts = c.p.alts ?? [];
    const group = (title, list) => list.length > 0 && [
      el('h3', {}, title),
      ...list.map(a => el('div', { class: 'alt' },
        el('div', { class: 'form' }, a.form),
        el('div', { class: 'alt-native', lang: lang.tag, dir: 'auto' }, a.native),
        el('div', { class: 'alt-phon' }, a.phon),
        a.like && el('div', { class: 'like' }, el('b', {}, 'Sounds like'), a.like),
        el('button', { class: 'say', type: 'button', disabled: !voice, title: `Hear it in ${lang.name}`,
          'aria-label': `Hear: ${a.form}`, onclick: () => speech.say(lang, a.native) }, '🔊'))),
    ];
    put(usage,
      el('h2', {}, 'Usage'),
      el('p', {}, el('span', { class: 'chip' }, reg), ' ', REGISTERS[reg]),
      c.p.sit && el('p', {}, el('b', {}, 'This card: '), c.p.sit, '.'),
      c.p.note && el('p', { class: 'note', dir: 'auto' }, c.p.note),
      group('Same meaning, different form', alts.filter(a => !a.sit)),
      group('Different situation, different phrase', alts.filter(a => a.sit)),
      !alts.length && !c.p.note && el('p', { class: 'muted' }, 'No other forms to learn for this one.'));
  }

  /** Buttons and counters that change without moving to another card. */
  function refresh() {
    const c = current(), lang = s.lang;
    const isKnown = !!c && known.has(lang, c.p.n);
    knownBtn.textContent = isKnown ? '✓ Known' : 'Mark known';
    knownBtn.classList.toggle('known', isKnown);
    knownBtn.disabled = !c;
    fillUsage();
    const voice = speech.available(lang);
    speakBtn.disabled = !c || !voice;
    speakBtn.title = voice ? `Hear it in ${lang.name}` :
      `No ${lang.name} voice is installed. Add one in System Settings → Accessibility → Spoken Content → System Voice → Manage Voices.`;
    const k = known.count(lang);
    put(tally,
      `${k} of ${lang.phrases.length} ${lang.name} phrases marked known`,
      k > 0 && ' · ',
      k > 0 && el('button', { type: 'button', onclick: resetKnown }, 'Reset'));
  }

  function flip() {
    if (!current()) return;
    s.flipped = !s.flipped;
    card.classList.toggle('flipped', s.flipped);
    fillUsage();
  }
  function go(d) {
    const n = s.i + d;
    if (n < 0 || n >= s.deck.length) return;
    s.i = n; speech.stop(); show();
  }
  function speak() {
    const c = current();
    if (c) speech.say(s.lang, c.p.native);
  }
  function toggleKnown() {
    const c = current();
    if (!c) return;
    known.toggle(s.lang, c.p.n);
    // Redraw the badge in place; the card stays in this deck until the next restart, so it can be undone.
    for (const face of [front, back]) face.querySelector('.meta')?.replaceWith(meta(c.p));
    refresh();
  }
  function resetKnown() {
    known.clear(s.lang);
    build();
  }
  function stepLang(d) {
    const i = LANGUAGES.indexOf(s.lang);
    setLang(LANGUAGES[(i + d + LANGUAGES.length) % LANGUAGES.length]);
  }

  const kbd = (...keys) => keys.flatMap((k, i) => [i ? ' ' : null, el('kbd', {}, k)]);
  root.append(el('div', { class: 'cards' },
    el('div', { class: 'controls' },
      control('Language', langSeg),
      control('Category', dropdown('Category', [['all', 'All'], ...CATEGORIES.map((c, i) => [String(i), c])], s.category, v => { s.category = v; build(); })),
      control('Show first', seg('Show first', [['native', 'Native'], ['english', 'English'], ['phonetic', 'Phonetic'], ['random', 'Random']], s.front, v => { s.front = v; build(); })),
      control('Order', seg('Order', [['shuffled', 'Shuffled'], ['numbered', 'In order']], s.order, v => { s.order = v; build(); })),
      control('Cards', seg('Cards', [['all', 'All'], ['learning', 'Still learning']], s.pool, v => { s.pool = v; build(); })),
    ),
    card,
    el('div', { class: 'progress' }, bar),
    el('div', { class: 'row' },
      prevBtn, count, nextBtn, flipBtn, speakBtn, knownBtn,
      el('button', { class: 'btn', type: 'button', onclick: () => build() }, 'Restart'),
    ),
    usage,
    tally,
    el('div', { class: 'keys' },
      kbd('←', '→'), ' move  ·  ', kbd('Space'), ' flip  ·  ', kbd('S'), ' speak  ·  ',
      kbd('K'), ' mark known  ·  ', kbd('R'), ' restart  ·  ', kbd('[', ']'), ' language'),
    guide,
  ));
  speech.onChange(refresh);
  setLang(s.lang);

  return {
    ArrowLeft: () => go(-1), ArrowRight: () => go(1),
    ' ': flip, ArrowUp: flip, ArrowDown: flip,
    s: speak, k: toggleKnown, r: () => build(),
    '[': () => stepLang(-1), ']': () => stepLang(1),
  };
}

/* --------------------------------------------------------------------- main */

const keys = cardsView(document.getElementById('view'));

document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof HTMLSelectElement) return;   // let an open dropdown use its own keys
  const fn = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!fn) return;
  e.preventDefault();          // also stops Space from re-clicking a focused button
  fn();
});
})();
