import * as T from 'three';
import { createCards } from './cards';
import { Walker, walkSpeed } from './walker';
import {
  adjacentStop,
  arrivalRadius,
  cardOffset,
  cardX,
  places,
  spacing,
  projectIndex,
  padOffset,
  projectZ,
} from './places';
import { makePads, PadSwitch } from './pads';
import { makeKey } from './keycap';
import { shadow } from './models';
import { grid } from './grid';
import { makeTrails } from './trails';

export async function start() {
  const root = document.querySelector<HTMLElement>('#world')!;
  const get = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!;
  const canvas = get<HTMLCanvasElement>('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.1, 120);
  camera.rotation.order = 'YXZ';
  const floor = grid(scene);
  const trails = makeTrails(scene);
  const fill = new T.HemisphereLight(0xffffff, 0xaaaaaa, 1.65);
  const sun = new T.DirectionalLight(0xffffff, 2);
  sun.position.set(-10, 15, 6);
  scene.add(fill, sun);
  const route = Array.from(root.querySelectorAll<HTMLButtonElement>('.route button'));
  const onward = get('.continue');
  const label = get('.continue span');
  const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-section]'));
  await document.fonts.load('600 24px Figtree');
  const cards = createCards(scene, get('.markers'));
  const pads = makePads(scene);
  const switches = new PadSwitch();
  const guide = get('.pad-guide');
  const findPads = get('.find-pads');
  const walker = new Walker();
  const { key, cap, eyes } = makeKey(scene);
  const shade = shadow(scene, 3.1, 2.25, 0.66);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const intro = get('.intro');
  const menu = get('#destinations');
  const toggle = get('.toggle');
  let yaw = 0,
    targetYaw = 0,
    turnOffset = 0,
    active = -1,
    width = 0,
    height = 0;
  function lighting() {
    const dark = document.documentElement.classList.contains('dark');
    const bg = dark ? 0x141414 : 0xffffff;
    scene.background = new T.Color(bg);
    scene.fog = new T.Fog(bg, 23, 45);

    floor.dark.value = Number(dark);
    cards.setDark(dark);
  }
  lighting();
  get('.theme').onclick = () => {
    document.getElementById('theme-toggle')!.click();
    lighting();
  };
  const destination = new T.Vector2();
  let travel = 1;
  function resize() {
    const previousAspect = walker.aspect;
    width = root.clientWidth;
    height = root.clientHeight;
    walker.aspect = camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 57 : 52;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(3000000 / (width * height))));
    renderer.setSize(width, height, false);
    cards.resize(width, height);
    // Keep Key at the same card or on the same pad when the phone rotates.
    if (active >= 0) {
      const shift = cardX(active, camera.aspect) - cardX(active, previousAspect);
      if (travel < 1) destination.x += shift;
      else walker.position.x += shift;
    }
    pads.position.x = cardX(projectIndex, camera.aspect);
    floor.stops.value = places.map((_, i) => cardX(i, camera.aspect));
  }
  resize();
  window.addEventListener('resize', resize);
  const stick = get('.stick');
  const knob = get('.stick div');
  let stickPointer: number | undefined;
  function release() {
    stickPointer = undefined;
    walker.stick.set(0, 0);
    knob.style.transform = '';
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== stickPointer) return;
    const rect = stick.getBoundingClientRect();
    const radius = rect.width / 3;
    const v = walker.stick
      .set(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
      .divideScalar(radius)
      .clampLength(0, 1);
    knob.style.transform = 'translate(' + v.x * radius + 'px,' + v.y * radius + 'px)';
  }
  stick.onpointerdown = (e) => {
    stickPointer = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    move(e);
  };
  stick.onpointermove = move;
  stick.onlostpointercapture = release;
  get('.jump').onclick = () => walker.jump();
  let dragX = 0,
    dragY = 0,
    firstX = 0;
  canvas.onpointerdown = (e) => {
    dragX = firstX = e.clientX;
    dragY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientX - firstX) > Math.abs(e.clientY - dragY)) {
      targetYaw += ((e.clientX - dragX) * 4) / width;
    }
    dragX = e.clientX;
  };
  canvas.onpointerup = (e) => {
    if (Math.hypot(e.clientX - firstX, e.clientY - dragY) < 8) {
      const hit = pads.hit(new T.Vector2((e.clientX / width) * 2 - 1, 1 - (e.clientY / height) * 2), camera);
      if (hit && hit !== switches.held) visit(projectIndex, false, hit * padOffset);
    }
    if (e.pointerType === 'touch') return;
    const dy = dragY - e.clientY;
    if (Math.abs(dy) > Math.max(45, Math.abs(e.clientX - firstX))) step(dy);
  };

  // Let long articles scroll normally on shorter screens.
  function scrollableCard(target: EventTarget | null) {
    const section = (target as Element).closest('section');
    return section && section.scrollHeight > section.clientHeight + 1;
  }
  let swipe: Touch | undefined;
  root.addEventListener(
    'touchstart',
    (e) => {
      const element = e.target as HTMLElement;
      swipe =
        e.touches.length === 1 && !element.closest('.controls,.toolbar,.route') && !scrollableCard(element)
          ? e.touches[0]
          : undefined;
    },
    { passive: true },
  );
  root.addEventListener(
    'touchend',
    (e) => {
      const end = e.changedTouches[0];
      if (!swipe || end.identifier !== swipe.identifier) return;
      const dy = swipe.clientY - end.clientY;
      if (Math.abs(dy) > Math.max(45, Math.abs(end.clientX - swipe.clientX))) step(dy);
      swipe = undefined;
    },
    { passive: true },
  );

  function setMenu(open: boolean) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => setMenu(!!menu.hidden);
  root.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('.explore')) setMenu(false);
  });
  const copy = get<HTMLButtonElement>('.copy-email');
  const status = get('.email [role="status"]');
  let feedback: number;
  copy.hidden = !navigator.clipboard?.writeText;
  copy.onclick = async () => {
    window.clearTimeout(feedback);
    try {
      await navigator.clipboard.writeText(get('.email a').textContent!.trim());
      copy.classList.add('copied');
      status.textContent = 'Copied';
    } catch {
      status.textContent = 'Select the address to copy it';
    }
    feedback = window.setTimeout(() => {
      status.textContent = '';
      copy.classList.remove('copied');
    }, 1800);
  };
  const articles = root.querySelectorAll<HTMLElement>('.project-detail article');
  let selected = 0;
  function project(direction: number) {
    articles[selected].hidden = true;
    selected = (selected + direction + articles.length) % articles.length;
    articles[selected].hidden = false;
    get('.paging span').textContent = selected + 1 + ' / ' + articles.length;
    sections[projectIndex].scrollTop = 0;
    cards.resize(width, height);
  }
  get('.prev').onclick = () => project(-1);
  get('.next').onclick = () => project(1);

  const from = new T.Vector2();
  const travelDuration = 0.85;
  const cardDuration = 0.35;
  let destinationIndex = -1,
    startAngle = 0,
    focusSection = false;
  function visit(index: number, immediate = false, x = 0) {
    setMenu(false);
    trails.clear();
    release();
    walker.clear();
    const p = places[index];
    destinationIndex = index;
    destination.set(p ? cardX(index, camera.aspect) + x : 0, p?.z ?? 0);
    from.copy(walker.position);
    travel = immediate || reduced.matches ? 1 : 0;
    startAngle = Math.atan2(Math.sin(yaw + turnOffset), Math.cos(yaw + turnOffset));
    turnOffset = 0;
    focusSection = index >= 0 && x === 0;
    if (index < 0 && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (travel === 1) {
      walker.position.copy(destination);
      targetYaw = yaw = 0;
    }
  }
  findPads.onclick = () => visit(projectIndex);
  function step(direction: number) {
    if (travel < 1) return;
    const index = adjacentStop(walker.position.y, direction, active);
    if (index === active && (active !== -1 || walker.position.length() === 0)) return;
    visit(index);
  }
  function awayFromRoute() {
    const { x, y: z } = walker.position;
    return Math.abs(x) > cardOffset + arrivalRadius || z > 8 || z < places[places.length - 1].z - 8;
  }
  onward.onclick = () => {
    if (active === places.length - 1 || awayFromRoute()) visit(-1);
    else step(1);
  };
  // A trackpad sends many wheel events for one swipe. Keep the momentum
  // from carrying the reader past the next stop.
  let lastWheel = -Infinity,
    delta = 0,
    consumed = false;
  root.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || scrollableCard(e.target) || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const now = performance.now();
      if (now - lastWheel > 180) {
        delta = 0;
        consumed = false;
      }
      lastWheel = now;
      e.preventDefault();
      if (consumed) return;
      delta += e.deltaY * (e.deltaMode === 0 ? 1 : 32);
      if (Math.abs(delta) >= 28) {
        consumed = true;
        step(delta);
      }
    },
    { passive: false },
  );
  root.querySelectorAll<HTMLElement>('[data-go]').forEach((b) => {
    b.onclick = () => visit(places.findIndex((p) => p.id === b.dataset.go));
  });
  root.querySelectorAll<HTMLElement>('[data-home]').forEach((b) => (b.onclick = () => visit(-1)));
  function anchor() {
    visit(
      places.findIndex((p) => p.id === location.hash.slice(1)),
      true,
    );
  }
  if (location.hash) anchor();
  window.addEventListener('hashchange', anchor);
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (walker.key(e.key.toLowerCase(), true)) {
      e.preventDefault();
      setMenu(false);
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      if (!e.repeat) step(e.key === 'PageDown' ? 1 : -1);
    } else if (e.key === 'Escape') {
      if (!menu.hidden) {
        setMenu(false);
        toggle.focus();
      } else visit(-1);
    } else if (e.code === 'Space' && !(e.target as Element).closest('button,a')) {
      e.preventDefault();
      if (!e.repeat) walker.jump();
    }
  });
  window.addEventListener('keyup', (e) => walker.key(e.key.toLowerCase(), false));
  window.addEventListener('blur', () => {
    release();
    walker.clear();
  });

  function updateRoute() {
    const z = walker.position.y;
    // Direct selections open immediately. Walking only triggers a card
    // once Key crosses the stop's activation radius.
    const index = travel < 1 ? destinationIndex : walker.section;
    if (index !== active) {
      active = index;
      cards.setActive(active);
    }
    guide.hidden = active !== projectIndex || (travel < 1 && walker.section !== projectIndex);
    findPads.hidden = Math.abs(walker.position.x - pads.position.x) < 3.5 && Math.abs(z - projectZ) < 1.1;
    if (travel === 1 && focusSection) {
      sections[active]?.querySelector('h2')?.focus({ preventScroll: true });
      focusSection = false;
    }
    // Clear the title before a directly selected card reaches the foreground.
    const departing = travel < 1 && destinationIndex >= 0;
    const fade = departing ? (travel * travelDuration) / cardDuration : 0;
    intro.style.opacity = String(Math.max(0, 1 - Math.max(fade, walker.position.length() / 4)));
    const next = adjacentStop(z, 1, active);
    const start = walker.position.length() < arrivalRadius;
    route.forEach((button, i) => {
      if (i === 0 ? start : i === active + 1) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    const last = active === places.length - 1 || awayFromRoute();
    label.textContent = last
      ? 'Back to start'
      : start
        ? matchMedia('(pointer: coarse)').matches
          ? 'Swipe up'
          : 'Scroll to explore'
        : places[next].name;
    onward.classList.toggle('at-end', last);
    onward.hidden = travel < 1;
  }
  let last = performance.now(),
    clock = 0,
    landingTime = Infinity,
    compression = 0;
  let previousView = '';
  let cardsMoving = false;
  // Static views need no GPU work when ambient motion is disabled.
  function viewSignature() {
    return [
      width,
      height,
      yaw,
      turnOffset,
      floor.dark.value,
      reduced.matches,
      walker.position.x,
      walker.position.y,
      walker.height,
      travel,
    ].join(',');
  }
  function frame(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.075);
    last = now;
    const animate = !reduced.matches;
    if (animate) clock += dt;
    const airborne = walker.height > 0;
    const moving = walker.keys.size > 0 || walker.stick.lengthSq() > 0;
    if (moving) {
      travel = 1;
      focusSection = false;
    }
    if (travel < 1) {
      travel = Math.min(1, travel + dt / travelDuration);
      const progress = travel * travel * (3 - 2 * travel);
      walker.position.lerpVectors(from, destination, progress);
      targetYaw = yaw = startAngle * (1 - progress);
    } else {
      yaw = animate ? T.MathUtils.damp(yaw, targetYaw, 15, dt) : targetYaw;
      walker.update(dt, yaw);
    }
    const { x, y: z } = walker.position;
    const change = switches.update(x - pads.position.x, z, walker.height, travel === 1);
    if (change) project(change);
    const onPad = pads.update(dt, switches.held, animate);
    const nearPads = 1 - T.MathUtils.smoothstep(Math.hypot(x - pads.position.x, z - projectZ), 3, 8);
    // A little camera sway on sideways movement, independent of the
    // control direction. Only dragging changes the persistent heading.
    const lateral = walker.velocity.x * Math.cos(yaw) - walker.velocity.y * Math.sin(yaw);
    const turnTarget = -0.36 * T.MathUtils.clamp(lateral / walkSpeed, -1, 1) * (1 - nearPads);
    turnOffset = animate ? T.MathUtils.damp(turnOffset, turnTarget, 6, dt) : 0;
    if (Math.abs(turnOffset - turnTarget) < 0.0001) turnOffset = turnTarget;
    const view = viewSignature();
    const moved = view !== previousView;
    if (!animate && !moved) return;
    previousView = view;
    const speed = travel < 1 ? Math.sin(Math.PI * travel) : walker.velocity.length() / walkSpeed;
    floor.player.value.copy(walker.position);
    floor.time.value = clock;
    floor.motion.value = Number(animate);
    const mobile = camera.aspect < 1;

    // On narrow screens keep both physical buttons within reach as Key
    // steps sideways. Release the framing smoothly outside Projects.
    const zoom = mobile ? nearPads * Math.max(0, Math.min(6, 6.0 / camera.aspect - 10.3)) : 0;
    const distance = mobile ? 10.3 + zoom : 11;
    const followX = x + (pads.position.x - x) * (mobile ? 0.9 : 0.32) * nearPads;
    // At the entrance, leave clear space above the cards for the wordmark.
    const entrance = (mobile ? 0.47 : 1) * (1 - T.MathUtils.smoothstep(-z, 0, spacing * 0.85));
    const eyeLevel = (mobile ? 5.25 + zoom * 0.43 : 5.4) - entrance * 1.1;
    const pitch = (mobile ? -0.23 : -0.235) + entrance * 0.122;
    const heading = yaw + turnOffset;
    const lag = animate ? (mobile ? 0.025 : 0.045) * (1 - nearPads) : 0;
    camera.position.set(
      followX + Math.sin(heading) * distance - walker.velocity.x * lag,
      eyeLevel,
      z + Math.cos(heading) * distance - walker.velocity.y * lag,
    );
    camera.rotation.set(pitch, heading, 0, 'YXZ');
    camera.updateMatrixWorld();
    if (moved) updateRoute();
    if (moved || cardsMoving) {
      const cardStep = animate ? dt / cardDuration : 1;
      cardsMoving = cards.render(camera, distance, active, cardStep);
    }
    // Only the rendered key rebounds. Keep the physical feet grounded so
    // one landing cannot press a project arrow twice.
    const landed = airborne && walker.height === 0;
    if (landed) landingTime = 0;
    else landingTime += dt;
    const rebound =
      animate && landingTime < 0.19 && !walker.height
        ? 0.105 * Math.sin((Math.PI * landingTime) / 0.19) ** 2
        : 0;
    const heightAboveFloor = walker.height + rebound;
    key.position.set(x, 0.24 + onPad + heightAboveFloor + 0.038 * Math.sin(clock * 2.5), z);
    const facing =
      speed > 0.1
        ? travel < 1
          ? Math.atan2(from.x - destination.x, from.y - destination.y)
          : walker.facing
        : heading;
    if (!animate) key.rotation.y = facing;
    const turn = facing - key.rotation.y;
    key.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
    key.rotation.x = 0.065 - (animate ? 0.12 * speed : 0);
    compression = animate && (change || landed) ? 0.135 : compression * Math.exp(-dt * 21);
    cap.position.y = -compression;
    for (const eye of eyes)
      eye.scale.y = 0.098 * (1 - 0.91 * Math.pow(Math.max(0, Math.cos(clock * 1.65 + 1)), 220));
    if (animate && travel === 1)
      trails.update(key, dt, speed, walker.height > 0, floor.dark.value, canvas.height);
    else trails.clear();
    shade.position.set(x + 0.06, 0.014, z - 0.04);
    shade.scale.setScalar(1 + heightAboveFloor * 0.35);
    shade.material.opacity = 0.69 - heightAboveFloor * 0.39;
    renderer.render(scene, camera);
    if (!root.classList.contains('live')) root.classList.add('live');
  }
  key.rotation.order = 'YXZ';
  renderer.setAnimationLoop(frame);
}
