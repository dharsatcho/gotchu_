const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const vw = value => `${value / 14.4}vw`;
const assetVersion = new URL(document.currentScript.src).searchParams.get('v');

class DesignArt extends HTMLElement {
  static observedAttributes = ['src'];
  static assets = new Map();

  static load(url) {
    const assetUrl = new URL(url, document.baseURI);
    if (assetVersion) assetUrl.searchParams.set('v', assetVersion);
    const source = assetUrl.href;
    if (assetUrl.pathname.endsWith('.png')) {
      const image = new Image();
      image.src = source;
      image.alt = '';
      image.draggable = false;
      image.style.cssText = 'display:block;width:100%;height:100%';
      return Promise.resolve(image);
    }
    if (!this.assets.has(source)) {
      const asset = fetch(source).then(async response => {
        if (!response.ok) throw new Error(`Не удалось загрузить ${source}`);
        const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
        if (svg.localName !== 'svg') throw new Error(`Некорректный SVG ${source}`);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.style.display = 'block';
        svg.style.width = '100%';
        svg.style.height = '100%';
        return svg;
      }).catch(error => {
        this.assets.delete(source);
        throw error;
      });
      this.assets.set(source, asset);
    }
    return this.assets.get(source);
  }

  get src() { return this.getAttribute('src'); }
  set src(value) { this.setAttribute('src', value); }

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.render();
  }

  attributeChangedCallback(name, previous, current) {
    if (this.shadowRoot && this.isConnected && previous !== current) this.render();
  }

  async render() {
    const source = this.src;
    if (!source) return;
    try {
      const svg = await DesignArt.load(source);
      if (this.src === source) this.shadowRoot.replaceChildren(svg.cloneNode(true));
    } catch (error) {
      console.error(error);
    }
  }
}

customElements.define('design-art', DesignArt);

