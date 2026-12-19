/*
 * FlowingMenu from React Bits (https://reactbits.dev, https://github.com/DavidHDev/react-bits) by David Haz.
 * Licensed MIT + Commons Clause: see THIRD_PARTY_NOTICES.md at the repository root. Keep this notice.
 * Added with the shadcn CLI (https://reactbits.dev/r/FlowingMenu-TS-CSS). Changed: an inline SVG arrow instead of the icon package; each row has a fixed-height head (link and band) plus an optional extra block below it that the band never covers; external links open in a new tab; a labelTag prop renders row labels as headings; centreLive opens, on touch screens, the band of the row crossing the middle of the screen (one at a time) as the page scrolls; band clips show the row picture first and stay stills under Save-Data; an item's `media` node fills the first picture and is told (data-live on its host) while the band covers the row.
 */
'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react';
import './FlowingMenu.css';

export interface FlowingMenuItem {
  text: string;
  /** Rendered under the row head, outside the link and never covered by the band. */
  extra?: ReactNode;
  /** Open the link in a new tab. */
  external?: boolean;
  link?: string;
  image?: string;
  /**
   * Makes the whole row open something in place: the title becomes a button (named by openLabel) and a click or tap
   * anywhere on the row that is not on its own link or button presses it.
   */
  onOpen?: () => void;
  openLabel?: string;
  /** A word the custom cursor shows over the row. */
  cursor?: string;
  /** Muted loop that plays in the band's pictures while the band covers this row (stills only with reduced motion). */
  video?: string;
  /** Shown in the band's first picture instead of the loop; its host carries data-live while the band covers the row. */
  media?: ReactNode;
  marquee?: string;
  meta?: string;
  /** Name for the page-building agents (data-build): the row is built on its own as it scrolls in. */
  build?: string;
}

export interface FlowingMenuProps {
  items?: FlowingMenuItem[];
  speed?: number;
  direction?: 'left' | 'right' | 'alternate';
  followCursor?: number;
  duration?: number;
  stretch?: number;
  magnet?: number;
  bandInset?: number;
  bandRadius?: number;
  carryContent?: boolean;
  textColor?: string;
  bgColor?: string;
  marqueeBgColor?: string;
  marqueeTextColor?: string;
  borderColor?: string;
  dividers?: boolean;
  dimInactive?: boolean;
  align?: 'center' | 'left';
  showIndex?: boolean;
  showArrow?: boolean;
  imageShape?: 'pill' | 'rounded' | 'circle';
  intro?: boolean;
  activeIndex?: number;
  onItemClick?: (item: FlowingMenuItem, index: number, event: ReactMouseEvent<HTMLElement>) => void;
  ariaLabel?: string;
  /**
   * Touch screens (no hover): the row crossing the middle fifth of the screen opens its band, with the same wipe, and
   * plays its clip; it closes as it leaves, so one row is live at a time while scrolling.
   */
  centreLive?: boolean;
  /** Element for each row's label, e.g. h3 so rows are reachable as headings. */
  labelTag?: 'span' | 'h2' | 'h3';
  className?: string;
  style?: CSSProperties;
}

interface Row {
  item?: HTMLDivElement | null;
  band?: HTMLDivElement | null;
  track?: HTMLDivElement | null;
}

interface Marquee {
  x: number;
  part: number;
  spin: number;
  covered: boolean;
}

interface Metric {
  top: number;
  height: number;
}

const ROOT = 'flowing-menu';
const LIST = 'flowing-menu__list';
const ITEM = 'flowing-menu__item';
const HEAD = 'flowing-menu__head';
const DIVIDER = 'flowing-menu__divider';
const LINK = 'flowing-menu__link';
const INDEX = 'flowing-menu__index';
const LABEL = 'flowing-menu__label';
const LABEL_TEXT = 'flowing-menu__label-text';
const DOT = 'flowing-menu__dot';
const END = 'flowing-menu__end';
const META = 'flowing-menu__meta';
const ARROW = 'flowing-menu__arrow';
const BAND = 'flowing-menu__band';
const TRACK = 'flowing-menu__track';
const PART = 'flowing-menu__part';
const PART_TEXT = 'flowing-menu__part-text';
const IMAGE = 'flowing-menu__image';
const FLOAT = 'flowing-menu__float';
const FLOAT_LAYER = 'flowing-menu__float-layer';

const DIRECTIONS = ['left', 'right', 'alternate'];
const SHAPES = ['pill', 'rounded', 'circle'];
const EASE = 'cubic-bezier(0.2, 0.9, 0.2, 1)';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Save-Data: band clips stay stills. */
const saveData = () =>
  typeof navigator !== 'undefined' &&
  !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

const prefersReduced = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

