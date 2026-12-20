(function () {
  const ns = pskl.controller.dialogs,
    u = pskl.utils,
    preview = u.PixelPreview;
  const engine = u.EdgeDither;
  const Dialog = (ns.EdgeDitherDialogController = function (controller) {
    this.controller = controller;
  });
  u.inherit(Dialog, ns.AbstractDialogController);
  const p = Dialog.prototype;

  function editable(c, layer) {
    return (
      !u.LayerGroupUtils.isGroup(layer) &&
      !layer.isLocked() &&
      !layer.rowState.effectOnly &&
      !u.LayerGroupUtils.hidden(c.getLayers(), layer)
    );
  }
  function ready(c) {
    if (!preview.ready()) {
      return false;
    }
    if (!editable(c, c.getCurrentLayer())) {
      preview.notify("Choose a visible, unlocked artwork layer first.");
      return false;
    }
    return true;
  }
  function changed(input, result) {
    return result.some((color, i) => color !== input[i]);
  }
  Dialog.open = function (c) {
    if (ready(c)) {
      $.publish(Events.DIALOG_SHOW, [{ dialogId: "edge-dither" }]);
    }
  };
  Dialog.quick = function (c) {
    if (!ready(c)) {
      return;
    }
    const frame = c.getCurrentFrame();
    const analysis = engine.analyze(
      frame,
      pskl.app.selectionManager.currentSelection?.pixels
    );
    const result = analysis.render(engine.quick);
    if (!changed(analysis.source, result)) {
      preview.notify(
        analysis.pairCount
          ? "Quick Dither made no changes."
          : "Draw two touching colors first."
      );
      return;
    }
    frame.setPixels(result);
    preview.save();
    preview.notify("Quick Dither applied.");
  };

  function hex(color) {
    return (
      "#" +
      [0, 8, 16, 24]
        .map((shift) => ((color >>> shift) & 255).toString(16).padStart(2, "0"))
        .join("")
        .replace(/^(.{6})ff$/, "$1")
        .toUpperCase()
    );
  }

  p.hex = hex;
  p.init = function () {
    this.superclass.init.call(this);
    const { root, canvas } = preview.init(this);
    this.root = root;
    this.canvas = canvas;
    const c = this.controller;
    this.frame = c.getCurrentFrame();
    this.selection = pskl.app.selectionManager.currentSelection?.pixels;
    this.analysis = engine.analyze(this.frame, this.selection);
    const { palette, pairCount, bounds } = this.analysis;
    const { left, right, top, bottom, mask } = bounds;
    root.querySelector("[data-layer]").textContent = c
      .getCurrentLayer()
      .getName();
    root.querySelector("[data-stats]").textContent =
      palette.length +
      " colors · " +
      pairCount +
      " adjacent pairs" +
      (mask
        ? " · Selection " +
          Math.max(0, right - left + 1) +
          " × " +
          Math.max(0, bottom - top + 1) +
          " at " +
          left +
          ", " +
          top
        : "");
    this.view = "result";
    const form = root.querySelector("form"),
      f = (this.fields = form.elements);
    this.bindColors();
    this.bindGradient();
    preview.bindControls(this, [
      ["R", '[data-view="result"]', "Preview the dithered image.", "bottom"],
      ["O", '[data-view="original"]', "View the original artwork.", "bottom"],
      ["E", '[data-view="edges"]', "Inspect the edge map.", "bottom"],
      [
        "1",
        '[data-pick="a"]',
        "Click a pixel to sample the first color. Esc cancels.",
        "left"
      ],
      [
        "2",
        '[data-pick="b"]',
        "Click a pixel to sample the second color. Esc cancels.",
        "left"
      ],
      [
        "3",
        '[data-pick="stop"]',
        "Sample a pixel for the selected stop. Esc cancels."
      ],
      [
        "G",
        "[data-edit-gradient]",
        "Use a custom pattern. Click the ramp to add stops."
      ],
      [
        "S",
        "[data-stop-add]",
        "Add a gradient stop. Drag it or use the arrow keys."
      ]
    ]);
    this.addEventListener(form, "submit", (e) => e.preventDefault());
    this.addEventListener(form, "input", (e) => {
      if (e.target === f.mode && f.mode.value === "auto") {
        this.useDominant();
      }
      if (e.target === f.pattern && f.pattern.value === "custom") {
        this.view = "result";
      }
      if (
        (e.target === f.frames || e.target === f.layers) &&
        e.target.checked &&
        f.mode.value === "auto" &&
        !this.batch
      ) {
        f.mode.value = "all";
      }
      this.update();
    });
    for (const button of root.querySelectorAll("[data-view]")) {
      this.addEventListener(button, "click", () => {
        this.view = button.dataset.view;
        this.paint();
      });
    }
    this.addEventListener(
      root.querySelector("[data-map]"),
      "click",
      this.addMap
    );
    this.addEventListener(
      root.querySelector("[data-apply]"),
      "click",
      this.apply
    );
    this.update();
  };

  p.targets = function () {
    const c = this.controller,
      f = this.fields;
    const layers = f.layers.checked
      ? c.getLayers().filter((l) => editable(c, l))
      : [c.getCurrentLayer()];
    return layers.flatMap((l) =>
      f.frames.checked
        ? l.getFrames()
        : [l.getFrameAt(c.getCurrentFrameIndex())]
    );
  };

  p.update = function () {
    const f = this.fields,
      root = this.root,
      data = this.analysis;
    const options = (this.options = {
      mode: f.mode.value,
      ...this.pair,
      stops: this.stops,
      pattern: f.pattern.value,
      width: Number(f.width.value),
      matrix: Number(f.matrix.value),
      dot: Number(f.dot.value),
      curve: f.curve.value
    });
    this.batch = f.layers.checked || f.frames.checked;
    f.matrix.parentNode.hidden = !["bayer", "custom"].includes(options.pattern);
    f.dot.parentNode.hidden = options.pattern !== "halftone";
    for (const slider of [f.dot, f.width]) {
      slider.previousElementSibling.value = slider.value + " px";
    }
    root.querySelector("[data-pair]").hidden =
      options.mode === "all" || !data.palette.length;
    this.refreshColors();
    this.refreshGradient();
    let message = "";
    if (!data.pairCount) {
      message = "Use two touching colors on this layer.";
    } else if (options.mode !== "all" && options.a === options.b) {
      message = "Choose two different colors.";
    } else if (options.mode !== "all" && !data.touches(options.a, options.b)) {
      message = "These colors don’t touch. Try All adjacent colors.";
    }
    this.result = data.render(options);
    const apply = root.querySelector("[data-apply]");
    apply.textContent = this.batch ? "Apply batch" : "Apply";
    apply.disabled = this.batch
      ? options.mode === "custom" && options.a === options.b
      : !changed(data.source, this.result);
    if (!message && apply.disabled) {
      message = "No pixels would change.";
    }
    root.querySelector("[data-map]").disabled = !data.pairCount;
    root.querySelector("[data-view=edges]").disabled = !data.pairCount;
    root.querySelector("[role=status]").textContent = message;
    root.querySelector("[data-scope]").textContent =
      (this.batch
        ? this.targets().length +
          " layer frames · Preview shows the current one."
        : "Current layer and frame.") +
      (data.bounds.mask ? " Selection only." : "");
    this.paint();
  };

  p.paint = function () {
    for (const button of this.root.querySelectorAll("[data-view]")) {
      button.setAttribute("aria-pressed", button.dataset.view === this.view);
    }
    if (this.view === "edges") {
      this.map ??= this.analysis.edgeMap();
    }
    preview.paint(
      this.canvas,
      this.sampling
        ? this.analysis.source
        : this.view === "edges"
          ? this.map
          : this.view === "original"
            ? this.analysis.source
            : this.result
    );
  };

  p.apply = function () {
    const c = this.controller;
    if (c.getCurrentFrame() !== this.frame || !ready(c)) {
      return;
    }
    const changes = [];
    for (const frame of this.targets()) {
      const data =
        frame === this.frame
          ? this.analysis
          : engine.analyze(frame, this.selection);
      const result =
        frame === this.frame ? this.result : data.render(this.options);
      if (changed(data.source, result)) {
        changes.push({ frame, result });
      }
    }
    if (!changes.length) {
      this.root.querySelector("[role=status]").textContent =
        "No matching pixels would change.";
      return;
    }
    for (const { frame, result } of changes) {
      frame.setPixels(result);
    }
    preview.save();
    this.closeDialog();
  };

  p.addMap = function () {
    const c = this.controller;
    if (c.getCurrentFrame() !== this.frame || !ready(c)) {
      return;
    }
    const layer = preview.newLayer(
      c,
      "Edge Preview",
      this.map || this.analysis.edgeMap()
    );
    layer.rowState.parentGroup =
      c.getCurrentLayer().rowState.parentGroup || null;
    const state = {
      frameIndex: c.getCurrentFrameIndex(),
      layerIndex: c.getCurrentLayerIndex()
    };
    const index = state.layerIndex + 1;
    c.getPiskel().addLayerAt(layer, index);
    c.getWrappedPiskelController().setCurrentLayerIndex(index);
    preview.save(state);
    this.closeDialog();
  };
})();