function setupHero(mobile = false) {
  const hero = document.querySelector(mobile ? '#mobile-home' : '#home');
  const ball = hero.querySelector(mobile ? '#mobile-ball' : '#ball_game');
  const platform = hero.querySelector(mobile ? '#mobile-platform' : '#platform_game');
  const logos = [...hero.querySelectorAll(mobile ? '#mobile-hero-got, #mobile-hero-chu' : '#hero-logo')];
  const canvas = hero.querySelector('canvas');
  const width = mobile ? 360 : 1440;
  const unit = value => `${100 * value / width}vw`;
  const context = canvas.getContext('2d');
  const trail = Array.from({ length: 7 }, () => {
    const dot = ball.cloneNode();
    dot.removeAttribute('id');
    dot.alt = '';
    dot.classList.add('ball-trail');
    ball.before(dot);
    return dot;
  });

  const logoOrigin = mobile ? { x: 0, y: 0 } : { x: 21, y: 31.25 };
  const cellSize = mobile ? 15 : 31.25;
  const radius = mobile ? 11.875 : 20;
  const platformY = mobile ? 469.75 : 544;
  const platformWidth = mobile ? 91.4375 : 196;
  const speed = mobile ? 335 : 550;
  const startingLeft = mobile ? 134 : 622;
  const startingX = mobile ? 177.34375 : 716;
  const startingY = platformY - radius;
  const ballOffset = startingX - startingLeft;
  const floor = mobile ? 680 : 707;
  let cells = [];
  let ready = false;
  let started = false;
  let active = false;
  let left = startingLeft;
  let x = startingX;
  let y = startingY;
  let velocityX = 0;
  let velocityY = 0;
  let previousTime = 0;
  let restartTime = 0;
  let initialPointerX;
  let history = [];

  async function prepareMobileLogo() {
    await document.fonts.load('500 240px CUPE');
    context.fillStyle = '#EDEDCA';
    context.font = '500 240px CUPE';
    const rows = [
      [['G', 0], ['O', 120], ['T', 220.8]],
      [['C', 0], ['H', 120], ['U', 232.8]],
    ];
    for (const [index, logo] of logos.entries()) {
      const rowX = parseFloat(logo.style.getPropertyValue('--x'));
      const firstY = parseFloat(logo.style.getPropertyValue('--y'));
      const baseline = firstY + 105.422;
      for (const [letter, offset] of rows[index]) {
        const letterX = rowX + offset;
        context.fillText(letter, letterX, baseline);
        for (let column = 0; column < 7; column += 1) {
          for (let line = 0; line < 7; line += 1) {
            const cellX = letterX + column * cellSize;
            const cellY = firstY + line * cellSize;
            const pixel = context.getImageData(cellX + cellSize / 2, cellY + cellSize / 2, 1, 1);
            if (pixel.data[3] > 127) cells.push({ x: cellX, y: cellY });
          }
        }
      }
    }
    ready = true;
  }

  if (mobile) prepareMobileLogo().catch(console.error);
  else {
    fetch(logos[0].src).then(response => response.text()).then(svg => {
      const path = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('path');
      const outline = new Path2D(path.getAttribute('d'));
      context.fillStyle = path.getAttribute('fill');
      const letters = [[0,7], [250,7], [491.25,6], [685,7], [935,7], [1170,7]];
      for (const [origin, columns] of letters) {
        for (let column = 0; column < columns; column += 1) {
          for (let row = 0; row < 7; row += 1) {
            const cellX = origin + column * cellSize;
            const cellY = row * cellSize;
            if (context.isPointInPath(outline, cellX + cellSize / 2, cellY + cellSize / 2)) {
              cells.push({ x: cellX, y: cellY });
            }
          }
        }
      }
      context.fill(outline);
      ready = true;
    }).catch(console.error);
  }

  function render() {
    platform.style.transform = `translateX(${unit(left - startingLeft)})`;
    ball.style.transform = `translate(${unit(x - startingX)}, ${unit(y - startingY)})`;
    trail.forEach((dot, index) => {
      const point = history[index * 2 + 1];
      dot.style.opacity = point ? String(.34 * (1 - index / trail.length)) : '0';
      if (point) dot.style.transform = `translate(${unit(point.x - startingX)}, ${unit(point.y - startingY)})`;
    });
  }

  function launch() {
    if (!ready || active) return;
    if (!started) {
      started = true;
      hero.classList.add('game-started');
      logos.forEach(logo => { logo.style.visibility = 'hidden'; });
      canvas.hidden = false;
    }
    active = true;
    velocityX = speed * .42;
    velocityY = -Math.sqrt(speed ** 2 - velocityX ** 2);
    previousTime = 0;
    requestAnimationFrame(frame);
  }

  function frame(time) {
    const elapsed = previousTime ? Math.min((time - previousTime) / 1000, .032) : 0;
    previousTime = time;
    history.unshift({ x, y });
    history.length = Math.min(history.length, trail.length * 2 + 1);
    const oldX = x;
    const oldY = y;
    x += velocityX * elapsed;
    y += velocityY * elapsed;

    if (x < radius || x > width - radius) {
      x = clamp(x, radius, width - radius);
      velocityX *= -1;
    }
    if (y < radius && velocityY < 0) {
      y = radius;
      velocityY *= -1;
    }
    if (velocityY > 0 && oldY + radius <= platformY && y + radius >= platformY
      && x + radius > left && x - radius < left + platformWidth) {
      y = platformY - radius;
      velocityX = speed * .8 * clamp((x - left - platformWidth / 2) / (platformWidth / 2), -1, 1);
      velocityY = -Math.sqrt(speed ** 2 - velocityX ** 2);
    }

    const hit = cells.findIndex(cell => {
      const localX = x - logoOrigin.x;
      const localY = y - logoOrigin.y;
      const closestX = clamp(localX, cell.x, cell.x + cellSize);
      const closestY = clamp(localY, cell.y, cell.y + cellSize);
      return (localX - closestX) ** 2 + (localY - closestY) ** 2 < radius ** 2;
    });
    if (hit !== -1) {
      const [cell] = cells.splice(hit, 1);
      const remainingLogo = new Path2D();
      for (const remaining of cells) {
        remainingLogo.rect(remaining.x, remaining.y, cellSize, cellSize);
      }
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.fill(remainingLogo);
      const previousLocalX = oldX - logoOrigin.x;
      const previousLocalY = oldY - logoOrigin.y;
      if (previousLocalY <= cell.y - radius || previousLocalY >= cell.y + cellSize + radius) {
        velocityY *= -1;
      } else if (previousLocalX <= cell.x - radius || previousLocalX >= cell.x + cellSize + radius) {
        velocityX *= -1;
      } else {
        velocityY *= -1;
      }
    }

    if (y - radius > floor) {
      active = false;
      restartTime = time + 350;
      left = startingLeft;
      x = startingX;
      y = startingY;
      history = [];
    }
    render();
    if (active) requestAnimationFrame(frame);
  }

  function move(event) {
    if (event.target.closest('a, button') || !ready || performance.now() < restartTime) return;
    const bounds = hero.getBoundingClientRect();
    const pointerX = (event.clientX - bounds.left) * width / bounds.width;
    if (!active && event.type === 'pointermove' && initialPointerX === undefined) {
      initialPointerX = pointerX;
      return;
    }
    if (!active && event.type === 'pointermove' && Math.abs(pointerX - initialPointerX) < 3) return;
    left = clamp(pointerX - platformWidth / 2, 0, width - platformWidth);
    if (!active) {
      x = left + ballOffset;
      launch();
    }
    render();
  }

  if (mobile) {
    hero.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' || event.buttons) move(event);
    });
    hero.addEventListener('pointerup', event => {
      if (!active && event.pointerType !== 'mouse') move(event);
    });
    hero.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') move(event);
    });
  } else {
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerdown', move);
  }
  hero.tabIndex = 0;
  hero.addEventListener('keydown', event => {
    if (event.target !== hero) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      left = clamp(left + (event.key === 'ArrowLeft' ? -1 : 1) * width / 36, 0, width - platformWidth);
      if (!active) {
        x = left + ballOffset;
        launch();
      }
      render();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      launch();
    }
  });
}

