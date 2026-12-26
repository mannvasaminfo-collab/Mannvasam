/* MANNVASAM mobile bottom navigation: original-site compatible. */
(() => {
  const mount = () => {
    if (window.innerWidth > 800 || document.querySelector('.mv-bottom-nav')) return;
    const nav = document.createElement('nav');
    nav.className = 'mv-bottom-nav';
    nav.setAttribute('aria-label', 'Mobile shopping navigation');
    nav.innerHTML = '<a href="/#home"><span aria-hidden="true">⌂</span><small>Home</small></a><a href="/#featured-product"><span aria-hidden="true">▦</span><small>Shop</small></a><a href="/product.html"><span aria-hidden="true">⌕</span><small>Search</small></a><a href="/product.html"><span aria-hidden="true">♧</span><small>Bag</small></a><a href="/account.html"><span aria-hidden="true">♙</span><small>Account</small></a>';
    document.body.appendChild(nav);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
  window.addEventListener('pageshow', mount);
  window.addEventListener('resize', () => {
    if (window.innerWidth <= 800) mount();
    else document.querySelector('.mv-bottom-nav')?.remove();
  });
})();
