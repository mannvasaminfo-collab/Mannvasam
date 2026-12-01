(() => {
  const API = ((import.meta.env.VITE_API_URL || '') + '/api');
  const money = value => '₹' + Number(value || 0).toLocaleString('en-IN');

  function courierCharge(customer) {
    const city = String(customer.city || '').trim().toLowerCase().replace(/[.]/g, '');
    const state = String(customer.state || '').trim().toLowerCase().replace(/[^a-z]/g, '');
    if (city === 'chennai' || city.startsWith('chennai ')) return 40;
    if (['tamilnadu', 'tn'].includes(state)) return 60;
    return 80;
  }

  function addLine(container, label, value) {
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = label + ': ';
    p.append(strong, document.createTextNode(String(value)));
    container.appendChild(p);
  }

  function showReviewError(confirmation, message) {
    const note = confirmation.querySelector('.mv-checkout-confirm-text');
    note.textContent = message;
    note.style.color = '#a33';
  }

  document.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('.mv-checkout-form')) return;

    // The first submit only opens the review screen. No order API call here.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!form.reportValidity()) return;

    let cart;
    try { cart = JSON.parse(localStorage.getItem('mv-shop-cart') || '[]'); }
    catch { cart = []; }
    if (!Array.isArray(cart) || !cart.length) return;

    const customer = Object.fromEntries(new FormData(form).entries());
    const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * Number(item.qty), 0);
    const delivery = courierCharge(customer);
    const total = subtotal + delivery;

    const confirmation = document.querySelector('.mv-checkout-confirmation');
    const layout = document.querySelector('.mv-checkout-layout');
    const heading = document.querySelector('.mv-checkout-heading');
    const details = confirmation?.querySelector('.mv-checkout-confirm-details');
    const noButton = confirmation?.querySelector('.mv-checkout-back');

    if (!confirmation || !layout || !heading || !details || !noButton) return;

    details.replaceChildren();
    addLine(details, 'Name', customer.name);
    addLine(details, 'Mobile', customer.phone);
    addLine(details, 'Delivery address', [
      customer.address, customer.landmark,
      [customer.city, customer.state].filter(Boolean).join(', '),
      customer.pincode
    ].filter(Boolean).join(', '));
    addLine(details, 'Items', cart.map(item =>
      `${item.name} · ${item.pack} × ${item.qty}`).join('; '));
    addLine(details, 'Items subtotal', money(subtotal));
    addLine(details, 'Courier charge', money(delivery));
    addLine(details, 'Payment method', 'Cash on Delivery');
    addLine(details, 'Total payable', money(total));

    const note = confirmation.querySelector('.mv-checkout-confirm-text');
    note.textContent = 'Please check your details and delivery total. Your order will be placed only if you choose YES.';
    note.style.color = '';

    noButton.textContent = 'NO, LET ME REVIEW';
    noButton.hidden = false;

    const yesButton = document.createElement('button');
    yesButton.type = 'button';
    yesButton.className = 'mv-checkout-confirm-yes';
    yesButton.textContent = 'YES, PLACE MY ORDER';
    yesButton.style.cssText = 'display:block;width:100%;margin:12px 0;padding:15px 18px;background:#193d28;color:#fff;border:0;letter-spacing:1px;cursor:pointer;';
    details.appendChild(yesButton);

    layout.hidden = true;
    heading.hidden = true;
    confirmation.hidden = false;

    let placing = false;
    yesButton.addEventListener('click', async () => {
      if (placing) return;
      placing = true;
      yesButton.disabled = true;
      noButton.disabled = true;
      yesButton.textContent = 'PLACING YOUR ORDER…';

      try {
        const response = await fetch(`${API}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customer, items: cart })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Order could not be saved.');
        if (!result.order?.orderId) throw new Error('The server did not return an order number.');

        sessionStorage.setItem('mv-order-confirmation', JSON.stringify({
          order: result.order,
          customer
        }));
        localStorage.setItem('mv-last-order', JSON.stringify({
          orderId: result.order.orderId,
          phone: customer.phone
        }));
        localStorage.removeItem('mv-shop-cart');
        window.location.assign('/confirmation.html');
      } catch (error) {
        showReviewError(confirmation, (error.message || 'Unable to place order. Please try again.') +
          ' If you are unsure whether the order was saved, contact MANNVASAM before submitting again.');
        yesButton.disabled = false;
        noButton.disabled = false;
        yesButton.textContent = 'YES, PLACE MY ORDER';
        placing = false;
      }
    });
  }, true);

  console.log('MANNVASAM COD confirmation gate loaded.');
})();
