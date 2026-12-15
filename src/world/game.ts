import * as T from 'three';
import { createCards } from './cards';
import { Walker, walkSpeed } from './walker';
import { adjacentStop, places, spacing, projectIndex, padOffset, projectZ } from './places';
import { makePads, PadSwitch } from './pads';
import { makeKey } from './keycap';
import { shadow } from './models';
import { grid } from './grid';

export async function start() {
  const root = document.querySelector<HTMLElement>('#world')!;
  const get = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!;
  const canvas = get<HTMLCanvasElement>('canvas');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.1, 120);
  camera.rotation.order = 'YXZ';
  const floor = grid(scene);
  const fill = new T.HemisphereLight(0xffffff, 0xaaaaaa, 1.65);
  const sun = new T.DirectionalLight(0xffffff, 2);
  sun.position.set(-10, 15, 6);
  scene.add(fill, sun);
  const route = Array.from(root.querySelectorAll<HTMLButtonElement>('.route button'));
  const onward = get('.continue');
  const label = get('.continue span');
  const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-section]'));
  const cards = createCards(scene, get('.markers'));
  const pads = makePads(scene);
  const switches = new PadSwitch();
  const guide = get('.pad-guide');
  const walker = new Walker();
  await document.fonts.load('600 24px Figtree');
  const { key, cap, eyes } = makeKey(scene);
  const shade = shadow(scene, 3.1, 2.25, 0.66);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const intro = get('.intro');
  const menu = get('#destinations');
  const toggle = get('.toggle');
  let yaw = 0,
    active = -1,
    width = 0,
    height = 0;
  function lighting() {
    const dark = document.documentElement.classList.contains('dark');
    const bg = dark ? 0x141414 : 0xffffff;
    scene.background = new T.Color(bg);
    scene.fog = new T.Fog(bg, 23, 45);

    floor.dark.value = Number(dark);
  }
  lighting();
  get('.theme').onclick = () => {
    document.getElementById('theme-toggle')!.click();
    lighting();
  };
  function resize() {
    width = root.clientWidth;
    height = root.clientHeight;
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 57 : 52;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(3000000 / (width * height))));
    renderer.setSize(width, height, false);
    cards.resize(width, height);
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
      yaw += ((e.clientX - dragX) * 4) / width;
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
  const articles = root.querySelectorAll<HTMLElement>('.project-detail article');
  let selected = 0;
  function project(direction: number) {
    articles[selected].hidden = true;
    selected = (selected + direction + articles.length) % articles.length;
    articles[selected].hidden = false;
    get('.paging span').textContent = selected + 1 + ' / ' + articles.length;
  }
  get('.prev').onclick = () => project(-1);
  get('.next').onclick = () => project(1);

  const destination = new T.Vector2(),
    from = new T.Vector2();
  let travel = 1,
    startAngle = 0,
    focusSection = false;
  function visit(index: number, immediate = false, x = 0) {
    setMenu(false);
    release();
    walker.clear();
    const p = places[index];
    destination.set(x, p?.z ?? 0);
    from.copy(walker.position);
    travel = immediate || reduced.matches ? 1 : 0;
    startAngle = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    focusSection = index >= 0 && x === 0;
    if (index < 0 && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (travel === 1) {
      walker.position.copy(destination);
      yaw = 0;
    }
  }
  function step(direction: number) {
    if (travel < 1) return;
    const index = adjacentStop(walker.position.y, direction);
    if (index === active && (active !== -1 || walker.position.length() === 0)) return;
    visit(index);
  }
  function awayFromRoute() {
    const { x, y: z } = walker.position;
    return Math.abs(x) > 8 || z > 8 || z < places[places.length - 1].z - 8;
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
    const next = adjacentStop(z, 1);
    // Skip intermediate stops when travelling directly to a distant card.
    const movingBetweenPads = active === projectIndex && destination.y === projectZ;
    const index = travel === 1 || movingBetweenPads ? walker.section : -1;
    if (index !== active) {
      if (active !== -1) sections[active].hidden = true;
      active = index;
      if (active !== -1) {
        sections[active].hidden = false;
        sections[active].scrollTop = 0;
      }
      guide.hidden = active !== projectIndex;
    }
    if (travel === 1 && focusSection) {
      sections[active]?.querySelector('h2')?.focus({ preventScroll: true });
      focusSection = false;
    }
    intro.style.opacity = String(Math.max(0, 1 - walker.position.length() / 4));
    const nearest = T.MathUtils.clamp(Math.round(-z / spacing), 0, places.length);
    route.forEach((button, i) => {
      if (i === nearest) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    const start = nearest === 0;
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
    compression = 0;
  let previousView = '';
  // Static views need no GPU work when ambient motion is disabled.
  function viewSignature() {
    return [
      width,
      height,
      yaw,
      floor.dark.value,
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
    if (walker.keys.size || walker.stick.lengthSq()) {
      travel = 1;
      focusSection = false;
    }
    if (travel < 1) {
      travel = Math.min(1, travel + dt / 0.85);
      const progress = travel * travel * (3 - 2 * travel);
      walker.position.lerpVectors(from, destination, progress);
      yaw = startAngle * (1 - progress);
    } else walker.update(dt, yaw);
    const { x, y: z } = walker.position;
    const change = switches.update(x, z, walker.height, travel === 1);
    if (change) project(change);
    const onPad = pads.update(dt, switches.held, animate);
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
    const nearPads = 1 - T.MathUtils.smoothstep(Math.hypot(x, z - projectZ), 3, 8);
    const zoom = mobile ? nearPads * Math.max(0, Math.min(6, 6.0 / camera.aspect - 10.3)) : 0;
    const distance = mobile ? 10.3 + zoom : 11;
    const followX = x * (1 - (mobile ? 0.9 : 0.32) * nearPads);
    // At the entrance, leave clear space above the cards for the wordmark.
    const entrance = (mobile ? 0.47 : 1) * (1 - T.MathUtils.smoothstep(-z, 0, spacing * 0.85));
    const eyeLevel = (mobile ? 5.25 + zoom * 0.43 : 5.4) - entrance * 1.1;
    const pitch = (mobile ? -0.23 : -0.235) + entrance * 0.122;
    camera.position.set(followX + Math.sin(yaw) * distance, eyeLevel, z + Math.cos(yaw) * distance);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    if (moved) {
      updateRoute();
      cards.render(camera, active);
    }
    key.position.set(x, 0.24 + onPad + walker.height + 0.038 * Math.sin(clock * 2.5), z);
    const facing =
      speed > 0.1
        ? travel < 1
          ? Math.atan2(from.x - destination.x, from.y - destination.y)
          : walker.facing
        : yaw - 0.29;
    if (!animate) key.rotation.y = facing;
    const turn = facing - key.rotation.y;
    key.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
    key.rotation.x = 0.065 - (animate ? 0.12 * speed : 0);
    if (animate && (change || (airborne && !walker.height))) compression = 0.14;
    compression *= Math.exp(-dt * 15);
    cap.position.y = -compression;
    for (const eye of eyes)
      eye.scale.y = 0.098 * (1 - 0.91 * Math.pow(Math.max(0, Math.cos(clock * 1.65 + 1)), 220));
    shade.position.set(x + 0.06, 0.014, z - 0.04);
    shade.scale.setScalar(1 + walker.height * 0.35);
    shade.material.opacity = 0.69 - walker.height * 0.39;
    renderer.render(scene, camera);
    if (!root.classList.contains('live')) root.classList.add('live');
  }
  key.rotation.y = -0.29;
  renderer.setAnimationLoop(frame);
}
