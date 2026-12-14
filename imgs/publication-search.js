(() => {
  const tools = document.getElementById('publication-tools');
  const query = document.getElementById('publication-query');
  const kind = document.getElementById('publication-kind');
  const count = document.getElementById('publication-count');
  const expand = document.getElementById('all-papers');
  const toggle = document.getElementById('toggle-papers');
  const clear = document.getElementById('clear-papers');
  let expanded = false;
  const normalize = text => text.normalize('NFKC').toLowerCase()
    .replace(/[-\u2010-\u2015]/g, '').replace(/[\s,()·]+/g, ' ').trim();
  const groups = Array.from(document.querySelectorAll('h3[data-publication-kind]'), heading => {
    const table = heading.nextElementSibling;
    const rows = Array.from(table.rows, row => {
      const code = row.querySelector('a[href*="github.com/"]');
      const repository = code ? code.getAttribute('href').split('/').filter(Boolean).pop() : '';
      const venue = normalize(row.querySelector('.venue-short').textContent);
      return { row, venue, text: normalize(row.textContent + ' ' + repository) };
    });
    return { heading, table, rows };
  });
  const isChinese = () => document.body.dataset.lang === 'zh';
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const venues = [...new Set(groups.flatMap(group => group.rows.map(item => item.venue)))];

  function filter() {
    const terms = normalize(query.value);
    const words = terms.split(' ').filter(Boolean);
    // A complete venue such as PR or ACM MM takes precedence over substring matches.
    const venue = venues.find(name => ` ${terms} `.includes(` ${name} `));
    const searching = Boolean(words.length || kind.value);
    const compact = !searching && !expanded;
    let visible = 0;
    groups.forEach(({ heading, table, rows }) => {
      const matchKind = !kind.value || kind.value === heading.dataset.publicationKind;
      let shown = 0;
      rows.forEach(({ row, text, venue: rowVenue }) => {
        const match = matchKind && (!venue || venue === rowVenue) && words.every(word => text.includes(word));
        row.hidden = !match || (compact && !row.hasAttribute('data-selected'));
        if (!row.hidden) shown++;
      });
      visible += shown;
      heading.hidden = table.hidden = shown === 0;
    });
    clear.hidden = !searching;
    for (const button of [expand, toggle]) {
      button.hidden = searching;
      button.setAttribute('aria-expanded', String(expanded));
    }
    toggle.textContent = isChinese()
      ? (expanded ? '只看精选' : '查看全部')
      : (expanded ? 'Selected only' : 'Show all');
    expand.textContent = isChinese()
      ? (expanded ? '收起论文' : `全部 ${total} 篇论文`)
      : (expanded ? 'Show fewer papers' : `Show all ${total} papers`);
    if (searching) {
      count.textContent = isChinese()
        ? (visible ? `找到 ${visible} 篇论文` : '没有匹配的论文')
        : (visible ? `${visible} ${visible === 1 ? 'result' : 'results'}` : 'No matching papers');
    } else {
      count.textContent = isChinese() ? `已展示 ${visible} / ${total} 篇` : `Showing ${visible} of ${total}`;
    }
  }

  function updateLanguage() {
    const zh = isChinese();
    query.placeholder = zh ? '搜索论文' : 'Search papers';
    query.setAttribute('aria-label', zh ? '搜索论文' : 'Search publications');
    kind.setAttribute('aria-label', zh ? '论文类型' : 'Publication type');
    tools.setAttribute('aria-label', zh ? '论文检索' : 'Publication search');
    clear.textContent = zh ? '清空筛选' : 'Clear filters';
    const labels = zh ? ['全部类型', '期刊', '会议', '预印本'] : ['All types', 'Journal', 'Conference', 'Preprint'];
    Array.from(kind.options).forEach((option, i) => { option.textContent = labels[i]; });
    filter();
  }

  query.addEventListener('input', filter);
  kind.addEventListener('change', filter);
  clear.addEventListener('click', () => {
    query.value = kind.value = '';
    filter();
    query.focus({ preventScroll: true });
  });
  function toggleList(event) {
    expanded = !expanded;
    filter();
    if (event.currentTarget === expand) {
      toggle.focus({ preventScroll: true });
      document.getElementById('publications').scrollIntoView({ behavior: 'instant' });
    }
  }
  expand.addEventListener('click', toggleList);
  toggle.addEventListener('click', toggleList);
  new MutationObserver(updateLanguage).observe(document.body, { attributes: true, attributeFilter: ['data-lang'] });
  updateLanguage();
  tools.hidden = false;
  count.parentElement.hidden = false;
})();
