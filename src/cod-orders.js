(() => {
  const API = ((import.meta.env.VITE_API_URL || '') + '/api');

  function showError(form, message) {
    let box = form.querySelector('.mv-cod-error');
    if (!box) {
      box = document.createElement('p');
      box.className = 'mv-cod-error';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'color:#a33;margin:12px 0;font-size:14px;';
      form.insertBefore(box, form.querySelector('.mv-checkout-review'));
    }
    box.textContent = message;
  }

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[ch]);

  function readCart() {
    try {
      const value = JSON.parse(localStorage.getItem('mv-shop-cart') || '[]');
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('.mv-checkout-form')) return;

    // Own this form before the preview-only checkout listener can advance it.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!form.reportValidity()) return;

    const overlay = form.closest('#mv-checkout');
    const review = overlay?.querySelector('.mv-checkout-confirmation');
    const layout = overlay?.querySelector('.mv-checkout-layout');
    const heading = overlay?.querySelector('.mv-checkout-heading');
    const details = overlay?.querySelector('.mv-checkout-confirm-details');
    if (!overlay || !review || !layout || !details) {
      showError(form, 'Checkout could not open the order review. Please refresh and try again.');
      return;
    }

    // First tap only previews the order. It never calls the order API.
    if (form.dataset.orderReviewed !== 'yes') {
      const customer = Object.fromEntries(new FormData(form).entries());
      const cart = readCart();
      if (!cart.length) {
        showError(form, 'Your bag is empty. Please add a product first.');
        return;
      }
      const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
      const city = String(customer.city || '').trim().toLowerCase().replace(/[.]/g, '');
      const state = String(customer.state || '').trim().toLowerCase().replace(/[^a-z]/g, '');
      const courier = city === 'chennai' || city.startsWith('chennai ') ? 40 :
        (['tamilnadu', 'tn'].includes(state) ? 60 : 80);
      const total = subtotal + courier;

      const address = [customer.address, customer.landmark, customer.city, customer.state, customer.pincode]
        .filter(Boolean).join(', ');
      details.innerHTML = [
        ...cart.map(item => `<p><strong>${escapeHTML(item.name)} — ${escapeHTML(item.pack)} × ${Number(item.qty)}</strong><span style="float:right">₹${(Number(item.price) * Number(item.qty)).toLocaleString('en-IN')}</span></p>`),
        `<hr><p><strong>Customer:</strong> ${escapeHTML(customer.name)} · ${escapeHTML(customer.phone)}</p>`,
        `<p><strong>Delivery address:</strong> ${escapeHTML(address)}</p>`,
        `<p><strong>Items subtotal:</strong> ₹${subtotal.toLocaleString('en-IN')}</p>`,
        `<p><strong>Delivery charge:</strong> ₹${courier.toLocaleString('en-IN')}</p>`,
        `<p><strong>Pay on delivery:</strong> ₹${total.toLocaleString('en-IN')}</p>`,
        `<p><strong>Payment:</strong> Cash on Delivery</p>`
      ].join('');

      let confirmButton = review.querySelector('.mv-checkout-place-order');
      if (!confirmButton) {
        confirmButton = document.createElement('button');
        confirmButton.type = 'button';
        confirmButton.className = 'mv-checkout-place-order';
        confirmButton.style.cssText = 'display:block;width:100%;margin:12px 0;padding:16px 20px;border:0;background:#b88a45;color:#193d28;font-weight:800;letter-spacing:.04em;cursor:pointer;';
        confirmButton.textContent = 'YES, PLACE MY ORDER';
        review.appendChild(confirmButton);
        confirmButton.addEventListener('click', () => form.requestSubmit());
      }
      const backButton = review.querySelector('.mv-checkout-back');
      if (backButton) backButton.textContent = 'NO, BACK TO CHECKOUT';
      review.querySelector('h2').innerHTML = 'Review your <i>order.</i>';
      const note = review.querySelector('.mv-checkout-confirm-text');
      if (note) note.textContent = 'Please check your products, delivery address and final amount. Your order will only be created after you tap “YES, PLACE MY ORDER”.';
      form.dataset.orderReviewed = 'yes';
      layout.hidden = true;
      if (heading) heading.hidden = true;
      review.hidden = false;
      return;
    }

    // The second submit is only triggered by the explicit YES confirmation.
    const button = review.querySelector('.mv-checkout-place-order');
    const backButton = review.querySelector('.mv-checkout-back');
    const cart = readCart();
    if (!cart.length) {
      showError(form, 'Your bag is empty. Please add a product first.');
      return;
    }

    const customer = Object.fromEntries(new FormData(form).entries());
    if (button) {
      button.disabled = true;
      button.textContent = 'SAVING YOUR ORDER…';
    }
    if (backButton) backButton.disabled = true;

    try {
      const response = await fetch(`${API}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer, items: cart })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Order could not be saved.');
      if (!result.order?.orderId) {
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
    } catch (error) {
      showError(form, error.message || 'Could not connect to the order system.');
      if (button) {
        button.disabled = false;
        button.textContent = 'YES, PLACE MY ORDER';
      }
      if (backButton) backButton.disabled = false;
    }
  }, true);

  // Back from the review screen restores the editable checkout without creating an order.
  document.addEventListener('click', event => {
    const back = event.target.closest('#mv-checkout .mv-checkout-back');
    if (!back) return;
    const overlay = back.closest('#mv-checkout');
    const form = overlay?.querySelector('.mv-checkout-form');
    if (!form) return;
    form.dataset.orderReviewed = 'no';
    const review = overlay.querySelector('.mv-checkout-confirmation');
    const layout = overlay.querySelector('.mv-checkout-layout');
    const heading = overlay.querySelector('.mv-checkout-heading');
    if (review) review.hidden = true;
    if (layout) layout.hidden = false;
    if (heading) heading.hidden = false;
    const confirmButton = review?.querySelector('.mv-checkout-place-order');
    if (confirmButton) {
      confirmButton.disabled = false;
      confirmButton.textContent = 'YES, PLACE MY ORDER';
    }
    back.disabled = false;
    const error = form.querySelector('.mv-cod-error');
    if (error) error.remove();
  }, true);

  console.log('MANNVASAM COD checkout confirmation loaded.');
})();
