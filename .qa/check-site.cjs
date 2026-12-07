/* Structural checks in a DOM simulator. This does not render or open a browser. */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const { JSDOM, VirtualConsole } = require('jsdom');
const cssTree = require('css-tree');

const root = path.resolve(__dirname, '..');
const origin = 'https://nueva-semilla.test';
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const dataSource = fs.readFileSync(path.join(root, 'content.js'), 'utf8');
const report = {
  kind: 'structure-and-interaction-simulation',
  browserOpened: false,
  networkRequestsEnabled: false,
  visualLayoutVerified: false,
  limitations: [
    'DOM simulation does not verify layout, image rendering, real focus visibility or browser scrolling.',
    'External links are checked as addresses only; no network requests are sent.',
    'Responsive checks inspect CSS rules; they do not prove that a viewport renders correctly.',
    'Media checks verify controls and descriptive associations, not the accuracy or completeness of captions or transcripts.',
  ],
  routes: [],
  checks: [],
  errors: [],
};
const runtimeErrors = [];
const console = new VirtualConsole();
console.on('jsdomError', error => runtimeErrors.push(error.message));
const dom = new JSDOM(html, {
  url: origin + '/index.html',
  runScripts: 'outside-only',
  virtualConsole: console,
  // No resources option: jsdom does not load scripts, fonts, images or styles.
});
const { window } = dom;
const document = window.document;
let scrollPosition = 0;
let nextFrame = 0;
const frameTimers = new Map();
Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollPosition });
Object.defineProperty(window, 'pageYOffset', { configurable: true, get: () => scrollPosition });
Object.defineProperty(window, 'scrollX', { configurable: true, get: () => 0 });
window.scrollTo = (options, y) => {
  scrollPosition = Number(typeof options === 'object' ? options.top || 0 : y || 0);
};
window.HTMLElement.prototype.scrollIntoView = function () { scrollPosition = 0; };
window.requestAnimationFrame = callback => {
  const id = ++nextFrame;
  frameTimers.set(id, setImmediate(() => {
    frameTimers.delete(id);
    callback(window.performance.now());
  }));
  return id;
};
window.cancelAnimationFrame = id => {
  clearImmediate(frameTimers.get(id));
  frameTimers.delete(id);
};
window.matchMedia = query => ({
  media: query, matches: false, onchange: null,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
});
window.addEventListener('error', event => runtimeErrors.push(event.error?.stack || event.message));

function normalizeText(value) { return value.replace(/\s+/g, ' ').trim(); }
function check(condition, message) { assert.ok(condition, message); }
function checkRuntime(route) { check(runtimeErrors.length === 0, `${route}: runtime errors: ${runtimeErrors.join('; ')}`); }
function hasAccessibleName(element) {
  if (!element) return false;
  if (normalizeText(element.getAttribute('aria-label') || '')) return true;
  const ids = (element.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
  return ids.length > 0 && ids.every(id => normalizeText(element.ownerDocument.getElementById(id)?.textContent || '').length > 0);
}

function compareOriginalContent(data) {
  const original = { window: {} };
  const originalFile = 'C:/Users/hectornh/Documents/Codex/2026-09-07/quiero-que-hagas-la-web-del/outputs/nueva-semilla-web/content.js';
  vm.runInNewContext(fs.readFileSync(originalFile, 'utf8'), original, { timeout: 1000 });
  const previous = original.window.NuevaSemilla;
  const counts = {};
  for (const name of ['advice', 'products', 'experiences', 'participants', 'proposals', 'about']) {
    const before = Array.from(previous[name], item => item.id).sort();
    const after = Array.from(data[name], item => item.id).sort();
    if (name === 'participants') {
      for (const originalId of before) check(after.includes(originalId), name + ': original shared route removed: ' + originalId);
      assert.deepEqual(after.filter(id => !before.includes(id)), ['german', 'santiago'], name + ': unexpected added participant records');
    } else assert.deepEqual(after, before, name + ': stable content IDs changed');
    check(new Set(after).size === after.length, name + ': duplicate content IDs');
    counts[name] = after.length;
  }
  for (const [name, key] of [['media', item => item[4]], ['books', item => item.file]]) {
    assert.deepEqual(Array.from(data[name], key).sort(), Array.from(previous[name], key).sort(), name + ': original reference removed');
    counts[name] = data[name].length;
  }
  report.checks.push({ name: 'original-content-ids-and-reference-files-preserved', passed: true, counts });
}

async function flushFrames() {
  await new Promise(resolve => window.requestAnimationFrame(resolve));
}

function locationEvent(action, expectedHash) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error('Location event timeout: ' + expectedHash)), 3000);
    let completed = false;
    function finish(error) {
      if (completed) return;
      completed = true;
      clearTimeout(timeout);
      window.removeEventListener('hashchange', changed);
      window.removeEventListener('popstate', changed);
      error ? reject(error) : resolve();
    }
    function changed() {
      if (window.location.hash === expectedHash) {
        window.requestAnimationFrame(() => finish());
      }
    }
    window.addEventListener('hashchange', changed);
    window.addEventListener('popstate', changed);
    try { action(); } catch (error) { finish(error); }
  });
}

