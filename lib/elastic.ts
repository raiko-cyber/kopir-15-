// Упругая линия под полем пароля. Печать её слегка дёргает, проверка — натягивает, как рогатку.
// Пароль не подошёл: точки вылетают из поля. Подошёл: линия сворачивается в кольцо с галочкой.

type Dot = { x: number; y: number; vx: number; vy: number; r: number; free: boolean };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export class ElasticLine {
  private y = 0; private vy = 0; private rest = 0;      // прогиб линии в пикселях
  private ax = 0.5; private axTo = 0.5;                 // где прогиб, доля ширины
  private sharp = 0; private sharpTo = 0;               // 0 — провис, 1 — натянута углом
  private pulling = false;
  private dots: Dot[] = [];
  private raf = 0; private last = 0;
  private cv: HTMLCanvasElement | null = null;
  private ro: ResizeObserver;
  private edge = 17;                                    // скругление угла поля: линия держится за углы

  constructor(private host: HTMLElement, private input: HTMLInputElement, private path: SVGPathElement, private ends: SVGPathElement) {
    this.ro = new ResizeObserver(() => this.drawLine());
    this.ro.observe(host);
    this.drawLine();
  }
  destroy() { this.ro.disconnect(); cancelAnimationFrame(this.raf); this.cv?.remove(); this.cv = null; }

  private get calm() { return matchMedia("(prefers-reduced-motion: reduce)").matches; }

  /** Постоянный провис: чем слабее новый пароль, тем ниже */
  load(px: number) { this.rest = px; if (this.calm) { this.y = px; this.drawLine(); } else this.wake(); }

  /** Нажатие клавиши */
  pluck() {
    if (this.calm || this.pulling) return;
    const { xs } = this.bullets();
    const w = this.host.clientWidth || 1;
    this.axTo = clamp((xs.at(-1) ?? 20) / w, 0.12, 0.88);
    this.vy += 95;
    this.wake();
  }

  /** Натянуть: ждём ответа сервера */
  pull() {
    if (this.calm) return;
    const r = this.input.getBoundingClientRect();
    const { xs, y } = this.bullets();
    this.dots = xs.map((x) => ({ x: r.left + x, y: r.top + y, vx: 0, vy: 0, r: 2.5, free: false }));
    this.hideText(true);
    this.pulling = true; this.rest = 46; this.sharpTo = 1; this.axTo = 0.5;
    this.wake();
  }

  /** Отпустить спокойно, пароль остаётся в поле */
  release() {
    this.pulling = false; this.rest = 0; this.sharpTo = 0; this.dots = [];
    this.hideText(false); this.wake();
  }

  /** Выстрелить: точки вылетают, поле пустеет */
  fling() {
    this.input.value = "";
    this.hideText(false);
    if (this.calm) return;
    if (!this.pulling) this.y = 30;
    this.pulling = false; this.rest = 0; this.sharpTo = 0;
    this.vy = -1500;
    const n = this.dots.length;
    this.dots.forEach((d, i) => {
      d.free = true;
      d.vx = (i - (n - 1) / 2) * (330 / Math.max(n, 4)) + (Math.random() - 0.5) * 70;
      d.vy = -1220 - Math.random() * 260;
    });
    this.wake();
  }

  /** Линия уходит в кольцо в центре карточки; onOpen — момент, когда пора открывать кабинет */
  win(card: HTMLElement, onOpen: () => void) {
    if (this.calm) { onOpen(); return; }
    cancelAnimationFrame(this.raf); this.raf = 0;
    const g = this.canvas();
    const hb = this.host.getBoundingClientRect(), cb = card.getBoundingClientRect();
    const color = "#34d399", ink = getComputedStyle(this.host).color;
    this.path.style.opacity = this.ends.style.opacity = "0";
    this.hideText(true);
    const R = 46, w = hb.width - 2 * this.edge, cx0 = hb.left + hb.width / 2, y0 = hb.bottom;
    const top = Math.max(cb.top, 0), bot = Math.min(cb.bottom, innerHeight);
    const cx1 = cb.left + cb.width / 2, cy1 = (top + bot) / 2;
    const ss = this.dots.length ? this.dots.map((d) => clamp(d.x - cx0, -w / 2, w / 2)) : [];
    const sag0 = this.y, t0 = performance.now();
    let opened = false;
    const step = (now: number) => {
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, innerWidth, innerHeight);
      const e = ease(clamp((t - 0.14) / 0.5)), L = mix(w, 2 * Math.PI * R, e), k = Math.max(e * 2 * Math.PI, 1e-3) / L;
      const bx = mix(cx0, cx1, e), by = mix(y0, cy1 + R, e), sag = sag0 * Math.exp(-t * 26) * Math.cos(t * 60);
      const at = (s: number, inset = 0): [number, number] => {
        const a = k * s, rr = 1 / k;
        return [bx + Math.sin(a) * (rr - inset), by - rr + Math.cos(a) * (rr - inset) + sag * (1 - (2 * s / L) ** 2)];
      };
      const grow = ease(clamp((t - 0.95) / 0.5)), far = Math.hypot(innerWidth, innerHeight);
      if (grow > 0) { // кольцо раскрывается в следующую страницу
        g.fillStyle = "#e2f0f3"; g.beginPath(); g.arc(cx1, cy1, mix(R, far, grow), 0, 7); g.fill();
      }
      g.lineWidth = 3; g.lineCap = "round"; g.strokeStyle = color; g.beginPath();
      if (grow > 0) g.arc(cx1, cy1, mix(R, far, grow), 0, 7);
      else for (let i = 0; i <= 72; i++) { const [x, y] = at((i / 72 - 0.5) * L); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      const fade = 1 - clamp((t - 0.56) / 0.16);
      if (fade > 0) {
        g.fillStyle = ink; g.globalAlpha = fade;
        for (const s of ss) { const [x, y] = at((s / w) * L * 0.96, 9); g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); }
        g.globalAlpha = 1;
      }
      const c = clamp((t - 0.62) / 0.24);
      if (c > 0) {
        const P = [[-19, 2], [-6, 15], [20, -13]], l1 = Math.hypot(13, 13), l2 = Math.hypot(26, 28), q = c * (l1 + l2);
        g.lineWidth = 6; g.lineJoin = "round"; g.strokeStyle = grow > 0 ? "#185a6a" : ink; g.beginPath();
        g.moveTo(cx1 + P[0][0], cy1 + P[0][1]);
        const a = Math.min(q / l1, 1); g.lineTo(cx1 + mix(P[0][0], P[1][0], a), cy1 + mix(P[0][1], P[1][1], a));
        if (q > l1) { const b = (q - l1) / l2; g.lineTo(cx1 + mix(P[1][0], P[2][0], b), cy1 + mix(P[1][1], P[2][1], b)); }
        g.stroke();
      }
      if (t > 2.4) { // сервер ещё думает — показываем, что страница открывается
        g.lineWidth = 3; g.strokeStyle = "#1f6f82"; g.beginPath(); g.arc(cx1, cy1, R, t * 4, t * 4 + 1.6); g.stroke();
      }
      if (!opened && t > 1.1) { opened = true; onOpen(); }
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  // ---- внутреннее ----

  /** Где браузер рисует точки пароля: нужно, чтобы наши точки стартовали с тех же мест */
  private bullets() {
    const cs = getComputedStyle(this.input), g = document.createElement("canvas").getContext("2d")!;
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const adv = g.measureText("••••").width / 4 + (parseFloat(cs.letterSpacing) || 0);
    const left = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    const room = this.input.clientWidth - left - parseFloat(cs.paddingRight);
    const n = Math.min(this.input.value.length, Math.floor(room / adv), 26);
    return { xs: Array.from({ length: n }, (_, i) => left + (i + 0.5) * adv), y: this.input.offsetHeight / 2 };
  }
  private hideText(on: boolean) {
    this.input.style.setProperty("-webkit-text-fill-color", on ? "transparent" : "");
    this.input.style.caretColor = on ? "transparent" : "";
  }
  private canvas() {
    if (!this.cv) {
      this.cv = document.createElement("canvas");
      this.cv.setAttribute("aria-hidden", "true");
      this.cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100dvh;pointer-events:none;z-index:60";
      document.body.append(this.cv);
    }
    const d = Math.min(devicePixelRatio || 1, 2), g = this.cv.getContext("2d")!;
    if (this.cv.width !== Math.round(innerWidth * d) || this.cv.height !== Math.round(innerHeight * d)) {
      this.cv.width = Math.round(innerWidth * d); this.cv.height = Math.round(innerHeight * d);
      this.cv.style.height = innerHeight + "px"; this.cv.style.width = innerWidth + "px";
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    return g;
  }
  private lineY(x: number) { // высота линии над точкой x (px от левого края поля)
    const w = this.host.clientWidth, a = this.edge, b = w - a, m = this.ax * w;
    const t = x < m ? clamp((x - a) / (m - a)) : clamp((b - x) / (b - m));
    return this.y * mix(Math.sin((t * Math.PI) / 2), t, this.sharp);
  }
  private drawLine() {
    const w = this.host.clientWidth; if (!w) return;
    const a = this.edge, b = w - a, m = this.ax * w, y = this.y, s = this.sharp;
    const hl = mix(0.5, 0.06, s) * (m - a), hr = mix(0.5, 0.06, s) * (b - m);
    const c = (from: number) => mix(from, m, 0.36), cy = y * mix(0.56, 0.36, s);
    this.ends.setAttribute("d", `M.5 ${-a}A${a} ${a} 0 0 0 ${a} -.5M${b} -.5A${a} ${a} 0 0 0 ${w - 0.5} ${-a}`);
    this.path.setAttribute("d", `M${a} 0C${c(a)} ${cy} ${m - hl} ${y} ${m} ${y}C${m + hr} ${y} ${c(b)} ${cy} ${b} 0`);
  }
  private wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.1); this.last = now;
    const k = this.pulling ? 170 : 900, c = this.pulling ? 24 : 11;
    for (let i = 0, n = Math.ceil(dt / 0.008), h = dt / n; i < n; i++) { this.vy += ((this.rest - this.y) * k - this.vy * c) * h; this.y += this.vy * h; }
    this.y = clamp(this.y, -34, 60);
    const f = 1 - Math.exp(-dt * 13); this.ax += (this.axTo - this.ax) * f; this.sharp += (this.sharpTo - this.sharp) * f;
    this.drawLine();

    if (this.dots.length) {
      const g = this.canvas(), hb = this.host.getBoundingClientRect();
      g.clearRect(0, 0, innerWidth, innerHeight);
      g.fillStyle = getComputedStyle(this.host).color;
      const n = this.dots.length, gap = Math.min(11, (hb.width * 0.5) / n);
      this.dots.forEach((d, i) => {
        if (d.free) { d.vy += 2700 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
        else { // точки скатываются в натянутую линию
          const x = this.ax * hb.width + (i - (n - 1) / 2) * gap;
          d.x += (hb.left + x - d.x) * f; d.y += (hb.bottom + this.lineY(x) - 7 - d.y) * Math.min(1, f * 1.25);
        }
        d.r += ((d.free ? 5.6 : 4.4) - d.r) * f;
        g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill();
      });
      this.dots = this.dots.filter((d) => !d.free || d.y < innerHeight + 20);
      if (!this.dots.length) { this.cv?.remove(); this.cv = null; }
    }
    const still = Math.abs(this.vy) < 2 && Math.abs(this.rest - this.y) < 0.1 && Math.abs(this.sharpTo - this.sharp) < 0.01;
    if (still && !this.dots.length) { this.y = this.rest; this.vy = 0; this.drawLine(); this.raf = 0; return; }
    this.raf = requestAnimationFrame(this.tick);
  };
}
