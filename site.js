(() => {
  const root = document.documentElement;
  const languageButton = document.querySelector('#lang-toggle');
  const description = document.querySelector('meta[name="description"]');
  const englishDescription = description.content;

  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }

  function update() {
    const chinese = root.dataset.lang === 'zh';
    description.content = chinese ? 'Zihao Pan 的学术主页。研究方向为生成建模与表征学习。' : englishDescription;
    if (chinese && !document.querySelector('#font-zh')) {
      const font = document.createElement('link');
      font.id = 'font-zh';
      font.rel = 'stylesheet';
      font.href = 'https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@400;700&display=swap';
      document.head.append(font);
    }
  }

  languageButton.addEventListener('click', () => {
    const next = root.dataset.lang === 'zh' ? 'en' : 'zh';
    root.dataset.lang = next;
    root.lang = next === 'zh' ? 'zh-Hans' : 'en';
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', next);
      history.replaceState(null, '', url);
    }
    remember('lang', next);
    update();
  });

  update();
})();
