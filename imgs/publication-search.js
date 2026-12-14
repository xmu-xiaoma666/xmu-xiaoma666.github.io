(() => {
  const tools = document.getElementById('publication-tools');
  const query = document.getElementById('publication-query');
  const kind = document.getElementById('publication-kind');
  const count = document.getElementById('publication-count');
  const expand = document.getElementById('all-papers');
  let expanded = false;
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  const groups = Array.from(document.querySelectorAll('h3[data-publication-kind]'), heading => {
    const table = heading.nextElementSibling;
    const rows = Array.from(table.rows, row => {
      const code = row.querySelector('a[href*="github.com/"]');
      const repository = code ? code.getAttribute('href').split('/').filter(Boolean).pop() : '';
      return { row, text: normalize(row.textContent + ' ' + repository) };
    });
    return { heading, table, rows };
  });
  const isChinese = () => document.body.dataset.lang === 'zh';

  function filter() {
    const words = normalize(query.value).split(' ').filter(Boolean);
    const searching = Boolean(words.length || kind.value);
    const compact = !searching && !expanded;
    let total = 0;
    groups.forEach(({ heading, table, rows }) => {
      const matchKind = !kind.value || kind.value === heading.dataset.publicationKind;
      let shown = 0;
      const limit = heading.dataset.publicationKind === 'preprint' ? 1 : 2;
      rows.forEach(({ row, text }) => {
        const match = matchKind && words.every(word => text.includes(word));
        if (match) total++;
        row.hidden = !match || (compact && shown >= limit);
        if (!row.hidden) shown++;
      });
      heading.hidden = table.hidden = shown === 0;
    });
    expand.hidden = searching;
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = isChinese()
      ? (expanded ? '收起论文' : `全部 ${total} 篇论文`)
      : (expanded ? 'Show fewer papers' : `Show all ${total} papers`);
    count.textContent = isChinese()
      ? (total ? total + ' 篇论文' : '没有匹配的论文')
      : (total ? total + (total === 1 ? ' paper' : ' papers') : 'No matching papers');
  }

  function updateLanguage() {
    const zh = isChinese();
    query.placeholder = zh ? '搜索论文' : 'Search papers';
    query.setAttribute('aria-label', zh ? '搜索论文' : 'Search publications');
    kind.setAttribute('aria-label', zh ? '论文类型' : 'Publication type');
    tools.setAttribute('aria-label', zh ? '论文检索' : 'Publication search');
    const labels = zh ? ['全部类型', '期刊', '会议', '预印本'] : ['All types', 'Journal', 'Conference', 'Preprint'];
    Array.from(kind.options).forEach((option, i) => { option.textContent = labels[i]; });
    filter();
  }

  query.addEventListener('input', filter);
  kind.addEventListener('change', filter);
  expand.addEventListener('click', () => {
    expanded = !expanded;
    filter();
    if (!expanded) document.getElementById('publications').scrollIntoView({ behavior: 'instant' });
  });
  new MutationObserver(updateLanguage).observe(document.body, { attributes: true, attributeFilter: ['data-lang'] });
  updateLanguage();
  tools.hidden = false;
})();
