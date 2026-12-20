// Pixel-art composition guides inspired by Layouts 1.0 by YukiPixels.
(function () {
  function defaults() {
    const line = (name, color, extra = {}) => ({
      name,
      color,
      enabled: false,
      opacity: 255,
      thickness: 1,
      style: "Solid",
      ...extra
    });
    return [
      line("Crosshair", "#00ffff", { enabled: true }),
      line("Frame", "#dc00ff", { size: 80 }),
      line("Ellipse", "#3264fa", { size: 80 }),
      line("Diagonals", "#ff501e"),
      line("Grid", "#ffffff", { cell: 16 }),
      line("Rule of Thirds", "#ffd200"),
      {
        name: "Golden Ratio",
        enabled: false,
        opacity: 255,
        levels: 6,
        parts: [
          line("Golden Rectangle", "#000000"),
          line("Golden Circles", "#00b4ff", { circles: false }),
          line("Fibonacci Spiral", "#ff3c64")
        ]
      }
    ];
  }

  const phi = (1 + Math.sqrt(5)) / 2;

  // Inclusive pixel bounds keep the preview grips and rasterized edges aligned.
  function bounds(g, w, h) {
    if (g.box) {
      return g.box;
    }
    if (g.name === "Ellipse") {
      const radius = (n) =>
        Math.min(Math.floor((n * g.size) / 200), Math.floor((n - 1) / 2));
      const rx = radius(w),
        ry = radius(h);
      return {
        x: Math.floor(w / 2) - rx,
        y: Math.floor(h / 2) - ry,
        width: 2 * rx + 1,
        height: 2 * ry + 1
      };
    }
    let width = w,
      height = h;
    if (g.parts) {
      const short = Math.min(h - 1, (w - 1) / phi);
      width = 1 + Math.round(short * phi);
      height = 1 + Math.round(short);
    } else if (g.size) {
      width = Math.max(1, Math.floor((w * g.size) / 100));
      height = Math.max(1, Math.floor((h * g.size) / 100));
    }
    return {
      x: Math.floor((w - width) / 2),
      y: Math.floor((h - height) / 2),
      width,
      height
    };
  }

  // A preset's lines keep their own positions when a neighbor moves.
  function axes(guide, w, h) {
    const lines = [];
    const rect = bounds(guide, w, h);
    for (const axis of ["x", "y"]) {
      const span = axis === "x" ? rect.width : rect.height;
      const origin = rect[axis];
      let index = 0;
      const add = (position) => {
        const key = axis + index++;
        const start = guide.positions?.[key] ?? origin + position;
        lines.push({
          key,
          axis,
          start: Math.max(
            origin,
            Math.min(origin + span - guide.thickness, start)
          )
        });
      };
      if (guide.name === "Crosshair") {
        add(Math.floor((span - guide.thickness) / 2));
      }
      if (guide.name === "Rule of Thirds") {
        add(Math.floor(span / 3));
        add(Math.floor((span * 2) / 3));
      }
      if (guide.cell) {
        for (let n = guide.cell; n < span; n += guide.cell) {
          add(n);
        }
      }
      if (guide.axis === axis) {
        add(0);
      }
    }
    return lines;
  }

  function draw(w, h, settings) {
    const layers = [];
    function pen(line, guide = line) {
      const pixels = new Uint32Array(w * h);
      const r = bounds(guide, w, h);
      const right = r.x + r.width,
        bottom = r.y + r.height;
      layers.push({
        name: "L - " + line.name,
        opacity: guide.opacity / 255,
        pixels,
        guide
      });
      const n = parseInt(line.color.slice(1), 16);
      const color = 0xff000000 + ((n & 255) << 16) + (n & 0xff00) + (n >> 16);
      return (x, y) => {
        x = Math.round(x);
        y = Math.round(y);
        if (x < r.x || x >= right || y < r.y || y >= bottom) {
          return;
        }
        if (line.style === "Dashed" && (x + y) % 8 >= 4) {
          return;
        }
        if (line.style === "Checkerboard" && (x + y) % 2) {
          return;
        }
        pixels[y * w + x] = color;
      };
    }

    function box(plot, x, y, width, height, thickness) {
      for (let t = 0; t < thickness && t * 2 < Math.min(width, height); t++) {
        for (let i = t; i < width - t; i++) {
          plot(x + i, y + t);
          plot(x + i, y + height - 1 - t);
        }
        for (let j = t; j < height - t; j++) {
          plot(x + t, y + j);
          plot(x + width - 1 - t, y + j);
        }
      }
    }

    // Rasterize one silhouette and stroke its inside. At one pixel, draw
    // only the outer boundary; larger strokes fill inward without gaps.
    function ellipse(plot, x, y, rx, ry, thickness) {
      // Half-integer radii allow exact even widths without an extra stroke.
      const half = rx % 1;
      function extent(row, a, b) {
        if (a < 0 || b < 0 || Math.abs(row) > b) {
          return half - 1;
        }
        if (!b) {
          return a;
        }
        const dy = Math.max(0, Math.abs(row) - 0.5);
        return Math.max(
          half,
          Math.floor((a + 0.5) * Math.sqrt(1 - (dy / b) ** 2) - half) + half
        );
      }
      for (let row = -ry; row <= ry; row++) {
        const outer = extent(row, rx, ry);
        const inside = Math.min(outer - 1, extent(Math.abs(row) + 1, rx, ry));
        const inner =
          thickness === 1
            ? inside
            : Math.min(inside, extent(row, rx - thickness, ry - thickness));
        for (let i = inner + 1; i <= outer; i++) {
          plot(x - i, y + row);
          if (i) {
            plot(x + i, y + row);
          }
        }
      }
    }

    function golden(g) {
      const [rect, circle, spiral] = g.parts;
      const border = pen(rect, g),
        ring = circle.circles ? pen(circle, g) : null,
        arc = pen(spiral, g);
      const r = bounds(g, w, h);
      let x = r.x,
        y = r.y + r.height - 1;
      const long = r.width - 1;
      let short = Math.min(r.height - 1, long / phi);
      box(border, r.x, r.y, r.width, r.height, rect.thickness);
      // Walk from the lower left, rotating the local axes a quarter turn
      // after each square. Each arc ends where the next one starts.
      let ux = 1,
        uy = 0,
        vx = 0,
        vy = -1;
      for (
        let level = 0;
        level < g.levels && short >= 2 && long > short;
        level++
      ) {
        const cx = x + ux * short,
          cy = y + uy * short;
        for (let i = 0; i <= Math.ceil(short); i++) {
          for (
            let j = 0;
            j < Math.min(rect.thickness, Math.ceil(short / phi));
            j++
          ) {
            border(
              cx + vx * Math.min(short, i) + ux * j,
              cy + vy * Math.min(short, i) + uy * j
            );
          }
        }
        if (ring && short >= 6) {
          const radius = Math.floor(short / 2);
          ellipse(
            ring,
            Math.round(x + ((ux + vx) * short) / 2),
            Math.round(y + ((uy + vy) * short) / 2),
            radius,
            radius,
            Math.min(circle.thickness, Math.floor(radius / 2))
          );
        }
        const steps = Math.ceil(Math.PI * short);
        for (let i = 0; i <= steps; i++) {
          const angle = (Math.PI * i) / (2 * steps);
          const dx = vx * Math.sin(angle) - ux * Math.cos(angle);
          const dy = vy * Math.sin(angle) - uy * Math.cos(angle);
          for (let t = 0; t < spiral.thickness && t < short; t++) {
            arc(cx + dx * (short - t), cy + dy * (short - t));
          }
        }
        x = cx + vx * short;
        y = cy + vy * short;
        [ux, uy, vx, vy] = [-vx, -vy, ux, uy];
        short /= phi;
      }
    }

    for (const guide of settings) {
      if (!guide.enabled) {
        continue;
      }
      if (guide.parts) {
        golden(guide);
        continue;
      }
      const plot = pen(guide),
        t = guide.thickness;
      const r = bounds(guide, w, h);
      const vertical = (x) => {
        for (let dx = 0; dx < t; dx++) {
          for (let y = r.y; y < r.y + r.height; y++) {
            plot(x + dx, y);
          }
        }
      };
      const horizontal = (y) => {
        for (let dy = 0; dy < t; dy++) {
          for (let x = r.x; x < r.x + r.width; x++) {
            plot(x, y + dy);
          }
        }
      };
      for (const { axis, start } of axes(guide, w, h)) {
        if (axis === "x") {
          vertical(start);
        } else {
          horizontal(start);
        }
      }
      if (guide.points) {
        const [a, b] = guide.points,
          dx = b.x - a.x,
          dy = b.y - a.y;
        const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
        for (let i = 0; i <= steps; i++) {
          const x = a.x + (dx * i) / steps,
            y = a.y + (dy * i) / steps;
          for (let j = 0; j < t; j++) {
            const offset = j - Math.floor(t / 2);
            if (Math.abs(dx) >= Math.abs(dy)) {
              plot(x, y + offset);
            } else {
              plot(x + offset, y);
            }
          }
        }
      }
      switch (guide.name) {
        case "Frame":
          box(plot, r.x, r.y, r.width, r.height, t);
          break;
        case "Ellipse": {
          const rx = (r.width - 1) / 2,
            ry = (r.height - 1) / 2;
          ellipse(plot, r.x + rx, r.y + ry, rx, ry, t);
          break;
        }
        case "Diagonals": {
          const { width: dw, height: dh } = r;
          const last = Math.max(1, dw - 1, dh - 1);
          for (let i = 0; i <= last; i++) {
            const x = Math.floor((i * (dw - 1)) / last),
              y = Math.floor((i * (dh - 1)) / last);
            for (let j = 0; j < t; j++) {
              const offset = j - Math.floor(t / 2);
              const dx = dw < dh ? offset : 0,
                dy = dw < dh ? 0 : offset;
              plot(r.x + x + dx, r.y + y + dy);
              plot(r.x + dw - 1 - x + dx, r.y + y + dy);
            }
          }
          break;
        }
      }
    }
    return layers;
  }
  pskl.utils.LayoutGuides = { defaults, draw, axes, bounds, phi };
})();