async function navigate(route) {
  const hash = '#' + route;
  if (window.location.hash === hash) { await flushFrames(); return; }
  await locationEvent(() => { window.location.hash = hash; }, hash);
  await flushFrames();
}

function localFile(address, context, baseFile = path.join(root, 'index.html')) {
  if (!address || /^(?:data:|blob:|mailto:|tel:)/i.test(address)) return null;
  const baseUrl = origin + '/' + path.relative(root, baseFile).split(path.sep).join('/');
  const url = new URL(address, baseUrl);
  if (url.origin !== origin) return null;
  const decoded = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  const resolved = path.resolve(root, decoded || 'index.html');
  check(resolved === root || resolved.startsWith(root + path.sep), `${context}: resource escapes site directory: ${address}`);
  check(fs.existsSync(resolved) && fs.statSync(resolved).isFile(), `${context}: local resource missing: ${address}`);
  return resolved;
}

function inspectMarkup(route, allowedRoutes, linkedRoutes) {
  const main = document.querySelector('main');
  check(main, `${route}: missing main`);
  check(main.querySelectorAll('h1').length === 1, `${route}: expected exactly one h1`);
  check(normalizeText(main.querySelector('h1').textContent).length > 0, `${route}: h1 is empty`);
  let previousHeadingLevel = 0;
  for (const heading of main.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    const level = Number(heading.tagName.slice(1));
    check(level <= previousHeadingLevel + 1, `${route}: heading skips from h${previousHeadingLevel} to h${level}: ${normalizeText(heading.textContent)}`);
    check(normalizeText(heading.textContent).length > 0, `${route}: empty heading h${level}`);
    previousHeadingLevel = level;
  }
  for (const image of document.querySelectorAll('img')) {
    check(image.hasAttribute('alt'), `${route}: img lacks alt: ${image.getAttribute('src')}`);
    const decorative = image.getAttribute('alt') === '' && (image.getAttribute('aria-hidden') === 'true' || hasAccessibleName(image.closest('a[aria-label], a[aria-labelledby]')));
    check(image.getAttribute('alt').trim().length > 0 || decorative, `${route}: image has empty alt without a labelled decorative context: ${image.getAttribute('src')}`);
    check(Number(image.getAttribute('width')) > 0 && Number(image.getAttribute('height')) > 0, `${route}: image lacks positive intrinsic dimensions: ${image.getAttribute('src')}`);
  }
  for (const link of document.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href');
    check(!/(?:undefined|null)/.test(href), `${route}: invalid href ${href}`);
    const url = new URL(href, origin + '/index.html');
    if (url.origin === origin && url.hash && (!url.pathname || url.pathname === '/index.html' || url.pathname === '/')) {
      const destination = decodeURIComponent(url.hash.slice(1));
      if (document.getElementById(destination)) continue;
      check(allowedRoutes.has(destination), `${route}: internal link not declared: ${href}`);
      linkedRoutes.add(destination);
    } else if (url.origin === origin) {
      localFile(href, route);
    } else {
      check(['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol), `${route}: unsupported link scheme ${href}`);
      if (link.target === '_blank') check(link.rel.includes('noopener'), `${route}: new-tab link lacks noopener`);
    }
    if (link.target === '_blank') {
      const accessibleLabel = link.getAttribute('aria-label') || link.textContent;
      check(/(?:otra|nueva) pestaña/i.test(accessibleLabel), `${route}: new-tab link does not announce its destination context: ${href}`);
    }
    check(normalizeText(link.textContent).length > 0 || hasAccessibleName(link) || link.querySelector('img[alt]:not([alt=""])'), `${route}: link has no accessible label: ${href}`);
  }
  for (const element of document.querySelectorAll('img[src], script[src], source[src], video[poster], link[href]')) {
    for (const attribute of ['src', 'poster', 'href']) {
      if (element.hasAttribute(attribute)) localFile(element.getAttribute(attribute), route);
    }
  }
  for (const element of document.querySelectorAll('[srcset]')) {
    for (const entry of element.getAttribute('srcset').split(',')) {
      const address = entry.trim().split(/\s+/)[0];
      localFile(address, route);
    }
  }
  const ids = Array.from(document.querySelectorAll('[id]'), node => node.id);
  check(new Set(ids).size === ids.length, `${route}: duplicate element IDs`);
  for (const card of document.querySelectorAll('.participant-card')) {
    check(card.querySelectorAll('a[href]').length === 1, `${route}: participant card duplicates navigation tab stops`);
    check(hasAccessibleName(card.querySelector('a[href]')), `${route}: participant card link lacks a resolved accessible name`);
  }
  checkRuntime(route);
}

function checkCss() {
  const stylesheets = new Set(Array.from(document.querySelectorAll('link[rel~="stylesheet"]'), element => localFile(element.getAttribute('href'), 'stylesheet')));
  let ruleCount = 0;
  let localUrls = 0;
  let fontFaceCount = 0;
  for (const file of stylesheets) {
    const css = fs.readFileSync(file, 'utf8');
    const parseErrors = [];
    const ast = cssTree.parse(css, { onParseError: error => parseErrors.push(error.message) });
    check(parseErrors.length === 0, path.relative(root, file) + ': CSS parse errors: ' + parseErrors.join('; '));
    cssTree.walk(ast, {
      enter(node) {
        if (node.type === 'Atrule' && node.name === 'font-face') fontFaceCount++;
        if (node.type === 'Atrule' && node.name === 'import') {
          check(!/https?:/i.test(cssTree.generate(node)), 'CSS imports a remote stylesheet');
        }
        if (node.type === 'Url') {
          check(!/^https?:/i.test(node.value), 'CSS loads a remote image or font: ' + node.value);
          if (!node.value.startsWith('data:')) {
            const resolved = localFile(node.value, 'CSS ' + path.relative(root, file), file);
            if (resolved && resolved.endsWith('.css')) stylesheets.add(resolved);
            localUrls++;
          }
        }
        if (node.type === 'Rule') {
          ruleCount++;
          const selector = cssTree.generate(node.prelude);
          if (/\.side-nav\s+a\s+span(?:\b|$)/.test(selector) && !/aria-hidden/.test(selector)) {
            node.block.children.forEach(declaration => {
              if (declaration.type === 'Declaration' && ['display', 'visibility'].includes(declaration.property)) {
                check(!/^(none|hidden)$/.test(cssTree.generate(declaration.value)), 'CSS hides all side-nav label spans');
              }
            });
          }
        }
      },
    });
  }
  check(fontFaceCount > 0, 'Expected local @font-face declarations');
  const fontPreloads = Array.from(document.querySelectorAll('link[rel="preload"][as="font"]'));
  check(fontPreloads.length > 0, 'Expected at least one critical font preload');
  for (const fontPreload of fontPreloads) {
    localFile(fontPreload.getAttribute('href'), 'preloaded font');
    check(fontPreload.hasAttribute('crossorigin'), 'Font preload needs crossorigin for font-request mode');
  }
  report.checks.push({ name: 'css-syntax-local-fonts-mobile-label-rule', passed: true, stylesheets: stylesheets.size, rules: ruleCount, localUrls, fontFaceCount, visualLayoutVerified: false });
}

async function checkFreshDocument(hash, { reducedMotion = false } = {}) {
  const errors = [];
  const freshConsole = new VirtualConsole();
  freshConsole.on('jsdomError', error => errors.push(error.message));
  const freshDom = new JSDOM(html, {
    url: origin + '/index.html' + hash,
    runScripts: 'outside-only',
    virtualConsole: freshConsole,
  });
  const freshWindow = freshDom.window;
  freshWindow.scrollTo = () => {};
  freshWindow.HTMLElement.prototype.scrollIntoView = () => {};
  freshWindow.requestAnimationFrame = callback => setImmediate(() => callback(freshWindow.performance.now()));
  freshWindow.cancelAnimationFrame = clearImmediate;
  freshWindow.matchMedia = query => ({
    matches: reducedMotion && query.includes('prefers-reduced-motion'), media: query,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
  });
  freshWindow.addEventListener('error', event => errors.push(event.error?.stack || event.message));
  try {
    freshWindow.eval(dataSource);
    freshWindow.eval(source);
    await new Promise(resolve => freshWindow.requestAnimationFrame(resolve));
    check(errors.length === 0, `Fresh document ${hash}: runtime errors: ${errors.join('; ')}`);
    return { window: freshWindow, document: freshWindow.document, close: () => freshDom.window.close() };
  } catch (error) {
    freshDom.window.close();
    throw error;
  }
}

async function checkArchiveDeepLinks(data) {
  const archive = 'quienes-somos/contenido-mediatico';
  await navigate(archive);
  for (const [filter, query] of [['Video', 'video'], ['Lectura', 'lectura'], ['Todos', '']]) {
    const button = document.querySelector(`[data-filter="${filter}"]`);
    button.focus();
    const position = scrollPosition = 330;
    button.click();
    await flushFrames();
    const expected = '#' + archive + (query ? '?tipo=' + query : '');
    check(window.location.hash === expected, `Filter ${filter}: expected shareable address ${expected}, got ${window.location.hash}`);
    check(document.activeElement === button, `Filter ${filter}: applying a filter replaced the focused control`);
    check(scrollPosition === position, `Filter ${filter}: applying a filter moved the reading position`);
    const fresh = await checkFreshDocument(expected);
    try {
      const count = data.media.filter(item => filter === 'Todos' || item[1] === filter).length;
      check(fresh.document.querySelector(`[data-filter="${filter}"]`)?.getAttribute('aria-pressed') === 'true', `Shared ${expected}: incorrect selected filter`);
      check(fresh.document.querySelectorAll('.media-list .media-item').length === count, `Shared ${expected}: incorrect filtered content`);
    } finally { fresh.close(); }
  }
  for (const invalidValue of ['no-existe', 'constructor', '__proto__']) {
    const invalid = await checkFreshDocument('#' + archive + '?tipo=' + invalidValue);
    try {
      check(invalid.document.querySelector('[data-filter="Todos"]')?.getAttribute('aria-pressed') === 'true', `Invalid archive filter ${invalidValue} did not fall back to Todos`);
      check(invalid.document.querySelectorAll('.media-list .media-item').length === data.media.length, `Invalid archive filter ${invalidValue} dropped records`);
      check(!invalid.document.querySelector('.route-not-found'), `Invalid archive filter ${invalidValue} incorrectly hid the whole valid category`);
    } finally { invalid.close(); }
  }
  report.checks.push({ name: 'shareable-archive-filter-url-reload-invalid-value-focus-scroll', passed: true, isolatedDocuments: 6 });
}

async function checkLogoAndAnnouncements() {
  const button = document.querySelector('#logo-motion-toggle');
  const image = document.querySelector('#brand-logo');
  check(button?.tagName === 'BUTTON' && button.type === 'button', 'Logo animation control must be a native button');
  check(image, 'Brand logo identifier missing');
  check(!button.hidden, 'Logo control still hidden after script initialization');
  check(button.getAttribute('aria-pressed') === 'false', 'Normal-motion logo unexpectedly starts paused');
  button.focus();
  button.click();
  check(button.getAttribute('aria-pressed') === 'true', 'Logo pause does not update pressed state');
  check(image.getAttribute('src') === image.dataset.staticSrc, 'Logo pause does not select static image');
  check(/reanudar/i.test(button.textContent), 'Paused logo has no clear resume action');
  check(document.activeElement === button, 'Logo pause loses keyboard focus');
  button.click();
  check(button.getAttribute('aria-pressed') === 'false', 'Logo resume does not update pressed state');
  check(image.getAttribute('src') === image.dataset.animatedSrc, 'Logo resume does not restore animated image');
  const reduced = await checkFreshDocument('#inicio', { reducedMotion: true });
  try {
    const reducedButton = reduced.document.querySelector('#logo-motion-toggle');
    const reducedImage = reduced.document.querySelector('#brand-logo');
    check(reducedButton?.getAttribute('aria-pressed') === 'true', 'Reduced-motion logo does not start paused');
    check(reducedImage?.getAttribute('src') === reducedImage?.dataset.staticSrc, 'Reduced-motion startup does not select static image');
  } finally { reduced.close(); }
  const announcement = document.querySelector('#route-announcement');
  check(announcement?.getAttribute('aria-live') === 'polite', 'Route announcement needs aria-live polite');
  check(!announcement.closest('main'), 'Do not make the entire replacement main a live region');
  await navigate('quienes-somos/participantes/la-pequelette');
  check(/Pequelette/.test(announcement.textContent), 'Route change announcement lacks the current record');
  report.checks.push({ name: 'logo-native-pause-resume-reduced-motion-route-announcements', passed: true, actualKeyboardActivationVerified: false });
}

async function checkVideoDescription() {
  await navigate('quienes-somos/20-anos');
  const video = document.querySelector('video.anniversary-video');
  check(video?.hasAttribute('controls'), 'Archive video needs native media controls');
  check(video.hasAttribute('playsinline'), 'Archive video should allow inline playback');
  check(!video.hasAttribute('autoplay'), 'Archive video must not autoplay');
  for (const attribute of ['aria-labelledby', 'aria-describedby']) {
    const references = video.getAttribute(attribute)?.split(/\s+/).filter(Boolean) || [];
    check(references.length > 0, `Archive video lacks ${attribute}`);
    for (const reference of references) check(normalizeText(document.getElementById(reference)?.textContent || '').length > 0, `Archive video references missing description: ${reference}`);
  }
  report.checks.push({ name: 'video-native-controls-labelled-description', passed: true, mediaAlternativeAccuracyVerified: false });
}

async function checkParticipantCorrections(data) {
  const ivana = data.people.ivanaAcequias;
  const establishment = data.participants.find(item => item.id === 'tres-acequias');
  check(ivana?.establishment === 'El Buen Floreceer', 'Ivana: confirmed establishment name is not preserved exactly');
  check(ivana.location === 'Tres Acequias', 'Ivana: confirmed locality is not Tres Acequias');
  check(establishment?.name === 'El Buen Floreceer' && establishment.location === 'Tres Acequias', 'Ivana establishment: name or locality incorrect');
  check(establishment.people.includes('ivanaAcequias'), 'Ivana establishment: participant relationship missing');
  check(data.people.viviana.establishment === 'El Buen Vivir', 'Viviana: El Buen Vivir relationship missing');
  check(data.participants.find(item => item.id === 'el-buen-vivir')?.people.includes('viviana'), 'Viviana: missing from El Buen Vivir membership');
  check(data.people.gloria.establishment === 'La Ponderosa' && data.people.gloria.location === 'Coronel Moldes', 'Gloria: La Ponderosa or Coronel Moldes relationship missing');
  check(data.people.gloria.photo === 'assets/persona-archivo-miscelanea.png', 'Gloria: user-identified portrait not assigned to her profile');
  check(data.participants.filter(item => item.people?.includes('gloria')).length === 1, 'Gloria: duplicated establishment membership');
  localFile('assets/persona-gloria.png', 'Gloria original photograph preserved');
  check(!Object.hasOwn(data, 'additionalParticipants'), 'German and Santiago still use a separate participant collection');
  const personalRecords = ['german', 'santiago'].map(id => data.participants.find(item => item.id === id));
  for (const [index, record] of personalRecords.entries()) {
    const id = ['german', 'santiago'][index];
    check(record?.kind === 'person', id + ': participant record incorrectly treated as an establishment');
    assert.deepEqual(Array.from(record.people), [id], id + ': individual record has an incorrect membership');
    check(!/por confirmar/i.test(data.people[id].role), id + ': confirmed participant still labelled as an unconfirmed identity');
  }
  const couple = data.participants.find(item => item.id === 'paula-edgardo');
  check(couple?.kind === 'people', 'Paula and Edgardo should retain one shared people record');
  assert.deepEqual(Array.from(couple.people).sort(), ['edgardo', 'paula'], 'Paula and Edgardo shared record membership changed');
  check(data.participants.find(item => item.id === 'los-chanaritos')?.name === 'Los Chañaritos', 'Los Chañaritos: confirmed spelling missing');
  check(data.people.francisco.establishment === 'Los Chañaritos', 'Francisco: establishment spelling is not Los Chañaritos');
  check(data.links.chanaritos === 'https://www.instagram.com/loschanaritos.holistico/', 'Los Chañaritos: external Instagram address changed');

  await navigate('quienes-somos/participantes');
  const cards = Array.from(document.querySelectorAll('.participant-card'));
  check(cards.length === 13, 'Participant overview: expected eleven existing records plus German and Santiago');
  const goodLifeCard = cards.find(card => card.querySelector('a')?.getAttribute('href') === '#quienes-somos/participantes/el-buen-vivir');
  const ponderosaCard = cards.find(card => card.querySelector('a')?.getAttribute('href') === '#quienes-somos/participantes/la-ponderosa');
  check(goodLifeCard?.textContent.includes('Viviana'), 'Participant overview: Viviana missing from El Buen Vivir');
  check(ponderosaCard?.textContent.includes('Gloria'), 'Participant overview: Gloria missing from La Ponderosa');
  check(ponderosaCard?.querySelector('img[src*="persona-archivo-miscelanea.webp"]'), 'Participant overview: Gloria identified portrait missing');
  check(!document.querySelector('.photo-archive'), 'German and Santiago still appear in a separate section');
  check(!/sin establecimiento/i.test(document.querySelector('main').textContent), 'Overview still labels personal participants by their lack of establishment');
  for (const id of ['german', 'santiago']) {
    const matchingCards = cards.filter(card => card.querySelector('a')?.getAttribute('href') === '#quienes-somos/participantes/' + id);
    check(matchingCards.length === 1, id + ': missing or duplicated card in the shared participant grid');
    check(matchingCards[0].querySelector('img[src*="persona-' + id + '.webp"]'), id + ': own photograph missing in the shared participant grid');
  }
  check(cards.filter(card => card.querySelector('a')?.getAttribute('href') === '#quienes-somos/participantes/paula-edgardo').length === 1, 'Paula and Edgardo shared card missing or duplicated');

  for (const [id, label] of [['german', 'Participante'], ['santiago', 'Participante'], ['paula-edgardo', 'Participantes']]) {
    await navigate('quienes-somos/participantes/' + id);
    const panel = document.querySelector('.participant-panel');
    check(panel, id + ': personal profile route did not render');
    check(normalizeText(panel.querySelector('.eyebrow')?.textContent || '') === label, id + ': profile has an establishment label');
    check(!/sin establecimiento|Ubicación:\s*Por confirmar|Establecimiento:/i.test(panel.textContent), id + ': profile invents establishment information or labels absence');
    if (id !== 'paula-edgardo') {
      check(panel.querySelectorAll('.people-grid .person').length === 1, id + ': profile is not individual');
      check(panel.querySelector('img[src*="persona-' + id + '.webp"]'), id + ': profile photograph incorrect');
    } else check(panel.querySelectorAll('.people-grid .person').length === 2, 'Paula and Edgardo shared profile should show both people');
  }

  for (const route of ['quienes-somos/participantes/los-chanaritos', 'asesoramiento/bovino']) {
    await navigate(route);
    const text = normalizeText(document.querySelector('main').textContent);
    check(text.includes('Los Chañaritos'), route + ': confirmed establishment spelling missing');
    check(!text.includes('Los Chanaritos'), route + ': old establishment spelling remains');
    check(!document.querySelector('.route-not-found'), route + ': original shared route no longer works');
  }

  for (const route of ['quienes-somos/participantes/tres-acequias', 'asesoramiento/avicola', 'gastronomia/venta-directa/pollitos']) {
    await navigate(route);
    const text = normalizeText(document.querySelector('main').textContent);
    check(text.includes('El Buen Floreceer'), route + ': confirmed Ivana establishment missing');
    check(text.includes('Tres Acequias'), route + ': confirmed Ivana locality missing');
    check(!/Campo de Ivana|3 Acequias/.test(text), route + ': obsolete Ivana establishment name or locality remains');
    check(!document.querySelector('.route-not-found'), route + ': original shared route no longer works');
  }
  report.checks.push({ name: 'confirmed-establishment-names-unified-personal-records-and-photo-deduplication', passed: true, sharedGridRecords: 13, individualParticipantProfiles: 2, sharedCoupleProfiles: 1, originalSharedRoutesPreserved: true });
}

async function checkFileUrlHistory() {
  const fileErrors = [];
  const fileConsole = new VirtualConsole();
  fileConsole.on('jsdomError', error => fileErrors.push(error.message));
  const fileDom = new JSDOM(html, {
    url: pathToFileURL(path.join(root, 'index.html')).href,
    runScripts: 'outside-only',
    virtualConsole: fileConsole,
    // This is a URL identifier in a DOM simulator; no local resources are fetched.
  });
  const fileWindow = fileDom.window;
  fileWindow.scrollTo = () => {};
  fileWindow.HTMLElement.prototype.scrollIntoView = () => {};
  fileWindow.requestAnimationFrame = callback => setImmediate(() => callback(fileWindow.performance.now()));
  fileWindow.cancelAnimationFrame = clearImmediate;
  fileWindow.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  fileWindow.addEventListener('error', event => fileErrors.push(event.error?.stack || event.message));
  try {
    fileWindow.eval(dataSource);
    fileWindow.eval(source);
    await new Promise(resolve => fileWindow.requestAnimationFrame(resolve));
    check(fileWindow.history.state?.nuevaSemillaView, 'File URL: initial history state unavailable');
    const link = fileWindow.document.querySelector('a[href="#quienes-somos/participantes"]');
    check(link, 'File URL: participants link missing');
    await new Promise((resolve, reject) => {
      let completed = false;
      const timeout = setTimeout(() => finish(new Error('File URL: participants navigation event timeout')), 3000);
      function finish(error) {
        if (completed) return;
        completed = true;
        clearTimeout(timeout);
        fileWindow.removeEventListener('hashchange', changed);
        fileWindow.removeEventListener('popstate', changed);
        error ? reject(error) : resolve();
      }
      function changed() {
        if (completed) return;
        if (fileWindow.location.hash === '#quienes-somos/participantes') {
          fileWindow.requestAnimationFrame(() => {
            if (completed) return;
            if (fileWindow.document.querySelectorAll('.participant-card').length === fileWindow.NuevaSemilla.participants.length) finish();
          });
        }
      }
      fileWindow.addEventListener('hashchange', changed);
      fileWindow.addEventListener('popstate', changed);
      link.click();
      changed();
    });
    check(fileErrors.length === 0, 'File URL runtime errors: ' + fileErrors.join('; '));
    check(fileWindow.location.hash === '#quienes-somos/participantes', 'File URL: pushState navigation failed; current hash=' + fileWindow.location.hash);
    check(fileWindow.document.querySelectorAll('.participant-card').length === fileWindow.NuevaSemilla.participants.length, 'File URL: participants index did not render');
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('File URL: history back event timeout')), 3000);
      fileWindow.addEventListener('popstate', () => {
        clearTimeout(timeout);
        fileWindow.requestAnimationFrame(resolve);
      }, { once: true });
      fileWindow.history.back();
    });
    check(fileWindow.document.querySelector('#hero-title'), 'File URL: Back did not restore home');
    for (const [alias, canonical] of [['bibliografia', 'quienes-somos/bibliografia'], ['propuestas/talleres', 'propuestas/workshops']]) {
      await new Promise((resolve, reject) => {
        let completed = false;
        const timeout = setTimeout(() => finish(new Error('File URL alias normalization timeout: ' + alias)), 3000);
        function finish(error) {
          if (completed) return;
          completed = true;
          clearTimeout(timeout);
          fileWindow.removeEventListener('hashchange', changed);
          fileWindow.removeEventListener('popstate', changed);
          error ? reject(error) : resolve();
        }
        function changed() {
          if (['#' + canonical, '#' + alias].includes(fileWindow.location.hash)) fileWindow.requestAnimationFrame(() => finish());
        }
        fileWindow.addEventListener('hashchange', changed);
        fileWindow.addEventListener('popstate', changed);
        fileWindow.location.hash = '#' + alias;
      });
      check(['#' + canonical, '#' + alias].includes(fileWindow.location.hash), 'File URL: alias failed: ' + alias);
      check(!fileWindow.document.querySelector('.route-not-found'), 'File URL: alias rendered as not found: ' + alias);
      check(fileWindow.document.querySelector(alias === 'bibliografia' ? '.book-feature' : '.proposal'), 'File URL: alias rendered wrong category: ' + alias);
    }
    const fileArchive = '#quienes-somos/contenido-mediatico?tipo=video';
    await new Promise((resolve, reject) => {
      let completed = false;
      const timeout = setTimeout(() => finish(new Error('File URL: archive deep link event timeout')), 3000);
      function finish(error) {
        if (completed) return;
        completed = true;
        clearTimeout(timeout);
        fileWindow.removeEventListener('hashchange', changed);
        fileWindow.removeEventListener('popstate', changed);
        error ? reject(error) : resolve();
      }
      function changed() {
        if (completed) return;
        if (fileWindow.location.hash !== fileArchive) return;
        fileWindow.requestAnimationFrame(() => {
          if (completed) return;
          if (fileWindow.document.querySelector('[data-filter="Video"]')?.getAttribute('aria-pressed') === 'true') finish();
        });
      }
      fileWindow.addEventListener('hashchange', changed);
      fileWindow.addEventListener('popstate', changed);
      fileWindow.location.hash = fileArchive;
    });
    check(fileWindow.document.querySelectorAll('.media-item').length === fileWindow.NuevaSemilla.media.filter(item => item[1] === 'Video').length, 'File URL: shared Video filter rendered incorrect content');
    check(fileErrors.length === 0, 'File URL runtime errors: ' + fileErrors.join('; '));
    report.checks.push({ name: 'file-url-dom-history-navigation-back-aliases-filter-deep-link', passed: true, aliases: 2, networkRequestsEnabled: false, visualLayoutVerified: false });
  } finally {
    fileDom.window.close();
  }
}

