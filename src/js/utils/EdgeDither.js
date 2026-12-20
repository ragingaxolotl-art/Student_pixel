// Testing editor implementation of the effects in Avenger001's Edge Dither 1.5.
(function () {
  const curves = {
    linear: (t) => t,
    smooth: (t) => t * t * (3 - 2 * t),
    smoother: (t) => t * t * t * (10 + t * (6 * t - 15)),
    in: (t) => t * t,
    out: (t) => t * (2 - t),
    both: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2)
  };

  function threshold({ pattern, matrix, dot }) {
    switch (pattern) {
      case "noise":
        return (x, y) => {
          const n = Math.sin(12.9898 * x + 78.233 * y) * 43758.5453;
          return n - Math.floor(n);
        };
      case "blue":
        return (x, y) =>
          (52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1;
      case "halftone":
        return (x, y) =>
          (Math.hypot((x % dot) + 0.5 - dot / 2, (y % dot) + 0.5 - dot / 2) *
            Math.SQRT2) /
          dot;
      default: {
        const ranks = [0, 2, 3, 1];
        return (x, y) => {
          let n = 0;
          for (let bit = 1; bit < matrix; bit *= 2) {
            n = 4 * n + ranks[(x & bit ? 1 : 0) + (y & bit ? 2 : 0)];
          }
          return n / (matrix * matrix);
        };
      }
    }
  }

  // Endpoint colors follow each artwork pair unless explicitly overridden.
  function gradientColor(stops, first, second, mix, rank) {
    const value = mix * 100;
    let i = 1;
    while (i < stops.length - 1 && stops[i].at < value) {
      i++;
    }
    const a = stops[i - 1],
      b = stops[i];
    return (value - a.at) / (b.at - a.at) > rank
      ? (b.color ?? second)
      : (a.color ?? first);
  }

  function region(w, h, selection) {
    if (!selection?.length) {
      return { left: 0, top: 0, right: w - 1, bottom: h - 1 };
    }
    const mask = new Uint8Array(w * h);
    let left = w,
      top = h,
      right = -1,
      bottom = -1;
    for (const { col, row } of selection) {
      if (col < 0 || row < 0 || col >= w || row >= h) {
        continue;
      }
      mask[row * w + col] = 1;
      left = Math.min(left, col);
      right = Math.max(right, col);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    return { mask, left, right, top, bottom };
  }

  const key = (a, b) => Math.min(a, b) + ":" + Math.max(a, b);

  // Search the nearer half of the edge first. A split farther away than
  // the best point so far lets us skip the other half entirely.
  function nearest(seeds, w, vertical = false) {
    if (seeds.length <= 12) {
      return (x, y, best) => {
        for (const i of seeds) {
          const dx = x - (i % w),
            dy = y - Math.floor(i / w);
          best = Math.min(best, dx * dx + dy * dy);
          if (!best) {
            break;
          }
        }
        return best;
      };
    }
    const axis = vertical ? (i) => Math.floor(i / w) : (i) => i % w;
    seeds.sort((a, b) => axis(a) - axis(b));
    const mid = seeds.length >> 1,
      split = axis(seeds[mid]);
    const low = nearest(seeds.slice(0, mid), w, !vertical);
    const high = nearest(seeds.slice(mid), w, !vertical);
    return (x, y, best) => {
      const d = (vertical ? y : x) - split;
      best = (d < 0 ? low : high)(x, y, best);
      return d * d < best ? (d < 0 ? high : low)(x, y, best) : best;
    };
  }

  function analyze(frame, selection) {
    const w = frame.getWidth(),
      h = frame.getHeight(),
      source = frame.getPixels();
    const bounds = region(w, h, selection);
    const { mask, left, right, top, bottom } = bounds;
    const colors = new Map(),
      pairs = new Map();

    function join(i, j) {
      const a = source[i],
        b = source[j];
      if (a === b || !(b >>> 24)) {
        return;
      }
      const id = key(a, b);
      let pair = pairs.get(id);
      if (!pair) {
        pair = { a: Math.min(a, b), b: Math.max(a, b), seeds: new Set() };
        pairs.set(id, pair);
      }
      pair.seeds.add(i);
      pair.seeds.add(j);
    }

    // Count each 8-connected boundary once, including diagonal contacts.
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const i = y * w + x,
          color = source[i];
        if (!(color >>> 24)) {
          continue;
        }
        if (!colors.has(color)) {
          colors.set(color, []);
        }
        colors.get(color).push(i);
        if (x < right) {
          join(i, i + 1);
        }
        if (y < bottom) {
          if (x > left) {
            join(i, i + w - 1);
          }
          join(i, i + w);
          if (x < right) {
            join(i, i + w + 1);
          }
        }
      }
    }
    const palette = Array.from(colors, ([color, list]) => ({
      color,
      count: list.length
    })).sort((a, b) => b.count - a.count);

    // Keep geometry separate from the output. Overlapping patterns always
    // use the original colors, even when a previous pair changed a pixel.
    let cacheBudget = 2000000;
    function field(pair) {
      if (pair.field) {
        return pair.field;
      }
      const seeds = Array.from(pair.seeds);
      const distance = nearest(seeds, w);
      let x0 = w,
        x1 = 0,
        y0 = h,
        y1 = 0;
      for (const i of seeds) {
        x0 = Math.min(x0, (i % w) - 64);
        x1 = Math.max(x1, (i % w) + 64);
        y0 = Math.min(y0, Math.floor(i / w) - 64);
        y1 = Math.max(y1, Math.floor(i / w) + 64);
      }
      // Merge the two pixel lists in raster order for error diffusion.
      const a = colors.get(pair.a),
        b = colors.get(pair.b);
      const positions = [],
        distances = [];
      let first = 0,
        second = 0;
      while (first < a.length || second < b.length) {
        const i =
          second === b.length || a[first] < b[second]
            ? a[first++]
            : b[second++];
        const x = i % w,
          y = Math.floor(i / w);
        if (x < x0 || x > x1 || y < y0 || y > y1) {
          continue;
        }
        positions.push(i);
        distances.push(Math.sqrt(distance(x, y, Infinity)));
      }
      const result = {
        positions: Uint32Array.from(positions),
        distances: Float64Array.from(distances)
      };
      if (cacheBudget >= positions.length) {
        cacheBudget -= positions.length;
        pair.field = result;
      }
      return result;
    }

    function render(options) {
      const { mode, width, curve, pattern } = options;
      const a = mode === "custom" ? options.a : palette[0]?.color;
      const b = mode === "custom" ? options.b : palette[1]?.color;
      const active =
        mode === "all"
          ? pairs.values()
          : [pairs.get(key(a, b))].filter(Boolean);
      const result = source.slice(),
        limit = threshold(options);
      for (const pair of active) {
        const first = mode === "all" ? pair.a : a,
          second = mode === "all" ? pair.b : b;
        const { positions, distances } = field(pair);
        const errors = pattern === "diffusion" ? new Map() : null;
        function spread(i, amount) {
          errors.set(i, (errors.get(i) || 0) + amount);
        }
        for (let k = 0; k < positions.length; k++) {
          const d = distances[k];
          if (d >= width) {
            continue;
          }
          const i = positions[k],
            x = i % w,
            y = Math.floor(i / w);
          const mix =
            0.5 + (source[i] === first ? -0.5 : 0.5) * curves[curve](d / width);
          if (pattern === "custom") {
            if (!mask || mask[i]) {
              result[i] = gradientColor(
                options.stops,
                first,
                second,
                mix,
                limit(x, y)
              );
            }
            continue;
          }
          let useSecond;
          if (errors) {
            const value = Math.min(1, Math.max(0, mix + (errors.get(i) || 0)));
            useSecond = value > 0.5;
            const error = (value - Number(useSecond)) / 16;
            if (x < right) {
              spread(i + 1, 7 * error);
            }
            if (x > left) {
              spread(i + w - 1, 3 * error);
            }
            spread(i + w, 5 * error);
            if (x < right) {
              spread(i + w + 1, error);
            }
          } else {
            useSecond = mix > limit(x, y);
          }
          if (!mask || mask[i]) {
            result[i] = useSecond ? second : first;
          }
        }
      }
      return result;
    }

    function edgeMap() {
      const dist = new Float64Array(source.length).fill(Infinity);
      for (const pair of pairs.values()) {
        const { positions, distances } = field(pair);
        positions.forEach((i, k) => {
          dist[i] = Math.min(dist[i], distances[k]);
        });
      }
      let max = 1;
      for (const d of dist) {
        if (Number.isFinite(d)) {
          max = Math.max(max, d);
        }
      }
      const result = new Uint32Array(source.length);
      dist.forEach((d, i) => {
        if (mask && !mask[i]) {
          return;
        }
        const gray = Number.isFinite(d) ? Math.floor(255 * (1 - d / max)) : 0;
        result[i] = 0xff000000 + gray * 0x010101;
      });
      return result;
    }
    return {
      source,
      w,
      h,
      palette,
      bounds,
      pairCount: pairs.size,
      touches: (a, b) => pairs.has(key(a, b)),
      render,
      edgeMap
    };
  }

  pskl.utils.EdgeDither = {
    analyze,
    gradientColor,
    threshold,
    quick: {
      pattern: "bayer",
      matrix: 4,
      curve: "linear",
      width: 8,
      mode: "all"
    }
  };
})();
