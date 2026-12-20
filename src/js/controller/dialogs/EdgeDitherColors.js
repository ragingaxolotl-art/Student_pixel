(function () {
  const p = pskl.controller.dialogs.EdgeDitherDialogController.prototype;
  const dropper =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M14 8l4-4a2 2 0 1 1 3 3l-4 4M11 6l7 7M12 8 4 16l-1 5 5-1 8-8z"/></svg>';

  p.useDominant = function () {
    const palette = this.analysis.palette;
    this.pair = { a: palette[0]?.color, b: (palette[1] || palette[0])?.color };
  };

  p.refreshColors = function () {
    for (const button of this.colorButtons) {
      const color = this.pair[button.dataset.color];
      button.querySelector("i").style.backgroundColor = this.hex(color);
      button.querySelector("span").textContent =
        this.paletteText.get(color) || "";
    }
  };

  p.highlight = function (color) {
    const glow = this.glow;
    if (color === undefined) {
      glow.hidden = true;
      this.highlighted = undefined;
      return;
    }
    if (this.highlighted === color) {
      return;
    }
    this.highlighted = color;
    const { source, w, h, bounds } = this.analysis;
    const mask = new Uint32Array(w * h);
    const inverse = (color ^ 0x00ffffff) | 0xff000000;
    for (let i = 0; i < source.length; i++) {
      if (source[i] === color && (!bounds.mask || bounds.mask[i])) {
        mask[i] = inverse;
      }
    }
    pskl.utils.PixelPreview.paint(this.maskCanvas, mask);
    glow.style.backgroundImage = "url(" + this.maskCanvas.toDataURL() + ")";
    glow.style.color = this.hex(inverse);
    glow.hidden = false;
    this.placeGlow();
  };

  p.placeGlow = function () {
    if (this.glow.hidden) {
      return;
    }
    const c = this.canvas;
    Object.assign(this.glow.style, {
      left: c.offsetLeft + "px",
      top: c.offsetTop + "px",
      width: c.offsetWidth + "px",
      height: c.offsetHeight + "px"
    });
  };

  p.focusOption = function (index, scroll = false) {
    const items = this.menu.children;
    this.activeIndex = Math.max(0, Math.min(items.length - 1, index));
    const row = items[this.activeIndex];
    this.menu.querySelector(".current")?.classList.remove("current");
    row.classList.add("current");
    this.openColor.setAttribute("aria-activedescendant", row.id);
    if (scroll) {
      row.scrollIntoView({ block: "nearest" });
    }
    this.highlight(this.analysis.palette[this.activeIndex].color);
  };

  p.closeColors = function () {
    if (!this.openColor) {
      return;
    }
    this.openColor.setAttribute("aria-expanded", "false");
    this.openColor.removeAttribute("aria-activedescendant");
    this.openColor = null;
    this.menu.hidden = true;
    this.highlight();
  };

  p.showColors = function (button) {
    this.closeColors();
    this.openColor = button;
    button.focus({ preventScroll: true });
    const menu = this.menu;
    const value = this.pair[button.dataset.color];
    button.setAttribute("aria-expanded", "true");
    const index = this.analysis.palette.findIndex(
      (entry) => entry.color === value
    );
    menu
      .querySelector("[aria-selected=true]")
      ?.setAttribute("aria-selected", "false");
    menu.children[index].setAttribute("aria-selected", "true");
    const box = button.getBoundingClientRect(),
      root = this.root.getBoundingClientRect();
    const above = box.top - root.top,
      below = root.bottom - box.bottom;
    const up = below < 210 && above > below;
    Object.assign(menu.style, {
      left: box.left - root.left + "px",
      width: box.width + "px",
      top: up ? "auto" : above + box.height + 3 + "px",
      bottom: up ? below + box.height + 3 + "px" : "auto",
      maxHeight: Math.min(272, (up ? above : below) - 8) + "px"
    });
    menu.hidden = false;
    this.focusOption(index, true);
  };

  p.pickColor = function (target, color) {
    this.closeColors();
    this.sampleMode(null);
    if (target === "stop") {
      this.stops[this.stopIndex].color = color;
      this.useGradient();
    } else {
      this.pair[target] = color;
      this.fields.mode.value = "custom";
      this.update();
    }
  };

  p.sampleMode = function (target) {
    this.sampling = target;
    for (const b of this.root.querySelectorAll("[data-pick]")) {
      b.setAttribute("aria-pressed", b.dataset.pick === target);
    }
    this.canvas.style.cursor = target ? "crosshair" : "";
    this.stats.textContent = target
      ? "Click a color in the original artwork. Esc cancels."
      : this.summaryText;
    this.highlight();
    this.paint();
  };

  p.bindColors = function () {
    this.useDominant();
    const { root, canvas, analysis } = this;
    this.stats = root.querySelector("[data-stats]");
    this.summaryText = this.stats.textContent;
    this.maskCanvas = document.createElement("canvas");
    this.maskCanvas.width = analysis.w;
    this.maskCanvas.height = analysis.h;
    this.glow = root.querySelector(".edge-glow");
    const observer = new ResizeObserver(() => this.placeGlow());
    observer.observe(canvas);
    observer.observe(canvas.parentNode);
    const destroy = this.destroy;
    this.destroy = function () {
      observer.disconnect();
      destroy.call(this);
    };

    this.colorButtons = root.querySelectorAll("[data-color]");
    const menu = (this.menu = root.querySelector("#edge-palette"));
    this.paletteText = new Map();
    const rows = document.createDocumentFragment();
    analysis.palette.forEach(({ color, count }, i) => {
      const row = document.createElement("div");
      row.id = "edge-option-" + i;
      row.setAttribute("role", "option");
      row.dataset.index = i;
      const chip = document.createElement("i");
      chip.style.backgroundColor = this.hex(color);
      const text = this.hex(color) + " · " + count + " px";
      this.paletteText.set(color, text);
      row.append(chip, text);
      rows.append(row);
    });
    menu.append(rows);

    for (const button of this.colorButtons) {
      const key = button.dataset.color;
      this.addEventListener(button, "click", () => {
        if (this.openColor === button) {
          this.closeColors();
        } else {
          this.showColors(button);
        }
      });
      this.addEventListener(button, "pointerenter", () => {
        if (!this.openColor && !this.sampling) {
          this.highlight(this.pair[key]);
        }
      });
      this.addEventListener(button, "pointerleave", () => {
        if (!this.openColor) {
          this.highlight();
        }
      });
      this.addEventListener(button, "keydown", (e) => {
        if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          if (!this.openColor) {
            this.showColors(button);
          }
          const index =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? analysis.palette.length - 1
                : this.activeIndex + (e.key === "ArrowDown" ? 1 : -1);
          this.focusOption(index, true);
        } else if (this.openColor && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          this.pickColor(key, analysis.palette[this.activeIndex].color);
        } else if (e.key === "Tab") {
          this.closeColors();
        }
      });
    }
    this.addEventListener(menu, "pointermove", (e) => {
      const row = e.target.closest("[role=option]");
      if (row) {
        this.focusOption(Number(row.dataset.index));
      }
    });
    this.addEventListener(menu, "pointerdown", (e) => e.preventDefault());
    this.addEventListener(menu, "click", (e) => {
      const row = e.target.closest("[role=option]");
      if (row) {
        this.pickColor(
          this.openColor.dataset.color,
          analysis.palette[row.dataset.index].color
        );
      }
    });
    this.addEventListener(root, "pointerdown", (e) => {
      if (!menu.contains(e.target) && !this.openColor?.contains(e.target)) {
        this.closeColors();
      }
      if (
        this.sampling &&
        e.target !== canvas &&
        !e.target.closest("[data-pick]")
      ) {
        this.sampleMode(null);
      }
    });
    const cancelPicking = (e) => {
      if (e.key === "Escape" && (this.sampling || this.openColor)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        this.closeColors();
        this.sampleMode(null);
      }
    };
    this.addEventListener(root.querySelector("form"), "keydown", cancelPicking);
    this.addEventListener(
      root.querySelector(".pixel-viewer"),
      "keydown",
      cancelPicking
    );
    this.addEventListener(
      root.querySelector("form"),
      "scroll",
      this.closeColors
    );
    this.addEventListener(window, "resize", this.closeColors);

    for (const b of root.querySelectorAll("[data-pick]")) {
      b.innerHTML = dropper;
      this.addEventListener(b, "click", () => {
        this.closeColors();
        b.focus({ preventScroll: true });
        this.sampleMode(
          this.sampling === b.dataset.pick ? null : b.dataset.pick
        );
      });
    }
    const sample = (e) => {
      const box = canvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - box.left) * analysis.w) / box.width);
      const y = Math.floor(((e.clientY - box.top) * analysis.h) / box.height);
      const i = y * analysis.w + x,
        color = analysis.source[i];
      if (
        !(color >>> 24) ||
        (analysis.bounds.mask && !analysis.bounds.mask[i])
      ) {
        return;
      }
      return color;
    };
    this.addEventListener(canvas, "pointermove", (e) => {
      if (!this.sampling) {
        return;
      }
      const color = sample(e);
      this.highlight(color);
      this.stats.textContent =
        color === undefined
          ? "Pick a painted pixel in the working area."
          : this.hex(color) + " · Click to sample";
    });
    this.addEventListener(canvas, "pointerleave", () => {
      if (this.sampling) {
        this.highlight();
      }
    });
    this.addEventListener(canvas, "click", (e) => {
      if (!this.sampling) {
        return;
      }
      const color = sample(e);
      if (color !== undefined) {
        this.pickColor(this.sampling, color);
      }
    });
  };
})();
