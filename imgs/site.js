import './site.css';
import './publication-search.css';
import './publication-search.js';
import '../assets/model-art.js';

// Keep the page interactive even if the optional WebGL bundle stalls.
const scene = document.querySelector('.hero-scene');
const observer = new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  const script = document.createElement('script');
  script.src = document.querySelector('script[data-scene]').dataset.scene;
  script.async = true;
  document.head.append(script);
});
// Let the browser land on a deep link before testing hero visibility.
if (document.documentElement.hasAttribute('data-jump')) {
  window.addEventListener('pageshow', () => requestAnimationFrame(() => {
    delete document.documentElement.dataset.jump;
    observer.observe(scene);
  }), {once: true});
} else {
  observer.observe(scene);
}

function setLang(lang){
  lang = lang === 'zh' ? 'zh' : 'en';
  document.body.setAttribute('data-lang', lang);
  try{ localStorage.setItem('site_lang', lang); }catch(e){}
  document.getElementById('btn-zh').classList.toggle('active', lang==='zh');
  document.getElementById('btn-en').classList.toggle('active', lang==='en');
  document.getElementById('btn-zh').setAttribute('aria-pressed', lang==='zh');
  document.getElementById('btn-en').setAttribute('aria-pressed', lang==='en');
  document.documentElement.setAttribute('lang', lang==='zh'?'zh-CN':'en');
}
setLang(document.documentElement.lang === 'zh-CN' ? 'zh' : 'en');
document.getElementById('btn-zh').addEventListener('click', () => setLang('zh'));
document.getElementById('btn-en').addEventListener('click', () => setLang('en'));

// Observe section boundaries instead of reading layout on every scroll event.
const chapters = [...document.querySelectorAll('main section, .archive')];
const visible = new Set();
const navLinks = [...document.querySelectorAll('.masthead nav a')];
const compactNav = matchMedia('(max-width: 700px)');
const footer = document.querySelector('footer');
function markChapter() {
  let current = chapters.find(section => visible.has(section));
  // Short sections near the footer cannot always reach the top of the viewport.
  if (visible.has(footer)) {
    const target = document.getElementById(location.hash.slice(1));
    if (visible.has(target)) current = target;
    else if (!target || target.getBoundingClientRect().bottom < 0) {
      current = chapters.find(section => visible.has(section) && section.matches('.project, .archive')) || current;
    }
  }
  const id = current?.id || current?.querySelector('h2')?.id;
  const selected = navLinks.find(link => link.hash === `#${id}` && !(compactNav.matches && link.classList.contains('nav-about')));
  for (const link of navLinks) {
    if (link === selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
const navigation = new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (entry.isIntersecting) visible.add(entry.target);
    else visible.delete(entry.target);
  }
  markChapter();
}, {rootMargin: '-100px 0px 0px'});
chapters.forEach(section => navigation.observe(section));
navigation.observe(footer);
compactNav.addEventListener('change', markChapter);
window.addEventListener('hashchange', markChapter);

document.querySelectorAll('.masthead details').forEach(menu => {
  document.addEventListener('click', event => {
    if (!menu.contains(event.target) || event.target.closest('a, button')) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    menu.open = false;
    menu.querySelector('summary').focus();
  });
});

const appearance = document.querySelector('.appearance');
const themeButtons = [...appearance.querySelectorAll('button')];
function syncAppearance() {
  const mode = document.documentElement.dataset.theme || 'auto';
  const selected = themeButtons.find(button => button.dataset.mode === mode);
  const label = document.body.dataset.lang === 'zh' ? '外观' : 'Appearance';
  const name = selected.querySelector('.lang-' + document.body.dataset.lang).textContent;
  const summary = appearance.querySelector('summary');
  summary.title = `${label}: ${name}`;
  summary.querySelector('.glyph').className = selected.querySelector('.glyph').className;
  themeButtons.forEach(button => button.setAttribute('aria-pressed', String(button === selected)));
}
themeButtons.forEach(button => button.addEventListener('click', () => {
  const mode = button.dataset.mode;
  if (mode === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try { localStorage.setItem('site_theme', mode); } catch {}
  syncAppearance();
  appearance.querySelector('summary').focus();
}));
syncAppearance();
new MutationObserver(syncAppearance).observe(document.body, {attributes: true, attributeFilter: ['data-lang']});

const viewer = document.getElementById('viewer');
const largeImage = viewer.querySelector('a img');
document.querySelectorAll('.figure, .figure-link').forEach(link => {
  link.addEventListener('click', event => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const title = link.closest('details, tr, .project').querySelector('summary, h4, h3').innerText;
    const close = viewer.querySelector('button');
    close.title = document.body.dataset.lang === 'zh' ? '关闭' : 'Close';
    close.setAttribute('aria-label', close.title);
    document.getElementById('figure-caption').textContent = title;
    largeImage.alt = link.querySelector('img')?.alt || title;
    largeImage.parentElement.href = largeImage.src = link.href;
    viewer.showModal();
  });
});
viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
viewer.addEventListener('close', () => largeImage.removeAttribute('src'));

function openArchive() {
  const archive = document.getElementById(location.hash.slice(1));
  if (!archive?.matches('details.archive:not([open])')) return;
  archive.open = true;
  archive.scrollIntoView();
}
openArchive();
window.addEventListener('hashchange', openArchive);
document.querySelectorAll('.section-menu a').forEach(link => link.addEventListener('click', () => {
  const target = document.querySelector(link.hash);
  if (target.matches('details.archive')) target.open = true;
}));
