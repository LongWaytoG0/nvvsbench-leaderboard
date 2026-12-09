const phase = .55;
const bell = (x, center, spread) => Math.exp(-((x - center) ** 2) / spread);
const envelope = x => (
  .11 + .28 * bell(x, .33, .007) + .59 * bell(x, .57, .013) +
  .39 * bell(x, .76, .0029) + .24 * bell(x, .90, .005)
);
const tone = x => Math.sin(x * 152 + phase * 2.5) * .52
  + Math.cos(x * 48 - phase) * .24 + Math.sin(x * 81 + phase * 3) * .17;

export function initHeroWave(canvas) {
  const context = canvas.getContext("2d");
  if (!context) return;

  function gradient(width, colors) {
    const brush = context.createLinearGradient(0, 0, width, 0);
    colors.forEach(([stop, color]) => brush.addColorStop(stop, color));
    return brush;
  }

  function draw(width, height) {
    if (width <= 0 || height <= 0) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);

    const middle = height * .53;
    const step = width >= 500 ? 4.5 : 3.6;
    context.lineWidth = 1;
    context.strokeStyle = gradient(width, [
      [0, "#9883f300"], [.25, "#b5a6f18a"], [.65, "#7144dfdb"], [1, "#6554d150"]
    ]);
    context.beginPath();
    for (let x = 0; x < width; x += step) {
      const position = x / width;
      const texture = .19 + .56 * Math.abs(tone(position)) + .28 * Math.abs(Math.sin(position * 115 + phase));
      const amplitude = height * .52 * envelope(position) * texture;
      context.moveTo(x, middle - amplitude);
      context.lineTo(x, middle + amplitude);
    }
    context.stroke();

    context.strokeStyle = gradient(width, [
      [0, "#6456ee00"], [.3, "#7161e285"], [.72, "#4d32c5"], [1, "#7268e4a8"]
    ]);
    for (const [spread, opacity, thickness] of [[.36, .32, 1], [.26, .95, 1.8]]) {
      context.globalAlpha = opacity;
      context.lineWidth = thickness;
      context.beginPath();
      for (let x = 0; x <= width; x += 1.8) {
        const position = x / width;
        const curve = tone(position + (.29 - spread) * .18) + .25 * Math.sin(position * 38 + phase);
        const y = middle + height * spread * envelope(position) * curve;
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    draw(width, height);
  }).observe(canvas);
}
