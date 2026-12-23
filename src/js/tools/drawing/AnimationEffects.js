(function () {
  const ns = $.namespace("pskl.tools.drawing");
  // Work in integer pixel coordinates. The source frame and selection are read-only.

  function smear(points, dx, dy, variation, put) {
    // Group pixels by scan line parallel to the drag. Sampling inside the
    // silhouette avoids extending just the outline of an outlined sprite.
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const major = horizontal ? dx : dy;
    const slope = (horizontal ? dy : dx) / major;
    const sign = Math.sign(major);
    const lanes = new Map();
    for (const { col, row, color } of points) {
      const a = horizontal ? col : row;
      const key = (horizontal ? row : col) - Math.round(a * slope);
      if (!lanes.has(key)) {
        lanes.set(key, []);
      }
      lanes.get(key).push({ a, color });
    }
    const keys = Array.from(lanes.keys()).sort((a, b) => a - b);
    keys.forEach((key, i) => {
      const lane = lanes.get(key).sort((a, b) => sign * (b.a - a.a));
      // Disconnected parts on the same scan line each get their own streak.
      let start = 0;
      for (let end = 1; end <= lane.length; end++) {
        if (
          end === lane.length ||
          Math.abs(lane[end].a - lane[end - 1].a) > 1
        ) {
          extend(lane.slice(start, end), key, i);
          start = end;
        }
      }
    });
    function extend(lane, key, i) {
      const edge = lane[0];
      const inside = lane.filter((p) => p.color !== edge.color);
      const palette = inside.length ? inside : lane;
      // Stable lengths keep the preview from flickering during a drag.
      const weight = [0.2, 0.85, 0.5, 1, 0.08, 0.71, 0.34, 0.9, 0.6, 0.18, 1][
        i % 11
      ];
      const length = Math.max(
        1,
        Math.round(Math.abs(major) * (1 - variation * (1 - weight)))
      );
      for (let j = 1; j <= length; j++) {
        const a = edge.a + sign * j;
        const b = key + Math.round(a * slope);
        const sample = palette[Math.floor(((palette.length - 1) * j) / length)];
        const color = j === length && length > 2 ? edge.color : sample.color;
        put(horizontal ? a : b, horizontal ? b : a, color);
      }
    }
  }

  function deform(frame, points, dx, dy, squish, out, put) {
    const w = frame.width,
      h = frame.height;
    let left = w,
      right = 0,
      top = h,
      bottom = 0;
    const selected = new Set();
    for (const { col, row } of points) {
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
      selected.add(row * w + col);
      out[row * w + col] = 0;
    }
    const width = right - left + 1,
      height = bottom - top + 1;
    const distance = Math.hypot(dx, dy);
    const u = squish ? 1 : dx / distance,
      v = squish ? 0 : dy / distance;
    const span = Math.abs(u) * width + Math.abs(v) * height;
    const scale = squish
      ? height / Math.max(1, height - Math.min(Math.abs(dy), height * 0.75))
      : 1 + Math.min(3, distance / span);
    // Reciprocal scaling preserves area. Anchor the bottom for a landing
    // and the trailing side for a stretch. Inverse sampling avoids holes.
    const cx = (left + right) / 2,
      cy = (top + bottom) / 2;
    const shift = squish ? 0 : (span * (scale - 1)) / 2;
    const tx = cx + u * shift,
      ty = cy + v * shift + (squish ? (height * (1 - 1 / scale)) / 2 : 0);
    const radius = Math.ceil((Math.hypot(width, height) * scale) / 2);
    let painted = 0;
    for (
      let y = Math.max(0, Math.floor(ty - radius));
      y <= Math.min(h - 1, ty + radius);
      y++
    ) {
      for (
        let x = Math.max(0, Math.floor(tx - radius));
        x <= Math.min(w - 1, tx + radius);
        x++
      ) {
        const along = ((x - tx) * u + (y - ty) * v) / scale;
        const across = ((y - ty) * u - (x - tx) * v) * scale;
        const sx = Math.round(cx + along * u - across * v),
          sy = Math.round(cy + along * v + across * u);
        if (sx < left || sx > right || sy < top || sy > bottom) {
          continue;
        }
        const index = sy * w + sx;
        if (selected.has(index) && put(x, y, frame.pixels[index])) {
          painted++;
        }
      }
    }
    if (!painted) {
      out.set(frame.pixels);
    }
  }

  ns.animationPixels = function (frame, points, dx, dy, options) {
    const out = frame.getPixels();
    const length = Math.hypot(dx, dy);
    if (!length || !points.length) {
      return out;
    }
    const put = (x, y, color) => {
      if (!frame.containsPixel(x, y)) {
        return false;
      }
      const index = y * frame.width + x;
      // Never cover unrelated paint, including pixels excluded from the mask.
      if (out[index] >>> 24) {
        return false;
      }
      out[index] = color;
      return true;
    };
    if (options.effect === "smear") {
      const limit = Math.ceil(Math.hypot(frame.width, frame.height));
      const ratio = Math.min(1, limit / length);
      smear(
        points,
        Math.round(dx * ratio),
        Math.round(dy * ratio),
        options.variation,
        put
      );
    } else if (options.effect === "afterimage") {
      const count = options.colors.length;
      options.colors.forEach((ink, i) => {
        const offset = (options.distance * (i + 1)) / length;
        const x = Math.round(dx * offset),
          y = Math.round(dy * offset);
        for (const { col, row, color } of points) {
          const alpha = Math.max(
            1,
            Math.round(((color >>> 24) * (count - i)) / (count + 1))
          );
          put(col + x, row + y, (ink & 0xffffff) | (alpha << 24));
        }
      });
    } else {
      deform(frame, points, dx, dy, options.effect === "squish", out, put);
    }
    return out;
  };
})();