function setupScrollEffects() {
  const bands = [...document.querySelectorAll('.background-band')];
  const screen = document.querySelector('#early-access');
  const pencil = document.querySelector('#pencil-crossout');
  const line = document.querySelector('#crossout-line');
  let scheduled = false;

  function update() {
    scheduled = false;
    const unit = document.querySelector('#landing').clientWidth / 1440;
    if (!reducedMotion.matches) {
      for (const band of bands) {
        const shift = clamp(-scrollY * .035 / unit, -200, 0);
        const bandShift = band === bands[0] ? shift : -clamp(
          (innerHeight * .85 - band.getBoundingClientRect().top) / unit * .15, 0, 340);
        band.style.setProperty('--parallax', vw(bandShift));
      }
    }
    const progress = clamp((innerHeight * .52 - screen.getBoundingClientRect().top) / (800 * unit), 0, 1);
    pencil.style.transform = `translateX(${vw(-1242 * progress)})`;
    line.style.clipPath = `inset(0 0 0 ${100 * (1 - progress)}%)`;
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  update();
}

async function setupWriting(mobile = false) {
  if (reducedMotion.matches) return;
  const line = document.querySelector(mobile ? '.m-writing-line' : '#writings');
  const mask = document.querySelector(mobile ? '.m-writing-mask' : '#writings-mask');
  const pencil = document.querySelector(mobile ? '.m-writing-pencil' : '#pencil-about');
  const unit = mobile ? value => `calc(${value} * var(--writing-unit))` : vw;
  const response = await fetch('assets/writings.svg');
  const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
  const rects = [...svg.querySelectorAll('rect')].map(rect => ({
    x: Number(rect.getAttribute('x')),
    y: Number(rect.getAttribute('y')),
    width: Number(rect.getAttribute('width')),
    height: Number(rect.getAttribute('height'))
  }));
  const initialTipX = 463;
  const tileWidth = 616;
  const step = 8;
  const wave = Array.from({ length: tileWidth / step }, (_, i) => {
    const x = i * step + step / 2;
    const rect = rects.find(item => x >= item.x && x < item.x + item.width);
    return rect ? rect.y + rect.height / 2 : 20;
  });
  let elapsed = 0;
  let previous = 0;
  let visible = false;

  function draw(time) {
    if (!visible || reducedMotion.matches) return;
    if (previous) elapsed += Math.min(time - previous, 40);
    previous = time;
    const movement = elapsed * .105;
    const tip = initialTipX + 16 * Math.sin(elapsed / 470);
    const phase = ((tip - 8 - movement) % tileWidth + tileWidth) % tileWidth;
    const waveIndex = phase / step;
    const a = Math.floor(waveIndex);
    const fraction = waveIndex - a;
    const strokeY = wave[a] * (1 - fraction) + wave[(a + 1) % wave.length] * fraction;
    const extension = Math.min(1440 - tileWidth, elapsed * .26);
    line.style.width = unit(616 + extension);
    line.style.setProperty('--ink-offset', unit(movement % tileWidth));
    line.style.setProperty('--ink-mask', unit(tip - 8));
    mask.style.width = unit(tip - 2);
    pencil.style.transform = `translate(${unit(tip - initialTipX)}, ${unit(strokeY - 15)})`;
    requestAnimationFrame(draw);
  }

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    previous = 0;
    if (visible) requestAnimationFrame(draw);
  }).observe(pencil);
}

