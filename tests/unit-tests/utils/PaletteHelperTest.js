describe("Palette Helper color math", function () {
  const U = pskl.utils.PaletteHelperUtils;
  it("matches the published OKLab red and neutral reference values", function () {
    const red = U.toLab({ r: 255, g: 0, b: 0, a: 1 });
    expect(red.l).toBeCloseTo(0.62795536, 6);
    expect(red.a).toBeCloseTo(0.22486306, 6);
    expect(red.b).toBeCloseTo(0.1258463, 6);
    const white = U.toLab({ r: 255, g: 255, b: 255, a: 1 });
    expect(white.l).toBeCloseTo(1, 6); expect(white.a).toBeCloseTo(0, 6); expect(white.b).toBeCloseTo(0, 6);
  });
  it("round-trips sRGB through OKLab, HSV and HSL without changing colors", function () {
    ["#000000", "#ffffff", "#ff0000", "#00ff00", "#0000ff", "#87a021", "#7f7f7f", "#010203"].forEach(function (hex) {
      const c = U.color(hex), converted = [U.fromLab(U.toLab(c)), U.fromHsx(U.toHsx(c, "hsv"), "hsv"), U.fromHsx(U.toHsx(c, "hsl"), "hsl")];
      converted.forEach(function (r) { ["r", "g", "b"].forEach(function (k) { expect(Math.abs(r[k] - c[k])).toBeLessThan(0.002); expect(Math.round(r[k])).toBe(c[k]); }); });
    });
  });
  it("distinguishes RGB, linear light, HSV routes and OKLab", function () {
    const r = U.color("#ff0000"), b = U.color("#0000ff");
    expect(U.format(U.interpolate(r, b, 0.5, "rgb", "short"))).toBe("#800080");
    expect(U.format(U.interpolate(r, b, 0.5, "linear", "short"))).toBe("#bc00bc");
    expect(U.format(U.interpolate(r, b, 0.5, "hsv", "short"))).toBe("#ff00ff");
    expect(U.format(U.interpolate(r, b, 0.5, "hsv", "long"))).toBe("#00ff00");
    expect(U.format(U.interpolate(r, b, 0.5, "oklab", "short"))).toBe("#8c53a2");
  });
  it("takes the short route across hue zero and borrows hue at gray endpoints", function () {
    expect(U.hueDelta(350, 10, "short")).toBe(20);
    expect(U.hueDelta(350, 10, "counterclockwise")).toBe(-340);
    const gray = U.color("#808080"), blue = U.color("#0000ff");
    const c = U.toHsx(U.interpolate(gray, blue, 0.5, "hsv", "short"), "hsv");
    expect(c.h).toBeCloseTo(240, 5);
  });
  it("keeps the exact anchors and alpha for even and odd ramp sizes", function () {
    for (let count = 3; count <= 32; count++) {
      const s = { ...U.defaults(), count: count, shadow: "rgba(12, 24, 36, 0.2)", base: "rgba(60, 90, 120, 0.5)", highlight: "rgba(240, 225, 210, 0.9)" };
      Object.keys(U.spaces).forEach(function (space) {
        const colors = U.generate({ ...s, space: space })[0].colors;
        expect(colors.length).toBe(count);
        expect(colors[0]).toBe(s.shadow);
        expect(colors[Math.floor(count / 2)]).toBe(s.base);
        expect(colors[count - 1]).toBe(s.highlight);
      });
    }
  });
  it("uses different definitions for lightness, value and saturation", function () {
    const rows = U.generate({ ...U.defaults("#804020"), count: 5 });
    expect(rows[1].colors[0]).toBe("#000000"); expect(rows[1].colors[4]).toBe("#ffffff");
    expect(rows[2].colors[4]).toBe("#ff8040");
    expect(rows[3].colors[0]).toBe("#808080"); expect(rows[3].colors[4]).toBe("#802b00");
    expect(new Set(U.generate({ ...U.defaults("#ff0000"), hueCount: 12 })[5].colors).size).toBe(12);
  });
  it("keeps all easing functions monotonic and their endpoints fixed", function () {
    Object.keys(U.curves).forEach(function (curve) {
      expect(U.ease(0, curve)).toBeCloseTo(0, 8); expect(U.ease(1, curve)).toBeCloseTo(1, 8);
      let last = -1;
      for (let i = 0; i <= 100; i++) { const n = U.ease(i / 100, curve); expect(n).toBeGreaterThanOrEqual(last); last = n; }
    });
  });
  it("generates finite in-gamut colors for every space, curve and count", function () {
    Object.keys(U.spaces).forEach(function (space) {
      Object.keys(U.curves).forEach(function (curve) {
        for (let count = 3; count <= 32; count++) {
          U.generate({ ...U.defaults("#00ffec"), shadow: "#ff00c8", highlight: "#ffff00", space: space, curve: curve, count: count }).forEach(function (row) {
            row.colors.forEach(function (css) { const c = U.color(css); expect(c).not.toBeNull(); expect([c.r, c.g, c.b, c.a].every(Number.isFinite)).toBe(true); });
          });
        }
      });
    });
  });
  it("honors channel corrections, opacity reach and endpoint exclusion", function () {
    const s = { ...U.defaults(), count: 9, colorAmount: 0, alphaAmount: 0 };
    expect(new Set(U.generate(s)[0].colors).size).toBe(1);
    const corrections = U.generate({ ...s, satMode: "hsv", lightMode: "hsl" })[0].colors;
    expect(new Set(corrections).size).toBeGreaterThan(1);
    expect(U.generate({ ...s, includeShadow: false, includeHighlight: false })[0].colors.length).toBe(7);
  });
  it("clamps damaged settings and preserves existing duplicate palette entries", function () {
    const s = U.normalize({ count: 999, hueCount: -1, space: "bad", curve: "nope", base: "invalid", softRange: Infinity });
    expect(s.count).toBe(32); expect(s.hueCount).toBe(3); expect(s.space).toBe("oklab"); expect(U.color(s.base)).not.toBeNull();
    const before = ["#123456", "#123456", "rgba(18, 52, 86, 0.5)"];
    expect(U.appendUnique(before, ["rgb(18, 52, 86)", "rgba(18, 52, 86, 0.5)", "#ffffff"])).toEqual(before.concat(["#ffffff"]));
    expect(before.length).toBe(3);
  });
});
