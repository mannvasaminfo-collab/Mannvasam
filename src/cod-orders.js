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

  function addLine(container, label, value) {
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = label + ': ';
    p.append(strong, document.createTextNode(String(value)));
    container.appendChild(p);
  }

  document.addEventListener('submit', event => {
    const form = event.target;
    if (!form.matches('.mv-checkout-form')) return;

    // Stop the preview-only handler. The first submit is review-only;
    // the server is called only after the customer explicitly confirms.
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

    const customer = Object.fromEntries(new FormData(form).entries());
    const subtotal = cart.reduce((sum, item) =>
      sum + Number(item.price) * Number(item.qty), 0);
    const delivery = courierCharge(customer);
    const estimatedTotal = subtotal + delivery;

    const confirmation = document.querySelector('.mv-checkout-confirmation');
    const layout = document.querySelector('.mv-checkout-layout');
    const heading = document.querySelector('.mv-checkout-heading');
    const details = confirmation?.querySelector('.mv-checkout-confirm-details');
    const backButton = confirmation?.querySelector('.mv-checkout-back');

    if (!confirmation || !layout || !heading || !details || !backButton) {
      showError(form, 'The order review panel could not be opened. Please refresh and try again.');
      return;
    }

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
    addLine(details, 'Subtotal', money(subtotal));
    addLine(details, 'Courier charge', money(delivery));
    addLine(details, 'Payment method', 'Cash on Delivery');
    addLine(details, 'Total to pay on delivery', money(estimatedTotal));

    confirmation.querySelector('.mv-checkout-confirm-text').textContent =
      'Please check your delivery details and total. Your order will not be placed unless you choose YES, PLACE MY ORDER.';

    backButton.textContent = 'NO, LET ME REVIEW';
    backButton.hidden = false;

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
      backButton.disabled = true;
      yesButton.textContent = 'PLACING YOUR ORDER…';

      try {
        const response = await fetch(`${API}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ customer, items: cart })
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Order could not be saved.');

        const savedOrder = result.order;
        if (!savedOrder?.orderId) {
          throw new Error('The server did not return an order number. Please contact MANNVASAM before trying again.');
        }

        localStorage.setItem('mv-last-order', JSON.stringify({
          orderId: savedOrder.orderId,
          status: savedOrder.status || 'Pending',
          paymentMethod: savedOrder.paymentMethod || 'Cash on Delivery',
          subtotal: Number(savedOrder.subtotal ?? subtotal),
          courierCharge: Number(savedOrder.courierCharge ?? delivery),
          total: Number(savedOrder.total ?? estimatedTotal),
          customer,
          items: savedOrder.items || cart,
          createdAt: new Date().toISOString()
        }));
        localStorage.removeItem('mv-shop-cart');
        window.location.assign('/success.html');
      } catch (error) {
        const message = error.message || 'Could not connect to the order system. Please try again.';
        confirmation.querySelector('.mv-checkout-confirm-text').textContent =
          message + ' Your order has not been confirmed by the server. Please contact MANNVASAM if you are unsure whether it was saved.';
        yesButton.disabled = false;
        backButton.disabled = false;
        yesButton.textContent = 'YES, PLACE MY ORDER';
        placing = false;
      }
    });
  }, true);

  console.log('MANNVASAM COD checkout confirmation flow loaded.');
})();