const widePetSources = {
  "gav-active": "assets/wide/layers/gav-active.svg",
  "gav-muted": "assets/wide/png/gav-muted.png",
  "bomb-active": "assets/wide/layers/bomb-active-figma.svg",
  "bomb-muted": "assets/wide/png/bomb-muted-figma.png",
  "puh-active": "assets/wide/layers/puh-active.svg",
  "puh-muted": "assets/wide/png/puh-muted.png"
};

function setupPets() {
  const cards = [...document.querySelectorAll('.pet-card')];
  const description = document.querySelector('#gav-description');
  const section = document.querySelector('#pets');
  const positions = [
    { x: 264, y: 179, w: 270, h: 351 },
    { x: 566, y: 148, w: 308, h: 413 },
    { x: 906, y: 179, w: 270, h: 351 }
  ];
  let selected = 1;
  let timer;
  let visible = false;
  let switching = false;
  let queuedDirection = 0;
  const duration = 900;
  const easing = 'cubic-bezier(.25,.65,.3,1)';

  for (const { dataset: { pet: name } } of cards) {
    for (const state of ['active', 'muted', 'description']) {
      DesignArt.load(widePetSources[`${name}-${state}`] || `assets/${name}-${state}.svg`).catch(console.error);
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (visible && !switching && !reducedMotion.matches) timer = setTimeout(() => change(1), 4800);
  }

  function fadeOut(element, frames, animationDuration = duration) {
    const copy = element.cloneNode(true);
    copy.removeAttribute('id');
    copy.setAttribute('aria-hidden', 'true');
    element.before(copy);
    copy.classList.add('carousel-fade');
    copy.animate(frames, { duration: animationDuration, easing }).finished.then(() => copy.remove());
  }

  async function change(direction) {
    if (switching) {
      queuedDirection = direction;
      return;
    }

    switching = true;
    clearTimeout(timer);
    const animate = !reducedMotion.matches;
    const animations = [];
    const previous = selected;
    selected = (selected + direction + cards.length) % cards.length;
    cards.forEach((card, index) => {
      const oldSlot = (index - previous + 4) % 3;
      const slot = (index - selected + 4) % 3;
      const { x, y, w, h } = positions[slot];
      const origin = positions[index];
      const image = card.querySelector('design-art');
      const name = card.dataset.pet;
      const wrap = Math.abs(slot - oldSlot) === 2;
      if (animate && wrap) {
        fadeOut(card, [
          { opacity: 1, translate: '0' },
          { opacity: 0, translate: vw(-direction * 120) }
        ], duration * .7);
      } else if (animate) {
        fadeOut(image, [{ opacity: 1 }, { opacity: 0 }]);
      }

      if (wrap) card.style.transition = 'none';
      card.style.transform = `translate(${vw(x - origin.x)}, ${vw(y - origin.y)})`;
      card.style.width = vw(w);
      card.style.height = vw(h);
      const artwork = `${name}-${slot === 1 ? 'active' : 'muted'}`;
      image.src = widePetSources[artwork];
      if (wrap) {
        card.getBoundingClientRect();
        card.style.transition = '';
        if (animate) {
          animations.push(card.animate([
            { opacity: 0, translate: vw(direction * 120) },
            { opacity: 1, translate: '0' }
          ], { duration, easing }).finished);
        }
      }
    });
    const name = cards[selected].dataset.pet;
    if (animate) {
      fadeOut(description, [{ opacity: 1 }, { opacity: 0 }], 650);
      animations.push(description.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration, easing
      }).finished);
    }
    description.src = `assets/${name}-description.svg`;

    await Promise.all(animations);
    switching = false;
    if (queuedDirection) {
      const direction = queuedDirection;
      queuedDirection = 0;
      change(direction);
      return;
    }
    schedule();
  }

  document.querySelector('#pet-prev').addEventListener('click', () => change(-1));
  document.querySelector('#pet-next').addEventListener('click', () => change(1));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }, { threshold: .25 }).observe(section);
}

