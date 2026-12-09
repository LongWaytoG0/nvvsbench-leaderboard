const tau = 2 * Math.PI;
const bell = (x, center, spread) => Math.exp(-((x - center) ** 2) / spread);

const patterns = [
  {
    cycles: 6.2,
    bend: .12,
    envelope: x => .92 * bell(x, .29, .004) + .84 * bell(x, .45, .0044) +
      .66 * bell(x, .61, .0048) + .40 * bell(x, .77, .0054)
  },
  {
    cycles: 4.4,
    bend: -1.15,
    envelope: x => .72 * bell(x, .39, .024) + .34 * bell(x, .60, .041)
  },
  {
    cycles: 2.45,
    bend: .18,
    envelope: x => .82 * bell(x, .54, .068)
  }
];

export function initHeroWave(canvas, control, selector) {
  const context = canvas.getContext("2d");
  if (!context) return;

  const buttons = [...selector.querySelectorAll("button")];
  const weights = new Float32Array([1, 0, 0]);
  const preference = matchMedia("(prefers-reduced-motion: reduce)");
  let selection = 0;
  let paused = preference.matches;
  let visible = false;
  let frame;
  let lastTimestamp;
  let time = 0;
  let width = 0;
  let height = 0;
  let samples = [];
  let primary;
  let echo;
  let echoFill;
  let ribbonFill;
  let ink;

  function gradient(x, y, stops) {
    const color = context.createLinearGradient(0, 0, x, y);
    stops.forEach(([at, value]) => color.addColorStop(at, value));
    return color;
  }

  function trace(points) {
    context.beginPath();
    context.moveTo(samples[0].x, points[0]);
    for (let index = 1; index < samples.length - 1; index++) {
      const x = samples[index].x;
      const xNext = samples[index + 1].x;
      context.quadraticCurveTo(x, points[index], (x + xNext) / 2, (points[index] + points[index + 1]) / 2);
    }
    context.lineTo(samples.at(-1).x, points.at(-1));
  }

  function fillRibbon(points, center, fill) {
    trace(points);
    context.lineTo(samples.at(-1).x, center);
    context.lineTo(samples[0].x, center);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }

  function paint() {
    if (!samples.length) return;
    const phase = time * 1.65 - .65;
    const sin = Math.sin(phase);
    const cos = Math.cos(phase);
    const echoSin = Math.sin(phase + 1.08);
    const echoCos = Math.cos(phase + 1.08);
    const center = height * .50;
    context.clearRect(0, 0, width, height);

    for (let index = 0; index < samples.length; index++) {
      let signal = 0;
      let after = 0;
      const { contributions } = samples[index];
      for (let mode = 0; mode < contributions.length; mode++) {
        if (weights[mode] < .001) continue;
        const { sine, cosine } = contributions[mode];
        signal += weights[mode] * (sine * cos + cosine * sin);
        after += weights[mode] * (sine * echoCos + cosine * echoSin);
      }
      primary[index] = center + signal;
      echo[index] = center + after * .63;
    }

    fillRibbon(echo, center, echoFill);
    fillRibbon(primary, center, ribbonFill);
    trace(primary);
    context.lineWidth = 1.85;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = ink;
    context.stroke();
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

  function tick(timestamp) {
    frame = undefined;
    const elapsed = lastTimestamp === undefined ? 0 : Math.min(timestamp - lastTimestamp, 50) / 1000;
    lastTimestamp = timestamp;
    time += elapsed;
    const blend = 1 - Math.exp(-11 * elapsed);
    for (let mode = 0; mode < weights.length; mode++) {
      weights[mode] += (Number(mode === selection) - weights[mode]) * blend;
    }
    paint();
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
    ink = gradient(width, 0, [[0, "#726bd635"], [.25, "#7261ca"], [.72, "#8660c1"], [1, "#967cce30"]]);
    ribbonFill = gradient(0, height, [[0, "#a08cdb9e"], [.5, "#d9c8f14d"], [1, "#a58bdd85"]]);
    echoFill = gradient(width, height, [[0, "#adb9ef11"], [.53, "#adbbeb66"], [1, "#bcb4ee3d"]]);

    const count = Math.min(106, Math.max(56, Math.floor(width / 4)));
    primary = new Float32Array(count + 1);
    echo = new Float32Array(count + 1);
    samples = Array.from({ length: count + 1 }, (_, index) => {
      const position = index / count;
      const taper = Math.sin(Math.PI * position) ** .65;
      return {
        x: width * position,
        contributions: patterns.map(({ cycles, bend, envelope }) => {
          const angle = tau * (cycles * position + bend * position ** 2);
          const amplitude = height * .45 * taper * envelope(position);
          return { sine: amplitude * Math.sin(angle), cosine: amplitude * Math.cos(angle) };
        })
      };
    });
    paint();
    syncAnimation();
  }

  function updateControl() {
    const label = paused ? "Play waveform animation" : "Pause waveform animation";
    control.dataset.paused = String(paused);
    control.setAttribute("aria-label", label);
    control.title = label;
    syncAnimation();
  }

  for (const [index, button] of buttons.entries()) {
    button.addEventListener("click", () => {
      selection = index;
      buttons.forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)));
      if (paused) {
        weights.fill(0);
        weights[index] = 1;
        paint();
      }
    });
  }
  selector.hidden = false;
  control.hidden = false;
  control.addEventListener("click", () => {
    paused = !paused;
    updateControl();
  });
  preference.addEventListener("change", event => {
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
