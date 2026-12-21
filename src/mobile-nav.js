/* MANNVASAM mobile bottom navigation: inline-independent and resilient. */
(() => {
  const mount = () => {
    if (window.innerWidth > 800 || document.querySelector('.mv-bottom-nav')) return;
    const nav = document.createElement('nav');
    nav.className = 'mv-bottom-nav';
    nav.setAttribute('aria-label', 'Mobile shopping navigation');
    nav.innerHTML = '<a href="/#home"><span aria-hidden="true">⌂</span><small>Home</small></a><a href="/#mv-shop"><span aria-hidden="true">▦</span><small>Shop</small></a><button type="button" data-mv-search><span aria-hidden="true">⌕</span><small>Search</small></button><button type="button" data-mv-bag><span aria-hidden="true">♧</span><small>Bag</small></button><a href="/account.html"><span aria-hidden="true">♙</span><small>Account</small></a>';
    document.body.appendChild(nav);
    nav.querySelector('[data-mv-search]').addEventListener('click', () => {
      const target = document.querySelector('#mv-shop, .mv-shop, #products, #featured-product');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
      window.setTimeout(() => document.querySelector('.mv-search, input[type="search"]')?.focus({preventScroll:true}), 400);
    });
    nav.querySelector('[data-mv-bag]').addEventListener('click', () => {
      const cart = document.querySelector('.mv-cart-float, .cart, [aria-label*="cart" i]');
      cart?.click();
      document.querySelector('.mv-cart-panel')?.classList.add('is-open');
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
