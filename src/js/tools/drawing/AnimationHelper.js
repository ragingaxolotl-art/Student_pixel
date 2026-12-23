(function () {
  const ns = $.namespace("pskl.tools.drawing");
  const Base = ns.selection.BaseSelect;
  const tips = {
    select: "Brush over parts, then choose an effect.",
    subtract: "Brush to remove parts from your selection.",
    smear: "Drag from the selection to pull its colors.",
    squish: "Drag down to squash the selection.",
    stretch: "Drag to stretch the selection.",
    afterimage: "Drag to aim. Colors run from nearest to farthest."
  };
  ns.AnimationHelper = function () {
    Base.call(this);
    this.toolId = "tool-animation";
    this.helpText = "Animation Helper";
    this.tooltipDescriptors = [
      {
        description:
          "Select parts, then drag to squish, stretch, smear or make afterimages."
      }
    ];
    this.effect = "smear";
    this.action = "select";
    this.root = document.querySelector("#animation-options");
    this.field = (key) => this.root.querySelector("[data-" + key + "]");
    this.inks = ["#35e7ff", "#ae83ff", "#ff5cac", "#ff9352", "#fff089"].map(
      (value, i) => {
        const input = document.createElement("input");
        input.type = "color";
        input.value = value;
        input.title = "Copy " + (i + 1) + " color";
        input.setAttribute("aria-label", input.title);
        this.field("inks").appendChild(input);
        return input;
      }
    );
    this.root.addEventListener("click", (e) => {
      const { action, effect } = e.target.dataset;
      if (action === "clear") {
        this.commitSelection();
        return;
      }
      if (effect) {
        this.effect = effect;
        this.action = this.hasSelection ? effect : "select";
      } else if (action) {
        this.action = action;
      } else {
        return;
      }
      this.renderOptions();
      if (effect && !this.hasSelection) {
        this.field("hint").textContent =
          "Select pixels first, then click " +
          e.target.textContent.trim() +
          ".";
      }
    });
    this.field("count").addEventListener("change", () => this.renderOptions());
    this.field("distance").addEventListener("change", () => {
      this.field("distance").value = this.distance();
    });
    $.subscribe(Events.TOOL_SELECTED, (_, tool) => {
      this.drag = null;
      this.root.hidden = tool !== this;
      if (tool === this) {
        this.action = pskl.app.selectionManager.currentSelection?.pixels.length
          ? this.effect
          : "select";
        this.renderOptions();
      }
    });
    $.subscribe(Events.SELECTION_DISMISSED, () => {
      this.drag = null;
      this.action = "select";
      if (!this.root.hidden) {
        this.renderOptions();
      }
    });
    $.subscribe(Events.PISKEL_RESET, () => this.cancel());
    window.addEventListener("blur", () => this.cancel());
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && this.drag) {
          e.stopPropagation();
          this.cancel();
        }
      },
      true
    );
  };
  pskl.utils.inherit(ns.AnimationHelper, Base);
  const proto = ns.AnimationHelper.prototype;
  proto.distance = function () {
    return Math.min(
      999,
      Math.max(1, Math.round(Number(this.field("distance").value) || 1))
    );
  };
  proto.brushing = function () {
    return this.action === "select" || this.action === "subtract";
  };
  proto.renderOptions = function () {
    this.root.querySelectorAll("button").forEach((b) => {
      if (b.dataset.action !== "clear") {
        b.setAttribute(
          "aria-pressed",
          String((b.dataset.action || b.dataset.effect) === this.action)
        );
      }
    });
    this.root.querySelectorAll("[data-setting-for]").forEach((el) => {
      el.hidden =
        el.dataset.settingFor !== (this.brushing() ? "brush" : this.action);
    });
    this.inks.forEach(
      (el, i) => (el.hidden = i >= Number(this.field("count").value))
    );
    this.field("hint").textContent = tips[this.action];
  };
  proto.moveUnactiveToolAt = function () {};
  proto.cancel = function () {
    if (!this.drag) {
      return;
    }
    this.drag = null;
    this.selectionBase_ = null;
    const overlay = pskl.app.drawingController.overlayFrame;
    overlay.clear();
    if (this.hasSelection) {
      this.drawSelectionOnOverlay_(overlay);
    }
  };
  proto.previewFor = function (frame) {
    return this.drag?.frame === frame && this.drag.version === frame.version
      ? this.drag.preview
      : null;
  };
  function editable() {
    const c = pskl.app.piskelController,
      layer = c.getCurrentLayer(),
      g = pskl.utils.LayerGroupUtils;
    return (
      !layer.isLocked() &&
      !layer.rowState.hidden &&
      !g.isGroup(layer) &&
      !g
        .ancestors(c.getLayers(), layer)
        .some((parent) => parent.rowState.hidden || parent.rowState.locked)
    );
  }
  proto.applyToolAt = function (x, y, frame, overlay, event) {
    if (!frame.containsPixel(x, y) || !editable()) {
      return;
    }
    const pixels = pskl.app.selectionManager.currentSelection?.pixels || [];
    this.drag = { frame, version: frame.version, x, y };
    if (this.brushing()) {
      this.selectionBase_ = pixels.slice();
      this.selectionOperation_ =
        this.action === "subtract" || event.ctrlKey || event.metaKey
          ? "subtract"
          : "add";
      this.drag.brush = new Map();
      this.moveToolAt(x, y, frame, overlay);
      return;
    }
    const points = pixels
      .filter((p) => frame.containsPixel(p.col, p.row))
      .map((p) => ({
        col: p.col,
        row: p.row,
        color: frame.getPixel(p.col, p.row)
      }))
      .filter((p) => p.color >>> 24);
    if (!points.length || !this.isInSelection(x, y)) {
      this.drag = null;
      $.publish(Events.SHOW_NOTIFICATION, [
        {
          content: points.length
            ? "Start dragging inside the selection."
            : "Select painted pixels on this layer first."
        }
      ]);
      return;
    }
    this.drag.points = points;
    this.drag.options = {
      effect: this.action,
      variation: Number(this.field("variation").value) / 100,
      distance: this.distance(),
      colors: this.inks
        .filter((el) => !el.hidden)
        .map((el) => pskl.utils.colorToInt(el.value))
    };
    overlay.clear();
  };
  proto.moveToolAt = function (x, y, frame, overlay) {
    const d = this.drag;
    if (!d) {
      return;
    }
    if (d.frame !== frame || d.version !== frame.version) {
      this.cancel();
      return;
    }
    if (d.brush) {
      const r = (Number(this.field("brush").value) - 1) / 2;
      for (const point of pskl.PixelUtils.getLinePixels(d.x, x, d.y, y)) {
        for (let row = point.row - r; row <= point.row + r; row++) {
          for (let col = point.col - r; col <= point.col + r; col++) {
            if (
              frame.containsPixel(col, row) &&
              frame.getPixel(col, row) >>> 24
            ) {
              d.brush.set(row * frame.width + col, { col, row });
            }
          }
        }
      }
      d.x = x;
      d.y = y;
      this.updateSelection_(
        new pskl.selection.ShapeSelection(Array.from(d.brush.values())),
        frame,
        overlay
      );
    } else {
      if (d.lastX === x && d.lastY === y) {
        return;
      }
      d.lastX = x;
      d.lastY = y;
      d.preview = pskl.model.Frame.fromPixelGrid(
        ns.animationPixels(frame, d.points, x - d.x, y - d.y, d.options),
        frame.width,
        frame.height
      );
    }
  };
  proto.releaseToolAt = function (x, y, frame, overlay) {
    this.moveToolAt(x, y, frame, overlay);
    const d = this.drag;
    if (!d) {
      return;
    }
    this.drag = null;
    this.selectionBase_ = null;
    if (d.brush) {
      return;
    }
    if (
      !editable() ||
      !d.preview ||
      !d.preview.pixels.some((color, i) => color !== frame.pixels[i])
    ) {
      this.drawSelectionOnOverlay_(overlay);
      if (
        d.preview &&
        (x !== d.x || y !== d.y) &&
        ["smear", "afterimage"].includes(d.options.effect)
      ) {
        $.publish(Events.SHOW_NOTIFICATION, [
          { content: "Drag toward empty space on the current layer." }
        ]);
      }
      return;
    }
    const result = d.preview.pixels;
    frame.setPixels(result);
    this.raiseSaveStateEvent(result);
    if (d.options.effect === "squish" || d.options.effect === "stretch") {
      this.commitSelection();
    } else {
      this.drawSelectionOnOverlay_(overlay);
    }
  };
  proto.replay = function (frame, pixels) {
    frame.setPixels(pixels);
  };
})();
