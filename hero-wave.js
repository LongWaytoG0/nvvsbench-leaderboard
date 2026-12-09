const tau = 2 * Math.PI;
const bell = (x, center, spread) => Math.exp(-((x - center) ** 2) / spread);

export function initHeroWave(canvas, control) {
  const context = canvas.getContext("2d");
  if (!context) return;

  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let paused = motionPreference.matches;
  let visible = false;
  let frame;
  let lastTimestamp;
  let time = 0;
  let width = 0;
  let height = 0;
  let samples = [];
  let peaks;
  let bars;
  let trace;

  function gradient(stops) {
    const paint = context.createLinearGradient(0, 0, width, 0);
    stops.forEach(([at, color]) => paint.addColorStop(at, color));
    return paint;
  }

  function paint() {
    if (!samples.length) return;

    // Precomputed spatial phases leave only three sine/cosine pairs per frame.
    const speed = time * 1.55;
    const slowSin = Math.sin(speed);
    const slowCos = Math.cos(speed);
    const midSin = Math.sin(-speed * 1.48);
    const midCos = Math.cos(-speed * 1.48);
    const fastSin = Math.sin(speed * 2.2);
    const fastCos = Math.cos(speed * 2.2);
    const center = height * .52;
    context.clearRect(0, 0, width, height);
    context.beginPath();

    for (let index = 0; index < samples.length; index++) {
      const sample = samples[index];
      const slow = sample.slowSin * slowCos + sample.slowCos * slowSin;
      const mid = sample.midSin * midCos + sample.midCos * midSin;
      const fast = sample.fastSin * fastCos + sample.fastCos * fastSin;
      const signal = .54 * slow + .29 * mid + .17 * fast;
      const amplitude = sample.envelope * (.22 + .51 * Math.abs(signal) + .26 * Math.abs(fast));
      context.moveTo(sample.x, center - amplitude);
      context.lineTo(sample.x, center + amplitude);
      peaks[index] = center + sample.envelope * signal * .88;
    }
    context.strokeStyle = bars;
    context.lineWidth = 1;
    context.stroke();

    context.beginPath();
    context.moveTo(samples[0].x, peaks[0]);
    for (let index = 1; index < samples.length; index++) {
      context.lineTo(samples[index].x, peaks[index]);
    }
    context.strokeStyle = trace;
    context.lineWidth = 1.65;
    context.stroke();
  }

  function tick(timestamp) {
    frame = undefined;
    if (lastTimestamp !== undefined) time += Math.min(timestamp - lastTimestamp, 50) / 1000;
    lastTimestamp = timestamp;
    paint();
    syncAnimation();
  }

  function syncAnimation() {
    const running = visible && !paused && !document.hidden && samples.length > 0;
    if (running && frame === undefined) {
      frame = requestAnimationFrame(tick);
    } else if (!running) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      lastTimestamp = undefined;
    }
  }

  function updateControl() {
    const label = paused ? "Play waveform animation" : "Pause waveform animation";
    control.dataset.paused = String(paused);
    control.setAttribute("aria-label", label);
    control.title = label;
    syncAnimation();
  }

  function resize(bounds) {
    ({ width, height } = bounds);
    if (width <= 0 || height <= 0) {
      samples = [];
      syncAnimation();
      return;
    }
    const scale = Math.min(window.devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    bars = gradient([[0, "#947eec16"], [.28, "#9b90ed78"], [.69, "#634bdea3"], [1, "#787fdf25"]]);
    trace = gradient([[0, "#745be52e"], [.26, "#7d62e5b0"], [.72, "#5836c7"], [1, "#716cdc62"]]);

    const count = Math.min(150, Math.max(80, Math.floor(width / 2.6)));
    peaks = new Float32Array(count + 1);
    samples = Array.from({ length: count + 1 }, (_, index) => {
      const position = index / count;
      const shape = .13 + .32 * bell(position, .28, .0058) + .72 * bell(position, .57, .012) +
        .62 * bell(position, .72, .0031) + .23 * bell(position, .88, .0035);
      const a = position * tau * 9;
      const b = position * tau * 18;
      const c = position * tau * 31;
      return {
        x: width * position, envelope: height * .48 * shape,
        slowSin: Math.sin(a), slowCos: Math.cos(a),
        midSin: Math.sin(b), midCos: Math.cos(b),
        fastSin: Math.sin(c), fastCos: Math.cos(c)
      };
    });
    paint();
    syncAnimation();
  }

  control.hidden = false;
  control.addEventListener("click", () => {
    paused = !paused;
    updateControl();
  });
  motionPreference.addEventListener("change", event => {
    paused = event.matches;
    updateControl();
  });
  document.addEventListener("visibilitychange", syncAnimation);
  new ResizeObserver(([entry]) => resize(entry.contentRect)).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }).observe(canvas);
  updateControl();
}
