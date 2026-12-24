// Rubisnail crosses the bottom of the window as you scroll. On the way she tries
// on everything the other animals suggest, in the order they do in the book,
// and gets to the end of the page as herself.
{
  const snail = document.querySelector('.crawl');
  const looks = [...snail.querySelectorAll('img')];
  const order = [0, 1, 2, 3, 4, 5, 5, 0];
  let queued = false;

  const place = () => {
    queued = false;
    const room = document.documentElement.scrollHeight - innerHeight;
    const far = room > 40 ? Math.min(1, Math.max(0, scrollY / room)) : 0;
    const look = order[Math.min(order.length - 1, Math.floor(far * order.length))];
    looks.forEach((img, i) => { img.hidden = i !== look; });
    const x = 8 + far * (document.documentElement.clientWidth - snail.offsetWidth - 16);
    const stretch = 1 + 0.05 * Math.sin(scrollY / 16);
    snail.style.transform = `translateX(${x}px) scaleX(${stretch})`;
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };

  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  addEventListener('load', place);
  place();
}

// The row of books drifts sideways on its own and loops. It waits while someone
// points at it, tabs through it or scrolls it, and the Pause button stops it.
{
  const list = document.querySelector('.row-list');
  const bar = document.querySelector('.row-buttons');
  const pause = bar.querySelector('.row-pause');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const books = [...list.children];
  const SPEED = 40; // pixels a second

  // Three more copies of the row, so there is always a next book to show.
  for (let i = 0; i < 3; i++) {
    for (const book of books) {
      const copy = book.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelector('a').tabIndex = -1;
      list.append(copy);
    }
  }
  list.classList.add('loops');
  bar.hidden = false;

  let playing = !calm, pointed = false, tabbed = false, restUntil = 0, glide = 0, at = 0, last = 0;
  const label = () => { pause.textContent = playing ? 'Pause' : 'Play'; };
  const lap = () => list.children[books.length].offsetLeft - books[0].offsetLeft;

  const step = now => {
    const time = Math.min(0.1, (now - last) / 1000);
    last = now;
    const round = lap();
    if (round > 0) {
      if (Math.abs(list.scrollLeft - at) > 2) at = list.scrollLeft; // someone scrolled it
      let move = 0;
      if (glide) {
        move = calm || Math.abs(glide) < 1 ? glide : glide * Math.min(1, time * 6);
        glide -= move;
      } else if (playing && !pointed && !tabbed && now > restUntil) {
        move = SPEED * time;
      }
      if (at + move < 0) at += round;
      if (at + move >= round * 2) at -= round;
      if (move) { at += move; list.scrollLeft = at; }
    }
    requestAnimationFrame(step);
  };

  bar.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button === pause) { playing = !playing; label(); return; }
    glide += button.dataset.step * lap() / books.length * 2;
  });
  const rest = () => { glide = 0; restUntil = performance.now() + 2000; };
  list.addEventListener('pointerenter', e => { pointed = e.pointerType === 'mouse'; });
  list.addEventListener('pointerleave', () => { pointed = false; });
  list.addEventListener('focusin', e => { tabbed = e.target.matches(':focus-visible'); });
  list.addEventListener('focusout', () => { tabbed = false; });
  for (const type of ['wheel', 'touchstart', 'touchmove', 'touchend']) list.addEventListener(type, rest, { passive: true });
  list.addEventListener('scroll', () => { if (performance.now() < restUntil) restUntil = performance.now() + 1500; }, { passive: true });
  label();
  requestAnimationFrame(now => { last = now; step(now); });
}

// Each big book starts closed, showing its cover, and opens as it nears the
// middle of the window, or when it is clicked. It closes again when it drops
// back to the bottom; one opened by a click waits until it is out of view.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const books = [...document.querySelectorAll('.book .open')].map(img => ({ img, box: null }));

  const build = book => {
    const cover = book.img.closest('.book').querySelector('.text .closed img');
    const box = document.createElement('div');
    box.className = 'flip';
    book.img.replaceWith(box);
    box.innerHTML = '<div class="turn" aria-hidden="true"><div class="pages"></div><div class="under"></div><div class="leaf"><div class="inside"></div><div class="front"></div></div></div>';
    box.prepend(book.img);
    for (const part of box.querySelectorAll('.under, .inside')) part.style.backgroundImage = `url("${book.img.src}")`;
    box.querySelector('.front').style.backgroundImage = `url("${cover.src}")`;
    box.querySelector('.leaf').addEventListener('transitionend', e => {
      if (e.propertyName === 'transform' && box.classList.contains('opened')) box.classList.add('settled');
    });
    box.addEventListener('click', e => {
      if (!box.classList.contains('opened') && e.target.closest('.leaf, .under, .pages')) {
        book.clicked = true;
        box.classList.add('opened');
      }
    });
    book.box = box;
  };

  let queued = false;
  const look = () => {
    queued = false;
    const page = document.documentElement;
    const atEnd = scrollY > 0 && scrollY + innerHeight >= page.scrollHeight - 4;
    for (const book of books) {
      const spot = (book.box || book.img).getBoundingClientRect();
      if (!spot.width) continue;
      if (!book.box) {
        if (spot.top > innerHeight * 2.5) continue;
        build(book);
      }
      const middle = (spot.top + spot.bottom) / 2 / innerHeight;
      if (middle < 0.62 || atEnd) {
        book.clicked = false;
        book.box.classList.add('opened');
      } else if (book.clicked ? spot.top > innerHeight : middle > 0.95) {
        book.clicked = false;
        book.box.classList.remove('opened', 'settled');
      }
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(look); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  addEventListener('load', look);
  look();
}
