(function () {
  const ns = $.namespace("pskl.controller");
  const defaults = {
    sideWidth: 210,
    toolsWidth: 100,
    stackedToolsWidth: 100,
    toolsHeight: 498,
    frameHeight: 94,
    layerHeight: 166,
    layerWidth: 680,
    sharedLayerWidth: 374,
    previewHeight: 200,
    transformHeight: 82,
    paletteHeight: 180,
    fxHeight: 320
  };
  const limits = {
    sideWidth: [170, 420],
    toolsWidth: [54, 198],
    stackedToolsWidth: [54, 410],
    toolsHeight: [82, 600],
    frameHeight: [94, 280],
    layerHeight: [80, 650],
    layerWidth: [240, 1600],
    sharedLayerWidth: [160, 1600],
    previewHeight: [96, 500],
    transformHeight: [82, 400],
    paletteHeight: [100, 600],
    fxHeight: [120, 1200]
  };
  const labels = {
    sideWidth: "Resize side panels width",
    toolsWidth: "Resize tools width",
    toolsHeight: "Resize tools height",
    frameHeight: "Resize frames height",
    layerHeight: "Resize layers height",
    layerWidth: "Resize layers width",
    previewHeight: "Resize preview height",
    transformHeight: "Resize transform height",
    paletteHeight: "Resize palettes height",
    fxHeight: "Resize layer options height"
  };
  const selectors = {
    frameHeight: ".frames-column",
    layerHeight: ".layers-column",
    layerWidth: ".layers-column",
    previewHeight: ".workspace-preview-panel",
    transformHeight: ".transformations-container",
    paletteHeight: ".palettes-list-container",
    fxHeight: ".workspace-options-panel",
    toolsWidth: "#tool-section",
    toolsHeight: "#tool-section"
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  ns.WorkspaceSizeController = function () {
    this.root = document.querySelector("#main-wrapper");
    this.sizes = this.normalize(
      pskl.UserSettings.get(pskl.UserSettings.WORKSPACE_LAYOUT)
    );
    this.handles = {};
  };
  const p = ns.WorkspaceSizeController.prototype;
  p.normalize = function (input) {
    const sizes = { ...defaults };
    Object.keys(defaults).forEach((key) => {
      if (input && Number.isFinite(input[key])) {
        sizes[key] = clamp(input[key], ...limits[key]);
      }
    });
    return sizes;
  };
  p.init = function () {
    this.root.classList.add("workspace-sized");
    Object.keys(labels).forEach((key) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "workspace-resize";
      button.dataset.workspaceResize = key;
      button.setAttribute("role", "separator");
      button.setAttribute("aria-label", labels[key]);
      button.setAttribute(
        "aria-orientation",
        key.includes("Width") ? "vertical" : "horizontal"
      );
      button.title =
        labels[key] + " · drag or use arrow keys · double-click to reset";
      button.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) {
          return;
        }
        const collapsed =
          key === "frameHeight" &&
          this.panel(key).classList.contains("workspace-collapsed");
        this.drag = {
          key,
          x: event.clientX,
          y: event.clientY,
          collapsed,
          expanded: false,
          direction: this.direction(key),
          value: collapsed
            ? this.panel(key).getBoundingClientRect().height
            : this.actual[this.sizeKey(key)],
          before: { ...this.sizes }
        };
        button.focus({ preventScroll: true });
        button.setPointerCapture(event.pointerId);
        button.classList.add("dragging");
        event.preventDefault();
      });
      button.addEventListener("pointermove", (event) => {
        if (!this.drag) {
          return;
        }
        const d = this.drag,
          delta = key.includes("Width")
            ? event.clientX - d.x
            : event.clientY - d.y;
        if (d.collapsed && !d.expanded) {
          if (delta * d.direction < 4) {
            return;
          }
          const workspace = pskl.app.workspaceController;
          workspace.state = pskl.utils.WorkspaceLayout.collapse(
            workspace.state,
            "frames",
            false
          );
          d.expanded = true;
        }
        this.sizes[this.sizeKey(key)] =
          d.value + Math.round(delta * d.direction);
        this.layout_();
        this.sizes[this.sizeKey(key)] = this.actual[this.sizeKey(key)];
      });
      ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) =>
        button.addEventListener(type, (event) => {
          if (!this.drag) {
            return;
          }
          const d = this.drag;
          if (event.type !== "pointerup") {
            this.sizes = d.before;
          }
          if (d.expanded) {
            const workspace = pskl.app.workspaceController;
            workspace.commit(
              pskl.utils.WorkspaceLayout.collapse(
                workspace.state,
                "frames",
                event.type !== "pointerup"
              ),
              event.type === "pointerup"
                ? "Frames opened and resized"
                : "Frames resize cancelled"
            );
          }
          this.drag = null;
          button.classList.remove("dragging");
          this.layout_();
          this.save();
        })
      );
      button.addEventListener("dblclick", () => this.reset(key));
      button.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && this.drag && this.drag.key === key) {
          button.dispatchEvent(new Event("pointercancel"));
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const delta = (
          key.includes("Width")
            ? { ArrowLeft: -1, ArrowRight: 1 }
            : { ArrowUp: -1, ArrowDown: 1 }
        )[event.key];
        if (delta !== undefined) {
          if (
            key === "frameHeight" &&
            this.panel(key).classList.contains("workspace-collapsed")
          ) {
            if (delta * this.direction(key) <= 0) {
              event.preventDefault();
              event.stopPropagation();
              return;
            }
            pskl.app.workspaceController.setCollapsed("frames", false);
          }
          this.sizes[this.sizeKey(key)] =
            this.actual[this.sizeKey(key)] +
            delta * this.direction(key) * (event.shiftKey ? 1 : 10);
          this.layout_();
          this.sizes[this.sizeKey(key)] = this.actual[this.sizeKey(key)];
          this.save();
          event.preventDefault();
        } else if (event.key === "Home") {
          this.reset(key);
          event.preventDefault();
        }
        event.stopPropagation();
      });
      this.root.append(button);
      this.handles[key] = button;
    });
    document
      .querySelectorAll(".right-panels-scroller")
      .forEach((scroller) =>
        scroller.addEventListener("scroll", () => this.position_())
      );
    this.observer = new ResizeObserver(() => this.layout_());
    this.observer.observe(this.root);
    this.previewObserver = new ResizeObserver(() => this.layout_());
    this.previewObserver.observe(
      document.querySelector("#animated-preview-container")
    );
    this.paneObserver = new ResizeObserver(() => this.position_());
    this.paneObserver.observe(document.querySelector("#layer-options"));
    $.subscribe(Events.USER_SETTINGS_CHANGED, (_event, key) => {
      if (key === pskl.UserSettings.WORKSPACE_LAYOUT) {
        this.sizes = this.normalize(pskl.UserSettings.get(key));
        this.layout_();
      } else if (key === pskl.UserSettings.TRANSFORM_SHOW_MORE) {
        const content = document.querySelector(
          ".transformations-container .tools-wrapper"
        );
        this.sizes.transformHeight = pskl.UserSettings.get(key)
          ? Math.max(this.actual.transformHeight, content.scrollHeight + 38)
          : defaults.transformHeight;
        this.layout_();
        this.save();
      }
    });
    this.layout_();
  };
  p.panel = function (key) {
    if (key === "layerHeight") {
      const shared = document
        .querySelector(".layers-column")
        .closest(".workspace-shared-row");
      if (shared) {
        return shared;
      }
    }
    if (key === "sideWidth") {
      const previewSide = document
        .querySelector(".workspace-preview-panel")
        .closest(".workspace-side");
      return (
        previewSide ||
        document.querySelector(".workspace-side:not(.workspace-side-empty)") ||
        document.querySelector(".workspace-preview-panel")
      );
    }
    return document.querySelector(selectors[key]);
  };
  p.sizeKey = function (key) {
    // A dock containing other panels still needs the wider panel sizing.
    if (
      key === "toolsWidth" &&
      pskl.app.workspaceController.state.toolsStacked
    ) {
      return this.panel(key).closest(".workspace-tools-only")
        ? "stackedToolsWidth"
        : "sideWidth";
    }
    if (key === "frameHeight") {
      const state = pskl.app.workspaceController.state;
      const zone = pskl.utils.WorkspaceLayout.zone(state, "frames");
      if (
        state.sharedRows.includes(zone) &&
        pskl.utils.WorkspaceLayout.zone(state, "layers") === zone &&
        !state.collapsed.includes("frames") &&
        !state.collapsed.includes("layers")
      ) {
        return "layerHeight";
      }
    }
    return key === "layerWidth" &&
      this.panel(key).closest(".workspace-shared-row")
      ? "sharedLayerWidth"
      : key;
  };
  p.direction = function (key) {
    const dock = this.panel(key).closest("[data-dock]");
    const zone = dock
      ? dock.dataset.dock
      : pskl.app.workspaceController.state.tools;
    if (key === "sideWidth") {
      return zone === "right" ? -1 : 1;
    }
    if (key === "toolsWidth") {
      return zone === "left" ? 1 : -1;
    }
    if (key === "layerWidth" && this.sizeKey(key) === "sharedLayerWidth") {
      return -1;
    }
    if (["frameHeight", "layerHeight", "toolsHeight"].includes(key)) {
      return zone === "bottom" ? -1 : 1;
    }
    return 1;
  };
  p.layout_ = function () {
    const workspace = pskl.app.workspaceController;
    const state = workspace.state;
    const s = this.normalize(this.sizes),
      width = this.root.clientWidth,
      height = this.root.clientHeight;
    s.toolsWidth = clamp(
      s.toolsWidth,
      54,
      Math.max(54, Math.min(198, width - 430))
    );
    // Tools owns its width when it has a dock to itself. Reserve space
    // for it independently so dragging it never resizes Preview.
    const columns =
      document.querySelectorAll(
        ".workspace-side:not(.workspace-side-empty, .workspace-tools-only)"
      ).length || 1;
    const toolsOnly = this.panel("toolsWidth").closest(".workspace-tools-only");
    const reserved = toolsOnly ? 64 : state.toolsStacked ? 0 : s.toolsWidth;
    s.sideWidth = clamp(
      s.sideWidth,
      170,
      Math.max(170, Math.min(420, (width - reserved - 250) / columns))
    );
    if (toolsOnly) {
      s.stackedToolsWidth = Math.max(
        54,
        Math.min(s.stackedToolsWidth, width - s.sideWidth - 260)
      );
    }
    s.frameHeight = clamp(
      s.frameHeight,
      document.querySelector(".frames-column").closest(".workspace-side")
        ? 160
        : 94,
      Math.max(160, Math.min(500, height - 180))
    );
    s.layerHeight = clamp(
      s.layerHeight,
      80,
      Math.max(80, Math.min(650, height - s.frameHeight - 160))
    );
    const space = document.querySelector(".workspace-stack").clientWidth;
    s.layerWidth = clamp(s.layerWidth, Math.min(240, space), space);
    const shared = document
      .querySelector(".layers-column")
      .closest(".workspace-shared-row");
    const sharedSpace = shared ? shared.parentElement.clientWidth : space;
    const minimum = Math.min(160, Math.max(0, (sharedSpace - 6) / 2));
    s.sharedLayerWidth = clamp(
      s.sharedLayerWidth,
      minimum,
      Math.max(minimum, sharedSpace - minimum - 6)
    );
    s.previewHeight = clamp(
      s.previewHeight,
      96,
      Math.max(96, Math.min(500, height - 210))
    );
    if (
      state.toolsStacked &&
      (workspace.isCompact() || state.preview === state.tools)
    ) {
      // Preview and Tools can be pinned in the same column.
      // Leave room for it and the scrolling panels without losing saved sizes.
      s.toolsHeight = clamp(
        s.toolsHeight,
        82,
        Math.max(82, height - s.previewHeight - 182)
      );
    }
    this.actual = s;
    const vars = {
      "--workspace-side-width": s.sideWidth,
      "--workspace-tools-width": toolsOnly ? s.stackedToolsWidth : s.toolsWidth,
      "--workspace-tools-height": s.toolsHeight,
      "--workspace-frame-height": s.frameHeight,
      "--workspace-layer-height": s.layerHeight,
      "--workspace-layer-width": s.layerWidth,
      "--workspace-shared-layer-width": s.sharedLayerWidth,
      "--workspace-preview-width": s.sideWidth - 10,
      "--workspace-preview-height": s.previewHeight,
      "--workspace-transform-height": s.transformHeight,
      "--workspace-palette-height": s.paletteHeight,
      "--workspace-fx-height": s.fxHeight
    };
    Object.entries(vars).forEach(([key, value]) =>
      this.root.style.setProperty(key, value + "px")
    );
    this.root.classList.toggle(
      "workspace-narrow-tools",
      (toolsOnly ? s.stackedToolsWidth : s.toolsWidth) < 100 &&
        (toolsOnly || !state.toolsStacked) &&
        ["left", "right"].includes(state.tools)
    );
    const preview = pskl.app.previewController;
    if (
      preview.viewportWidth !== s.sideWidth - 10 ||
      preview.viewportHeight !== s.previewHeight
    ) {
      preview.setViewportSize(s.sideWidth - 10, s.previewHeight);
    }
    pskl.app.workspaceController.render();
    pskl.app.drawingController.requestRelayout_();
    this.position_();
  };
  p.position_ = function () {
    if (!this.actual) {
      return;
    }
    const state = pskl.app.workspaceController.state;
    const horizontalTools = ["top", "bottom"].includes(state.tools);
    Object.keys(labels).forEach((key) => {
      const panel = this.panel(key),
        rect = panel.getBoundingClientRect(),
        b = this.handles[key];
      const vertical = key.includes("Width"),
        direction = this.direction(key);
      const edge = vertical
        ? direction > 0
          ? rect.right
          : rect.left
        : ["frameHeight", "layerHeight", "toolsHeight"].includes(key) &&
            direction < 0
          ? rect.top
          : rect.bottom;
      const box = vertical
        ? [edge - 4, rect.top, 8, rect.height]
        : [rect.left, edge - 4, rect.width, 8];
      // Keep the tool grip on the canvas side of the fixed toolbar. Raising
      // every grip above the toolbar would also put them above Save/Import.
      if (key === "toolsWidth") {
        box[0] = direction > 0 ? rect.right : rect.left - 8;
      }
      const scroll = panel.closest(".right-panels-scroller, .workspace-stack"),
        view = scroll && scroll.getBoundingClientRect();
      b.hidden =
        !(this.drag && this.drag.key === key) &&
        ((key === "toolsWidth" && horizontalTools) ||
          (key === "toolsHeight" && !horizontalTools && !state.toolsStacked) ||
          (key === "layerWidth" && !!panel.closest(".workspace-side")) ||
          (key === "frameHeight" && !!panel.closest(".workspace-shared-row")) ||
          (key !== "sideWidth" &&
            key !== "frameHeight" &&
            !!panel.closest(".workspace-collapsed")) ||
          !rect.width ||
          !rect.height ||
          (view &&
            (vertical
              ? rect.bottom < view.top || rect.top > view.bottom
              : edge < view.top - 1 || edge > view.bottom + 1)));
      Object.assign(b.style, {
        left: box[0] + "px",
        top: box[1] + "px",
        width: box[2] + "px",
        height: box[3] + "px"
      });
      const collapsedFrames =
        key === "frameHeight" &&
        panel.classList.contains("workspace-collapsed");
      if (key === "frameHeight") {
        b.title = collapsedFrames
          ? "Drag outward to open and resize Frames"
          : labels[key] + " · drag or use arrow keys · double-click to reset";
      }
      b.setAttribute(
        "aria-valuemin",
        collapsedFrames ? Math.round(rect.height) : limits[this.sizeKey(key)][0]
      );
      b.setAttribute("aria-valuemax", limits[this.sizeKey(key)][1]);
      b.setAttribute(
        "aria-valuenow",
        Math.round(
          collapsedFrames ? rect.height : this.actual[this.sizeKey(key)]
        )
      );
      if (key === "layerWidth") {
        const shared = this.sizeKey(key) === "sharedLayerWidth";
        b.setAttribute(
          "aria-label",
          shared ? "Resize Frames and Layers split" : labels[key]
        );
        b.title =
          (shared ? "Resize Frames and Layers split" : labels[key]) +
          " · drag or use arrow keys · double-click to reset";
      }
    });
  };
  p.reset = function (key) {
    const sizeKey = this.sizeKey(key);
    this.sizes[sizeKey] =
      sizeKey === "sharedLayerWidth"
        ? this.panel(key).parentElement.clientWidth / 2
        : defaults[sizeKey];
    this.layout_();
    this.save();
  };
  p.resetAll = function () {
    this.sizes = { ...defaults };
    this.layout_();
    this.save();
  };
  p.save = function () {
    pskl.UserSettings.set(pskl.UserSettings.WORKSPACE_LAYOUT, {
      ...this.sizes
    });
  };
})();
