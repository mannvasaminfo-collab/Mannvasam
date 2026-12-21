/* MANNVASAM mobile quick navigation — independent of the main app bundle. */
(() => {
  function mount() {
    if (document.querySelector('.mv-bottom-nav')) return;
    const nav = document.createElement('nav');
    nav.className = 'mv-bottom-nav';
    nav.setAttribute('aria-label', 'Quick shopping navigation');
    nav.innerHTML = `
      <a href="#home"><span class="mv-nav-icon" aria-hidden="true">⌂</span><span class="mv-nav-label">Home</span></a>
      <a href="#mv-shop"><span class="mv-nav-icon" aria-hidden="true">▦</span><span class="mv-nav-label">Shop</span></a>
      <button type="button" data-mobile-search><span class="mv-nav-icon" aria-hidden="true">⌕</span><span class="mv-nav-label">Search</span></button>
      <button type="button" data-mobile-cart><span class="mv-nav-icon mv-nav-bag" aria-hidden="true">♧<span class="mv-cart-count">0</span></span><span class="mv-nav-label">Bag</span></button>
      <a href="/account.html"><span class="mv-nav-icon" aria-hidden="true">♙</span><span class="mv-nav-label">Account</span></a>
    `;
    document.body.appendChild(nav);
    nav.querySelector('[data-mobile-search]').addEventListener('click', () => {
      const shop = document.querySelector('#mv-shop, .mv-shop');
      shop?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => document.querySelector('.mv-search')?.focus({ preventScroll: true }), 350);
    });
    nav.querySelector('[data-mobile-cart]').addEventListener('click', () => {
      document.querySelector('.mv-cart-float')?.click();
      document.querySelector('.mv-cart-panel')?.classList.add('is-open');
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
