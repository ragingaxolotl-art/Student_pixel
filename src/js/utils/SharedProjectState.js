// Transfer values between the two JavaScript realms, never model instances.
// Typed pixel values preserve partial alpha without a PNG encode/decode step.
(function () {
  const ns = $.namespace("pskl.utils");
  const clone = (value) => JSON.parse(JSON.stringify(value));
  ns.SharedProjectState = {
    capture: function () {
      const app = pskl.app,
        c = app.piskelController,
        p = c.getPiskel();
      return {
        project: {
          width: p.getWidth(),
          height: p.getHeight(),
          fps: c.getFPS(),
          descriptor: clone(p.getDescriptor()),
          hiddenFrames: clone(p.hiddenFrames || []),
          toolState: clone(p.toolState || {}),
          layers: p.getLayers().map((layer) => ({
            name: layer.getName(),
            opacity: layer.getOpacity(),
            rowState: clone(layer.rowState || {}),
            frames: layer
              .getFrames()
              .map((frame) => Array.from(frame.getPixels()))
          }))
        },
        // Keep consecutive turns reversible across tabs, even when pixels
        // temporarily rotate beyond the canvas. Never export this cache.
        rotations: pskl.tools.transform.TransformUtils.captureRotationStates(
          p
        ).map(({ source, ...state }) => ({
          ...state,
          pixels: source.getPixels()
        })),
        layer: c.getCurrentLayerIndex(),
        frame: c.getCurrentFrameIndex(),
        dirty: app.savedStatusService.isDirty(),
        colors: {
          primary: app.selectedColorsService.getPrimaryColor(),
          secondary: app.selectedColorsService.getSecondaryColor()
        },
        version: ns.DownloadNaming.getVersion(p)
      };
    },
    apply: function (state) {
      const app = pskl.app,
        c = app.piskelController,
        history = app.historyService;
      const current = this.capture();
      const changed =
        JSON.stringify(current.project) !== JSON.stringify(state.project);
      if (changed) {
        const data = state.project;
        if (!data.layers.length || !data.layers[0].frames.length) {
          throw new Error("The drawing has no layers or frames.");
        }
        const p = new pskl.model.Piskel(
          data.width,
          data.height,
          data.fps,
          new pskl.model.piskel.Descriptor(
            data.descriptor.name,
            data.descriptor.description
          )
        );
        p.toolState = clone(data.toolState);
        p.hiddenFrames = clone(data.hiddenFrames);
        data.layers.forEach((item) => {
          const layer = new pskl.model.Layer(item.name);
          layer.setOpacity(item.opacity);
          layer.rowState = clone(item.rowState);
          item.frames.forEach((pixels) => {
            if (pixels.length !== data.width * data.height) {
              throw new Error("A drawing frame has invalid dimensions.");
            }
            layer.addFrame(
              pskl.model.Frame.fromPixelGrid(pixels, data.width, data.height)
            );
          });
          p.addLayer(layer);
        });
        c.setPiskel(p, { noSnapshot: true });
      }
      if (state.rotations?.length || (!changed && current.rotations.length)) {
        const { width, height } = state.project;
        pskl.tools.transform.TransformUtils.restoreRotationStates(
          c.getPiskel(),
          (state.rotations || []).map(({ pixels, ...rotation }) => ({
            ...rotation,
            source: pskl.model.Frame.fromPixelGrid(pixels, width, height)
          }))
        );
      }
      const core = c.getWrappedPiskelController();
      core.setCurrentLayerIndex(
        Math.min(state.layer, c.getLayers().length - 1)
      );
      core.setCurrentFrameIndex(Math.min(state.frame, c.getFrameCount() - 1));
      ns.DownloadNaming.rememberVersion(c.getPiskel(), state.version);
      if (changed) {
        // The initial empty editor is a receiving canvas, not an undo step.
        const initial = current.project;
        const wasEmpty =
          history.stateQueue.length === 1 &&
          initial.layers.length === 1 &&
          initial.layers[0].frames.length === 1 &&
          ns.DownloadNaming.isUnnamed(initial.descriptor.name) &&
          initial.layers[0].frames[0].every((pixel) => !pixel);
        if (wasEmpty) {
          history.stateQueue = [];
          history.currentIndex = -1;
        }
        history.saveState({ type: pskl.service.HistoryService.SNAPSHOT });
      }
      app.savedStatusService.lastSavedStateIndex = state.dirty
        ? "shared-unsaved-project"
        : history.getCurrentStateId();
      if (state.colors) {
        $.publish(Events.SELECT_PRIMARY_COLOR, [state.colors.primary]);
        $.publish(Events.SELECT_SECONDARY_COLOR, [state.colors.secondary]);
      }
      $.publish(Events.PISKEL_RESET);
      $.publish(Events.PISKEL_DESCRIPTOR_UPDATED);
      $.publish(Events.TOOL_RELEASED);
      return changed;
    }
  };
  window.piskelReadyCallbacks = window.piskelReadyCallbacks || [];
  window.piskelReadyCallbacks.push(function () {
    pskl.editorReady = true;
    window.dispatchEvent(new Event("piskel-editor-ready"));
  });
})();