async function main() {
  window.eval(dataSource);
  window.eval(source);
  await flushFrames();
  const data = window.NuevaSemilla;
  check(data, 'Content data unavailable');
  compareOriginalContent(data);
  const routes = new Map([
    ['inicio', 'La tierra nos reúne.'], ['explorar', 'La tierra nos reúne.'],
    ['asesoramiento', null], ['propuestas', null], ['gastronomia', null], ['mapa', null], ['quienes-somos', null],
  ]);
  data.advice.forEach(item => routes.set('asesoramiento/' + item.id, item.title));
  data.proposals.forEach(item => routes.set('propuestas/' + item.id, item.title));
  data.gastronomy.forEach(item => routes.set('gastronomia/' + item.id, null));
  data.products.forEach(item => routes.set('gastronomia/venta-directa/' + item.id, item.name));
  data.experiences.forEach(item => routes.set('gastronomia/experiencias/' + item.id, item.title));
  data.about.forEach(item => routes.set('quienes-somos/' + item.id, null));
  data.participants.forEach(item => routes.set('quienes-somos/participantes/' + item.id, item.name));
  const aliases = {
    'contenido-mediatico': 'quienes-somos/contenido-mediatico',
    'bibliografia': 'quienes-somos/bibliografia',
    'veinte-anos': 'quienes-somos/20-anos',
    'archivo-y-noticias': 'quienes-somos/contenido-mediatico',
    'quienes-somos/archivo-y-noticias': 'quienes-somos/contenido-mediatico',
    'productos-y-experiencias': 'gastronomia',
    'propuestas/talleres': 'propuestas/workshops',
  };
  const allowedRoutes = new Set([...routes.keys(), ...Object.keys(aliases)]);
  const linkedRoutes = new Set();
  for (const [route, expected] of routes) {
    await navigate(route);
    inspectMarkup(route, allowedRoutes, linkedRoutes);
    check(!document.querySelector('main .route-not-found'), `${route}: valid route rendered as not found`);
    if (expected) check(normalizeText(document.querySelector('main').textContent).replace(/\s/g, '').includes(normalizeText(expected).replace(/\s/g, '')), `${route}: expected record not rendered: ${expected}`);
    report.routes.push({ route, passed: true });
  }
  for (const [alias, canonical] of Object.entries(aliases)) {
    // Aliases may normalize by replaceState before the hash event is observed.
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { window.removeEventListener('hashchange', done); reject(new Error('Alias event timeout: ' + alias)); }, 3000);
      function done() { clearTimeout(timeout); window.removeEventListener('hashchange', done); resolve(); }
      window.addEventListener('hashchange', done);
      window.location.hash = '#' + alias;
    });
    await flushFrames();
    check(window.location.hash === '#' + canonical, `${alias}: did not normalize to canonical route`);
    inspectMarkup(alias, allowedRoutes, linkedRoutes);
    report.routes.push({ route: alias, canonical, passed: true });
  }
  report.checks.push({ name: 'all-declared-and-linked-routes', passed: true, routeCount: report.routes.length, linkedRouteCount: linkedRoutes.size });

  await navigate('inicio');
  const menu = document.querySelector('.menu-toggle');
  check(menu.getAttribute('aria-expanded') === 'false', 'Menu initially expanded');
  menu.click();
  check(menu.getAttribute('aria-expanded') === 'true', 'Menu did not expand');
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  check(menu.getAttribute('aria-expanded') === 'false', 'Escape did not close menu');
  check(document.activeElement === menu, 'Escape did not return focus to menu button');
  menu.click();
  const firstNav = document.querySelector('#primary-navigation a');
  firstNav.click();
  await flushFrames();
  check(window.location.hash === firstNav.getAttribute('href'), 'Navigation click did not change route');
  check(menu.getAttribute('aria-expanded') === 'false', 'Navigation click did not close menu');
  report.checks.push({ name: 'menu-expanded-escape-focus-navigation', passed: true });

  const archive = 'quienes-somos/contenido-mediatico';
  await navigate(archive);
  for (const filter of ['Video', 'Lectura', 'Todos']) {
    const button = document.querySelector(`[data-filter="${filter}"]`);
    check(button, 'Missing archive filter: ' + filter);
    button.click();
    const count = data.media.filter(item => filter === 'Todos' || item[1] === filter).length;
    check(document.querySelectorAll('.media-list .media-item').length === count, `Filter ${filter}: wrong item count`);
    check(document.querySelector('.result-count').textContent.includes(String(count)), `Filter ${filter}: wrong result label`);
    check(button.getAttribute('aria-pressed') === 'true', `Filter ${filter}: wrong pressed state`);
  }
  document.querySelector('[data-filter="Video"]').click();
  const archiveHistoryHash = window.location.hash;
  window.scrollTo({ top: 550 });
  window.dispatchEvent(new window.Event('scroll'));
  await navigate('inicio');
  await locationEvent(() => window.history.back(), archiveHistoryHash);
  await flushFrames();
  check(document.querySelector('[data-filter="Video"]').getAttribute('aria-pressed') === 'true', 'Archive filter lost after history back');
  check(scrollPosition === 550, `Archive scroll lost after history back: ${scrollPosition}`);
  report.checks.push({ name: 'archive-filters-counts-history-state-scroll', passed: true, simulatedScroll: true });
  await checkArchiveDeepLinks(data);
  await checkLogoAndAnnouncements();
  await checkVideoDescription();
  await checkParticipantCorrections(data);

  const unknownRoutes = ['no-existe', 'asesoramiento/no-existe', 'propuestas/no-existe', 'gastronomia/venta-directa/no-existe', 'quienes-somos/participantes/no-existe'];
  for (const unknown of unknownRoutes) {
    await navigate(unknown);
    const main = document.querySelector('main');
    check(/no encontramos|no existe|no encontrada|no encontrado|no est[aá] disponible/i.test(main.textContent), `${unknown}: missing not-found message`);
    check(!main.querySelector('.participant-panel, .product-detail, .advice-layout'), `${unknown}: unknown route shows an unrelated record`);
    checkRuntime(unknown);
  }
  report.checks.push({ name: 'unknown-routes-do-not-show-first-record', passed: true, count: unknownRoutes.length });
  const logo = document.querySelector('.brand picture');
  check(logo, 'Brand lacks picture for reduced motion');
  const reducedLogo = Array.from(logo.querySelectorAll('source')).find(item => item.media.includes('prefers-reduced-motion') && item.media.includes('reduce'));
  check(reducedLogo, 'Reduced-motion logo source missing');
  const initialMarkup = new JSDOM(html);
  try {
    check(initialMarkup.window.document.querySelector('.brand picture source[media*="prefers-reduced-motion"]')?.getAttribute('srcset').includes('logo-20-aniversario-static.webp'), 'Initial HTML does not provide a static logo for reduced motion');
  } finally { initialMarkup.window.close(); }
  localFile(reducedLogo.getAttribute('srcset'), 'reduced-motion logo');
  check(logo.querySelector('img').getAttribute('src').includes('optimized/logo-20-aniversario.webp'), 'Animated logo source not optimized');
  report.checks.push({ name: 'animated-and-reduced-motion-logo-sources', passed: true });
  checkCss();
  await checkFileUrlHistory();
  checkRuntime('end');
  report.passed = true;
}

main().catch(error => {
  report.passed = false;
  report.errors.push(error.stack || error.message);
  process.exitCode = 1;
}).finally(() => {
  report.runtimeErrors = runtimeErrors;
  fs.writeFileSync(path.join(__dirname, 'structural-report.json'), JSON.stringify(report, null, 2));
  process.stdout.write(JSON.stringify({ passed: report.passed, routeCount: report.routes.length, checks: report.checks, errors: report.errors, visualLayoutVerified: false }, null, 2) + '\n');
  dom.window.close();
});
