(function () {
  const u = pskl.utils;
  function notify(content) {
    $.publish(Events.SHOW_NOTIFICATION, [{ content }]);
  }
  function ready() {
    if (
      pskl.app.layersListController.pendingLayer ||
      pskl.app.selectionManager.activeTool_?.isMovingContent_
    ) {
      notify("Finish placing the selection or layer first.");
      return false;
    }
    return true;
  }
  function save(state) {
    $.publish(Events.PISKEL_SAVE_STATE, {
      type: pskl.service.HistoryService.SNAPSHOT,
      state
    });
    $.publish(Events.PISKEL_RESET);
  }
  function newLayer(controller, name, pixels) {
    const layer = pskl.model.Layer.fromFrames(
      name,
      controller
        .getCurrentLayer()
        .getFrames()
        .map((f) => pskl.model.Frame.createEmptyFromFrame(f))
    );
    layer.rowState.groupNodeId = u.Uuid.generate();
    layer.getFrameAt(controller.getCurrentFrameIndex()).setPixels(pixels);
    return layer;
  }

  function paint(canvas, pixels) {
    const bytes = new Uint8ClampedArray(
      pixels.buffer,
      pixels.byteOffset,
      pixels.byteLength
    );
    canvas
      .getContext("2d")
      .putImageData(new ImageData(bytes, canvas.width, canvas.height), 0, 0);
  }

  function init(dialog) {
    const root = document.querySelector(".pixel-dialog");
    const canvas = root.querySelector("canvas");
    const frame = dialog.controller.getCurrentFrame();
    canvas.width = frame.getWidth();
    canvas.height = frame.getHeight();
    const zoom = root.querySelector("[data-zoom]");
    for (const option of zoom.options) {
      if (Number(option.value)) {
        option.value = option.textContent;
        option.textContent += "×";
      }
    }
    function fit() {
      const stage = canvas.parentNode;
      const scale =
        Number(zoom.value) ||
        Math.min(
          (stage.clientWidth - 20) / canvas.width,
          (stage.clientHeight - 20) / canvas.height
        );
      canvas.style.width = Math.max(1, Math.round(canvas.width * scale)) + "px";
      canvas.style.height =
        Math.max(1, Math.round(canvas.height * scale)) + "px";
    }
    dialog.addEventListener(zoom, "change", fit);
    const observer = new ResizeObserver(fit);
    observer.observe(canvas.parentNode);
    dialog.destroy = function () {
      observer.disconnect();
      this.superclass.destroy.call(this);
    };
    dialog.addEventListener(root, "keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        dialog.closeDialog();
      }
      if (e.key === "Tab") {
        const targets = Array.from(
          root.querySelectorAll("button,select,input")
        ).filter((el) => el.offsetWidth && !el.disabled);
        const start = targets[0],
          end = targets[targets.length - 1];
        if (e.target === (e.shiftKey ? start : end)) {
          e.preventDefault();
          (e.shiftKey ? end : start).focus();
        }
      }
    });
    dialog.addEventListener(
      root.querySelector("[data-cancel]"),
      "click",
      dialog.closeDialog
    );
    root.querySelector("[data-context]").textContent =
      "Frame " +
      (dialog.controller.getCurrentFrameIndex() + 1) +
      " · " +
      canvas.width +
      " × " +
      canvas.height +
      " px";
    root.focus();
    fit();
    return { root, canvas };
  }
  // These keys belong to the focused preview only. Use the button handlers
  // so clicks and keys share the same undo, disabled and visibility rules.
  function bindControls(dialog, entries) {
    const keys = new Map();
    for (const [key, target, description, placement = "top"] of entries) {
      const button =
        typeof target === "string" ? dialog.root.querySelector(target) : target;
      keys.set(key, button);
      const label = button.getAttribute("aria-label") || button.textContent;
      button.setAttribute("aria-keyshortcuts", key);
      button.setAttribute("rel", "tooltip");
      button.removeAttribute("title");
      button.dataset.placement = placement;
      button.dataset.originalTitle = u.TooltipFormatter.format(
        label,
        {
          getDisplayKey: () =>
            key.replace("Meta+", "Cmd+").replace("Control+", "Ctrl+")
        },
        [{ description }]
      );
    }
    dialog.addEventListener(dialog.root, "keydown", (e) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        e.altKey ||
        e.target.matches(
          'input:not([type="checkbox"],[type="range"]),select,textarea'
        ) ||
        e.target.isContentEditable ||
        dialog.openColor ||
        dialog.draggingGuide
      ) {
        return;
      }
      const key =
        (e.metaKey ? "Meta+" : "") +
        (e.ctrlKey ? "Control+" : "") +
        (e.shiftKey ? "Shift+" : "") +
        e.key.toUpperCase();
      const button = keys.get(key);
      if (!button || button.disabled || !button.getClientRects().length) {
        return;
      }
      e.preventDefault();
      button.click();
    });
  }
  u.PixelPreview = { notify, ready, save, newLayer, paint, init, bindControls };
})();
