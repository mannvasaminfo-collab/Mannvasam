(() => {
  const API = ((import.meta.env.VITE_API_URL || '') + '/api');

  function showError(form, message) {
    let box = form.querySelector('.mv-cod-error');
    if (!box) {
      box = document.createElement('p');
      box.className = 'mv-cod-error';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'color:#a33;margin:12px 0;font-size:14px;';
      const button = form.querySelector('.mv-checkout-review');
      form.insertBefore(box, button);
    }
    box.textContent = message;
  }

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('.mv-checkout-form')) return;

    // Take control before the old preview-only submit handler.
    event.preventDefault();
    event.stopImmediatePropagation();

    if (!form.reportValidity()) return;

    let cart;
    try {
      cart = JSON.parse(localStorage.getItem('mv-shop-cart') || '[]');
    } catch {
      cart = [];
    }

    if (!Array.isArray(cart) || !cart.length) {
      showError(form, 'Your bag is empty. Please add a product first.');
      return;
    }

    const button = form.querySelector('.mv-checkout-review');
    const originalText = button.textContent;
    button.disabled = true;
    button.textContent = 'PLACING COD ORDER…';

    try {
      const customer = Object.fromEntries(new FormData(form).entries());
      const response = await fetch(`${API}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer, items: cart })
      });

      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Order could not be saved.');

      if (!result.order || !result.order.orderId) {
        throw new Error('The server did not return an order number. Please contact customer care before trying again.');
      }

      localStorage.setItem('mv-last-order', JSON.stringify({
        orderId: result.order.orderId,
        status: result.order.status || 'Pending',
        paymentMethod: result.order.paymentMethod || 'Cash on Delivery',
        subtotal: Number(result.order.subtotal || 0),
        courierCharge: Number(result.order.courierCharge || 0),
        total: Number(result.order.total || 0),
        customer,
        items: result.order.items || cart,
        createdAt: new Date().toISOString()
      }));
      localStorage.removeItem('mv-shop-cart');
      window.location.assign('/success.html');
      return;
    } catch (error) {
      showError(form, error.message || 'Could not connect to the local order system.');
    } finally {
      button.disabled = false;
      if (window.location.pathname !== '/success.html') button.textContent = 'PLACE COD ORDER →';
    }
  }, true);

  console.log('MANNVASAM COD checkout connector loaded.');
})();
