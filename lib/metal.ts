// «Жидкий металл»: поверхность кнопок и плашек, в которой отражается фон страницы.
// Один общий WebGL-контекст рисует каждую поверхность в её собственный <canvas>,
// поэтому при прокрутке металл не отстаёт от текста. Кадр рисуется только когда что-то
// изменилось (прокрутка, курсор, нажатие, размер) — в покое видеокарта не занята.
// Нет WebGL2 — остаётся обычный градиент из globals.css.

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uSize, uPos, uView, uScene, uPointer;
uniform float uDpr, uRadius, uBevel, uLight, uPress, uGlow;
uniform vec3 uTint;
uniform sampler2D uTex;
out vec4 outColor;

float sdBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - r;
}
// Цвет фона в точке окна (та же раскладка, что у background-size: cover)
vec3 room(vec2 v, float lod){
  float s = max(uView.x / uScene.x, uView.y / uScene.y);
  return textureLod(uTex, (v - .5 * uView) / (uScene * s) + .5, lod).rgb;
}
float strip(float x, float a, float b, float soft){
  return smoothstep(a - soft, a + soft, x) * (1. - smoothstep(b - soft, b + soft, x));
}
// Студийный свет: длинная лампа сверху, узкая под ней, слабый отсвет снизу
float lamps(vec3 r){
  float top = strip(-r.y, .50, .80, .05);
  float thin = strip(-r.y, .24, .31, .025) * .5;
  float low = strip(r.y, .62, .80, .05) * .42;
  float side = strip(-r.x, .72, .9, .05) * .35;
  return top + thin + low + side;
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 p = px - .5 * uSize, b = .5 * uSize;
  float d = sdBox(p, b, uRadius);
  float alpha = clamp(.5 - d * uDpr, 0., 1.);
  if (alpha <= 0.) { outColor = vec4(0.); return; }

  vec2 e = vec2(.6, 0.);
  vec2 g = vec2(sdBox(p + e.xy, b, uRadius) - sdBox(p - e.xy, b, uRadius),
                sdBox(p + e.yx, b, uRadius) - sdBox(p - e.yx, b, uRadius));
  g /= max(length(g), 1e-4);

  float x = clamp(-d / uBevel, 0., 1.);       // 0 — кромка, 1 — плоская середина
  float tilt = pow(1. - x, 1.7) * 1.32 * (1. - .35 * uPress);
  vec2 view = uPos + px;

  // Рябь поверхности: складки фона слегка наклоняют нормаль
  float l0 = dot(room(view, 4.), vec3(.333));
  vec2 ripple = vec2(dot(room(view + vec2(22., 0.), 4.), vec3(.333)) - l0,
                     dot(room(view + vec2(0., 22.), 4.), vec3(.333)) - l0);
  vec3 n = normalize(vec3(g * sin(tilt) - ripple * .95, cos(tilt)));
  vec3 r = reflect(vec3(0., 0., -1.), n);
  float rim = 1. - x;

  // Отражение комнаты; на кромке цвета чуть расходятся, как в толстом стекле
  vec2 bend = r.xy / (r.z + 1.25) * 300.;
  float lod = mix(2.6, 1.2, rim);
  vec3 refl;
  refl.r = room(view + bend * (1. - .05 * rim), lod).r;
  refl.g = room(view + bend, lod).g;
  refl.b = room(view + bend * (1. + .06 * rim), lod).b;
  vec3 lamp = vec3(lamps(r + vec3(0., .016 * rim, 0.)), lamps(r), lamps(r - vec3(0., .02 * rim, 0.)));

  // Блик от курсора
  vec3 toP = normalize(vec3(uPointer - view, 130.));
  float spec = pow(max(dot(n, normalize(toP + vec3(0., 0., 1.))), 0.), 46.) * uGlow;

  vec3 dark = uTint * (.69 + .36 * l0)
    + refl * mix(.15, .85, rim * rim)
    + lamp * mix(.0, .95, smoothstep(0., .75, rim))
    + vec3(.75, .95, 1.) * spec * mix(.09, .55, rim);
  // Плавный перелив сверху вниз по плоской части
  dark *= mix(1., 1.13 - .26 * (px.y / uSize.y), x);
  dark *= 1. - .55 * smoothstep(.80, 1., rim) * (1. - lamp.g);

  float horizon = smoothstep(-.35, .5, r.y);
  vec3 chrome = mix(vec3(1.), vec3(.50, .66, .71), horizon * .9);
  vec3 lite = mix(chrome, uTint, .22 + .6 * x) ;
  lite = mix(lite, refl * 1.15, .55 * smoothstep(.25, .95, rim));
  lite += lamp * .65 * smoothstep(0., .7, rim) + spec * .12;
  lite *= mix(1., 1.035 - .10 * (px.y / uSize.y), x);
  lite *= 1. - .42 * smoothstep(.84, 1., rim) * (1. - clamp(lamp.g, 0., 1.));

  vec3 col = mix(dark, lite, uLight);
  col *= 1. - .07 * uPress;
  outColor = vec4(clamp(col, 0., 1.) * alpha, alpha);
}`;

type Tone = { tint: [number, number, number]; light: 0 | 1 };
const rgb = (h: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

// Цвета бренда из globals.css
const TONES: Record<string, Tone> = {
  deep: { tint: rgb("#0f3944"), light: 0 },
  teal: { tint: rgb("#185a6a"), light: 0 },
  silver: { tint: rgb("#eef6f8"), light: 1 },
  danger: { tint: rgb("#991b1b"), light: 0 },
};

type Skin = { el: HTMLCanvasElement; host: HTMLElement; tone: Tone; bevel: number; radius: number; visible: boolean; press: number; key: string };

export function startMetal(sceneUrl: string): () => void {
  const gl = document.createElement("canvas").getContext("webgl2", { premultipliedAlpha: true, antialias: false, alpha: true, powerPreference: "low-power" });
  if (!gl) return () => {};
  const glc = gl.canvas as HTMLCanvasElement;

  const shader = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return () => {};
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const U = { size: u("uSize"), pos: u("uPos"), view: u("uView"), scene: u("uScene"), pointer: u("uPointer"), dpr: u("uDpr"),
    radius: u("uRadius"), bevel: u("uBevel"), light: u("uLight"), press: u("uPress"), glow: u("uGlow"), tint: u("uTint") };

  const skins = new Map<HTMLCanvasElement, Skin>();
  let ready = false, raf = 0, stopped = false;
  let px = innerWidth * 0.3, py = -80, tx = px, ty = py;   // блик стоит сверху, пока курсор не двинулся
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  const measure = (s: Skin) => {
    const cs = getComputedStyle(s.host);
    s.radius = parseFloat(cs.borderTopLeftRadius) || 0;
    s.bevel = parseFloat(cs.getPropertyValue("--bevel")) || 12;
    s.key = "";
  };

  function draw(s: Skin, dpr: number) {
    const b = s.host.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) return;
    const w = Math.round(b.width * dpr), h = Math.round(b.height * dpr);
    const key = [w, h, b.left.toFixed(1), b.top.toFixed(1), px.toFixed(0), py.toFixed(0), s.press.toFixed(2), innerWidth, innerHeight].join();
    if (key === s.key) return;
    s.key = key;
    if (glc.width < w || glc.height < h) { glc.width = Math.max(glc.width, w); glc.height = Math.max(glc.height, h); }
    if (s.el.width !== w || s.el.height !== h) { s.el.width = w; s.el.height = h; }
    gl!.viewport(0, 0, w, h);
    gl!.uniform2f(U.size, w / dpr, h / dpr);
    gl!.uniform2f(U.pos, b.left, b.top);
    gl!.uniform2f(U.view, innerWidth, innerHeight);
    gl!.uniform2f(U.pointer, px, py);
    gl!.uniform1f(U.dpr, dpr);
    gl!.uniform1f(U.radius, Math.min(s.radius, b.height / 2, b.width / 2));
    gl!.uniform1f(U.bevel, Math.min(s.bevel, b.height / 2));
    gl!.uniform1f(U.light, s.tone.light);
    gl!.uniform1f(U.press, s.press);
    gl!.uniform1f(U.glow, 1);
    gl!.uniform3fv(U.tint, s.tone.tint);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    const c = s.el.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, w, h);
    c.drawImage(glc, 0, glc.height - h, w, h, 0, 0, w, h);
    if (!s.el.dataset.on) s.el.dataset.on = "1";
  }

  function frame() {
    raf = 0;
    if (stopped || !ready) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let moving = false;
    if (Math.abs(tx - px) + Math.abs(ty - py) > 0.6) { px += (tx - px) * 0.2; py += (ty - py) * 0.2; moving = true; }
    for (const s of skins.values()) {
      const want = s.host.matches(":active") ? 1 : 0;
      if (Math.abs(want - s.press) > 0.02) { s.press += (want - s.press) * 0.35; moving = true; } else s.press = want;
      if (s.visible) draw(s, dpr);
    }
    if (moving) wake();
  }
  function wake() { if (!raf && !stopped) raf = requestAnimationFrame(frame); }

  const io = new IntersectionObserver((es) => {
    for (const e of es) { const s = skins.get(e.target as HTMLCanvasElement); if (s) s.visible = e.isIntersecting; }
    wake();
  }, { rootMargin: "80px" });
  const ro = new ResizeObserver(() => { for (const s of skins.values()) measure(s); wake(); });

  function scan() {
    for (const [el] of skins) if (!el.isConnected) { io.unobserve(el); ro.unobserve(el); skins.delete(el); }
    document.querySelectorAll<HTMLCanvasElement>("canvas.metal-skin").forEach((el) => {
      const tone = TONES[el.dataset.tone ?? "teal"] ?? TONES.teal;
      const old = skins.get(el);
      if (old) { if (old.tone !== tone) { old.tone = tone; old.key = ""; } return; }
      const s: Skin = { el, host: el.parentElement!, tone, bevel: 12, radius: 0, visible: true, press: 0, key: "" };
      measure(s); skins.set(el, s); io.observe(el); ro.observe(el);
    });
    wake();
  }
  const mo = new MutationObserver(scan);

  const onPointer = (e: PointerEvent) => { if (e.pointerType === "touch" || calm.matches) return; tx = e.clientX; ty = e.clientY; wake(); };
  const opts = { passive: true } as const;
  addEventListener("pointermove", onPointer, opts);
  addEventListener("pointerdown", wake, opts);
  addEventListener("pointerup", wake, opts);
  addEventListener("scroll", wake, { passive: true, capture: true });
  addEventListener("resize", wake, opts);

  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    if (stopped) return;
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.uniform2f(U.scene, img.naturalWidth, img.naturalHeight);
    ready = true;
    scan();
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-tone"] });
  };
  img.src = sceneUrl;

  const lost = (e: Event) => { e.preventDefault(); stop(); document.querySelectorAll<HTMLCanvasElement>("canvas.metal-skin").forEach((c) => { delete c.dataset.on; }); };
  glc.addEventListener("webglcontextlost", lost);

  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    io.disconnect(); ro.disconnect(); mo.disconnect();
    removeEventListener("pointermove", onPointer);
    removeEventListener("pointerdown", wake);
    removeEventListener("pointerup", wake);
    removeEventListener("scroll", wake, { capture: true });
    removeEventListener("resize", wake);
  }
  return stop;
}
