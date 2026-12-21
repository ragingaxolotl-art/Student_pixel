(function () {
  const ns = $.namespace("pskl.controller");

  // One queue in the parent page serves both editor realms. Only plain project
  // states cross between them; model instances and histories never do.
  ns.ProjectFileQueueController = function (element, getWindow, isSwitching) {
    this.element = element;
    this.getWindow = getWindow;
    this.isSwitching = isSwitching;
    this.entries = [];
    this.editorFiles = new WeakMap();
    this.index = -1;
    this.busy = false;
    this.select = element.querySelector("[data-project-files-select]");
    this.previous = element.querySelector("[data-project-files-previous]");
    this.next = element.querySelector("[data-project-files-next]");
    this.add = element.querySelector("[data-project-files-add]");
    this.input = element.querySelector("[data-project-files-input]");
    this.status = element.querySelector("[data-project-files-status]");
    this.add.addEventListener("click", () => this.input.click());
    this.input.addEventListener("change", () => {
      this.addFiles(Array.from(this.input.files));
      this.input.value = "";
    });
    this.previous.addEventListener("click", () => this.open(this.index - 1));
    this.next.addEventListener("click", () => this.open(this.index + 1));
    this.select.addEventListener("change", () =>
      this.open(Number(this.select.value))
    );
    // Native select keys must not become editor-tab or drawing shortcuts.
    element.addEventListener("keydown", (event) => event.stopPropagation());
    element.addEventListener("click", (event) => event.stopPropagation());
    window.addEventListener("beforeunload", (event) => {
      if (
        this.entries.some(
          (entry, index) => index !== this.index && entry.state.dirty
        )
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
  };

  const proto = ns.ProjectFileQueueController.prototype;
  proto.notify = function (content) {
    const w = this.getWindow();
    w.$.publish(w.Events.SHOW_NOTIFICATION, [{ content, hideDelay: 8000 }]);
  };
  proto.available = function (ignoreBusy) {
    const w = this.getWindow(),
      app = w.pskl.app;
    if ((!ignoreBusy && this.busy) || this.isSwitching()) {
      return false;
    }
    if (
      w.pskl.utils.DownloadNaming.isOpen() ||
      app.dialogsController.currentDialog_ ||
      (app.layersListController && app.layersListController.pendingLayer)
    ) {
      this.notify(
        "Close the open dialog, or apply/cancel the layer preview, before opening another file."
      );
      return false;
    }
    return true;
  };
  proto.refresh = function () {
    this.select.replaceChildren();
    this.entries.forEach((entry, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = entry.label;
      this.select.appendChild(option);
    });
    if (!this.entries.length) {
      const option = document.createElement("option");
      option.textContent = "Drop .piskel files here";
      this.select.appendChild(option);
    } else {
      this.select.value = String(this.index);
    }
    this.select.title =
      this.entries[this.index]?.filename || "Drop .piskel files here";
    this.select.disabled = this.busy || !this.entries.length;
    this.previous.disabled = this.next.disabled =
      this.busy || this.entries.length < 2;
    this.add.disabled = this.busy;
    this.status.textContent = this.busy
      ? "Loading…"
      : this.entries.length
        ? `${this.index + 1} / ${this.entries.length}`
        : "";
    this.element.setAttribute("aria-busy", String(this.busy));
  };
  proto.stash = function () {
    const w = this.getWindow();
    if (w.pskl.app.selectionManager.currentSelection) {
      w.pskl.app.selectionManager.commit();
    }
    const state = w.pskl.utils.SharedProjectState.capture();
    if (this.index >= 0) {
      this.entries[this.index].state = state;
      return;
    }
    const project = state.project;
    const hasArtwork =
      project.layers.length > 1 ||
      project.layers.some(
        (layer) =>
          layer.frames.length > 1 ||
          layer.frames.some((pixels) => pixels.some((pixel) => pixel))
      );
    if (
      hasArtwork ||
      state.dirty ||
      !w.pskl.utils.DownloadNaming.isUnnamed(project.descriptor.name)
    ) {
      this.entries.push({
        label: project.descriptor.name + " (current drawing)",
        state
      });
      this.index = 0;
    }
  };
  proto.show = function (index) {
    const w = this.getWindow();
    const state = this.entries[index].state;
    this.element.dispatchEvent(new Event("project-changing"));
    w.pskl.utils.SharedProjectState.apply(state);
    this.resetHistory(w, state);
    this.index = index;
    this.editorFiles.set(w, index);
  };
  proto.resetHistory = function (w, state) {
    const app = w.pskl.app;
    // Undo in one student's file must never restore another student's artwork.
    app.historyService.stateQueue = [];
    app.historyService.currentIndex = -1;
    app.historyService.saveState({
      type: w.pskl.service.HistoryService.SNAPSHOT
    });
    app.savedStatusService.lastSavedStateIndex = state.dirty
      ? "queued-unsaved-project"
      : app.historyService.getCurrentStateId();
    w.$.publish(w.Events.PISKEL_SAVED_STATUS_UPDATE);
  };
  proto.editorSelected = function (w) {
    if (this.index < 0) {
      return;
    }
    if (this.editorFiles.get(w) !== this.index) {
      this.resetHistory(w, w.pskl.utils.SharedProjectState.capture());
      this.editorFiles.set(w, this.index);
    }
  };
  proto.open = function (index) {
    if (!this.entries.length || !this.available()) {
      this.refresh();
      return;
    }
    index = (index + this.entries.length) % this.entries.length;
    if (index === this.index) {
      return;
    }
    this.stash();
    try {
      this.show(index);
    } catch (error) {
      this.notify("Could not open this file: " + error.message);
    }
    this.refresh();
  };
  proto.read = async function (file) {
    const raw = await file.text();
    const p = await new Promise((resolve, reject) => {
      // Legacy decoders may not call back for an unreadable embedded PNG.
      const timeout = window.setTimeout(
        () => reject(new Error("Unreadable artwork")),
        10000
      );
      const done = (callback) => (value) => {
        window.clearTimeout(timeout);
        callback(value);
      };
      pskl.utils.PiskelFileUtils.decodePiskelFile(
        raw,
        done(resolve),
        done(reject)
      );
    });
    if (!p.getLayers().length || !p.getFrameCount()) {
      throw new Error("No artwork frames");
    }
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const base = file.name.replace(/\.piskel$/i, "");
    const version = base.match(/-v(\d+(?:\.\d+)*)/i);
    // Classroom downloads use "Project-YYYYMMDD-HHMMSS - First Last".
    // Keep both names intact; do not split a student's first and last name.
    const separator = base.lastIndexOf(" - ");
    const versionSuffix = base.match(/^(.*?-v\d+(?:\.\d+)*)(?:[\s_-]+)(.+)$/i);
    const student =
      separator > 0
        ? base.slice(separator + 3).trim()
        : versionSuffix
          ? versionSuffix[2]
          : "";
    const artwork =
      separator > 0
        ? base.slice(0, separator).trim()
        : versionSuffix
          ? versionSuffix[1]
          : base;
    const label = student ? student + " — " + artwork : base;
    return {
      filename: file.name,
      label,
      student,
      state: {
        project: {
          width: p.getWidth(),
          height: p.getHeight(),
          fps: p.fps,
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
        layer: 0,
        frame: 0,
        dirty: false,
        version: version ? version[1] : null
      }
    };
  };
  proto.addFiles = async function (files) {
    if (!this.available()) {
      return;
    }
    const projects = files.filter((file) => /\.piskel$/i.test(file.name));
    if (!projects.length) {
      this.notify("Choose .piskel project files to browse.");
      return;
    }
    this.busy = true;
    this.refresh();
    const valid = [],
      failed = [];
    try {
      for (const file of projects) {
        try {
          valid.push(await this.read(file));
        } catch (_error) {
          failed.push(file.name);
        }
      }
      if (valid.length && this.available(true)) {
        // Capture after reading so any edits made during loading are retained.
        this.stash();
        const first = this.entries.length;
        this.entries.push(...valid);
        this.show(first);
      }
      if (failed.length || files.length > projects.length) {
        this.notify(
          [
            failed.length ? "Could not open: " + failed.join(", ") : "",
            files.length > projects.length
              ? "Only .piskel files were added; other files were skipped."
              : ""
          ]
            .filter(Boolean)
            .join(" ")
        );
      }
    } catch (error) {
      this.notify("Could not open these files: " + error.message);
    } finally {
      this.busy = false;
      this.refresh();
    }
  };
})();
