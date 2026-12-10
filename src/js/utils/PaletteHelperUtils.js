(function () {
  const ns = $.namespace("pskl.utils");
  const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const wrap = (h) => ((h % 360) + 360) % 360;
  const U = (ns.PaletteHelperUtils = {});
  U.curves = {
    linear: "Linear",
    smooth: "Smoothstep",
    sineIn: "Sine in",
    sineOut: "Sine out",
    sineBoth: "Sine in/out",
    quadIn: "Quadratic in",
    quadOut: "Quadratic out",
    quadBoth: "Quadratic in/out",
    cubicIn: "Cubic in",
    cubicOut: "Cubic out",
    cubicBoth: "Cubic in/out"
  };
  U.spaces = {
    oklab: "OKLab",
    rgb: "RGB",
    linear: "Linear RGB",
    hsv: "HSV",
    hsl: "HSL"
  };
  U.defaults = function (base = "#d78052") {
    return {
      shadow: "#18243e",
      base: base,
      highlight: "#ffe6ac",
      count: 9,
      hueCount: 12,
      softRange: 30,
      space: "oklab",
      path: "short",
      curve: "linear",
      colorAmount: 100,
      alphaAmount: 100,
      satMode: "natural",
      lightMode: "natural",
      satAmount: 100,
      lightAmount: 100,
      satCurve: "linear",
      lightCurve: "linear",
      alphaCurve: "linear",
      includeShadow: true,
      includeHighlight: true
    };
  };
  U.color = function (value) {
    const c = window.tinycolor(value);
    return c.ok ? c.toRgb() : null;
  };
  U.format = function (c) {
    const r = Math.round(clamp(c.r, 0, 255) + 1e-8);
    const g = Math.round(clamp(c.g, 0, 255) + 1e-8);
    const b = Math.round(clamp(c.b, 0, 255) + 1e-8);
    const a = Math.round(clamp(c.a === undefined ? 1 : c.a) * 10000) / 10000;
    return a === 1
      ? "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")
      : "rgba(" + [r, g, b, a].join(", ") + ")";
  };
  U.normalize = function (input) {
    input = input && typeof input === "object" ? input : {};
    const s = U.defaults();
    ["shadow", "base", "highlight"].forEach((k) => {
      s[k] = U.format(U.color(input[k]) || U.color(s[k]));
    });
    const ranges = {
      count: [3, 32],
      hueCount: [3, 32],
      softRange: [1, 180],
      colorAmount: [0, 100],
      alphaAmount: [0, 100],
      satAmount: [0, 100],
      lightAmount: [0, 100]
    };
    Object.keys(ranges).forEach((k) => {
      if (Number.isFinite(Number(input[k]))) {
        s[k] = Math.round(clamp(Number(input[k]), ranges[k][0], ranges[k][1]));
      }
    });
    const choices = {
      space: Object.keys(U.spaces),
      path: ["short", "long", "clockwise", "counterclockwise"],
      satMode: ["natural", "hsv", "hsl"],
      lightMode: ["natural", "hsv", "hsl"]
    };
    Object.keys(choices).forEach((k) => {
      if (choices[k].includes(input[k])) {
        s[k] = input[k];
      }
    });
    ["curve", "satCurve", "lightCurve", "alphaCurve"].forEach((k) => {
      if (Object.hasOwn(U.curves, input[k])) {
        s[k] = input[k];
      }
    });
    ["includeShadow", "includeHighlight"].forEach((k) => {
      if (typeof input[k] === "boolean") {
        s[k] = input[k];
      }
    });
    return s;
  };
  U.ease = function (t, type) {
    t = clamp(t);
    switch (type) {
      case "smooth":
        return t * t * (3 - 2 * t);
      case "sineIn":
        return 1 - Math.cos((t * Math.PI) / 2);
      case "sineOut":
        return Math.sin((t * Math.PI) / 2);
      case "sineBoth":
        return (1 - Math.cos(Math.PI * t)) / 2;
      case "quadIn":
        return t * t;
      case "quadOut":
        return 1 - (1 - t) ** 2;
      case "quadBoth":
        return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      case "cubicIn":
        return t ** 3;
      case "cubicOut":
        return 1 - (1 - t) ** 3;
      case "cubicBoth":
        return t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      default:
        return t;
    }
  };
  U.toHsx = function (c, mode) {
    const r = c.r / 255,
      g = c.g / 255,
      b = c.b / 255;
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b),
      d = max - min;
    let h = 0;
    if (d) {
      h =
        max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    }
    const v = mode === "hsl" ? (max + min) / 2 : max;
    const s =
      d === 0 ? 0 : mode === "hsl" ? d / (1 - Math.abs(2 * v - 1)) : d / max;
    return { h: wrap(h * 60), s: s, v: v, a: c.a };
  };
  U.fromHsx = function (c, mode) {
    const h = wrap(c.h) / 60,
      s = clamp(c.s),
      v = clamp(c.v);
    const chroma = mode === "hsl" ? (1 - Math.abs(2 * v - 1)) * s : v * s;
    const x = chroma * (1 - Math.abs((h % 2) - 1));
    const m = v - (mode === "hsl" ? chroma / 2 : chroma);
    const rgb =
      h < 1
        ? [chroma, x, 0]
        : h < 2
          ? [x, chroma, 0]
          : h < 3
            ? [0, chroma, x]
            : h < 4
              ? [0, x, chroma]
              : h < 5
                ? [x, 0, chroma]
                : [chroma, 0, x];
    return {
      r: (rgb[0] + m) * 255,
      g: (rgb[1] + m) * 255,
      b: (rgb[2] + m) * 255,
      a: c.a
    };
  };
  const linear = (v) =>
    v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const srgb = (v) =>
    v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  // Björn Ottosson's published OKLab matrices (public-domain implementation):
  // https://bottosson.github.io/posts/oklab/ . No Aseprite/Lua code is bundled.
  U.toLab = function (c) {
    const r = linear(c.r / 255),
      g = linear(c.g / 255),
      b = linear(c.b / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return {
      l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
    };
  };
  function labLinear(c) {
    const l = (c.l + 0.3963377774 * c.a + 0.2158037573 * c.b) ** 3;
    const m = (c.l - 0.1055613458 * c.a - 0.0638541728 * c.b) ** 3;
    const s = (c.l - 0.0894841775 * c.a - 1.291485548 * c.b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
  }
  U.fromLab = function (c) {
    const fits = (rgb) => rgb.every((v) => v >= -1e-7 && v <= 1 + 1e-7);
    const lab = { ...c, l: clamp(c.l) };
    let rgb = labLinear(lab);
    if (!fits(rgb)) {
      let lo = 0,
        hi = 1;
      // Bring out-of-gamut colors into sRGB by reducing chroma, keeping L/hue.
      for (let i = 0; i < 22; i++) {
        const t = (lo + hi) / 2;
        if (fits(labLinear({ l: lab.l, a: lab.a * t, b: lab.b * t }))) {
          lo = t;
        } else {
          hi = t;
        }
      }
      rgb = labLinear({ l: lab.l, a: lab.a * lo, b: lab.b * lo });
    }
    return {
      r: srgb(clamp(rgb[0])) * 255,
      g: srgb(clamp(rgb[1])) * 255,
      b: srgb(clamp(rgb[2])) * 255,
      a: 1
    };
  };
  U.hueDelta = function (a, b, path) {
    const clockwise = wrap(b - a);
    if (path === "clockwise") {
      return clockwise;
    }
    if (path === "counterclockwise") {
      return clockwise === 0 ? 0 : clockwise - 360;
    }
    const short = clockwise > 180 ? clockwise - 360 : clockwise;
    return path === "long" ? (short >= 0 ? short - 360 : short + 360) : short;
  };
  U.interpolate = function (a, b, t, space, path) {
    t = clamp(t);
    if (t === 0) {
      return { ...a };
    }
    if (t === 1) {
      return { ...b };
    }
    let c;
    if (space === "hsv" || space === "hsl") {
      const x = U.toHsx(a, space),
        y = U.toHsx(b, space);
      if (x.s < 1e-8) {
        x.h = y.h;
      }
      if (y.s < 1e-8) {
        y.h = x.h;
      }
      c = U.fromHsx(
        {
          h: x.h + U.hueDelta(x.h, y.h, path) * t,
          s: mix(x.s, y.s, t),
          v: mix(x.v, y.v, t),
          a: 1
        },
        space
      );
    } else if (space === "oklab") {
      const x = U.toLab(a),
        y = U.toLab(b);
      c = U.fromLab({
        l: mix(x.l, y.l, t),
        a: mix(x.a, y.a, t),
        b: mix(x.b, y.b, t)
      });
    } else {
      c = {};
      ["r", "g", "b"].forEach((k) => {
        c[k] =
          space === "linear"
            ? srgb(mix(linear(a[k] / 255), linear(b[k] / 255), t)) * 255
            : mix(a[k], b[k], t);
      });
    }
    c.a = mix(a.a, b.a, t);
    return c;
  };
  U.generate = function (input) {
    const s = U.normalize(input),
      base = U.color(s.base),
      center = Math.floor(s.count / 2);
    const anchors = [U.color(s.shadow), U.color(s.highlight)];
    const rows = [
      { id: "shade", name: "Custom shade", colors: [] },
      { id: "light", name: "Lightness", colors: [] },
      { id: "value", name: "Value", colors: [] },
      { id: "saturation", name: "Saturation", colors: [] },
      { id: "soft", name: "Soft hue", colors: [] },
      { id: "hue", name: "Hue wheel", colors: [] }
    ];
    for (let i = 0; i < s.count; i++) {
      const left = i < center,
        target = anchors[left ? 0 : 1];
      const distance = left
        ? (center - i) / center
        : (i - center) / (s.count - center - 1);
      let c = U.interpolate(
        base,
        target,
        (U.ease(distance, s.curve) * s.colorAmount) / 100,
        s.space,
        s.path
      );
      if (s.satMode !== "natural") {
        const hs = U.toHsx(c, s.satMode);
        hs.s = mix(
          U.toHsx(base, s.satMode).s,
          U.toHsx(target, s.satMode).s,
          (U.ease(distance, s.satCurve) * s.satAmount) / 100
        );
        c = U.fromHsx(hs, s.satMode);
      }
      if (s.lightMode !== "natural") {
        const hs = U.toHsx(c, s.lightMode);
        hs.v = mix(
          U.toHsx(base, s.lightMode).v,
          U.toHsx(target, s.lightMode).v,
          (U.ease(distance, s.lightCurve) * s.lightAmount) / 100
        );
        c = U.fromHsx(hs, s.lightMode);
      }
      c.a = mix(
        base.a,
        target.a,
        (U.ease(distance, s.alphaCurve) * s.alphaAmount) / 100
      );
      if (
        (i !== 0 || s.includeShadow) &&
        (i !== s.count - 1 || s.includeHighlight)
      ) {
        rows[0].colors.push(U.format(c));
      }
      ["hsl", "hsv"].forEach((mode, index) => {
        const hs = U.toHsx(base, mode);
        hs.v = mix(hs.v, left ? 0 : 1, U.ease(distance, s.curve));
        rows[index + 1].colors.push(U.format(U.fromHsx(hs, mode)));
      });
      const sat = U.toHsx(base, "hsv");
      sat.s = mix(sat.s, left ? 0 : 1, U.ease(distance, s.curve));
      rows[3].colors.push(U.format(U.fromHsx(sat, "hsv")));
      const hue = U.toHsx(base, "hsv");
      hue.h += (left ? -1 : 1) * s.softRange * U.ease(distance, s.curve);
      rows[4].colors.push(U.format(U.fromHsx(hue, "hsv")));
    }
    for (let i = 0; i < s.hueCount; i++) {
      const hue = U.toHsx(base, "hsv");
      hue.h += U.ease(i / s.hueCount, s.curve) * 360;
      rows[5].colors.push(U.format(U.fromHsx(hue, "hsv")));
    }
    return rows;
  };
  U.appendUnique = function (existing, added) {
    const colors = existing.slice();
    const seen = new Set(
      existing
        .map((c) => U.color(c))
        .filter(Boolean)
        .map(U.format)
    );
    added.forEach((color) => {
      const c = U.color(color);
      if (c) {
        const normalized = U.format(c);
        if (!seen.has(normalized)) {
          seen.add(normalized);
          colors.push(normalized);
        }
      }
    });
    return colors;
  };
})();
