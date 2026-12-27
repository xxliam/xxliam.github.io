/* ============================================================
 *  合成大奶娃 · 作者简介弹窗
 *  替换原「排行榜」：展示原作者与改编者信息，不涉及任何网络请求。
 * ============================================================ */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const modal = $('aboutModal');
  if (!modal) return;

  /* 头像不在开站时下载（两张 160px WebP 合计约 8 KB）：第一次打开弹窗才把 data-src 换成 src */
  function hydrateAvatars() {
    modal.querySelectorAll('img[data-src]').forEach((img) => {
      img.src = img.getAttribute('data-src');
      img.removeAttribute('data-src');
    });
  }

  function open() {
    hydrateAvatars();
    modal.classList.add('show');
    modal.setAttribute('aria-hidden', 'false');
  }

  function close() {
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  }

  function bind() {
    ['aboutBtn', 'aboutBtn2'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.addEventListener('click', open);
    });
    ['aboutClose', 'aboutOk'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.addEventListener('click', close);
    });
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('show')) close();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  window.DanaiwaAbout = { open: open, close: close };
})();
