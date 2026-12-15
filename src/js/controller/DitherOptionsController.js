(function () {
  const ns = $.namespace("pskl.controller");
  const patterns = pskl.utils.DitherPatterns;

  function element(tag, className, parent) {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  }
  // Display groups describe the texture, independently of the rendering engine.
  function family(entry) {
    const id = entry.id,
      kind = entry.kind || "";
    if (entry.family === "reference") {
      return "Reference 00–99";
    }
    if (entry.family === "brick") {
      return "Bricks";
    }
    if (/^(bayer|ordered)/.test(kind)) {
      return "Bayer / ordered";
    }
    if (
      [
        "floyd",
        "atkinson",
        "stucki",
        "sierra-lite",
        "burkes",
        "sierra"
      ].includes(kind)
    ) {
      return "Error diffusion";
    }
    if (/noise/.test(kind)) {
      return "Noise";
    }
    if (["halftone", "radial", "rings"].includes(kind)) {
      return "Halftone / rings";
    }
    if (/^(plus|x-cross|diamond|lattice)/.test(id)) {
      return "Crosses / diamonds";
    }
    if (
      /^(h-|v-|diag|crosshatch|grid)/.test(id) ||
      /lines/.test(kind) ||
      kind === "zigzag"
    ) {
      return "Lines / grids";
    }
    if (/dots|squares|blocks/.test(id) || kind === "dots") {
      return "Dots / blocks";
    }
    return "Classic";
  }
  ns.DitherOptionsController = function () {
    this.root = document.querySelector("#dither-options");
    this.menu = this.root.querySelector(".dither-pattern-menu");
    this.trigger = this.root.querySelector(".dither-pattern-trigger");
    this.favoriteSelect = this.root.querySelector(
      '[aria-label="Dither favorites"]'
    );
    this.favoriteToggle = this.root.querySelector(".dither-favorite-toggle");
    this.patternIds = new Set(patterns.list().map((entry) => entry.id));
    this.settings = pskl.utils.DitherPaintUtils.settings(
      pskl.UserSettings.get(pskl.UserSettings.DITHER_SETTINGS)
    );
  };

  ns.DitherOptionsController.prototype.init = function () {
    this.gradientController = new ns.DitherGradientController(this);
    this.gradientController.init();
    this.initShape_();
    this.initBrush_();
    this.initBrowser_();
    this.root.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-dither-pattern]");
      const paint = event.target.closest("[data-dither-paint]");
      const favoriteButton = event.target.closest("[data-dither-favorite]");
      if (favoriteButton || event.target.closest(".dither-favorite-toggle")) {
        this.toggleFavorite_(
          favoriteButton
            ? favoriteButton.dataset.ditherFavorite
            : this.settings.pattern
        );
      } else if (event.target.closest(".dither-browser-close")) {
        this.close_();
        this.trigger.focus({ preventScroll: true });
      } else if (paint) {
        this.settings.restorePen = false;
        this.settings.paint = paint.dataset.ditherPaint;
        this.save_();
      } else if (choice) {
        this.previewId = choice.dataset.ditherPattern;
        this.settings.pattern = choice.dataset.ditherPattern;
        this.settings.mode = "pattern";
        this.settings.fill = "pattern";
        this.save_();
        this.close_();
        this.trigger.focus({ preventScroll: true });
        this.root.querySelector(".dither-announcement").textContent =
          patterns.get(this.settings.pattern).label;
      } else if (event.target.closest(".dither-density-mode")) {
        this.settings.fill = "pattern";
        this.settings.mode =
          this.settings.mode === "density" ? "pattern" : "density";
        this.save_();
        this.close_();
      } else if (event.target.closest(".dither-pattern-trigger")) {
        if (this.menu.hidden) {
          this.open_();
        } else {
          this.close_();
        }
      } else if (event.target.closest(".dither-compact")) {
        this.close_();
        const open = this.root.classList.toggle("controls-open");
        this.root
          .querySelector(".dither-compact")
          .setAttribute("aria-expanded", String(open));
      }
    });
    this.root.addEventListener("input", (event) => {
      if (event.target.dataset.ditherSetting === "density") {
        this.settings.density = Number(event.target.value);
        this.settings.mode = "density";
        this.settings.fill = "pattern";
        this.close_();
        this.save_();
      }
    });
    this.root.addEventListener("change", (event) => {
      if (
        event.target === this.favoriteSelect &&
        this.patternIds.has(event.target.value)
      ) {
        this.settings.pattern = event.target.value;
        this.settings.mode = "pattern";
        this.settings.fill = "pattern";
        this.save_();
        this.close_();
        return;
      }
      const key = event.target.dataset.ditherSetting;
      if (!key || key === "density") {
        return;
      }
      this.settings[key] = event.target.value;
      if (
        key === "coverage" &&
        patterns.get(this.settings.pattern).family === "density"
      ) {
        this.settings.pattern =
          patterns
            .list()
            .find(
              (e) =>
                e.family === "density" &&
                String(e.coverage) === this.settings.coverage
            )?.id || "checker";
      }
      this.save_();
    });
    this.root.addEventListener("keydown", (event) => {
      if (event.target === this.trigger && event.key === "ArrowDown") {
        this.open_(true);
        event.preventDefault();
      } else if (!this.menu.hidden && event.key === "Escape") {
        this.close_();
        this.trigger.focus();
        event.preventDefault();
      } else if (event.target.closest(".dither-pattern-choice")) {
        const buttons = [
            ...this.menu.querySelectorAll("[data-dither-pattern]")
          ].filter((button) => button.getClientRects().length),
          current = event.target.closest("[data-dither-pattern]"),
          i = buttons.indexOf(current),
          columns = getComputedStyle(
            current.closest(".dither-family-grid")
          ).gridTemplateColumns.split(" ").length;
        const delta = {
          ArrowUp: -columns,
          ArrowLeft: -1,
          ArrowDown: columns,
          ArrowRight: 1
        }[event.key];
        if (delta || event.key === "Home" || event.key === "End") {
          const next =
            buttons[
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? buttons.length - 1
                  : (i + delta + buttons.length) % buttons.length
            ];
          next.focus({ preventScroll: true });
          next.scrollIntoView({ block: "nearest" });
          event.preventDefault();
        }
      } else if (event.key === "Escape") {
        this.collapse_();
      }
      event.stopPropagation();
    });
    document.addEventListener("pointerdown", (event) => {
      if (!this.root.contains(event.target)) {
        this.collapse_();
      }
    });
    window.addEventListener("resize", () => this.position_());
    $.subscribe(Events.TOOL_SELECTED, (event, tool) => {
      this.toolId = tool.toolId;
      this.syncTool_();
      this.collapse_();
      if (!this.root.hidden) {
        if (this.settings.fill === "gradient") {
          this.gradientController.open = true;
        }
        this.render_();
        this.gradientController.reveal();
      } else {
        this.gradientController.render();
      }
    });
    $.subscribe(Events.DIALOG_SHOW, () => this.collapse_());
    [Events.PRIMARY_COLOR_SELECTED, Events.SECONDARY_COLOR_SELECTED].forEach(
      (name) => $.subscribe(name, () => this.render_())
    );
    $.subscribe(Events.USER_SETTINGS_CHANGED, (event, key) => {
      if (key === pskl.UserSettings.SHAPE_DITHER) {
        const wasActive = !this.root.hidden;
        this.syncTool_();
        if (wasActive !== !this.root.hidden) {
          this.collapse_();
        }
        if (
          !wasActive &&
          !this.root.hidden &&
          this.settings.fill === "gradient"
        ) {
          this.gradientController.open = true;
        }
        this.render_();
      } else if (key === pskl.UserSettings.BRUSH_OPACITY) {
        this.renderBrush_();
      } else if (key === pskl.UserSettings.DITHER_SETTINGS) {
        this.settings = pskl.utils.DitherPaintUtils.settings(
          pskl.UserSettings.get(key)
        );
        this.render_();
      } else if (key === pskl.UserSettings.DITHER_FAVORITES) {
        this.renderFavorites_();
        this.renderBrowser_();
      }
    });
    this.toolId = document.body.dataset.selectedToolClass;
    this.syncTool_();
    $.subscribe(Events.PEN_SIZE_CHANGED, () => this.renderBrush_());
    this.render_();
  };

  ns.DitherOptionsController.prototype.initShape_ = function () {
    this.shapeRoot = document.querySelector("#shape-dither-options");
    this.shapeToggle = this.shapeRoot.querySelector("button");
    this.shapeTarget = this.root.querySelector(".shape-dither-target select");
    const save = (value) => {
      if (!pskl.utils.DitherPaintUtils.isShapeTool(this.toolId)) {
        return;
      }
      const saved = pskl.UserSettings.get(pskl.UserSettings.SHAPE_DITHER);
      pskl.UserSettings.set(pskl.UserSettings.SHAPE_DITHER, {
        ...(saved && typeof saved === "object" ? saved : {}),
        [this.toolId]: {
          ...pskl.utils.DitherPaintUtils.shapeOptions(this.toolId),
          ...value
        }
      });
    };
    this.shapeToggle.addEventListener("click", () =>
      save({
        enabled: !pskl.utils.DitherPaintUtils.shapeOptions(this.toolId).enabled
      })
    );
    this.shapeTarget.addEventListener("change", () =>
      save({ target: this.shapeTarget.value })
    );
  };
  ns.DitherOptionsController.prototype.syncTool_ = function () {
    const shape = pskl.utils.DitherPaintUtils.isShapeTool(this.toolId),
      options = pskl.utils.DitherPaintUtils.shapeOptions(this.toolId),
      active = shape && options.enabled;
    this.shapeRoot.hidden = !shape;
    this.shapeToggle.setAttribute("aria-pressed", String(active));
    this.shapeTarget.value = options.target;
    this.shapeTarget.parentElement.hidden =
      !shape || this.toolId === "tool-stroke";
    this.root.dataset.shapeDither = String(active);
    this.root.hidden = this.toolId !== "tool-dithering" && !active;
    document
      .querySelector(".fake-piskelapp-header")
      .classList.toggle("shape-dither-active", active);
  };
  ns.DitherOptionsController.prototype.initBrush_ = function () {
    const controls = this.root.querySelector(".dither-controls");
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
    this.size.addEventListener("blur", () => this.renderBrush_());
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
  };
  ns.DitherOptionsController.prototype.renderBrush_ = function () {
    this.size.disabled =
      this.toolId === "tool-dithering" && this.settings.paint === "bucket";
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

  ns.DitherOptionsController.prototype.initBrowser_ = function () {
    this.familySelect = this.menu.querySelector(
      '[aria-label="Dither pattern family"]'
    );
    this.search = this.menu.querySelector('[type="search"]');
    this.results = this.menu.querySelector(".dither-pattern-results");
    this.previewId = this.settings.pattern;
    this.previewDensity = this.settings.mode === "density";
    this.familyNames = [
      "Classic",
      "Dots / blocks",
      "Lines / grids",
      "Crosses / diamonds",
      "Bricks",
      "Bayer / ordered",
      "Halftone / rings",
      "Noise",
      "Error diffusion",
      "Reference 00–99"
    ];
    this.entries = patterns
      .list()
      .map((entry) => ({ ...entry, group: family(entry) }));
    ["All families", "Favorites", ...this.familyNames].forEach((label) => {
      const option = document.createElement("option");
      option.value = label;
      option.textContent = label;
      this.familySelect.append(option);
    });
    this.familyNames.forEach((name) => {
      const section = element("section", "dither-family-group", this.results);
      section.dataset.ditherFamily = name;
      const heading = element("h3", "", section);
      heading.textContent = name;
      const grid = element("div", "dither-family-grid", section);
      this.entries
        .filter((entry) => entry.group === name)
        .forEach((entry) => {
          const card = element("div", "dither-pattern-card", grid);
          const button = element("button", "dither-pattern-choice", card);
          button.type = "button";
          button.dataset.ditherPattern = entry.id;
          button.setAttribute("aria-label", entry.label + " pattern");
          button.setAttribute("aria-pressed", "false");
          const canvas = element("canvas", "", button);
          canvas.width = 32;
          canvas.height = 24;
          canvas.setAttribute("aria-hidden", "true");
          element("span", "dither-pattern-name", button).textContent =
            entry.label;
          const star = element("button", "dither-card-favorite", card);
          star.type = "button";
          star.dataset.ditherFavorite = entry.id;
        });
    });
    this.familySelect.addEventListener("change", () => {
      this.filterBrowser_();
      this.results.scrollTop = 0;
    });
    this.search.addEventListener("input", () => {
      this.filterBrowser_();
      this.results.scrollTop = 0;
    });
    const preview = (event) => {
      const button = event.target.closest("[data-dither-pattern]");
      if (button) {
        this.previewId = button.dataset.ditherPattern;
        this.previewDensity = false;
        this.renderBrowserPreview_();
      }
    };
    this.results.addEventListener("pointerover", preview);
    this.results.addEventListener("focusin", preview);
    this.previewFavorite = this.menu.querySelector(".dither-preview-favorite");
    const density = (event) => {
      const input = event.target;
      if (input.value === "" || !input.validity.valid) {
        return;
      }
      this.settings.density = Number(input.value);
      this.settings.mode = "density";
      this.settings.fill = "pattern";
      this.previewId = this.settings.pattern;
      this.previewDensity = true;
      this.save_();
    };
    this.menu
      .querySelectorAll(
        ".dither-preview-density input, .dither-density-entry input"
      )
      .forEach((input) => input.addEventListener("input", density));
    this.menu
      .querySelector('[aria-label="Picker pattern scale"]')
      .addEventListener("change", (event) => {
        this.settings.scale = event.target.value;
        this.save_();
      });
  };
  ns.DitherOptionsController.prototype.toggleFavorite_ = function (id) {
    if (!this.patternIds.has(id)) {
      return;
    }
    const favorites = this.favorites_(),
      added = !favorites.includes(id);
    pskl.UserSettings.set(
      pskl.UserSettings.DITHER_FAVORITES,
      added ? favorites.concat(id) : favorites.filter((item) => item !== id)
    );
    this.root.querySelector(".dither-announcement").textContent =
      patterns.get(id).label +
      (added ? " added to favorites" : " removed from favorites");
  };
  ns.DitherOptionsController.prototype.filterBrowser_ = function () {
    const familyName = this.familySelect.value,
      query = this.search.value.trim().toLocaleLowerCase(),
      favorites = this.favorites_();
    const key = [familyName, query, favorites.join("|")].join("::");
    if (this.browserFilterKey === key) {
      return;
    }
    this.browserFilterKey = key;
    let count = 0;
    this.entries.forEach((entry) => {
      const visible =
        (familyName === "All families" ||
          familyName === entry.group ||
          (familyName === "Favorites" && favorites.includes(entry.id))) &&
        (entry.label + " " + entry.group).toLocaleLowerCase().includes(query);
      this.menu.querySelector(
        '[data-dither-pattern="' + entry.id + '"]'
      ).parentElement.hidden = !visible;
      if (visible) {
        count++;
      }
    });
    this.results.querySelectorAll(".dither-family-group").forEach((group) => {
      group.hidden = !group.querySelector(".dither-pattern-card:not([hidden])");
    });
    this.menu.querySelector(".dither-no-results").hidden = count !== 0;
    this.menu.querySelector(".dither-result-count").textContent =
      count + (count === 1 ? " pattern" : " patterns");
  };
  ns.DitherOptionsController.prototype.renderBrowserPreview_ = function () {
    if (!this.previewFavorite || this.menu.hidden) {
      return;
    }
    const id = this.previewId || this.settings.pattern,
      entry = patterns.get(id),
      active = this.previewDensity && this.settings.mode === "density";
    this.paint_(
      this.menu.querySelector(".dither-browser-preview canvas"),
      id,
      active
    );
    this.menu.querySelector(".dither-preview-name").textContent = active
      ? "Ordered density · " + this.settings.density + "%"
      : entry.label;
    const favorite = this.favorites_().includes(id);
    this.previewFavorite.dataset.ditherFavorite = id;
    this.previewFavorite.disabled = active;
    this.previewFavorite.textContent = active
      ? "Choose a preset to favorite"
      : favorite
        ? "★ Saved to favorites"
        : "☆ Add to favorites";
    this.previewFavorite.setAttribute("aria-pressed", String(favorite));
    this.previewFavorite.setAttribute(
      "aria-label",
      (favorite ? "Unfavorite " : "Favorite ") + entry.label
    );
  };
  ns.DitherOptionsController.prototype.renderBrowser_ = function () {
    if (!this.familySelect) {
      return;
    }
    const favorites = this.favorites_();
    const favoritesKey = favorites.join("|");
    if (this.browserFavoritesKey !== favoritesKey) {
      this.menu.querySelectorAll(".dither-card-favorite").forEach((button) => {
        const id = button.dataset.ditherFavorite,
          favorite = favorites.includes(id);
        button.textContent = favorite ? "★" : "☆";
        button.setAttribute("aria-pressed", String(favorite));
        button.setAttribute(
          "aria-label",
          (favorite ? "Unfavorite " : "Favorite ") + patterns.get(id).label
        );
        button.title = button.getAttribute("aria-label");
      });
      this.browserFavoritesKey = favoritesKey;
    }
    this.menu
      .querySelectorAll(
        ".dither-preview-density input, .dither-density-entry input"
      )
      .forEach((input) => {
        input.value = this.settings.density;
      });
    this.menu.querySelector('[aria-label="Picker pattern scale"]').value =
      this.settings.scale;
    this.filterBrowser_();
    this.renderBrowserPreview_();
  };

  ns.DitherOptionsController.prototype.favorites_ = function () {
    const value = pskl.UserSettings.get(pskl.UserSettings.DITHER_FAVORITES);
    return Array.isArray(value)
      ? [...new Set(value.filter((id) => this.patternIds.has(id)))]
      : [];
  };
  ns.DitherOptionsController.prototype.renderFavorites_ = function () {
    const favorites = this.favorites_(),
      favorite = favorites.includes(this.settings.pattern),
      key = favorites.join("|");
    if (this.favoritesKey !== key) {
      this.favoriteSelect.replaceChildren();
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = favorites.length
        ? "Choose favorite"
        : "No favorites yet";
      placeholder.disabled = true;
      this.favoriteSelect.append(placeholder);
      favorites.forEach((id) => {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = patterns.get(id).label;
        this.favoriteSelect.append(option);
      });
      this.favoritesKey = key;
    }
    this.favoriteSelect.disabled = !favorites.length;
    this.favoriteSelect.value =
      favorite &&
      this.settings.mode === "pattern" &&
      this.settings.fill === "pattern"
        ? this.settings.pattern
        : "";
    this.favoriteSelect.title = favorites.length
      ? "Choose a saved dither pattern"
      : "Star a pattern to add it here";
    this.favoriteToggle.textContent = favorite ? "★" : "☆";
    this.favoriteToggle.setAttribute("aria-pressed", String(favorite));
    this.favoriteToggle.setAttribute(
      "aria-label",
      (favorite ? "Remove" : "Add") +
        " current pattern " +
        (favorite ? "from" : "to") +
        " favorites"
    );
    this.favoriteToggle.title =
      (favorite ? "Unfavorite " : "Favorite ") +
      patterns.get(this.settings.pattern).label;
  };

  ns.DitherOptionsController.prototype.save_ = function () {
    // Undo the automatic switch to bucket only if the user kept it.
    if (this.settings.fill !== "gradient" && this.settings.restorePen) {
      this.settings.paint = "pen";
      this.settings.restorePen = false;
    }
    this.settings = pskl.utils.DitherPaintUtils.settings(this.settings);
    pskl.UserSettings.set(pskl.UserSettings.DITHER_SETTINGS, {
      ...this.settings
    });
  };
  ns.DitherOptionsController.prototype.close_ = function () {
    this.menu.hidden = true;
    this.root
      .closest(".fake-piskelapp-header")
      .classList.remove("dither-browser-open");
    this.trigger.setAttribute("aria-expanded", "false");
  };
  ns.DitherOptionsController.prototype.collapse_ = function () {
    this.close_();
    this.root.classList.remove("controls-open");
    this.root
      .querySelector(".dither-compact")
      .setAttribute("aria-expanded", "false");
  };
  ns.DitherOptionsController.prototype.position_ = function () {
    if (this.menu.hidden) {
      return;
    }
    const r = this.trigger.getBoundingClientRect();
    if (!this.trigger.getClientRects().length) {
      this.close_();
      return;
    }
    const top = Math.max(
      8,
      Math.min(r.bottom + 3, innerHeight - Math.min(420, innerHeight - 16))
    );
    this.menu.style.left =
      Math.max(8, Math.min(innerWidth - this.menu.offsetWidth - 8, r.left)) +
      "px";
    this.menu.style.top = top + "px";
    this.menu.style.maxHeight = Math.max(0, innerHeight - top - 8) + "px";
  };
  ns.DitherOptionsController.prototype.open_ = function (focus) {
    this.menu.hidden = false;
    this.root
      .closest(".fake-piskelapp-header")
      .classList.add("dither-browser-open");
    this.previewId = this.settings.pattern;
    this.previewDensity = this.settings.mode === "density";
    this.renderBrowser_();
    this.trigger.setAttribute("aria-expanded", "true");
    this.position_();
    const selected = this.menu.querySelector(
      '[data-dither-pattern="' + this.settings.pattern + '"]'
    );
    const target = selected?.getClientRects().length
      ? selected
      : [...this.menu.querySelectorAll("[data-dither-pattern]")].find(
          (button) => button.getClientRects().length
        );
    if (target) {
      target.scrollIntoView({ block: "nearest" });
      if (focus) {
        target.focus({ preventScroll: true });
      }
    } else if (focus) {
      this.familySelect.focus();
    }
  };
  ns.DitherOptionsController.prototype.paint_ = function (canvas, id, active) {
    const settings = patterns.normalize({
      ...this.settings,
      pattern: id,
      mode: active ? this.settings.mode : "pattern"
    });
    const width = canvas.width,
      height = canvas.height;
    const bits = patterns.createMask(width, height, settings),
      ctx = canvas.getContext("2d");
    const colors = pskl.app.selectedColorsService;
    ctx.clearRect(0, 0, width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const primary = bits[y * width + x];
        if (!primary && settings.colors === "primary") {
          continue;
        }
        ctx.fillStyle = primary
          ? colors.getPrimaryColor()
          : colors.getSecondaryColor();
        ctx.fillRect(x, y, 1, 1);
      }
    }
  };
  ns.DitherOptionsController.prototype.render_ = function () {
    this.renderBrush_();
    this.renderFavorites_();
    this.root.querySelectorAll("[data-dither-paint]").forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.ditherPaint === this.settings.paint)
      );
    });
    this.gradientController.render();
    this.root.querySelectorAll("[data-dither-setting]").forEach((input) => {
      input.value = this.settings[input.dataset.ditherSetting];
    });
    const densityMode = this.settings.mode === "density";
    this.root.dataset.ditherMode = this.settings.mode;
    this.root
      .querySelector(".dither-density-mode")
      .setAttribute("aria-pressed", String(densityMode));
    this.root.querySelector(".dither-density-value").textContent =
      this.settings.density + "%";
    const label = densityMode
      ? "Density: " + this.settings.density + "%"
      : "Pattern: " + patterns.get(this.settings.pattern).label;
    this.trigger.setAttribute("aria-label", label);
    this.trigger.title = densityMode
      ? label + " · choose a pattern to switch back"
      : label;
    this.paint_(
      this.trigger.querySelector("canvas"),
      this.settings.pattern,
      true
    );
    const colors = pskl.app.selectedColorsService;
    const thumbnailKey = [
      this.settings.coverage,
      this.settings.scale,
      this.settings.colors,
      colors.getPrimaryColor(),
      colors.getSecondaryColor()
    ].join("|");
    this.menu.querySelectorAll("[data-dither-pattern]").forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(
          !densityMode && button.dataset.ditherPattern === this.settings.pattern
        )
      );
      if (this.thumbnailKey !== thumbnailKey) {
        this.paint_(
          button.querySelector("canvas"),
          button.dataset.ditherPattern
        );
      }
    });
    this.thumbnailKey = thumbnailKey;
    this.renderBrowser_();
  };
})();
