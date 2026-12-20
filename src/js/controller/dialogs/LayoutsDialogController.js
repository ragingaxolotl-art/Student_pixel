(function () {
  const ns = pskl.controller.dialogs,
    u = pskl.utils,
    preview = u.PixelPreview;
  const guides = u.LayoutGuides;
  const storageKey = "piskel.testing.layouts.v1";
  const Dialog = (ns.LayoutsDialogController = function (controller) {
    this.controller = controller;
  });
  u.inherit(Dialog, ns.AbstractDialogController);
  const p = Dialog.prototype;

  Dialog.open = function () {
    if (preview.ready()) {
      $.publish(Events.DIALOG_SHOW, [{ dialogId: "layouts" }]);
    }
  };
  Dialog.toggle = function (c) {
    if (!preview.ready()) {
      return;
    }
    const layers = c.getLayers().filter((l) => l.rowState.layoutGuide);
    if (!layers.length) {
      preview.notify("Create guides in Layouts first.");
      return;
    }
    const hide = layers.every((l) => !l.rowState.hidden);
    for (const layer of layers) {
      layer.rowState.hidden = hide;
    }
    preview.save();
  };

  function loadSettings() {
    const defaults = guides.defaults();
    function restore(line, saved) {
      if (!saved || line.name !== saved.name) {
        return;
      }
      for (const [key, min, max] of [
        ["size", 1, 100],
        ["opacity", 0, 255],
        ["cell", 1, 64],
        ["levels", 3, 8]
      ]) {
        if (
          key in line &&
          Number.isInteger(saved[key]) &&
          saved[key] >= min &&
          saved[key] <= max
        ) {
          line[key] = saved[key];
        }
      }
      if ("circles" in line && typeof saved.circles === "boolean") {
        line.circles = saved.circles;
      }
      if (typeof saved.enabled === "boolean") {
        line.enabled = saved.enabled;
      }
      if (line.parts) {
        line.parts.forEach((part, i) => restore(part, saved.parts?.[i]));
      } else {
        if (["Solid", "Dashed", "Checkerboard"].includes(saved.style)) {
          line.style = saved.style;
        }
        if (/^#[0-9a-f]{6}$/i.test(saved.color)) {
          line.color = saved.color;
        }
      }
    }
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      defaults.forEach((line, i) => restore(line, saved?.[i]));
    } catch {
      // Private browsing and invalid settings both fall back to defaults.
    }
    return defaults;
  }

  p.init = function () {
    this.superclass.init.call(this);
    const { root, canvas } = preview.init(this);
    this.root = root;
    this.canvas = canvas;
    const c = this.controller;
    this.frame = c.getCurrentFrame();
    this.original = c.renderFrameAt(c.getCurrentFrameIndex(), true);
    this.overlay = document.createElement("canvas");
    this.overlay.width = canvas.width;
    this.overlay.height = canvas.height;
    this.view = "result";
    this.settings = loadSettings();
    this.presetCount = this.settings.length;
    this.list = root.querySelector(".layout-list");
    this.options = root.querySelector(".layout-options");
    const shortcuts = [
      [
        "H",
        '[data-line="y"]',
        "Add a horizontal line. Drag either end to resize."
      ],
      [
        "V",
        '[data-line="x"]',
        "Add a vertical line. Drag either end to resize."
      ],
      ["L", '[data-line="draw"]', "Drag between two points to draw a line."],
      [
        u.UserAgent.isMac ? "Meta+Z" : "Control+Z",
        "[data-revert]",
        "Undo the last preview edit."
      ],
      ["P", '[data-view="result"]', "Show guides over your artwork.", "bottom"],
      [
        "O",
        '[data-view="original"]',
        "View the artwork without guides.",
        "bottom"
      ],
      [
        "B",
        '[data-view="guides"]',
        "View guides on a blank background.",
        "bottom"
      ]
    ];
    const guideKeys = {
      Crosshair: "X",
      Frame: "F",
      Ellipse: "E",
      Diagonals: "D",
      Grid: "G",
      "Rule of Thirds": "T",
      "Golden Ratio": "R"
    };
    this.settings.forEach((guide, i) => {
      const row = document.createElement("div"),
        check = document.createElement("input"),
        edit = document.createElement("button");
      check.type = "checkbox";
      check.setAttribute("aria-label", guide.name);
      edit.textContent = guide.name;

      this.addEventListener(check, "change", () => {
        this.remember();
        this.settings[i].enabled = check.checked;
        this.select(i);
      });
      this.addEventListener(edit, "click", () => {
        if (!this.settings[i].enabled) {
          this.remember();
        }
        if (this.view === "original") {
          this.view = "result";
        }
        this.settings[i].enabled = true;
        this.select(i);
      });
      const add = document.createElement("button");
      add.type = "button";
      add.textContent = "+";
      add.setAttribute("aria-label", "Add another " + guide.name);
      const key = guideKeys[guide.name];
      shortcuts.push(
        [
          key,
          edit,
          "Select and edit this guide. Drag an edge to resize.",
          "left"
        ],
        [
          "Shift+" + key,
          add,
          "Add an independent copy with a 1 px stroke.",
          "left"
        ]
      );
      this.addEventListener(add, "click", () => this.addGuide(i));
      row.append(check, edit, add);
      this.list.append(row);
    });
    this.bindEditing();
    preview.bindControls(this, shortcuts);
    this.addEventListener(root.querySelector("[data-reset]"), "click", () => {
      this.remember();
      this.settings = guides.defaults();
      this.select(0);
    });
    this.addEventListener(
      root.querySelector("[data-apply]"),
      "click",
      this.create
    );
    for (const button of root.querySelectorAll("[data-view]")) {
      this.addEventListener(button, "click", () => {
        this.drawing = false;
        this.view = button.dataset.view;
        this.paint();
      });
    }
    this.select(
      Math.max(
        0,
        this.settings.findIndex((g) => g.enabled)
      )
    );
  };

  p.select = function (index) {
    this.selected = index;
    this.drawing = false;
    const selected = this.settings[index];
    this.refreshLines();
    const options = this.options;
    options.replaceChildren();
    options.classList.toggle("layout-golden", !!selected.parts);
    Array.from(this.list.querySelectorAll("div")).forEach((row, i) => {
      row.firstChild.checked = this.settings[i].enabled;
      row.children[1].setAttribute("aria-pressed", i === index);
    });
    const title = document.createElement("strong");
    title.textContent = selected.label || selected.name;
    if (index >= this.presetCount) {
      const remove = document.createElement("button");
      remove.textContent = selected.custom ? "Remove line" : "Remove";
      remove.onclick = () => this.removeLine();
      title.append(remove);
    }
    options.append(title);
    const control = (item, key, text, min, max, suffix = "") => {
      const label = document.createElement("label");
      label.textContent = text;
      const input = document.createElement(
        key === "style" ? "select" : "input"
      );
      input.setAttribute("aria-label", text);
      const output = document.createElement("output");
      if (key === "style") {
        for (const style of ["Solid", "Dashed", "Checkerboard"]) {
          input.add(new Option(style));
        }
      } else if (key === "color") {
        input.type = "color";
        if (selected.parts) {
          label.textContent = "";
          input.title = text + " color";
        }
      } else {
        input.type = "range";
        input.min = min;
        input.max = max;
        output.value = item[key] + suffix;
        label.append(output);
      }
      input.value = item[key];
      let editing = false;
      input.onchange = () => {
        editing = false;
      };
      input.oninput = () => {
        if (!editing) {
          this.remember();
        }
        editing = true;
        if (key === "size") {
          delete item.box;
        }
        if (key === "cell") {
          delete item.positions;
        }
        item[key] = input.type === "range" ? Number(input.value) : input.value;
        output.value = input.value + suffix;
        selected.enabled = true;
        if (index < this.presetCount) {
          this.list.children[index].firstChild.checked = true;
        }
        this.update();
      };
      label.append(input);
      options.append(label);
    };
    if (selected.parts) {
      control(selected, "levels", "Count", 3, 8);
      control(selected, "opacity", "Opacity", 0, 255);
      const circles = selected.parts[1];
      const toggle = document.createElement("label"),
        check = document.createElement("input");
      check.type = "checkbox";
      check.checked = circles.circles;
      check.onchange = () => {
        this.remember();
        selected.enabled = true;
        circles.circles = check.checked;
        this.select(index);
      };
      toggle.append(check, "Show circles");
      title.append(toggle);
      for (const part of selected.parts) {
        if (part === circles && !circles.circles) {
          continue;
        }
        control(part, "color", part.name);
        control(part, "thickness", part.name + " thickness", 1, 12, " px");
      }
    } else {
      if (selected.size) {
        control(selected, "size", "Size", 1, 100, "%");
      }
      if (selected.cell) {
        control(selected, "cell", "Cell size", 1, 64, " px");
      }
      control(selected, "color", "Color");
      control(selected, "opacity", "Opacity", 0, 255);
      control(selected, "thickness", "Thickness", 1, 12, " px");
      control(selected, "style", "Style");
    }
    this.update();
  };

  p.update = function () {
    this.layers = guides.draw(
      this.canvas.width,
      this.canvas.height,
      this.settings
    );
    const count = this.layers.length;
    this.root.querySelector("[data-apply]").disabled = !count;
    this.root.querySelector("[role=status]").textContent = count
      ? count + " new layer" + (count === 1 ? "" : "s") + " on this frame"
      : "Select a guide.";
    this.paint();
  };

  p.paint = function () {
    for (const button of this.root.querySelectorAll("[data-view]")) {
      button.setAttribute("aria-pressed", button.dataset.view === this.view);
    }
    const ctx = this.canvas.getContext("2d");
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.view !== "guides") {
      ctx.drawImage(this.original, 0, 0);
    }
    if (this.view !== "original") {
      for (const layer of this.layers) {
        preview.paint(this.overlay, layer.pixels);
        ctx.globalAlpha = layer.opacity;
        ctx.drawImage(this.overlay, 0, 0);
      }
      ctx.globalAlpha = 1;
    }
    this.showHandles();
  };

  p.create = function () {
    const c = this.controller;
    if (c.getCurrentFrame() !== this.frame || !preview.ready()) {
      return;
    }
    const names = new Set(c.getLayers().map((l) => l.getName()));
    const layers = this.layers.map(({ name, pixels, opacity }) => {
      let unique = name,
        number = 1;
      while (names.has(unique)) {
        unique = name + " " + String(number++).padStart(2, "0");
      }
      names.add(unique);
      const layer = preview.newLayer(c, unique, pixels);
      layer.rowState.layoutGuide = true;
      layer.setOpacity(opacity);
      return layer;
    });
    for (const layer of layers) {
      c.getPiskel().addLayerAt(layer, c.getLayers().length);
    }
    preview.save();
    try {
      // Placements belong to this canvas. Only save the preset preferences.
      const presets = this.settings.slice(0, this.presetCount).map((guide) => {
        const preset = { ...guide };
        delete preset.box;
        delete preset.positions;
        return preset;
      });
      localStorage.setItem(
        storageKey,
        JSON.stringify(presets, (key, value) =>
          key === "thickness" ? undefined : value
        )
      );
    } catch {
      preview.notify(
        "Guides created. This browser couldn’t save your settings."
      );
    }
    this.closeDialog();
  };
})();
