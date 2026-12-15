const zh = () => document.documentElement.lang === 'zh-CN';
const viewer = document.getElementById('viewer');
const citation = document.getElementById('citation');
const bibtex = document.getElementById('bibtex');
const download = citation.querySelector('.download');
const copy = citation.querySelector('.copy');

function label(button, text) {
  button.title = text;
  button.setAttribute('aria-label', text);
}
function openDialog(dialog) {
  label(dialog.querySelector('.close'), zh() ? '关闭' : 'Close');
  dialog.showModal();
}
for (const dialog of [viewer, citation]) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}

// Use the same bibliographic data as the visible row, excluding author notes.
function reference(row) {
  const kind = row.closest('table').previousElementSibling.dataset.publicationKind;
  const title = row.querySelector('h4').textContent.trim();
  const byline = row.querySelector('h4 + p').cloneNode(true);
  byline.querySelectorAll('sup').forEach(note => note.remove());
  const names = byline.textContent.replace(/\s*\(co-first author\)/gi, '').split(',').map(name => name.trim());
  const year = row.querySelector('time').textContent;
  const venue = row.querySelector('.venue-full').textContent.replace(/,$/, '');
  const source = [...row.querySelectorAll('.resources a')].find(a => /^(PDF|arXiv)$/.test(a.textContent.trim()));
  const slug = row.querySelector('.figure').pathname.split('/').pop().split('.')[0].replace(/\W/g, '');
  const key = (names[0].split(' ').pop() + year + slug).toLowerCase();
  const type = { journal: 'article', conference: 'inproceedings', preprint: 'misc' }[kind];
  const fields = { title: '{' + title + '}', author: names.join(' and ') };
  if (kind === 'preprint') {
    fields.eprint = venue.split(':').pop();
    fields.archivePrefix = 'arXiv';
  } else {
    fields[kind === 'journal' ? 'journal' : 'booktitle'] = venue;
  }
  fields.year = year;
  if (source) {
    const doi = source.pathname.match(/\/(10\.\d{4,9}\/.+)$/);
    if (doi) fields.doi = doi[1];
    fields.url = source.href;
  }
  const lines = Object.entries(fields).map(([name, value]) => '  ' + name + ' = {' + value + '}');
  return { key, text: '@' + type + '{' + key + ',\n' + lines.join(',\n') + '\n}' };
}

if (citation.showModal) document.querySelectorAll('.papers tr').forEach(row => {
  const button = document.createElement('button');
  button.className = 'cite-button';
  button.type = 'button';
  button.textContent = 'BibTeX';
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-label', 'BibTeX: ' + row.querySelector('h4').textContent);
  row.querySelector('.resources').append(button);
  button.addEventListener('click', () => {
    const { key, text } = reference(row);
    bibtex.textContent = text;
    download.href = 'data:application/x-bibtex;charset=utf-8,' + encodeURIComponent(text + '\n');
    download.download = key + '.bib';
    copy.classList.remove('copied');
    copy.querySelector('span').textContent = zh() ? '复制引用' : 'Copy BibTeX';
    openDialog(citation);
    bibtex.scrollTop = 0;
  });
});
copy.addEventListener('click', async () => {
  const text = bibtex.textContent;
  try {
    await navigator.clipboard.writeText(text);
    if (text !== bibtex.textContent) return;
    copy.classList.add('copied');
    copy.querySelector('span').textContent = zh() ? '已复制' : 'Copied';
  } catch {
    if (!citation.open || text !== bibtex.textContent) return;
    bibtex.focus();
    window.getSelection().selectAllChildren(bibtex);
    copy.querySelector('span').textContent = zh() ? '已选中引用' : 'Text selected';
  }
});

const stage = viewer.querySelector('.figure-stage');
const pager = viewer.querySelector('.pager');
const previous = pager.querySelector('.prev');
const next = pager.querySelector('.next');
let figures = [], current = 0;

function showFigure(index) {
  current = (index + figures.length) % figures.length;
  const link = figures[current];
  const title = link.closest('details, tr, .project').querySelector('summary, h4, h3').innerText;
  document.getElementById('figure-caption').textContent = title;
  document.getElementById('figure-count').textContent = (current + 1) + ' / ' + figures.length;
  stage.href = viewer.querySelector('.original').href = link.href;
  // Replace the node on each turn so an older download cannot cover the next figure.
  const image = new Image();
  const preview = link.querySelector('img');
  image.alt = preview?.alt || title;
  stage.setAttribute('aria-busy', 'true');
  stage.style.backgroundImage = preview ? 'url("' + preview.src + '")' : '';
  function finish() {
    if (!image.isConnected) return;
    stage.removeAttribute('aria-busy');
    stage.style.backgroundImage = '';
  }
  image.onload = finish;
  image.onerror = () => {
    if (!image.isConnected) return;
    finish();
    if (preview) {
      image.onerror = null;
      image.src = preview.src;
    }
  };
  stage.replaceChildren(image);
  image.src = link.href;
}
document.querySelectorAll('.figure, .figure-link').forEach(link => {
  link.addEventListener('click', event => {
    if (!viewer.showModal || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    const group = link.closest('.papers, .model-showcase');
    figures = group ? [...group.querySelectorAll('.figure')].filter(item => !item.closest('tr[hidden]')) : [link];
    pager.hidden = figures.length < 2;
    label(previous, zh() ? '上一张' : 'Previous figure');
    label(next, zh() ? '下一张' : 'Next figure');
    showFigure(figures.indexOf(link));
    openDialog(viewer);
  });
});
previous.addEventListener('click', () => showFigure(current - 1));
next.addEventListener('click', () => showFigure(current + 1));
let touch;
stage.addEventListener('touchstart', event => {
  touch = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
stage.addEventListener('touchend', event => {
  if (!touch || pager.hidden) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - touch.clientX;
  if (Math.abs(dx) > Math.max(44, Math.abs(end.clientY - touch.clientY) * 1.5)) {
    if (event.cancelable) event.preventDefault();
    showFigure(current + (dx < 0 ? 1 : -1));
  }
  touch = null;
});
viewer.addEventListener('keydown', event => {
  if (pager.hidden || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    showFigure(current + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});
viewer.addEventListener('close', () => {
  figures = [];
  stage.style.backgroundImage = '';
  stage.replaceChildren();
});