function setupSliders() {
  const benefits = document.querySelector('#benefits-scroll');
  const benefitsRange = document.querySelector('#benefits-range');
  const benefitsThumb = document.querySelector('#slider_4');
  const benefitsExtent = () => benefits.scrollWidth - benefits.clientWidth;

  function syncBenefits() {
    const progress = benefitsExtent() > 0 ? benefits.scrollLeft / benefitsExtent() : 0;
    benefitsRange.value = String(progress * 1000);
    benefitsThumb.style.transform = `translateX(${vw(progress * 353)})`;
  }

  benefitsRange.addEventListener('input', () => {
    benefits.scrollLeft = benefitsExtent() * benefitsRange.valueAsNumber / 1000;
    syncBenefits();
  });
  benefits.addEventListener('scroll', syncBenefits, { passive: true });
  addEventListener('resize', syncBenefits);
  syncBenefits();

  const faqSection = document.querySelector('#faq');
  const stage = faqSection.querySelector('.faq-stage');
  const faq = document.querySelector('#faq-scroll');
  const faqRange = document.querySelector('#faq-range');
  const faqThumb = document.querySelector('#faq-slider');
  const cards = [...faq.querySelectorAll('.faq-card')];
  let pending = false;
  const scrollDistance = () => faqSection.clientHeight - stage.clientHeight;

  function showAnswer(card, visible) {
    card.classList.toggle('answered', visible);
    card.querySelector('button').setAttribute('aria-expanded', String(visible));
    card.querySelector('.faq-answer').setAttribute('aria-hidden', String(!visible));
  }

  function syncFaq() {
    pending = false;
    const distance = scrollDistance();
    const stageTop = parseFloat(getComputedStyle(stage).top);
    const progress = distance > 0
      ? clamp((stageTop - faqSection.getBoundingClientRect().top) / distance, 0, 1)
      : 0;
    faq.scrollTop = progress * (faq.scrollHeight - faq.clientHeight);
    faqRange.value = String(progress * 1000);
    faqThumb.style.transform = `translateY(${vw(progress * 259)})`;
  }

  function scheduleFaq() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(syncFaq);
  }

  faqRange.addEventListener('input', () => {
    const stageTop = parseFloat(getComputedStyle(stage).top);
    const start = scrollY + faqSection.getBoundingClientRect().top - stageTop;
    window.scrollTo({ top: start + scrollDistance() * faqRange.valueAsNumber / 1000, behavior: 'instant' });
    syncFaq();
  });
  cards.forEach(card => card.querySelector('button').addEventListener('click', () => {
    const reveal = !card.classList.contains('answered');
    showAnswer(card, reveal);
  }));
  addEventListener('scroll', scheduleFaq, { passive: true });
  addEventListener('resize', scheduleFaq);
  syncFaq();
}

function setupPageTurn(scene = document.querySelector('#how'), handle = document.querySelector('#turn-page')) {
  const pages = [...scene.querySelectorAll('.how-pages > *')];
  let page = 0;
  let pointer = null;
  let startX = 0;
  let moved = false;
  let fraction = 0;
  let busy = false;

  function incomingPage() {
    return pages[(page + 1) % pages.length];
  }

  function turn(value) {
    fraction = value;
    const incoming = incomingPage();
    incoming.hidden = value === 0;
    incoming.setAttribute('aria-hidden', 'true');
    scene.style.setProperty('--how-offset', vw(-1440 * value));
  }

  function finish(commit) {
    if (busy) return;
    busy = true;
    const from = fraction;
    const to = commit ? 1 : 0;
    const duration = reducedMotion.matches ? 0 : Math.max(190, 830 * Math.abs(to - from));

    function animate(time, start = time) {
      const elapsed = duration ? clamp((time - start) / duration, 0, 1) : 1;
      const eased = 1 - (1 - elapsed) ** 3;
      turn(from + (to - from) * eased);
      if (elapsed < 1) {
        requestAnimationFrame(next => animate(next, start));
        return;
      }

      if (commit) {
        const incoming = incomingPage();
        pages[page].hidden = true;
        pages[page].classList.remove('how-current');
        incoming.classList.add('how-current');
        incoming.removeAttribute('aria-hidden');
        page = (page + 1) % pages.length;
      }
      turn(0);
      busy = false;
    }

    requestAnimationFrame(animate);
  }

  handle.addEventListener('pointerdown', event => {
    if (busy || pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    startX = event.clientX;
    moved = false;
    handle.setPointerCapture(pointer);
  });
  handle.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    const distance = startX - event.clientX;
    moved ||= Math.abs(distance) > 5;
    if (!moved) return;
    turn(clamp(distance / scene.clientWidth, 0, 1));
    if (distance >= Math.min(20, scene.clientWidth * .04)) {
      pointer = null;
      finish(true);
    }
  });
  handle.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    const releaseDistance = startX - event.clientX;
    const pullThreshold = Math.min(20, scene.clientWidth * .04);
    finish(!moved || releaseDistance >= pullThreshold);
  });

  function cancelDrag(event) {
    if (event.pointerId !== pointer) return;
    pointer = null;
    finish(false);
  }

  handle.addEventListener('pointercancel', cancelDrag);
  handle.addEventListener('lostpointercapture', cancelDrag);
  handle.addEventListener('click', event => {
    if (event.detail === 0) finish(true);
  });
}

