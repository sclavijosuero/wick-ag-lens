// Tidewell Goods: behavior. The widgets work with a mouse; their accessibility is broken ON PURPOSE:
// no focus trap, no Escape key, aria-expanded / aria-pressed / aria-selected are never updated, focus is never moved.

function $(sel, root) { return (root || document).querySelector(sel); }
function $all(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

function toggleMenu() { $('#main-menu').classList.toggle('open'); }

function toggleDropdown(id) { document.getElementById(id).classList.toggle('open'); }

function openDrawer(id) {
  $('#backdrop').classList.add('open');
  document.getElementById(id).classList.add('open');
}

function openModal(id) {
  $('#backdrop').classList.add('open');
  document.getElementById(id).classList.add('open');
}

function closeAll() {
  $all('.drawer.open, .modal.open, .backdrop.open').forEach(function (el) { el.classList.remove('open'); });
}

function showToast(message) {
  var toast = $('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.style.display = 'block';
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(function () { toast.style.display = 'none'; }, 3000);
}

function toggleTheme() { document.body.classList.toggle('dark'); }

function addToCart(name) {
  var counter = $('#cart-count');
  if (counter) counter.textContent = String(Number(counter.textContent) + 1);
  showToast((name || 'Item') + ' added to your cart');
}

// Carousel
function slide(step) {
  var slides = $all('.carousel .slide');
  if (!slides.length) return;
  var current = slides.findIndex(function (s) { return s.classList.contains('active'); });
  slides[current].classList.remove('active');
  slides[(current + step + slides.length) % slides.length].classList.add('active');
}

// Tabs
function selectTab(button, panelId) {
  $all('.tab', button.parentNode).forEach(function (t) { t.classList.remove('active'); });
  button.classList.add('active');
  $all('.panel', button.parentNode.parentNode).forEach(function (p) { p.classList.remove('active'); });
  document.getElementById(panelId).classList.add('active');
}

// Accordion
function toggleAcc(button) {
  button.nextElementSibling.classList.toggle('open');
}

// Switches and pressed buttons (visual only)
function flip(el) { el.classList.toggle('on'); }

// Gallery on the product page
function showPhoto(src) {
  var main = document.getElementById('main-photo');
  if (main) main.src = src;
}

// Password reveal on the login page
function revealPassword() {
  var field = document.getElementById('password');
  field.type = field.type === 'password' ? 'text' : 'password';
}
