(function () {
  pskl.controller.initStudioRail = function (app) {
    const c = app.piskelController;
    const rail = document.querySelector(".action-rail");
    const buttons = rail.querySelector(".action-buttons");
    const toggle = rail.querySelector("[data-toggle-layouts]");
    const preview = document.querySelector("#animated-preview-container");
    const tabs = app.layersListController.previewTabs;
    if (tabs) {
      tabs.append(toggle);
    } else {
      // The classic preview has no FX or manipulation tabs.
      toggle.classList.add("student-guide-toggle");
      document.body.append(toggle);
    }
    function fit() {
      const rect = preview.getBoundingClientRect();
      if (!tabs) {
        toggle.style.left = Math.min(innerWidth - 30, rect.right + 2) + "px";
        toggle.style.top = rect.top + 4 + "px";
      }
      const group = (tabs || toggle).getBoundingClientRect();
      const top = Math.max(
        document.querySelector("#main-wrapper").getBoundingClientRect().top,
        group.right > innerWidth - 50 && group.top < innerHeight / 2
          ? group.bottom + 8
          : 0
      );
      const bottom =
        group.right > innerWidth - 50 && group.top >= innerHeight / 2
          ? group.top
          : innerHeight;
      const height = Math.max(80, bottom - top - 6);
      const count = buttons.querySelectorAll("[data-setting],button").length;
      const scale = Math.max(0.72, Math.min(1, height / (48 * count + 8)));
      rail.style.height = height + "px";
      rail.style.marginTop = top + "px";
      buttons.style.zoom = scale;
    }
    new ResizeObserver(fit).observe(preview);
    if (tabs) {
      new MutationObserver(fit).observe(tabs, {
        attributes: true,
        attributeFilter: ["style", "hidden"]
      });
    }
    window.addEventListener("resize", fit);
    fit();
    const dialogs = pskl.controller.dialogs;
    const edge = dialogs.EdgeDitherDialogController;
    const layouts = dialogs.LayoutsDialogController;
    for (const [key, id] of Object.entries({
      puppet: "puppet-studio",
      particles: "particle-studio",
      tiles: "tile-studio"
    })) {
      rail
        .querySelector("[data-open-" + key + "]")
        .addEventListener("click", () =>
          $.publish(Events.DIALOG_SHOW, [{ dialogId: id }])
        );
    }
    rail
      .querySelector("[data-open-layouts]")
      .addEventListener("click", () => layouts.open());
    toggle.addEventListener("click", () => layouts.toggle(c));
    rail
      .querySelector("[data-open-edge-dither]")
      .addEventListener("click", () => edge.open(c));
    rail
      .querySelector("[data-quick-edge-dither]")
      .addEventListener("click", () => edge.quick(c));
    app.assetLibraryController = new pskl.controller.AssetLibraryController(c);
    app.assetLibraryService = app.assetLibraryController.service;
    app.assetLibraryController.init();
    pskl.service.keyboard.bindStudioShortcuts(app.shortcutService);
  };
})();
