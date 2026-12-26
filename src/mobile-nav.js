/* MANNVASAM mobile bottom navigation: inline-independent and resilient. */
(() => {
  const mount = () => {
    if (window.innerWidth > 800 || document.querySelector('.mv-bottom-nav')) return;
    const nav = document.createElement('nav');
    nav.className = 'mv-bottom-nav';
    nav.setAttribute('aria-label', 'Mobile shopping navigation');
    nav.innerHTML = '<a href="/#home"><span aria-hidden="true">⌂</span><small>Home</small></a><a href="/#mv-shop"><span aria-hidden="true">▦</span><small>Shop</small></a><button type="button" data-mv-search><span aria-hidden="true">⌕</span><small>Search</small></button><button type="button" data-mv-bag><span class="mv-nav-icon mv-nav-bag" aria-hidden="true">♧<span class="mv-cart-count">0</span></span><small>Bag</small></button><a href="/account.html"><span aria-hidden="true">♙</span><small>Account</small></a>';
    document.body.appendChild(nav);
    nav.querySelector('[data-mv-search]').addEventListener('click', () => {
      const target = document.querySelector('#mv-shop, .mv-shop, #products, #featured-product');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
      window.setTimeout(() => document.querySelector('.mv-search, input[type="search"]')?.focus({preventScroll:true}), 400);
    });
    nav.querySelector('[data-mv-bag]').addEventListener('click', () => {
      document.querySelector('.mv-cart-float')?.click();
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
  window.addEventListener('load', mount, {once:true});
  window.addEventListener('pageshow', mount);
  window.addEventListener('resize', () => {
    if (window.innerWidth <= 800) mount();
    else document.querySelector('.mv-bottom-nav')?.remove();
  });
})();
