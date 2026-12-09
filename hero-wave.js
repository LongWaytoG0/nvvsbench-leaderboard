export function initHeroWave(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const hero = canvas.closest(".hero");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let pointer = .62;
  let target = pointer;
  let visible = true;
  let frame = 0;
  let lastPaint = 0;
  let activeUntil = performance.now() + 3900;
  let ink;
  let accent;

  function gradient(colors) {
    const brush = context.createLinearGradient(0, 0, width, 0);
    colors.forEach(([stop, color]) => brush.addColorStop(stop, color));
    return brush;
  }

  function resize() {
    ({ width, height } = canvas.getBoundingClientRect());
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    ink = gradient([[0, "#9883f300"], [.25, "#b5a6f18a"], [.65, "#7144dfdb"], [1, "#6554d150"]]);
    accent = gradient([[0, "#6456ee00"], [.3, "#7161e285"], [.72, "#4d32c5"], [1, "#7268e4a8"]]);
    paint(lastPaint);
  }

  const bell = (x, center, spread) => Math.exp(-((x - center) ** 2) / spread);
  function paint(timestamp) {
    if (!width || !height) return;
    const phase = reducedMotion.matches ? 0 : timestamp / 1800;
    pointer += (target - pointer) * .09;
    context.clearRect(0, 0, width, height);
    const middle = height * .53;
    const envelope = x => (
      .11 + .28 * bell(x, .33, .007) + .59 * bell(x, .57, .013) +
      .39 * bell(x, .76, .0029) + .24 * bell(x, .90, .005)
    );
    const pulse = x => 1 + .3 * bell(x, pointer, .022);
    const tone = x => Math.sin(x * 152 + phase * 2.5) * .52
      + Math.cos(x * 48 - phase) * .24 + Math.sin(x * 81 + phase * 3) * .17;

    context.lineWidth = 1;
    context.strokeStyle = ink;
    context.beginPath();
    const step = width >= 500 ? 4.5 : 3.6;
    for (let x = 0; x < width; x += step) {
      const proportion = x / width;
      const amplitude = height * .47 * envelope(proportion) * pulse(proportion) *
        (.19 + .56 * Math.abs(tone(proportion)) + .28 * Math.abs(Math.sin(proportion * 115 + phase)));
      context.moveTo(x, middle - amplitude);
      context.lineTo(x, middle + amplitude);
    }
    context.stroke();

    context.strokeStyle = accent;
    for (const [spread, opacity, thickness] of [[.36, .32, 1], [.26, .95, 1.8]]) {
      context.globalAlpha = opacity;
      context.lineWidth = thickness;
      context.beginPath();
      for (let x = 0; x <= width; x += 1.8) {
        const proportion = x / width;
        const y = middle + height * spread * envelope(proportion) * pulse(proportion) *
          (tone(proportion + (.29 - spread) * .18) + .25 * Math.sin(proportion * 38 + phase));
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function tick(timestamp) {
    frame = 0;
    if (timestamp - lastPaint >= 34) {
      lastPaint = timestamp;
      paint(timestamp);
    }
    schedule();
  }

  function schedule() {
    if (frame || !visible || document.hidden || reducedMotion.matches || performance.now() >= activeUntil) return;
    frame = requestAnimationFrame(tick);
  }

  function updateMotion() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (reducedMotion.matches) paint(lastPaint);
    schedule();
  }

  hero.addEventListener("pointermove", event => {
    if (reducedMotion.matches || !width) return;
    const bounds = canvas.getBoundingClientRect();
    target = Math.max(0, Math.min(1, (event.clientX - bounds.left) / width));
    activeUntil = performance.now() + 580;
    schedule();
  });
  hero.addEventListener("pointerleave", () => {
    target = .62;
    activeUntil = performance.now() + 580;
    schedule();
  });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateMotion();
  }).observe(hero);
  reducedMotion.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", updateMotion);
  resize();
  schedule();
}
