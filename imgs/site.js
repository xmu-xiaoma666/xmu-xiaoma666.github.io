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
(function(){
  var saved = 'en';
  try{ saved = localStorage.getItem('site_lang') || 'en'; }catch(e){}
  setLang(saved);
})();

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
  summary.querySelector('img').src = selected.querySelector('img').src;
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
  if (archive?.matches('details.archive')) archive.open = true;
}
openArchive();
window.addEventListener('hashchange', openArchive);
document.querySelectorAll('.section-menu a').forEach(link => link.addEventListener('click', () => {
  const target = document.querySelector(link.hash);
  if (target.matches('details.archive')) target.open = true;
}));
