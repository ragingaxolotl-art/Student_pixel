(function () {
  const ns = $.namespace("pskl.controller"),
    U = pskl.utils.PaletteHelperUtils;
  const Store = pskl.utils.PreferenceStorage;
  const settingsKey = "student-pixel.palette-helper.settings";
  const presetsKey = "student-pixel.palette-helper.presets";
  const windowKey = "student-pixel.palette-helper.window";
  function el(tag, cls, text, parent) {
    const node = document.createElement(tag);
    if (cls) {
      node.className = cls;
    }
    if (text) {
      node.textContent = text;
    }
    if (parent) {
      parent.append(node);
    }
    return node;
  }
  function button(parent, label, action, cls) {
    const b = el("button", "button " + (cls || ""), label, parent);
    b.type = "button";
    b.addEventListener("click", action);
    return b;
  }
  ns.PaletteHelperController = function () {
    this.included = new Set(["shade"]);
    this.presets = [];
  };
  const p = ns.PaletteHelperController.prototype;
  p.init = function () {
    const saved = Store.read(settingsKey);
    this.state = U.normalize(saved);
    this.hasSettings = !!saved;
    if (saved && Array.isArray(saved.included)) {
      this.included = new Set(
        saved.included.filter((id) =>
          ["shade", "light", "value", "saturation", "soft", "hue"].includes(id)
        )
      );
    }
    const presets = Store.read(presetsKey);
    if (Array.isArray(presets)) {
      this.presets = presets
        .filter((v) => v && typeof v.name === "string" && v.settings)
        .slice(0, 20)
        .map((v) => ({
          name: v.name.slice(0, 60),
          settings: U.normalize(v.settings),
          included: Array.isArray(v.included)
            ? v.included.filter((id) =>
                [
                  "shade",
                  "light",
                  "value",
                  "saturation",
                  "soft",
                  "hue"
                ].includes(id)
              )
            : ["shade"]
        }));
    }
    const tools = document.querySelector("#tools-container");
    this.entry = el("li", "tool-icon palette-helper-entry");
    this.launcher = button(
      this.entry,
      "",
      () => this.open(),
      "palette-helper-launcher"
    );
    const attachLauncher = () => {
      const eyedropper = tools.querySelector(
        '[data-tool-id="tool-colorpicker"]'
      );
      if (eyedropper && eyedropper.nextElementSibling !== this.entry) {
        eyedropper.after(this.entry);
      }
    };
    // Tool icons are rebuilt when keyboard shortcuts change. Keep the same
    // launcher node (and its open state) immediately beside the eyedropper.
    this.toolsObserver = new MutationObserver(attachLauncher);
    this.toolsObserver.observe(tools, { childList: true });
    attachLauncher();
    this.launcher.title = "Palette Helper";
    this.launcher.setAttribute("aria-label", "Palette Helper");
    this.launcher.setAttribute("aria-controls", "palette-helper");
    this.launcher.setAttribute("aria-expanded", "false");
    const icon = el("img", "", "", this.launcher);
    icon.src = "img/icons/palette-helper.svg";
    icon.alt = "";
    icon.width = 32;
    icon.height = 32;
    this.root = el("section", "palette-helper", "", document.body);
    this.root.id = "palette-helper";
    this.root.hidden = true;
    this.root.setAttribute("role", "region");
    this.root.setAttribute("aria-label", "Palette Helper");
    const header = el("header", "ph-header", "", this.root);
    this.move = button(header, "Palette Helper", () => {}, "ph-move");
    this.move.setAttribute("aria-label", "Move Palette Helper");
    this.reset = button(
      header,
      "Reset palette",
      () => this.resetPalette(),
      "ph-reset"
    );
    this.reset.title = "Restore starting colors and default ramp settings";
    this.collapse = button(
      header,
      "−",
      () => this.toggleCollapse(),
      "ph-collapse"
    );
    this.collapse.setAttribute("aria-label", "Collapse Palette Helper");
    this.collapse.setAttribute("aria-expanded", "true");
    button(header, "×", () => this.close(), "ph-close").setAttribute(
      "aria-label",
      "Close Palette Helper"
    );
    const live = el("div", "ph-live-preview", "", this.root);
    const liveLabel = el("label", "", "Live preview", live);
    this.previewChoice = el("select", "", "", liveLabel);
    this.previewChoice.setAttribute("aria-label", "Live ramp preview");
    U.generate(this.state).forEach((row) =>
      this.previewChoice.add(new Option(row.name, row.id))
    );
    this.previewChoice.addEventListener("change", () => this.renderPreview());
    this.liveStrip = el("div", "", "", live);
    this.body = el("div", "ph-body", "", this.root);
    const anchors = el("div", "ph-anchors", "", this.body);
    this.fields = {};
    ["shadow", "base", "highlight"].forEach((key) => {
      const box = el("div", "ph-anchor", "", anchors);
      const label = key[0].toUpperCase() + key.slice(1);
      const field = el("label", "", label, box);
      const color = el("input", "ph-anchor-color", "", field);
      color.type = "color";
      color.dataset.anchor = key;
      color.setAttribute("aria-label", label + " color");
      const alphaLabel = el("label", "ph-alpha", "α %", box);
      const alpha = el("input", "", "", alphaLabel);
      alpha.type = "number";
      alpha.required = true;
      alpha.min = 0;
      alpha.max = 100;
      alpha.step = 1;
      alpha.dataset.alpha = key;
      alpha.setAttribute("aria-label", label + " opacity");
      const paints = el("div", "ph-paint-buttons", "", box);
      ["primary", "secondary"].forEach((kind) => {
        const b = button(paints, kind === "primary" ? "FG" : "BG", () => {
          this.state[key] =
            pskl.app.selectedColorsService[
              kind === "primary" ? "getPrimaryColor" : "getSecondaryColor"
            ]();
          this.sync();
          this.changed();
        });
        b.title =
          "Use " +
          (kind === "primary" ? "foreground" : "background") +
          " for " +
          key;
        b.setAttribute("aria-label", b.title);
      });
    });
    const controls = el("div", "ph-controls", "", this.body);
    this.select(controls, "Interpolation", "space", U.spaces);
    this.number(controls, "Colors per ramp", "count", 3, 32);
    this.select(controls, "Curve", "curve", U.curves);
    this.select(controls, "Hue route", "path", {
      short: "Shortest",
      long: "Longest",
      clockwise: "Hue +",
      counterclockwise: "Hue −"
    });
    this.number(controls, "Hue wheel colors", "hueCount", 3, 32);
    this.number(controls, "Soft hue spread (°)", "softRange", 1, 180);
    const checks = el("div", "ph-checks", "", this.body);
    this.check(checks, "Include shadow", "includeShadow");
    this.check(checks, "Include highlight", "includeHighlight");
    const details = el("details", "ph-advanced", "", this.body);
    el("summary", "", "Advanced shade controls", details);
    el(
      "p",
      "ph-note",
      "These corrections affect Custom shade. Natural keeps the chosen interpolation.",
      details
    );
    const advanced = el("div", "ph-controls", "", details);
    this.number(advanced, "Color reach (%)", "colorAmount", 0, 100);
    this.number(advanced, "Opacity reach (%)", "alphaAmount", 0, 100);
    this.select(advanced, "Saturation correction", "satMode", {
      natural: "Natural",
      hsv: "HSV",
      hsl: "HSL"
    });
    this.select(advanced, "Light correction", "lightMode", {
      natural: "Natural",
      hsv: "HSV value",
      hsl: "HSL lightness"
    });
    this.number(advanced, "Saturation reach (%)", "satAmount", 0, 100);
    this.number(advanced, "Light reach (%)", "lightAmount", 0, 100);
    this.select(advanced, "Saturation curve", "satCurve", U.curves);
    this.select(advanced, "Light curve", "lightCurve", U.curves);
    this.select(advanced, "Opacity curve", "alphaCurve", U.curves);
    button(advanced, "Reset controls", () => {
      const colors = {
        shadow: this.state.shadow,
        base: this.state.base,
        highlight: this.state.highlight
      };
      this.state = { ...U.defaults(), ...colors };
      this.sync();
      this.changed();
    });
    const presetsBox = el("details", "ph-presets", "", this.body);
    el("summary", "", "Presets", presetsBox);
    this.presetSelect = el("select", "", "", presetsBox);
    this.presetSelect.setAttribute("aria-label", "Palette Helper preset");
    this.presetSelect.addEventListener("change", () => this.loadPreset());
    this.presetName = el("input", "", "", presetsBox);
    this.presetName.placeholder = "Preset name";
    this.presetName.maxLength = 60;
    this.presetName.setAttribute("aria-label", "Preset name");
    button(presetsBox, "Save preset", () => this.savePreset());
    this.ramps = el("div", "ph-ramps", "", this.body);
    this.ramps.setAttribute("aria-label", "Generated color ramps");
    el(
      "p",
      "ph-note",
      "Click a swatch for foreground; right-click or Shift-click for background. Hue ramps need a colorful base.",
      this.body
    );
    const picked = el("div", "ph-picked", "", this.body);
    this.output = el("input", "", "", picked);
    this.output.readOnly = true;
    this.output.setAttribute("aria-label", "Selected ramp color");
    button(picked, "Copy", () => this.copyColor());
    button(picked, "Add color", () => this.saveColors([this.selectedColor]));
    const save = el("div", "ph-save", "", this.body);
    const targetLabel = el("label", "", "Save to", save);
    this.target = el("select", "", "", targetLabel);
    this.target.setAttribute("aria-label", "Palette Helper destination");
    this.target.addEventListener("change", () => this.updateActions());
    this.nameLabel = el("label", "", "Palette name", save);
    this.name = el("input", "", "", this.nameLabel);
    this.name.value = "Generated palette";
    this.name.maxLength = 80;
    this.name.setAttribute("aria-label", "Generated palette name");
    this.name.addEventListener("input", () => this.updateActions());
    this.countLabel = el("p", "ph-note", "", save);
    this.saveButton = button(save, "Save selected ramps", () =>
      this.saveColors(this.selectedColors())
    );
    const exports = el("div", "ph-exports", "", save);
    button(exports, "Export PNG", () => this.exportColors("png"));
    button(exports, "Export GPL", () => this.exportColors("gpl"));
    el(
      "p",
      "ph-note",
      "PNG and saved palettes keep opacity. GPL is RGB only.",
      save
    );
    this.status = el("p", "ph-status", "", this.body);
    this.status.setAttribute("role", "status");
    this.grip = button(this.root, "◢", () => {}, "ph-resize");
    this.grip.setAttribute("aria-label", "Resize Palette Helper");
    this.bindGeometry(this.move, false);
    this.bindGeometry(this.grip, true);
    this.root.addEventListener("input", (e) => this.onInput(e));
    this.root.addEventListener("focusout", (e) => {
      if (e.target.type === "number" && !e.target.validity.valid) {
        this.sync();
        this.say("Enter a number within the field's displayed limits.", true);
      }
    });
    this.root.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        if (this.cancelGesture) {
          this.cancelGesture();
        } else {
          this.close();
        }
      }
    });
    window.addEventListener("resize", () => {
      if (!this.root.hidden) {
        this.place(this.geometry);
      }
    });
    $.subscribe(Events.PALETTE_LIST_UPDATED, () => this.updateTargets());
    this.syncPresets();
    this.sync();
    this.updateTargets();
  };
  p.select = function (parent, label, key, values) {
    const holder = el("label", "", label, parent),
      input = el("select", "", "", holder);
    input.setAttribute("aria-label", label);
    input.dataset.setting = key;
    Object.keys(values).forEach((id) => input.add(new Option(values[id], id)));
    this.fields[key] = input;
    return input;
  };
  p.number = function (parent, label, key, min, max) {
    const holder = el("label", "", label, parent),
      input = el("input", "", "", holder);
    input.type = "number";
    input.required = true;
    input.min = min;
    input.max = max;
    input.step = 1;
    input.setAttribute("aria-label", label);
    input.dataset.setting = key;
    this.fields[key] = input;
    return input;
  };
  p.check = function (parent, label, key) {
    const holder = el("label", "", "", parent),
      input = el("input", "", "", holder);
    input.type = "checkbox";
    input.dataset.setting = key;
    input.setAttribute("aria-label", label);
    holder.append(document.createTextNode(label));
    this.fields[key] = input;
  };
  p.sync = function () {
    this.state = U.normalize(this.state);
    Object.keys(this.fields).forEach((key) => {
      const f = this.fields[key];
      if (f.type === "checkbox") {
        f.checked = this.state[key];
      } else {
        f.value = this.state[key];
      }
    });
    this.root.querySelectorAll("[data-anchor]").forEach((f) => {
      f.value = window.tinycolor(this.state[f.dataset.anchor]).toHexString();
    });
    this.root.querySelectorAll("[data-alpha]").forEach((f) => {
      f.value = Math.round(U.color(this.state[f.dataset.alpha]).a * 100);
    });
    this.render();
  };
  p.onInput = function (e) {
    const f = e.target,
      key = f.dataset.setting;
    if (key) {
      if (f.type === "number" && (f.value === "" || !f.validity.valid)) {
        return;
      }
      this.state[key] =
        f.type === "checkbox"
          ? f.checked
          : f.type === "number"
            ? Number(f.value)
            : f.value;
    } else if (f.dataset.anchor || f.dataset.alpha) {
      if (f.type === "number" && (f.value === "" || !f.validity.valid)) {
        return;
      }
      const anchor = f.dataset.anchor || f.dataset.alpha,
        c = U.color(this.state[anchor]);
      this.state[anchor] = U.format(
        f.dataset.anchor
          ? { ...U.color(f.value), a: c.a }
          : { ...c, a: Number(f.value) / 100 }
      );
    } else {
      return;
    }
    this.changed();
  };
  p.changed = function () {
    this.state = U.normalize(this.state);
    this.hasSettings = true;
    this.render();
    this.persistSettings();
  };
  p.persistSettings = function () {
    this.hasSettings = true;
    Store.write(settingsKey, {
      ...this.state,
      included: Array.from(this.included)
    });
  };
  p.resetPalette = function () {
    this.state = U.defaults();
    this.included = new Set(["shade"]);
    this.previewChoice.value = "shade";
    this.presetSelect.value = "";
    this.presetName.value = "";
    this.selectedColor = this.state.base;
    this.sync();
    this.persistSettings();
    this.say("Palette reset to the starting colors and default ramp settings.");
  };
  p.render = function () {
    this.fields.path.disabled = !["hsv", "hsl"].includes(this.state.space);
    ["satAmount", "satCurve"].forEach((k) => {
      this.fields[k].disabled = this.state.satMode === "natural";
    });
    ["lightAmount", "lightCurve"].forEach((k) => {
      this.fields[k].disabled = this.state.lightMode === "natural";
    });
    this.rows = U.generate(this.state);
    this.ramps.replaceChildren();
    this.rows.forEach((row) => {
      const box = el("div", "ph-ramp", "", this.ramps);
      box.dataset.ramp = row.id;
      const label = el("label", "ph-ramp-label", "", box),
        check = el("input", "", "", label);
      check.type = "checkbox";
      check.checked = this.included.has(row.id);
      check.setAttribute("aria-label", "Include " + row.name + " in palette");
      label.append(document.createTextNode(row.name));
      check.addEventListener("change", () => {
        if (check.checked) {
          this.included.add(row.id);
        } else {
          this.included.delete(row.id);
        }
        this.updateActions();
        this.persistSettings();
      });
      this.strip(box, row, "");
    });
    if (!this.selectedColor) {
      this.selectedColor = this.state.base;
    }
    this.output.value = this.selectedColor;
    this.renderPreview();
    this.updateActions();
  };
  p.strip = function (parent, row, prefix) {
    const strip = el("div", "ph-strip", "", parent);
    strip.setAttribute("role", "group");
    strip.setAttribute("aria-label", prefix + row.name + " ramp");
    row.colors.forEach((color, i) => {
      const swatch = button(strip, "", (e) => this.pick(color, e.shiftKey));
      swatch.style.setProperty("--ph-color", color);
      swatch.dataset.color = color;
      swatch.title = prefix + row.name + " " + (i + 1) + ": " + color;
      swatch.setAttribute("aria-label", swatch.title);
      swatch.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this.pick(color, true);
      });
    });
  };
  p.renderPreview = function () {
    const row =
      this.rows.find((r) => r.id === this.previewChoice.value) || this.rows[0];
    this.liveStrip.replaceChildren();
    this.strip(this.liveStrip, row, "Preview ");
  };
  p.pick = function (color, secondary) {
    this.selectedColor = color;
    this.output.value = color;
    $.publish(
      secondary ? Events.SELECT_SECONDARY_COLOR : Events.SELECT_PRIMARY_COLOR,
      [color]
    );
    this.say((secondary ? "Background: " : "Foreground: ") + color);
  };
  p.selectedColors = function () {
    return U.appendUnique(
      [],
      this.rows.filter((r) => this.included.has(r.id)).flatMap((r) => r.colors)
    );
  };
  p.updateActions = function () {
    if (!this.saveButton) {
      return;
    }
    const count = this.selectedColors().length;
    this.countLabel.textContent =
      count + " unique color" + (count === 1 ? "" : "s") + " in selected ramps";
    this.saveButton.disabled =
      count === 0 || (!this.target.value && !this.name.value.trim());
    this.nameLabel.hidden = !!this.target.value;
    this.saveButton.textContent = this.target.value
      ? "Append selected ramps"
      : "Create palette from ramps";
  };
  p.updateTargets = function () {
    if (!this.target) {
      return;
    }
    const selected = this.target.value,
      service = pskl.app.paletteService;
    this.target.replaceChildren(new Option("New palette", ""));
    service
      .getPalettes()
      .filter((palette) => !service.dynamicPalettes.includes(palette))
      .forEach((palette) => {
        this.target.add(
          new Option(pskl.utils.unescapeHtml(palette.name), palette.id)
        );
      });
    this.target.value = Array.from(this.target.options).some(
      (o) => o.value === selected
    )
      ? selected
      : "";
    this.updateActions();
  };
  p.saveColors = function (colors) {
    if (!colors.length) {
      this.say("Select at least one ramp.", true);
      return;
    }
    const service = pskl.app.paletteService,
      existing = this.target.value && service.getPaletteById(this.target.value);
    const name = existing
      ? existing.name
      : pskl.utils.escapeHtml(this.name.value.trim());
    if (!name) {
      this.say("Give the new palette a name.", true);
      this.name.focus();
      return;
    }
    const combined = U.appendUnique(
      existing ? existing.getColors() : [],
      colors
    );
    if (combined.length > Constants.MAX_PALETTE_COLORS) {
      this.say(
        "This would exceed 256 colors. Choose fewer ramps or a new palette.",
        true
      );
      return;
    }
    if (existing && combined.length === existing.size()) {
      this.say("Those colors are already in this palette.");
      return;
    }
    const palette = new pskl.model.Palette(
      existing ? existing.id : pskl.utils.Uuid.generate(),
      name,
      combined
    );
    service.savePalette(palette);
    pskl.UserSettings.set(pskl.UserSettings.SELECTED_PALETTE, palette.id);
    this.target.value = palette.id;
    this.updateActions();
    service.lastSave_.then((where) => {
      this.say(
        where === "session"
          ? "Palette is available for this visit only. Export PNG to keep a copy."
          : "Palette saved" +
              (where === "database" ? " in browser database" : "") +
              ": " +
              combined.length +
              " colors.",
        where === "session"
      );
    });
  };
  p.say = function (text, error) {
    this.status.textContent = text;
    this.status.classList.toggle("ph-error", !!error);
  };
  p.syncPresets = function () {
    this.presetSelect.replaceChildren(new Option("Choose a preset…", ""));
    [
      "Neutral",
      "Warm light / cool shadow",
      "Cool light / warm shadow",
      "Soft pastel"
    ].forEach((name, i) =>
      this.presetSelect.add(new Option(name, "factory:" + i))
    );
    this.presets.forEach((preset, i) =>
      this.presetSelect.add(new Option(preset.name, "saved:" + i))
    );
  };
  p.loadPreset = function () {
    const [type, index] = this.presetSelect.value.split(":"),
      i = Number(index);
    if (type === "saved" && this.presets[i]) {
      this.state = U.normalize(this.presets[i].settings);
      if (Array.isArray(this.presets[i].included)) {
        this.included = new Set(this.presets[i].included);
      }
      this.presetName.value = this.presets[i].name;
    } else if (type === "factory") {
      const changes = [
        { shadow: "#171717", highlight: "#f5f5f5", space: "oklab" },
        { shadow: "#182b56", highlight: "#ffe1a1", space: "hsv" },
        { shadow: "#592536", highlight: "#c6f0ff", space: "hsl" },
        {
          shadow: "#806f9f",
          highlight: "#fff1dc",
          space: "oklab",
          curve: "sineBoth"
        }
      ];
      this.state = { ...U.defaults(this.state.base), ...changes[i] };
      this.presetName.value = "";
    } else {
      return;
    }
    this.sync();
    this.changed();
    this.say("Preset loaded.");
  };
  p.savePreset = function () {
    const name = this.presetName.value.trim();
    if (!name) {
      this.say("Give this preset a name.", true);
      this.presetName.focus();
      return;
    }
    const index = this.presets.findIndex((v) => v.name === name);
    if (index === -1 && this.presets.length >= 20) {
      this.say(
        "20 presets are saved. Use an existing name to update one.",
        true
      );
      return;
    }
    const preset = {
      name: name,
      settings: U.normalize(this.state),
      included: Array.from(this.included)
    };
    if (index === -1) {
      this.presets.push(preset);
    } else {
      this.presets[index] = preset;
    }
    this.syncPresets();
    this.presetSelect.value =
      "saved:" + this.presets.findIndex((v) => v.name === name);
    Store.write(presetsKey, this.presets).then((where) =>
      this.say(
        where === "session"
          ? "Preset lasts for this visit only; browser storage is unavailable."
          : "Preset saved.",
        where === "session"
      )
    );
  };
  p.copyColor = function () {
    this.output.focus();
    this.output.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(this.output.value).then(
        () => this.say("Color copied."),
        () => this.say("Color selected; press Ctrl/Cmd+C to copy.")
      );
    } else {
      this.say("Color selected; press Ctrl/Cmd+C to copy.");
    }
  };
  p.exportColors = function (type) {
    const colors = this.selectedColors();
    if (!colors.length) {
      this.say("Select at least one ramp to export.", true);
      return;
    }
    const name = (this.name.value.trim() || "Palette")
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .slice(0, 80);
    if (type === "gpl") {
      const palette = new pskl.model.Palette("export", name, colors);
      const content = new pskl.service.palette.PaletteGplWriter(
        palette
      ).write();
      pskl.utils.FileUtils.downloadAsFile(
        new Blob([content], { type: "text/plain" }),
        name + ".gpl"
      );
    } else {
      const canvas = document.createElement("canvas");
      canvas.width = colors.length * 12;
      canvas.height = 12;
      const ctx = canvas.getContext("2d");
      colors.forEach((color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(i * 12, 0, 12, 12);
      });
      canvas.toBlob((blob) => {
        if (blob) {
          pskl.utils.FileUtils.downloadAsFile(blob, name + ".png");
        }
      }, "image/png");
    }
  };
  p.open = function () {
    if (!this.hasSettings) {
      this.state.base = pskl.app.selectedColorsService.getPrimaryColor();
      this.selectedColor = this.state.base;
      this.sync();
    }
    const panel = document
      .querySelector(".palettes-list-container")
      .getBoundingClientRect();
    this.geometry = Store.read(windowKey) || {
      x: panel.left > 450 ? panel.left - 442 : panel.right + 12,
      y: 50,
      width: 430,
      height: Math.min(690, innerHeight - 74)
    };
    this.root.hidden = false;
    this.launcher.setAttribute("aria-expanded", "true");
    this.place(this.geometry);
    this.updateTargets();
    this.move.focus({ preventScroll: true });
  };
  p.close = function () {
    if (this.cancelGesture) {
      this.cancelGesture();
    }
    this.root.hidden = true;
    this.launcher.setAttribute("aria-expanded", "false");
    this.launcher.focus({ preventScroll: true });
  };
  p.toggleCollapse = function () {
    const collapsed = !this.root.classList.contains("ph-collapsed");
    this.root.classList.toggle("ph-collapsed", collapsed);
    this.collapse.setAttribute("aria-expanded", String(!collapsed));
    this.collapse.setAttribute(
      "aria-label",
      (collapsed ? "Expand" : "Collapse") + " Palette Helper"
    );
    this.collapse.textContent = collapsed ? "+" : "−";
    this.place(this.geometry);
  };
  p.place = function (g) {
    const finite = (v, fallback) => (Number.isFinite(v) ? v : fallback);
    const width = Math.max(
      Math.min(280, innerWidth - 16),
      Math.min(innerWidth - 16, finite(g.width, 430))
    );
    const lessonHeader = document.querySelector(".lesson-header");
    const minTop = lessonHeader
      ? Math.max(36, lessonHeader.getBoundingClientRect().bottom + 8)
      : 36;
    const availableHeight = Math.max(60, innerHeight - minTop - 8);
    const height = Math.max(
      Math.min(220, availableHeight),
      Math.min(availableHeight, finite(g.height, 620))
    );
    this.geometry = {
      width: width,
      height: height,
      x: Math.max(8, Math.min(innerWidth - width - 8, finite(g.x, 40))),
      y: Math.max(
        minTop,
        Math.min(
          innerHeight -
            (this.root.classList.contains("ph-collapsed") ? 33 : height) -
            8,
          finite(g.y, 50)
        )
      )
    };
    Object.assign(this.root.style, {
      left: this.geometry.x + "px",
      top: this.geometry.y + "px",
      width: width + "px",
      height: height + "px"
    });
  };
  p.bindGeometry = function (handle, resize) {
    handle.addEventListener("keydown", (e) => {
      if (
        !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const g = { ...this.geometry },
        step = e.shiftKey ? 40 : 10;
      const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
      g[resize ? (horizontal ? "width" : "height") : horizontal ? "x" : "y"] +=
        (e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1) * step;
      this.place(g);
      Store.write(windowKey, this.geometry);
    });
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) {
        return;
      }
      e.preventDefault();
      handle.setPointerCapture(e.pointerId);
      const before = { ...this.geometry },
        x = e.clientX,
        y = e.clientY;
      const move = (event) =>
        this.place(
          resize
            ? {
                ...before,
                width: before.width + event.clientX - x,
                height: before.height + event.clientY - y
              }
            : {
                ...before,
                x: before.x + event.clientX - x,
                y: before.y + event.clientY - y
              }
        );
      const end = (event) => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        this.cancelGesture = null;
        if (event.type === "pointercancel") {
          this.place(before);
        } else {
          Store.write(windowKey, this.geometry);
        }
      };
      this.cancelGesture = () => end({ type: "pointercancel" });
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    });
  };
})();
