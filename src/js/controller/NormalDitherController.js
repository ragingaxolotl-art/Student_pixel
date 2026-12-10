(function () {
  const ns = $.namespace("pskl.controller");
  const Store = pskl.utils.PreferenceStorage;
  const geometryKey = "normal-piskel.dither-gradient.window";
  function element(tag, className, parent) {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  }
  ns.NormalDitherController = function () {
    this.header = document.querySelector(".fake-piskelapp-header");
    this.options = new ns.DitherOptionsController();
    this.panel = document.querySelector("#dither-gradient-panel");
  };
  const p = ns.NormalDitherController.prototype;
  p.init = function () {
    this.header.classList.add("normal-dither-header");
    document.body.classList.add("normal-dither-enabled");
    const controls = this.options.root.querySelector(".dither-controls");
    const sizeLabel = element(
      "label",
      "dither-field normal-dither-size",
      controls
    );
    sizeLabel.append("Size");
    this.size = element("input", "", sizeLabel);
    this.size.type = "number";
    this.size.min = this.size.step = "1";
    this.size.max = "32";
    this.size.required = true;
    this.size.setAttribute("aria-label", "Dither brush size (pixels)");
    this.size.addEventListener("input", () => {
      const value = Number(this.size.value);
      const valid =
        this.size.value !== "" &&
        this.size.validity.valid &&
        Number.isInteger(value);
      this.size.setAttribute("aria-invalid", String(!valid));
      if (valid) {
        pskl.app.penSizeService.setPenSize(value);
      }
    });
    this.size.addEventListener("blur", () => this.render());
    const opacityLabel = element(
      "label",
      "dither-field normal-dither-opacity",
      controls
    );
    opacityLabel.append("Opacity");
    const row = element("span", "normal-dither-opacity-row", opacityLabel);
    this.opacity = element("input", "", row);
    this.opacity.type = "range";
    this.opacity.min = "0";
    this.opacity.max = "100";
    this.opacity.step = "1";
    this.opacity.setAttribute("aria-label", "Dither paint opacity");
    this.opacityValue = element("output", "", row);
    this.opacity.addEventListener("input", () => {
      pskl.UserSettings.set(
        pskl.UserSettings.BRUSH_OPACITY,
        Number(this.opacity.value)
      );
    });
    this.options.init();
    this.options.gradientController.button.addEventListener("click", () => {
      this.options.collapse_();
    });
    this.initWindow();
    $.subscribe(Events.TOOL_SELECTED, () => this.render());
    $.subscribe(Events.PEN_SIZE_CHANGED, () => this.render());
    $.subscribe(Events.USER_SETTINGS_CHANGED, (_event, key) => {
      if (
        [
          pskl.UserSettings.DITHER_SETTINGS,
          pskl.UserSettings.BRUSH_OPACITY
        ].includes(key)
      ) {
        this.render();
      }
    });
    this.render();
  };
  p.render = function () {
    const active =
      pskl.app.toolController.currentSelectedTool.toolId === "tool-dithering";
    this.header.classList.toggle("normal-dither-active", active);
    this.size.disabled = this.options.settings.paint === "bucket";
    this.size.value = pskl.app.penSizeService.getPenSize();
    this.size.removeAttribute("aria-invalid");
    const opacity = Number(
      pskl.UserSettings.get(pskl.UserSettings.BRUSH_OPACITY)
    );
    this.opacity.value = Number.isFinite(opacity)
      ? Math.max(0, Math.min(100, opacity))
      : 100;
    this.opacityValue.textContent = this.opacity.value + "%";
  };
  p.initWindow = function () {
    this.panel.classList.add("normal-dither-gradient");
    const title = this.panel.querySelector("h3");
    title.replaceChildren();
    const move = element("button", "normal-dither-move", title);
    move.type = "button";
    move.textContent = "Dither gradient";
    move.setAttribute("aria-label", "Move Dither gradient settings");
    move.title =
      "Drag or use arrows to move; Alt+arrows resize. Shift uses larger steps.";
    const close = element("button", "normal-dither-close", title);
    close.type = "button";
    close.textContent = "×";
    close.dataset.gradientAction = "close";
    close.setAttribute("aria-label", "Close Dither gradient settings");
    this.geometry = Store.read(geometryKey) || {
      y: 48,
      width: 300,
      height: 440
    };
    // The Normal iframe starts hidden, before its viewport has its final size.
    // Place the window when opened so startup cannot shrink its saved geometry.
    this.visibilityObserver = new MutationObserver(() => {
      if (this.windowVisible()) {
        this.place(this.geometry);
      }
    });
    this.visibilityObserver.observe(this.panel, {
      attributes: true,
      attributeFilter: ["hidden"]
    });
    move.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      event.preventDefault();
      move.focus({ preventScroll: true });
      if (this.cancelGesture) {
        this.cancelGesture();
      }
      const start = { ...this.geometry },
        x = event.clientX,
        y = event.clientY;
      const id = event.pointerId;
      move.setPointerCapture(id);
      const drag = (e) => {
        if (e.pointerId === id) {
          this.place({
            ...start,
            x: start.x + e.clientX - x,
            y: start.y + e.clientY - y
          });
        }
      };
      const cleanup = () => {
        move.removeEventListener("pointermove", drag);
        move.removeEventListener("pointerup", finish);
        move.removeEventListener("pointercancel", cancel);
        if (move.hasPointerCapture(id)) {
          move.releasePointerCapture(id);
        }
        this.cancelGesture = null;
      };
      const finish = () => {
        cleanup();
        this.saveGeometry();
      };
      const cancel = () => {
        cleanup();
        this.place(start);
        this.saveGeometry();
      };
      this.cancelGesture = cancel;
      move.addEventListener("pointermove", drag);
      move.addEventListener("pointerup", finish);
      move.addEventListener("pointercancel", cancel);
    });
    move.addEventListener("keydown", (event) => {
      const delta = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      }[event.key];
      if (!delta) {
        return;
      }
      event.preventDefault();
      const step = event.shiftKey ? 40 : 10,
        g = { ...this.geometry };
      if (event.altKey) {
        g.width += delta[0] * step;
        g.height += delta[1] * step;
      } else {
        g.x += delta[0] * step;
        g.y += delta[1] * step;
      }
      this.place(g);
      this.saveGeometry();
    });
    this.panel.addEventListener("click", (event) => {
      if (event.target.closest('[data-gradient-action="close"]')) {
        if (this.cancelGesture) {
          this.cancelGesture();
        }
        const button = this.options.gradientController.button;
        const target = button.getClientRects().length
          ? button
          : this.options.root.querySelector(".dither-compact");
        target.focus({ preventScroll: true });
      }
    });
    this.panel.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        if (this.cancelGesture) {
          this.cancelGesture();
        } else {
          close.click();
        }
      }
    });
    this.resizeObserver = new ResizeObserver(() => {
      if (!this.windowVisible()) {
        return;
      }
      const box = this.panel.getBoundingClientRect();
      if (!box.width || !box.height) {
        return;
      }
      if (
        Math.abs(box.width - this.geometry.width) < 0.5 &&
        Math.abs(box.height - this.geometry.height) < 0.5
      ) {
        return;
      }
      this.place({ ...this.geometry, width: box.width, height: box.height });
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.saveGeometry(), 150);
    });
    this.resizeObserver.observe(this.panel);
    window.addEventListener("resize", () => {
      if (this.windowVisible()) {
        this.place(this.geometry);
      }
    });
  };
  p.windowVisible = function () {
    const frame = window.frameElement;
    return (
      !this.panel.hidden &&
      innerWidth > 16 &&
      innerHeight > 56 &&
      (!frame || frame.getClientRects().length > 0)
    );
  };
  p.place = function (g) {
    const number = (key, fallback) =>
      Number.isFinite(Number(g[key])) ? Number(g[key]) : fallback;
    const maxWidth = Math.max(60, innerWidth - 16),
      maxHeight = Math.max(60, innerHeight - 56);
    const width = Math.max(
      Math.min(240, maxWidth),
      Math.min(maxWidth, number("width", 300))
    );
    const height = Math.max(
      Math.min(220, maxHeight),
      Math.min(maxHeight, number("height", 440))
    );
    const side = document
      .querySelector(".right-column")
      .getBoundingClientRect();
    const defaultX =
      side.left > width + 24 ? side.left - width - 12 : innerWidth - width - 8;
    this.geometry = {
      x: Math.max(8, Math.min(innerWidth - width - 8, number("x", defaultX))),
      y: Math.max(48, Math.min(innerHeight - height - 8, number("y", 48))),
      width: width,
      height: height
    };
    Object.assign(this.panel.style, {
      left: this.geometry.x + "px",
      top: this.geometry.y + "px",
      width: width + "px",
      height: height + "px"
    });
  };
  p.saveGeometry = function () {
    clearTimeout(this.saveTimer);
    Store.write(geometryKey, this.geometry);
  };
})();
