(function () {
  const keyboard = pskl.service.keyboard;
  const controls = {
    PUPPET: "Pose joints and animate a rig.",
    PARTICLES: "Preview particle effects and bake frames.",
    TILES: "Paint tiles and edit maps.",
    ASSETS: "Browse saved artwork and place assets.",
    SAVE_ASSET: "Choose artwork to save to your library.",
    EDGE: "Preview patterns, sample colors and edit gradients.",
    QUICK: "Apply 4×4 Bayer to adjacent colors immediately (8 px).",
    LAYOUTS: "Drag guides to move them. Drag edges or corners to resize.",
    GUIDES: "Show or hide all guide layers together.",
    PALETTE: "Build a palette from your drawing colors."
  };

  keyboard.bindStudioShortcuts = function (service) {
    const all = service.getShortcuts();
    for (const [name, shortcut] of Object.entries(keyboard.Shortcuts.STUDIO)) {
      const id = shortcut.getId();
      const rotation = name === "DIAGONAL" || name === "ROTATE";
      const selector = rotation
        ? name === "DIAGONAL"
          ? '[data-tool-id="tool-rotate-45"]'
          : '[data-tool-id="tool-rotate"]'
        : "[data-" + id + "]";
      // The helper may still be waiting for the drawing tools to mount.
      const button =
        name === "PALETTE"
          ? pskl.app.paletteHelperController.launcher
          : document.querySelector(selector) ||
            (name === "SAVE_ASSET" &&
              document.querySelector('[data-asset-action="capture"]'));
      if (!button) {
        continue;
      }
      // Preserve shortcuts customized before the new defaults existed.
      if (
        !shortcut.isCustom() &&
        all.some(
          (other) =>
            other !== shortcut &&
            other.isCustom() &&
            other
              .getKeys()
              .some((key) =>
                keyboard.KeyUtils.equals(key, shortcut.getDisplayKey())
              )
        )
      ) {
        shortcut.updateKeys([]);
      }
      const refresh = () => {
        const descriptors = rotation
          ? [
              { description: "Rotate the current frame counterclockwise." },
              { key: "alt", description: "Click to rotate clockwise" },
              { key: "shift", description: "Click for all frames" },
              { key: "ctrl", description: "Click for all unlocked layers" }
            ]
          : [{ description: controls[name] }];
        const assigned = !shortcut.isUndefined();
        button.removeAttribute("title");
        button.setAttribute("rel", "tooltip");
        button.dataset.placement =
          name === "PALETTE" ? "right" : name === "SAVE_ASSET" ? "top" : "left";
        button.dataset.originalTitle = pskl.utils.TooltipFormatter.format(
          shortcut.getDescription(),
          assigned ? shortcut : null,
          descriptors
        );
        if (assigned) {
          button.setAttribute(
            "aria-keyshortcuts",
            shortcut
              .getDisplayKey()
              .replace("shift+", "Shift+")
              .replace(
                "ctrl+",
                pskl.utils.UserAgent.isMac ? "Meta+" : "Control+"
              )
              .replace("alt+", "Alt+")
          );
        } else {
          button.removeAttribute("aria-keyshortcuts");
        }
      };
      refresh();
      $.subscribe(Events.SHORTCUTS_CHANGED, refresh);
      service.registerShortcut(shortcut, (_, event) => {
        if (
          event.repeat ||
          pskl.app.mouseStateService.isLeftButtonPressed() ||
          pskl.app.mouseStateService.isRightButtonPressed() ||
          event.isComposing ||
          event.defaultPrevented ||
          (pskl.utils.UserAgent.isMac && event.ctrlKey) ||
          document.querySelector(
            "#dialog-container-wrapper.show,dialog[open],#asset-library:not([hidden])"
          )
        ) {
          return;
        }
        if (rotation && !pskl.utils.PixelPreview.ready()) {
          return;
        }
        // A shortcut activates a normal click. Its Shift must not broaden
        // a rotation to all frames.
        if (button.dataset.assetAction === "capture") {
          pskl.app.assetLibraryController.open();
        }
        button.click();
      });
    }
  };
})();
