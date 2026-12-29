/* 站点内导航采用局部替换：不发整页请求、不重排页面，只换 <main> 内容 */
(function () {
  var main = document.querySelector('main');
  if (!main) return;

  /* 返回按钮：红条最左侧的空隙里（放在最前面，后续任何异常都不影响它） */
  var band = document.querySelector('.navband');
  if (band && !document.querySelector('.band-back') && !location.pathname.match(/index\.html$|\/$/)) {
    var back = document.createElement('button');
    back.className = 'band-back';
    back.type = 'button';
    back.innerHTML = '&lt;';
    back.setAttribute('aria-label', 'Back');
    back.addEventListener('click', function () {
      if (history.length > 1) history.back();
      else location.href = abs('../index.html');
    });
    band.appendChild(back);
  }
  var navs = document.querySelectorAll('.top-nav a');

  /* 导航链接先转成绝对地址：局部替换后地址变了，相对路径会解析到错误目录 */
  Array.prototype.forEach.call(navs, function (a) {
    a.setAttribute('href', new URL(a.getAttribute('href'), location.href).href);
  });

  function abs(url) {
    try { return new URL(url, location.href).href; } catch (e) { return url; }
  }

  /* 把 /、/index.html、/notes/ 这类同一页面的不同写法归一 */
  function normPath(p) {
    var q = p.replace(/\/index\.html$/, "/");
    q = q.replace(/\/+$/, "");
    return q || "/";
  }

  function fixLinks(root, base) {
    Array.prototype.forEach.call(root.querySelectorAll('a[href]'), function (a) {
      var h = a.getAttribute('href');
      if (!h || h.charAt(0) === '#') return;
      if (/^(https?:|mailto:|tel:)/i.test(h)) return;
      a.setAttribute('href', new URL(h, base || location.href).href);
    });
    Array.prototype.forEach.call(root.querySelectorAll('img[src]'), function (img) {
      img.setAttribute('src', new URL(img.getAttribute('src'), base || location.href).href);
    });
  }

  function markNav() {
    var here = location.pathname;
    Array.prototype.forEach.call(navs, function (a) {
      var isBlog = here.indexOf('/notes/') > -1 || here.indexOf('/rtos/') > -1;
      var target = new URL(abs(a.getAttribute('href')), location.href).pathname;
      var on = isBlog
        ? a.textContent.trim() === 'blog'
        : target === here || (target.indexOf('index.html') > -1 && here.replace(/\/$/, '') === target.replace('/index.html', ''));
      a.classList.toggle('on', !!on);
    });
  }

  /* 右侧目录：细把手 + 悬停滑出抽屉，标题右对齐 */
  function initProgress() {
    var old = document.querySelector('.note-toc');
    if (old) old.remove();
    var body = document.querySelector('.note-body');
    if (!body) return;
    var heads = body.querySelectorAll('h1, h2, h3');
    if (!heads.length) return;

    var wrap = document.createElement('aside');
    wrap.className = 'note-toc';
    var handle = document.createElement('button');
    handle.className = 'note-toc-handle';
    handle.type = 'button';
    handle.setAttribute('aria-label', 'Contents');
    handle.addEventListener('click', function () {
      wrap.classList.toggle('is-pinned');
    });

    /* 移开后延迟收起，留出把鼠标移到左侧列表的时间 */
    var closeTimer = 0;
    wrap.addEventListener('mouseenter', function () {
      window.clearTimeout(closeTimer);
      wrap.classList.add('is-open');
    });
    wrap.addEventListener('mouseleave', function () {
      window.clearTimeout(closeTimer);
      closeTimer = window.setTimeout(function () {
        wrap.classList.remove('is-open');
      }, 500);
    });

    var panel = document.createElement('div');
    panel.className = 'note-toc-panel';
    var ul = document.createElement('ul');
    ul.className = 'note-toc-list';
    var items = [];

    Array.prototype.forEach.call(heads, function (h, i) {
      if (!h.id) h.id = 'sec-' + i;
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.className = 'note-toc-link';
      a.href = '#' + h.id;
      a.textContent = h.textContent.trim();
      a.addEventListener('click', function (e) {
        e.preventDefault();
        h.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      li.appendChild(a);
      ul.appendChild(li);
      items.push({ h: h, a: a });
    });

    panel.appendChild(ul);
    wrap.appendChild(handle);
    wrap.appendChild(panel);
    document.body.appendChild(wrap);

    function paint() {
      var active = 0;
      for (var i = 0; i < items.length; i++) {
        if (items[i].h.getBoundingClientRect().top <= 150) active = i;
      }
      items.forEach(function (p, i) {
        p.a.classList.toggle('on', i === active);
      });
    }

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { paint(); ticking = false; });
    }
    window.removeEventListener('scroll', onScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    paint();
  }

  /* 代码高亮：初次加载与局部替换后都要跑一次 */
  function paintCode(root) {
    if (!window.hljs || !root) return;
    Array.prototype.forEach.call(root.querySelectorAll('pre code'), function (el) {
      if (el.getAttribute('data-highlighted') === 'yes') return;
      window.hljs.highlightElement(el);
    });
  }

  function render(url, push) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      return r.text();
    }).then(function (text) {
      var doc = new DOMParser().parseFromString(text, 'text/html');
      var next = doc.querySelector('main');
      if (!next) { location.href = url; return; }
      fixLinks(next, url);
      /* 内容完全一致就不再重绘，避免任何闪动 */
      if (next.className === main.className && next.innerHTML === main.innerHTML) {
        if (push) history.pushState({ url: url }, '', url);
        markNav();
        return;
      }
      main.className = next.className;
      main.innerHTML = next.innerHTML;
      var t = doc.querySelector('.page-title');
      if (t) document.querySelector('.page-title').textContent = t.textContent.trim();
      document.title = doc.title;
      if (push) history.pushState({ url: url }, '', url);
      markNav();
      initProgress();
      paintCode(main);
      window.scrollTo(0, 0);
      if (window.MathJax && window.MathJax.typesetPromise) {
        window.MathJax.typesetPromise().catch(function () {});
      }
    }).catch(function () { location.href = url; });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(https?:|mailto:|tel:)/i.test(href)) return;
    var url = abs(href);
    var next = new URL(url);
    if (next.origin !== location.origin) return;
    e.preventDefault();

    /* 同一个页面（/ 与 /index.html 视为同一个）：只处理锚点，不重绘内容 */
    if (normPath(next.pathname) === normPath(location.pathname)) {
      if (next.hash) {
        var target = document.getElementById(next.hash.slice(1));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      history.replaceState({ url: next.href }, '', next.href);
      return;
    }
    render(url, true);
  });

  window.addEventListener('popstate', function () {
    render(location.href, false);
  });

  markNav();
  initProgress();
  paintCode(main);
})();