function FlowingMenu({
  items = [],
  speed = 60,
  direction = 'left',
  followCursor = 0.4,
  duration = 0.5,
  stretch = 0.6,
  magnet = 0.25,
  bandInset = 0,
  bandRadius = 0,
  carryContent = false,
  textColor = '#ffffff',
  bgColor = '#120F17',
  marqueeBgColor = '#ffffff',
  marqueeTextColor = '#120F17',
  borderColor = 'rgba(255, 255, 255, 0.14)',
  dividers = true,
  dimInactive = false,
  align = 'center',
  showIndex = false,
  showArrow = false,
  imageShape = 'pill',
  intro = true,
  activeIndex,
  centreLive = false,
  onItemClick,
  ariaLabel = 'Menu',
  labelTag = 'span',
  className = '',
  style
}: FlowingMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const rows = useRef<Row[]>([]);
  const marquees = useRef<Marquee[]>([]);
  const metrics = useRef<(Metric | null)[]>([]);
  // a row asked to open while the page's build agents have not reached it yet: it opens once they have
  const pending = useRef<{ mo: MutationObserver | null }>({ mo: null });
  useEffect(() => {
    const held = pending.current;
    return () => held.mo?.disconnect();
  }, []);
  const band = useRef({
    top: 0,
    bottom: 0,
    vTop: 0,
    vBottom: 0,
    toTop: 0,
    toBottom: 0,
    lead: 1,
    shown: false,
    index: -1,
    rest: 0
  });
  const cursor = useRef<{ x: number; y: number | null; t: number; vx: number }>({ x: 0, y: null, t: 0, vx: 0 });
  const engine = useRef<{ raf: number; last: number; timers: ReturnType<typeof setTimeout>[]; touched: boolean }>({
    raf: 0,
    last: 0,
    timers: [],
    touched: false
  });
  const [copies, setCopies] = useState<number[]>([]);
  const floatRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const layerTracks = useRef<(HTMLDivElement | null)[]>([]);
  const roll = useRef({ current: 0, p: 1, dir: 1, slots: [-1, -1], fromOpacity: 0, fromOffset: 0 });
  const [slots, setSlots] = useState([-1, -1]);

  const settings = {
    speed: Math.max(0, speed),
    direction: DIRECTIONS.includes(direction) ? direction : 'left',
    followCursor: clamp(followCursor, 0, 1),
    duration: Math.max(0.1, duration),
    stretch: clamp(stretch, 0, 1),
    magnet: clamp(magnet, 0, 1),
    bandInset: Math.max(0, bandInset),
    bandRadius: Math.max(0, bandRadius),
    carryContent,
    dimInactive,
    onItemClick
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const marqueeAt = (index: number) => {
    if (!marquees.current[index]) marquees.current[index] = { x: 0, part: 0, spin: 0, covered: false };
    return marquees.current[index];
  };

  const insetFor = (height: number) => Math.min(settingsRef.current.bandInset, Math.max(0, height / 2 - 2));

  const markRows = () => {
    const b = band.current;
    const dim = settingsRef.current.dimInactive && b.index >= 0;
    rows.current.forEach((row, index) => {
      if (!row?.item) return;
      if (index === b.index) row.item.setAttribute('data-current', '');
      else row.item.removeAttribute('data-current');
      if (dim && index !== b.index) row.item.setAttribute('data-dimmed', '');
      else row.item.removeAttribute('data-dimmed');
    });
  };

  const rowHeight = () => metrics.current.find(Boolean)?.height ?? 0;

  const paintFloat = () => {
    const b = band.current;
    const s = settingsRef.current;
    const r = roll.current;
    const el = floatRef.current;
    const list = listRef.current;
    if (!el || !list) return;
    if (!b.shown || b.bottom - b.top < 0.25) {
      el.style.visibility = 'hidden';
      return;
    }
    const height = rowHeight();
    const side = Math.min(s.bandInset, Math.max(0, height / 2 - 2));
    const radius = Math.min(s.bandRadius, (b.bottom - b.top) / 2, Math.max(0, list.clientWidth / 2 - side));
    el.style.visibility = 'visible';
    el.style.clipPath = `inset(${b.top.toFixed(2)}px ${side}px ${(list.clientHeight - b.bottom).toFixed(2)}px ${side}px round ${radius.toFixed(2)}px)`;
    const center = (b.top + b.bottom) / 2;
    const eased = 1 - Math.pow(1 - r.p, 3);
    const travel = height * 0.8 * r.dir;
    [0, 1].forEach(slot => {
      const layer = layerRefs.current[slot];
      const index = r.slots[slot];
      if (!layer) return;
      const current = slot === r.current;
      const visible = index >= 0 && (current || r.p < 1);
      layer.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) return;
      const offset = current ? (1 - eased) * travel : r.fromOffset - eased * travel;
      const opacity = current ? eased : r.fromOpacity * (1 - eased);
      layer.style.height = `${height}px`;
      layer.style.opacity = opacity.toFixed(3);
      layer.style.transform = `translate3d(0, ${(center - height / 2 + offset).toFixed(2)}px, 0)`;
      const state = marqueeAt(index);
      state.covered = true;
      const track = layerTracks.current[slot];
      if (track) track.style.transform = `translate3d(${state.x.toFixed(2)}px, 0, 0)`;
    });
  };

  // the band's pictures play their loop only while the band covers the row; sources load on first show
  const playing = useRef<boolean[]>([]);
  // the list is on screen and the tab is visible: the only time a loop may play
  const seen = useRef(true);
  const playBand = (index: number, node: HTMLElement, on: boolean) => {
    on = on && seen.current;
    // a live picture only in the row the band belongs to (its edge can still graze the next row); the attribute is
    // set only when it changes, so the picture is not told again each frame
    const live = on && band.current.index === index;
    node.querySelectorAll('[data-live-host]').forEach(el => {
      if (el.hasAttribute('data-live') !== live) el.toggleAttribute('data-live', live);
    });
    if (playing.current[index] === on) return;
    playing.current[index] = on;
    node.querySelectorAll('video').forEach(v => {
      if (!on) return v.pause();
      if (prefersReduced() || saveData()) return;
      if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
      v.play().catch(() => {});
    });
  };

  // stop the loops when nobody can see them: tab hidden, list scrolled away, or reduced motion switched on
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const stop = () => {
      root.querySelectorAll<HTMLVideoElement>(`.${BAND} video`).forEach(v => v.pause());
      root.querySelectorAll(`.${BAND} [data-live-host]`).forEach(el => el.removeAttribute('data-live'));
      playing.current = [];
    };
    let inView = true;
    const update = () => {
      seen.current = inView && !document.hidden;
      if (!seen.current) stop();
    };
    const onVis = update;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => {
      if (mq.matches) stop();
    };
    const io = new IntersectionObserver(entries => {
      inView = !!entries[0]?.isIntersecting;
      update();
    });
    io.observe(root);
    document.addEventListener('visibilitychange', onVis);
    mq.addEventListener('change', onMq);
    return () => {
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      mq.removeEventListener('change', onMq);
    };
  }, []);

  const paint = () => {
    const b = band.current;
    const s = settingsRef.current;
    const height = Math.max(0, b.bottom - b.top);
    rows.current.forEach((row, index) => {
      const m = metrics.current[index];
      if (!row?.band || !m) return;
      const state = marqueeAt(index);
      state.covered = false;
      const from = Math.max(b.top, m.top);
      const to = Math.min(b.bottom, m.top + m.height);
      if (s.carryContent || !b.shown || to - from < 0.25) {
        row.band.style.visibility = 'hidden';
      } else {
        const side = Math.min(s.bandInset, Math.max(0, m.height / 2 - 2));
        const radius = Math.min(s.bandRadius, height / 2, Math.max(0, (row.item?.clientWidth ?? 0) / 2 - side));
        row.band.style.visibility = 'visible';
        row.band.style.clipPath = `inset(${(b.top - m.top).toFixed(2)}px ${side}px ${(m.top + m.height - b.bottom).toFixed(2)}px ${side}px round ${radius.toFixed(2)}px)`;
        state.covered = (to - from) / m.height > 0.04;
      }
      playBand(index, row.band, row.band.style.visibility === 'visible' && state.covered);
      if (row.track) row.track.style.transform = `translate3d(${state.x.toFixed(2)}px, 0, 0)`;
    });
    if (s.carryContent) paintFloat();
    else if (floatRef.current) floatRef.current.style.visibility = 'hidden';
  };

  const lastGo = useRef(0);
  const frame = (now: number) => {
    const loop = engine.current;
    loop.raf = 0;
    const s = settingsRef.current;
    const b = band.current;
    const c = cursor.current;
    const reduced = prefersReduced();
    const elapsed = clamp((now - loop.last) / 1000, 0, 1 / 20);
    loop.last = now;
    let busy = false;

    if (b.shown) {
      const current = b.index >= 0 ? metrics.current[b.index] : null;
      if (current) {
        const inset = insetFor(current.height);
        const lean =
          c.y === null || reduced
            ? 0
            : // a small lean toward the pointer, never so much that the band stops filling its row
              clamp((c.y - (current.top + current.height / 2)) * s.magnet, -current.height * 0.06, current.height * 0.06);
        b.toTop = current.top + inset + lean;
        b.toBottom = current.top + current.height - inset + lean;
      } else if (b.index < 0) {
        b.toTop = b.toBottom = b.rest;
      }
      const gap = (b.toTop + b.toBottom) / 2 - (b.top + b.bottom) / 2;
      if (Math.abs(gap) > 2) b.lead = gap > 0 ? 1 : -1;
      // a row the pointer has stayed on for a beat is shown in full, even when frames are slow (a busy phone)
      const due = b.index >= 0 && now - lastGo.current > 160 && (b.toBottom - b.toTop) - (Math.min(b.bottom, b.toBottom) - Math.max(b.top, b.toTop)) > (b.toBottom - b.toTop) * 0.08;
      if (reduced || due) {
        b.top = b.toTop;
        b.bottom = b.toBottom;
        b.vTop = b.vBottom = 0;
      } else {
        // once the pointer has stayed on a row for a moment, the band hurries to fill it
        const settle = b.index >= 0 && now - lastGo.current > 60 ? 3 : 1;
        const omega = ((Math.PI * 2) / s.duration) * settle;
        const fast = omega * (1 + 1.1 * s.stretch);
        const slow = omega * (1 - 0.4 * s.stretch);
        const zeta = 1 - 0.3 * s.stretch;
        const wTop = b.lead > 0 ? slow : fast;
        const wBottom = b.lead > 0 ? fast : slow;
        const steps = Math.max(1, Math.ceil(elapsed / (1 / 240)));
        const dt = elapsed / steps;
        for (let i = 0; i < steps; i++) {
          b.vTop += (-wTop * wTop * (b.top - b.toTop) - 2 * zeta * wTop * b.vTop) * dt;
          b.vBottom += (-wBottom * wBottom * (b.bottom - b.toBottom) - 2 * zeta * wBottom * b.vBottom) * dt;
          b.top += b.vTop * dt;
          b.bottom += b.vBottom * dt;
          if (b.bottom < b.top) {
            const mid = (b.top + b.bottom) / 2;
            const v = (b.vTop + b.vBottom) / 2;
            b.top = b.bottom = mid;
            b.vTop = b.vBottom = v;
          }
        }
      }
      const resting =
        Math.abs(b.top - b.toTop) < 0.1 &&
        Math.abs(b.bottom - b.toBottom) < 0.1 &&
        Math.abs(b.vTop) < 2 &&
        Math.abs(b.vBottom) < 2;
      if (resting) {
        b.top = b.toTop;
        b.bottom = b.toBottom;
        b.vTop = b.vBottom = 0;
        if (b.index < 0 && b.bottom - b.top < 0.5) b.shown = false;
      } else busy = true;
    }

    const r = roll.current;
    if (r.p < 1) {
      r.p = reduced ? 1 : Math.min(1, r.p + elapsed / (s.duration * 0.8));
      busy = true;
    }

    c.vx *= Math.exp(-elapsed / 0.3);
    const push = clamp(c.vx * s.followCursor * 0.55, -1600, 1600);

    marquees.current.forEach((state, index) => {
      if (!state) return;
      const goal = state.covered ? 1 : 0;
      state.spin += (goal - state.spin) * (1 - Math.exp(-elapsed / 0.35));
      if (Math.abs(goal - state.spin) < 0.002) state.spin = goal;
      if (!state.covered && state.spin === 0) return;
      busy = true;
      if (state.part <= 0 || reduced) return;
      const flow = s.direction === 'alternate' ? (index % 2 ? 1 : -1) : s.direction === 'right' ? 1 : -1;
      state.x += (flow * s.speed + push) * state.spin * elapsed;
      state.x = (((state.x % state.part) + state.part) % state.part) - state.part;
    });

    paint();
    if (busy) loop.raf = requestAnimationFrame(frame);
  };

  const kick = () => {
    const loop = engine.current;
    if (loop.raf || typeof window === 'undefined') return;
    loop.last = performance.now();
    loop.raf = requestAnimationFrame(frame);
  };

  const goTo = (index: number, from: 'top' | 'bottom' | 'center') => {
    const m = metrics.current[index];
    if (!m) return;
    // a row still waiting for the page's build agents: they are asked to hurry (it jumps their queue, built within
    // a second either way), and its band opens once it is built, so the band never opens on a wireframe
    pending.current.mo?.disconnect();
    pending.current.mo = null;
    const waiting = rows.current[index]?.item?.closest('.bp-wait');
    if (waiting) {
      waiting.dispatchEvent(new Event('swarm:build', { bubbles: true }));
      if (waiting.classList.contains('bp-wait')) {
        const mo = new MutationObserver(() => {
          if (waiting.classList.contains('bp-wait')) return;
          mo.disconnect();
          pending.current.mo = null;
          goToRef.current(index, from);
        });
        mo.observe(waiting, { attributes: true, attributeFilter: ['class'] });
        pending.current.mo = mo;
        return;
      }
    }
    const b = band.current;
    const inset = insetFor(m.height);
    const top = m.top + inset;
    const bottom = m.top + m.height - inset;
    const r = roll.current;
    const showing = r.slots[r.current];
    if (settingsRef.current.carryContent && showing !== index) {
      if (!b.shown || showing < 0) {
        r.slots[r.current] = index;
        r.p = 1;
      } else {
        const eased = 1 - Math.pow(1 - r.p, 3);
        r.fromOpacity = eased;
        r.fromOffset = (1 - eased) * m.height * 0.8 * r.dir;
        r.dir = index > showing ? 1 : -1;
        r.current = 1 - r.current;
        r.slots[r.current] = index;
        r.p = 0;
      }
      setSlots([...r.slots]);
    }
    // a jump of more than a row (a fast sweep, or the page scrolled under the mouse) starts fresh at the new row
    // rather than travelling across the rows in between, so the row under the pointer fills at once
    // ...and so does a quick run through the rows, where the band would otherwise always be a row behind
    const now = performance.now();
    const quick = now - lastGo.current < 140;
    lastGo.current = now;
    const gap = Math.abs((top + bottom) / 2 - (b.top + b.bottom) / 2);
    const far = b.shown && (gap > m.height * 1.5 || (quick && gap > m.height * 0.5));
    if (far) {
      // nearly open already at the new row, so it fills in well under a quarter of a second
      const mid = (top + bottom) / 2;
      b.top = mid - (bottom - top) * 0.42;
      b.bottom = mid + (bottom - top) * 0.42;
      b.vTop = b.vBottom = 0;
    } else if (!b.shown) {
      const start = from === 'bottom' ? bottom : from === 'center' ? (top + bottom) / 2 : top;
      b.top = b.bottom = start;
      b.vTop = b.vBottom = 0;
      b.shown = true;
    }
    const shift = (top + bottom) / 2 - (b.top + b.bottom) / 2;
    if (Math.abs(shift) > 0.5) b.lead = shift > 0 ? 1 : -1;
    else b.lead = from === 'bottom' ? -1 : 1;
    b.toTop = top;
    b.toBottom = bottom;
    b.index = index;
    markRows();
    kick();
  };

  const release = (toward: 'top' | 'bottom' | 'center') => {
    pending.current.mo?.disconnect();
    pending.current.mo = null;
    const b = band.current;
    if (!b.shown) return;
    const point = toward === 'top' ? b.toTop : toward === 'bottom' ? b.toBottom : (b.toTop + b.toBottom) / 2;
    b.lead = toward === 'top' ? -1 : 1;
    b.rest = point;
    b.toTop = b.toBottom = point;
    b.index = -1;
    cursor.current.y = null;
    markRows();
    kick();
  };

  const rowAt = (clientY: number) => {
    const list = listRef.current;
    if (!list) return -1;
    const y = clientY - list.getBoundingClientRect().top;
    return metrics.current.findIndex(m => m && y >= m.top && y < m.top + m.height);
  };

  const halfOf = (clientY: number, index: number): 'top' | 'bottom' => {
    const list = listRef.current;
    const m = metrics.current[index];
    if (!list || !m) return 'top';
    return clientY - list.getBoundingClientRect().top - m.top < m.height / 2 ? 'top' : 'bottom';
  };

  const stopIntro = () => {
    const loop = engine.current;
    loop.touched = true;
    loop.timers.forEach(clearTimeout);
    loop.timers = [];
  };

  const measure = () => {
    const list = listRef.current;
    // heads sit inside their rows, so measure them against the list rather than their offset parent
    const listTop = list?.getBoundingClientRect().top ?? 0;
    metrics.current = rows.current.map(row =>
      row?.item ? { top: row.item.getBoundingClientRect().top - listTop, height: row.item.offsetHeight } : null
    );
    if (list && metrics.current[0]) {
      const height = metrics.current[0].height;
      const inset = insetFor(height);
      rootRef.current?.style.setProperty('--flowing-menu-band', String(height ? (height - inset * 2) / height : 1));
    }
    const next = rows.current.map((row, index) => {
      const state = marqueeAt(index);
      const part = row?.track?.firstElementChild;
      const width = part?.getBoundingClientRect().width ?? 0;
      const total = row?.item?.getBoundingClientRect().width ?? 0;
      if (width > 0) {
        state.part = width;
        state.x = (((state.x % width) + width) % width) - width;
      }
      return width > 0 ? Math.max(2, Math.ceil(total / width) + 1) : 3;
    });
    setCopies(current =>
      current.length === next.length && current.every((value, index) => value === next[index]) ? current : next
    );
    const b = band.current;
    if (b.shown && b.index >= 0) {
      const m = metrics.current[b.index];
      if (m) {
        const inset = insetFor(m.height);
        b.toTop = m.top + inset;
        b.toBottom = m.top + m.height - inset;
      }
    }
    paint();
    kick();
  };
  const measureRef = useRef(measure);
  measureRef.current = measure;

  useIsoLayoutEffect(() => {
    measureRef.current();
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => measureRef.current());
    observer.observe(root);
    rows.current.forEach(row => {
      const part = row?.track?.firstElementChild;
      if (part) observer.observe(part);
    });
    return () => observer.disconnect();
  }, [items, bandInset]);

  useIsoLayoutEffect(() => {
    rows.current.length = items.length;
    marquees.current.length = items.length;
    paint();
  });

  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  const releaseRef = useRef(release);
  releaseRef.current = release;

  // touch screens: the row in the middle of the screen is the live one. Keyed by the rendered rows, so replaced
  // row heads are observed again
  const rowsKey = items.map((item, index) => `${item.text}-${index}`).join('\n');
  // after a tap opened a row away from the middle, the middle row takes over again a moment later
  const settleRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!centreLive) return undefined;
    const list = listRef.current;
    if (!list) return undefined;
    const touch = window.matchMedia('(hover: none), (pointer: coarse)');
    const inMiddle = new Set<Element>();
    let io: IntersectionObserver | null = null;
    let lastY = window.scrollY;
    const pick = () => {
      const down = window.scrollY >= lastY;
      lastY = window.scrollY;
      const mid = window.innerHeight / 2;
      let best = -1;
      let gap = Infinity;
      // by the row's head, not the whole row: an open live window makes the row tall, and its head can leave the
      // middle while the row itself still covers it
      inMiddle.forEach(head => {
        const index = rows.current.findIndex(r => r?.item === head);
        const r = head.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (index >= 0 && d < gap) {
          gap = d;
          best = index;
        }
      });
      const b = band.current;
      // scrolling down, a row comes up from below and leaves at the top (and the reverse)
      if (best >= 0) {
        if (best !== b.index) goToRef.current(best, down ? 'bottom' : 'top');
      } else if (b.index >= 0) releaseRef.current(down ? 'top' : 'bottom');
    };
    // the nearer head changes as the page scrolls, between observer callbacks (two heads in the middle, or a row
    // opened by a tap away from the middle)
    let raf = 0;
    let settle = 0;
    // while a tap's row holds, only the visitor's own scrolling hands over to the middle row: a smooth scroll the
    // page runs itself (the live window scrolling into view) does not
    let holding = false;
    settleRef.current = () => {
      window.clearTimeout(settle);
      if (!io) return;
      holding = true;
      settle = window.setTimeout(() => {
        holding = false;
        pick();
      }, 1500);
    };
    const onUser = () => {
      if (!holding) return;
      holding = false;
      window.clearTimeout(settle);
    };
    window.addEventListener('touchstart', onUser, { passive: true });
    window.addEventListener('wheel', onUser, { passive: true });
    const onScroll = () => {
      if (holding || !io || raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        pick();
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const setup = () => {
      const was = !!io;
      window.clearTimeout(settle);
      holding = false;
      io?.disconnect();
      io = null;
      inMiddle.clear();
      if (!touch.matches) {
        // a mouse arrived (a tablet with a trackpad): close the band the middle row had opened
        if (was && band.current.index >= 0) releaseRef.current('bottom');
        return;
      }
      io = new IntersectionObserver(
        entries => {
          entries.forEach(e => (e.isIntersecting ? inMiddle.add(e.target) : inMiddle.delete(e.target)));
          // a tapped row holds until the visitor scrolls or the hold ends (then the middle row is picked)
          if (!holding) pick();
        },
        { rootMargin: '-40% 0px -40% 0px' }
      );
      rows.current.forEach(r => r?.item && io!.observe(r.item));
    };
    setup();
    touch.addEventListener('change', setup);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      window.clearTimeout(settle);
      settleRef.current = () => {};
      window.removeEventListener('touchstart', onUser);
      window.removeEventListener('wheel', onUser);
      window.removeEventListener('scroll', onScroll);
      touch.removeEventListener('change', setup);
    };
  }, [centreLive, rowsKey]);

  useIsoLayoutEffect(() => {
    if (!intro || prefersReduced()) return undefined;
    const root = rootRef.current;
    if (!root) return undefined;
    root.querySelectorAll('[data-intro-line]').forEach((node, index) => {
      node.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], {
        duration: 900,
        delay: index * 70,
        easing: EASE,
        fill: 'backwards'
      });
    });
    root.querySelectorAll('[data-intro-fade]').forEach((node, index) => {
      node.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 700,
        delay: 200 + index * 40,
        easing: 'ease',
        fill: 'backwards'
      });
    });
    root.querySelectorAll('[data-intro-rule]').forEach((node, index) => {
      node.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], {
        duration: 1100,
        delay: index * 70,
        easing: EASE,
        fill: 'backwards'
      });
    });
    const loop = engine.current;
    const count = rows.current.filter(Boolean).length;
    const start = 650 + count * 70;
    for (let index = 0; index < count; index++) {
      loop.timers.push(
        setTimeout(
          () => {
            if (!loop.touched) goToRef.current(index, 'top');
          },
          start + index * 170
        )
      );
    }
    loop.timers.push(
      setTimeout(
        () => {
          if (!loop.touched) releaseRef.current('bottom');
        },
        start + count * 170 + 120
      )
    );
    return () => {
      loop.timers.forEach(clearTimeout);
      loop.timers = [];
    };
  }, []);

  useEffect(() => {
    const loop = engine.current;
    return () => cancelAnimationFrame(loop.raf);
  }, []);

  // the page scrolled under a mouse that did not move: browsers send no pointer events, so look at what is under it now
  const underMouse = (x: number, y: number) => {
    const list = listRef.current;
    const b = band.current;
    if (!list) return;
    const rect = list.getBoundingClientRect();
    const hit = document.elementFromPoint(x, y);
    const inside = !!hit && list.contains(hit) && y >= rect.top && y < rect.bottom && x >= rect.left && x <= rect.right;
    if (inside) {
      stopIntro();
      cursor.current.y = y - rect.top;
      // the row under the mouse: its title, or the summary or open window beneath it (the band shows on its title)
      let index = rowAt(y);
      if (index < 0) {
        const li = hit.closest('li');
        index = li && li.parentElement === list ? [...list.children].indexOf(li) : -1;
      }
      if (index >= 0 && index !== b.index) goTo(index, halfOf(y, index));
      else if (index < 0 && b.index >= 0) release('bottom');
      else kick();
    } else if (b.index >= 0) {
      release(y <= rect.top ? 'top' : 'bottom');
    }
  };
  const underMouseRef = useRef(underMouse);
  underMouseRef.current = underMouse;

  useEffect(() => {
    let x = -1;
    let y = -1;
    let mouse = false;
    let raf = 0;
    const onMove = (event: PointerEvent) => {
      mouse = event.pointerType === 'mouse';
      x = event.clientX;
      y = event.clientY;
    };
    const check = () => {
      raf = 0;
      if (mouse && x >= 0) underMouseRef.current(x, y);
    };
    const onScroll = () => {
      if (mouse && !raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const onPointerMove = (event: ReactPointerEvent<HTMLUListElement>) => {
    if (event.pointerType === 'touch') return;
    stopIntro();
    const c = cursor.current;
    const now = performance.now();
    const gap = (now - c.t) / 1000;
    if (gap > 0 && gap < 0.1) {
      const instant = (event.clientX - c.x) / gap;
      c.vx += (instant - c.vx) * (1 - Math.exp(-gap / 0.08));
    }
    c.x = event.clientX;
    c.t = now;
    const list = listRef.current;
    if (list) c.y = event.clientY - list.getBoundingClientRect().top;
    const index = rowAt(event.clientY);
    if (index >= 0 && index !== band.current.index) goTo(index, halfOf(event.clientY, index));
    else kick();
  };

  const onPointerLeave = (event: ReactPointerEvent<HTMLUListElement>) => {
    if (event.pointerType === 'touch') return;
    const list = listRef.current;
    const b = band.current;
    if (!list || b.index < 0) return;
    const rect = list.getBoundingClientRect();
    if (event.clientY <= rect.top) release('top');
    else if (event.clientY >= rect.bottom) release('bottom');
    else release(halfOf(event.clientY, b.index));
  };

  // touch screens with the middle row live: only a real tap (a click) opens a row; a swipe that starts on a row
  // must not open it (and load its clip) on the way past
  const centreTouch = () => centreLive && window.matchMedia('(hover: none), (pointer: coarse)').matches;
  // the visitor is moving with the keyboard (last input a key, not a pointer)
  const keyboard = useRef(false);
  useEffect(() => {
    const onKey = () => (keyboard.current = true);
    const onPointer = () => (keyboard.current = false);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);
  const linkHandlers = (item: FlowingMenuItem, index: number) => ({
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== 'touch' || centreTouch()) return;
      stopIntro();
      goTo(index, halfOf(event.clientY, index));
    },
    onFocus: (event: ReactFocusEvent<HTMLElement>) => {
      if (!event.currentTarget.matches(':focus-visible')) return;
      stopIntro();
      goTo(index, 'top');
    },
    onBlur: (event: ReactFocusEvent<HTMLElement>) => {
      // the middle row decides on touch screens (a tap on the background blurs the link on Android); keyboard focus
      // leaving the list (an iPad with a keyboard) still closes the band
      if (centreTouch() && !keyboard.current) return;
      const next = event.relatedTarget as Node | null;
      if (next && listRef.current?.contains(next)) return;
      release('bottom');
    },
    onClick: (event: ReactMouseEvent<HTMLElement>) => {
      // a tap opens its row; a tap or a keyboard Enter (detail 0) then holds it while the live window scrolls
      if (centreTouch()) {
        if (event.detail > 0 && band.current.index !== index) {
          stopIntro();
          goTo(index, 'top');
        }
        settleRef.current();
      }
      settingsRef.current.onItemClick?.(item, index, event);
    }
  });

  const shape = SHAPES.includes(imageShape) ? imageShape : 'pill';
  const LabelTag = labelTag;

  return (
    <div
      ref={rootRef}
      className={[ROOT, className].filter(Boolean).join(' ')}
      style={
        { backgroundColor: bgColor, color: textColor, '--flowing-menu-border': borderColor, ...style } as CSSProperties
      }
      data-align={align === 'left' ? 'left' : 'center'}
      data-shape={shape}
    >
      <ul ref={listRef} className={LIST} aria-label={ariaLabel} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
        {items.map((item, index) => {
          const active = index === activeIndex;
          const handlers = linkHandlers(item, index);
          const content = (
            <>
              <span className={INDEX} data-intro-fade="" aria-hidden="true">
                {showIndex ? String(index + 1).padStart(2, '0') : null}
              </span>
              <span className={LABEL}>
                <LabelTag className={LABEL_TEXT} data-intro-line="">
                  {item.onOpen ? (
                    <button
                      type="button"
                      className="flowing-menu__hit"
                      aria-label={item.openLabel}
                      {...handlers}
                      onClick={event => {
                        handlers.onClick(event);
                        item.onOpen?.();
                      }}
                    >
                      {item.text}
                    </button>
                  ) : (
                    item.text
                  )}
                </LabelTag>
                {active && <span className={DOT} aria-hidden="true" />}
              </span>
              <span className={END} data-intro-fade="" aria-hidden="true">
                {item.meta ? <span className={META}>{item.meta}</span> : null}
                {showArrow ? (
                  <span className={ARROW}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M7 17 17 7M8 7h9v9" />
                    </svg>
                  </span>
                ) : null}
              </span>
            </>
          );
          return (
            <li
              key={`${item.text}-${index}`}
              className={ITEM}
              data-cursor={item.cursor}
              data-build={item.build}
              onClick={
                item.onOpen
                  ? event => {
                      // the row's own links and buttons, the open window, and selecting text keep their behaviour
                      const t = event.target as Element;
                      if (t.closest('a, button, input, select, textarea, video, iframe, label, .live, [role="button"]')) return;
                      if (window.getSelection()?.toString()) return;
                      item.onOpen?.();
                    }
                  : undefined
              }
            >
              {dividers && index > 0 && <span className={DIVIDER} data-intro-rule="" aria-hidden="true" />}
              <div
                className={HEAD}
                ref={node => {
                  rows.current[index] = { ...rows.current[index], item: node };
                }}
              >
              {item.onOpen ? (
                <div className={LINK}>{content}</div>
              ) : item.link ? (
                <a
                  className={LINK}
                  href={item.link}
                  aria-current={active ? 'page' : undefined}
                  {...(item.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  {...handlers}
                >
                  {content}
                </a>
              ) : (
                <button type="button" className={LINK} aria-current={active ? 'page' : undefined} {...handlers}>
                  {content}
                </button>
              )}
              <div
                className={BAND}
                aria-hidden="true"
                style={{ backgroundColor: marqueeBgColor, color: marqueeTextColor }}
                ref={node => {
                  rows.current[index] = { ...rows.current[index], band: node };
                }}
              >
                <div
                  className={TRACK}
                  ref={node => {
                    rows.current[index] = { ...rows.current[index], track: node };
                  }}
                >
                  {Array.from({ length: copies[index] ?? 3 }, (_, copy) => (
                    <div className={PART} key={copy}>
                      <span className={PART_TEXT}>{item.marquee ?? item.text}</span>
                      {item.image && (
                        <span
                          className={IMAGE}
                          style={{ backgroundImage: `url(${item.image})` }}
                          data-live-host={item.media && copy === 0 ? '' : undefined}
                        >
                          {item.media && copy === 0 && item.media}
                          {!item.media && item.video && copy === 0 && (
                            <video data-src={item.video} poster={item.image} muted loop playsInline preload="none" tabIndex={-1} />
                          )}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              </div>
              {item.extra}
            </li>
          );
        })}
      </ul>
      {carryContent && (
        <div
          className={FLOAT}
          aria-hidden="true"
          ref={floatRef}
          style={{ backgroundColor: marqueeBgColor, color: marqueeTextColor }}
        >
          {[0, 1].map(slot => {
            const item = slots[slot] >= 0 ? items[slots[slot]] : null;
            return (
              <div
                key={slot}
                className={FLOAT_LAYER}
                ref={node => {
                  layerRefs.current[slot] = node;
                }}
              >
                <div
                  className={TRACK}
                  ref={node => {
                    layerTracks.current[slot] = node;
                  }}
                >
                  {item &&
                    Array.from({ length: copies[slots[slot]] ?? 3 }, (_, copy) => (
                      <div className={PART} key={copy}>
                        <span className={PART_TEXT}>{item.marquee ?? item.text}</span>
                        {item.image && <span className={IMAGE} style={{ backgroundImage: `url(${item.image})` }} />}
                      </div>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FlowingMenu;
