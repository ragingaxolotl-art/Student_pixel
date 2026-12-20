(function () {
  const p = pskl.controller.dialogs.EdgeDitherDialogController.prototype;
  const engine = pskl.utils.EdgeDither;

  function parseHex(value) {
    const text = value.trim().replace(/^#/, "");
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(text)) {
      return null;
    }
    return parseInt(
      (text.length === 6 ? text + "FF" : text).match(/../g).reverse().join(""),
      16
    );
  }

  p.useGradient = function () {
    this.fields.pattern.value = "custom";
    this.view = "result";
    this.update();
  };

  p.resetGradient = function () {
    this.stops = [{ at: 0 }, { at: 100 }];
    this.stopIndex = 0;
  };

  p.stopColor = function (index) {
    const stop = this.stops[index];
    return (
      stop.color ??
      (index === 0 ? (this.pair.a ?? 0xff000000) : (this.pair.b ?? 0xffffffff))
    );
  };

  p.insertStop = function (at) {
    const stops = this.stops;
    if (stops.length >= 8) {
      return;
    }
    if (at === undefined) {
      let widest = 0;
      for (let i = 1; i < stops.length; i++) {
        const gap = stops[i].at - stops[i - 1].at;
        if (gap > widest) {
          widest = gap;
          at = stops[i - 1].at + Math.floor(gap / 2);
        }
      }
    }
    if (at <= 0 || at >= 100 || stops.some((stop) => stop.at === at)) {
      return;
    }
    const i = stops.findIndex((stop) => stop.at > at);
    const t = (at - stops[i - 1].at) / (stops[i].at - stops[i - 1].at);
    const a = this.stopColor(i - 1),
      b = this.stopColor(i);
    let color = 0;
    for (const shift of [0, 8, 16, 24]) {
      color |=
        Math.round(
          ((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t
        ) << shift;
    }
    stops.splice(i, 0, { at, color: color >>> 0 });
    this.stopIndex = i;
    this.useGradient();
  };

  p.moveStop = function (at) {
    const i = this.stopIndex,
      s = this.stops;
    if (!i || i === s.length - 1 || !Number.isFinite(at)) {
      return;
    }
    s[i].at = Math.max(
      s[i - 1].at + 1,
      Math.min(s[i + 1].at - 1, Math.round(at))
    );
    this.useGradient();
  };

  p.refreshGradient = function () {
    const { stops, stopIndex: i, ramp } = this;
    const active = this.fields.pattern.value === "custom";
    const end = i === 0 || i === stops.length - 1;
    this.root
      .querySelector("[data-edit-gradient]")
      .setAttribute("aria-pressed", active);
    this.root.querySelector("[data-stop-add]").disabled = stops.length >= 8;
    this.root.querySelector(".edge-stop-options").hidden = !active;
    this.root.querySelector("[data-stop-remove]").disabled = end;
    const hex = this.hex(this.stopColor(i));
    this.stopChooser.value = hex.slice(0, 7);
    this.stopHex.value = hex;
    this.stopPosition.value = stops[i].at;
    this.stopPosition.disabled = end;
    this.stopPosition.min = end ? 0 : stops[i - 1].at + 1;
    this.stopPosition.max = end ? 100 : stops[i + 1].at - 1;

    // Reuse the edge sampler so the strip shows the same pixel pattern.
    const { width: w, height: h } = this.swatch;
    const pixels = new Uint32Array(w * h);
    const threshold = engine.threshold({
      matrix: Number(this.fields.matrix.value)
    });
    const a = this.stopColor(0),
      b = this.stopColor(stops.length - 1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        pixels[y * w + x] = engine.gradientColor(
          stops,
          a,
          b,
          x / (w - 1),
          threshold(x, y)
        );
      }
    }
    pskl.utils.PixelPreview.paint(this.swatch, pixels);
    ramp.style.backgroundImage = "url(" + this.swatch.toDataURL() + ")";
    if (ramp.children.length !== stops.length) {
      ramp.replaceChildren();
      for (let j = 0; j < stops.length; j++) {
        const handle = document.createElement("button");
        handle.dataset.stop = j;
        handle.setAttribute("aria-label", "Color stop " + (j + 1));
        ramp.append(handle);
      }
    }
    stops.forEach((stop, j) => {
      const button = ramp.children[j];
      button.style.backgroundColor = this.hex(this.stopColor(j));
      button.style.left = stop.at + "%";
      button.setAttribute("aria-pressed", active && i === j);
      button.title = this.hex(this.stopColor(j)) + " · " + stop.at + "%";
    });
  };

  p.bindGradient = function () {
    const root = this.root;
    this.resetGradient();
    const ramp = (this.ramp = root.querySelector(".edge-ramp"));
    this.swatch = document.createElement("canvas");
    this.swatch.width = 192;
    this.swatch.height = 10;
    this.stopHex = root.querySelector('.edge-stop-options input[type="text"]');
    this.stopPosition = root.querySelector(
      '.edge-stop-options input[type="number"]'
    );
    this.stopChooser = root.querySelector(
      '.edge-stop-options input[type="color"]'
    );
    this.addEventListener(
      root.querySelector("[data-edit-gradient]"),
      "click",
      this.useGradient
    );
    this.addEventListener(root.querySelector("[data-stop-add]"), "click", () =>
      this.insertStop()
    );
    this.addEventListener(
      root.querySelector("[data-stop-remove]"),
      "click",
      () => {
        this.stops.splice(this.stopIndex, 1);
        this.stopIndex--;
        this.useGradient();
      }
    );
    this.addEventListener(
      root.querySelector("[data-stop-reset]"),
      "click",
      () => {
        this.resetGradient();
        this.update();
      }
    );
    this.addEventListener(this.stopChooser, "input", () => {
      this.stops[this.stopIndex].color = parseHex(this.stopChooser.value);
      this.useGradient();
    });
    this.addEventListener(this.stopHex, "change", () => {
      const color = parseHex(this.stopHex.value);
      if (color !== null) {
        this.stops[this.stopIndex].color = color;
      }
      this.useGradient();
    });
    this.addEventListener(this.stopPosition, "change", () =>
      this.moveStop(Number(this.stopPosition.value))
    );
    for (const input of [this.stopPosition, this.stopHex]) {
      this.addEventListener(input, "keydown", (e) => {
        if (e.key === "Enter") {
          input.blur();
        }
      });
    }
    const percent = (e) => {
      const rect = ramp.getBoundingClientRect();
      return Math.round(((e.clientX - rect.left) * 100) / rect.width);
    };
    this.addEventListener(ramp, "click", (e) => {
      if (e.target === ramp) {
        this.insertStop(percent(e));
      } else {
        this.stopIndex = Number(e.target.dataset.stop);
        this.useGradient();
      }
    });
    this.addEventListener(ramp, "pointerdown", (e) => {
      if (e.target === ramp || e.button !== 0) {
        return;
      }
      this.stopIndex = Number(e.target.dataset.stop);
      e.target.setPointerCapture(e.pointerId);
      this.useGradient();
    });
    this.addEventListener(ramp, "pointermove", (e) => {
      if (e.target !== ramp && e.target.hasPointerCapture(e.pointerId)) {
        this.moveStop(percent(e));
      }
    });
    this.addEventListener(ramp, "keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        this.stopIndex = Number(e.target.dataset.stop);
        this.moveStop(
          this.stops[this.stopIndex].at + (e.key === "ArrowRight" ? 1 : -1)
        );
      }
    });
  };
})();