function setupApplication(form = document.querySelector('#application-form')) {
  const button = form.querySelector('button[type=submit]');
  const status = form.querySelector('[role=status]');

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity() || button.disabled) return;
    const fields = new FormData(form);
    const firstField = fields.get('firstField').trim();
    const secondField = fields.get('secondField').trim();
    if (!firstField || !secondField) {
      status.textContent = 'Заполни оба поля.';
      return;
    }

    button.disabled = true;
    status.textContent = '';
    try {
      const response = await fetch('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firstField, secondField, consent: fields.has('consent') })
      });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = result.error;
        return;
      }
      form.reset();
      status.textContent = 'Спасибо! Заявка принята.';
      if (form.id === 'mobile-application-form') status.scrollIntoView({ block: 'nearest' });
    } catch {
      status.textContent = 'Не удалось отправить заявку. Попробуй ещё раз.';
    } finally {
      button.disabled = false;
    }
  });

  form.addEventListener('input', () => { status.textContent = ''; });
}

setupHero();
setupScrollEffects();
setupWriting().catch(console.error);
setupPets();
setupSliders();
setupPageTurn();
setupApplication();

function setupMobileLanding() {
  const page = document.querySelector('#mobile-landing');
  const mobileViewport = matchMedia('(max-width: 640px)');
  const faq = page.querySelector('#mobile-faq');
  const stage = faq.querySelector('.m-faq-stage');
  const questions = faq.querySelector('.m-faq-scroll');
  const faqRange = faq.querySelector('.m-faq-range');
  const benefits = page.querySelector('.m-benefit-scroll');
  const benefitsRange = page.querySelector('.m-benefit-range');
  const signupScene = page.querySelector('#mobile-early-access');
  const pets = [...page.querySelectorAll('.m-pet')];
  const petDeck = page.querySelector('.m-pet-deck');
  const sectionLinks = [...page.querySelectorAll('a[href^="#"]')];
  let pet = 0;
  let petTimer;
  let petsVisible = false;
  let swipe;
  let scrollFrame = 0;
  let faqTravel = 0;

  function selectPet(direction) {
    const current = pets[pet];
    current.style.setProperty('--pet-direction', -direction);
    current.classList.remove('is-current');
    current.setAttribute('aria-hidden', 'true');
    pet = (pet + direction + pets.length) % pets.length;
    const next = pets[pet];
    next.style.setProperty('--pet-direction', direction);
    next.classList.add('is-current');
    next.setAttribute('aria-hidden', 'false');
    schedulePet();
  }

  function schedulePet() {
    clearTimeout(petTimer);
    if (petsVisible && mobileViewport.matches && !reducedMotion.matches) {
      petTimer = setTimeout(() => selectPet(1), 6500);
    }
  }

  new IntersectionObserver(([entry]) => {
    petsVisible = entry.isIntersecting;
    schedulePet();
  }, { threshold: .35 }).observe(petDeck);

  page.querySelectorAll('[data-mobile-pet]').forEach(button => {
    button.addEventListener('click', () => selectPet(Number(button.dataset.mobilePet)));
  });
  petDeck.addEventListener('pointerdown', event => {
    swipe = event.clientX;
    petDeck.setPointerCapture(event.pointerId);
  });
  petDeck.addEventListener('pointerup', event => {
    if (swipe === undefined) return;
    const distance = event.clientX - swipe;
    swipe = undefined;
    if (Math.abs(distance) > 24) selectPet(distance < 0 ? 1 : -1);
  });
  petDeck.addEventListener('pointercancel', () => { swipe = undefined; });

  function syncBenefits() {
    if (benefits.clientWidth) benefitsRange.value = Math.round(benefits.scrollLeft / benefits.clientWidth);
  }

  benefits.addEventListener('scroll', syncBenefits, { passive: true });
  benefitsRange.addEventListener('input', () => {
    benefits.scrollLeft = benefits.clientWidth * benefitsRange.valueAsNumber;
  });

  function faqScrollStart() {
    return scrollY + faq.getBoundingClientRect().top - parseFloat(getComputedStyle(stage).top);
  }

  function syncScroll() {
    scrollFrame = 0;
    if (!mobileViewport.matches) return;
    const progress = faqTravel ? clamp((scrollY - faqScrollStart()) / faqTravel, 0, 1) : 0;
    questions.scrollTop = progress * (questions.scrollHeight - questions.clientHeight);
    faqRange.value = progress * 1000;
    faqRange.parentElement.style.setProperty('--progress', progress);
    const cta = signupScene.getBoundingClientRect();
    const writing = reducedMotion.matches ? 1 : clamp((innerHeight * .74 - cta.top) / (cta.height * .69), 0, 1);
    signupScene.style.setProperty('--stroke-start', `calc(${312 * (1 - writing)} * var(--m))`);
    if (!reducedMotion.matches) {
      page.querySelectorAll('.m-background').forEach(band => {
        const bounds = band.getBoundingClientRect();
        const offset = clamp((innerHeight / 2 - bounds.top) * .11, -bounds.height * .14, bounds.height * .14);
        band.style.setProperty('--mobile-parallax', `${offset}px`);
      });
    }
  }

  function scheduleScroll() {
    if (mobileViewport.matches && !scrollFrame) scrollFrame = requestAnimationFrame(syncScroll);
  }

  function resize() {
    if (!mobileViewport.matches) return;
    faqTravel = (questions.scrollHeight - questions.clientHeight) * 1.75;
    faq.style.setProperty('--faq-travel', `${faqTravel}px`);
    syncBenefits();
    scheduleScroll();
  }

  function scrollFaq(progress) {
    window.scrollTo({ top: faqScrollStart() + faqTravel * clamp(progress, 0, 1), behavior: 'instant' });
  }

  faqRange.addEventListener('input', () => scrollFaq(faqRange.valueAsNumber / 1000));
  questions.addEventListener('keydown', event => {
    const steps = { ArrowUp: -0.07, ArrowDown: 0.07, PageUp: -0.3, PageDown: 0.3 };
    if (event.key in steps) {
      event.preventDefault();
      scrollFaq(faqRange.valueAsNumber / 1000 + steps[event.key]);
    }
  });
  faq.querySelectorAll('.m-question').forEach(card => {
    const button = card.querySelector('button');
    const answer = card.querySelector('.m-answer');
    button.addEventListener('click', () => {
      const shown = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!shown));
      answer.setAttribute('aria-hidden', String(shown));
    });
  });

  function mobileAnchor() {
    if (!mobileViewport.matches || !location.hash) return;
    const target = document.getElementById(`mobile-${location.hash.slice(1)}`);
    target?.scrollIntoView();
  }

  sectionLinks.forEach(link => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    mobileAnchor();
  }));
  addEventListener('hashchange', mobileAnchor);
  addEventListener('scroll', scheduleScroll, { passive: true });
  addEventListener('resize', resize);
  mobileViewport.addEventListener('change', () => {
    resize();
    schedulePet();
    if (mobileViewport.matches) mobileAnchor();
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  });

  setupHero(true);
  setupWriting(true).catch(console.error);
  setupPageTurn(page.querySelector('#mobile-how'), page.querySelector('#mobile-turn-page'));
  setupApplication(page.querySelector('#mobile-application-form'));
  resize();
  mobileAnchor();
}

setupMobileLanding();
