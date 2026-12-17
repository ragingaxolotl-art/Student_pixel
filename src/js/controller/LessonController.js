// Included only in the original editor. Ordinary editor links are unaffected.
(function () {
  const lesson = window.piskelLesson;
  if (!lesson) {
    return;
  }

  // The normal build gives the lesson its own browser backup database.
  pskl.UserSettings.storagePrefix_ = `LESSON_${lesson.id.replace(".", "")}_PISKEL_`;
  // A fresh lesson database must not migrate or remove the regular editor's
  // older browser saves. Lesson recovery uses its separate backup database.
  pskl.database.migrate.MigrateLocalStorageToIndexedDb.migrate = function () {
    return Promise.resolve();
  };

  // Disallow project replacement through settings, shortcuts and file drops.
  pskl.controller.settings.SettingsController.prototype.loadSetting_ =
    function () {};
  let active = lesson.subject;
  const dialogs = pskl.controller.dialogs.DialogsController.prototype;
  const showDialog = dialogs.showDialog;
  dialogs.showDialog = function (id) {
    if (
      [
        "cheatsheet",
        "create-palette",
        "unsupported-browser",
        "browse-backups"
      ].includes(id)
    ) {
      const result = showDialog.apply(this, arguments);
      if (
        id === "browse-backups" &&
        this.currentDialog_?.id === "browse-backups" &&
        !document.querySelector("[data-lesson-backup-now]")
      ) {
        const bar = document.createElement("div");
        bar.className = "lesson-backup-actions";
        bar.innerHTML =
          '<button type="button" data-lesson-backup-now>Back up now</button><p role="status">Automatic backups run every minute on this browser.</p>';
        if (lesson.shapes) {
          bar.querySelector("p").textContent =
            `Backups for the ${active} only. Switch shapes to see other backups.`;
        }
        document.querySelector(".backups-wizard-container").before(bar);
        const button = bar.querySelector("button");
        button.addEventListener("click", async () => {
          button.disabled = true;
          const service = pskl.app.backupService;
          const previousHash = service.lastHash;
          const previousSnapshotDate = service.nextSnapshotDate;
          try {
            if (pskl.app.selectionManager.currentSelection) {
              pskl.app.selectionManager.commit();
            }
            const serialized = pskl.utils.serialization.Serializer.serialize(
              pskl.app.piskelController.getPiskel()
            );
            service.lastHash = null;
            // Manual backups are checkpoints. Neither a later manual save nor
            // the next automatic save may overwrite this saved version.
            service.nextSnapshotDate = -1;
            await service.backup();
            const snapshots = await service.getSnapshotsBySessionId(
              pskl.app.sessionId
            );
            if (
              !snapshots.some((snapshot) => snapshot.serialized === serialized)
            ) {
              throw new Error("Backup not stored");
            }
            bar.querySelector("p").textContent =
              "Editable project backed up in this browser.";
            service.nextSnapshotDate = -1;
            const wizard = pskl.app.dialogsController.currentDialog_.controller;
            wizard.steps.SELECT_SESSION.instance.update();
          } catch (_error) {
            service.lastHash = previousHash;
            service.nextSnapshotDate = previousSnapshotDate;
            bar.querySelector("p").textContent =
              "Browser backup failed. Please download a GIF to keep an image of your work.";
          } finally {
            button.disabled = false;
          }
        });
      }
      return result;
    }
  };
  for (const type of ["drop", "dragover"]) {
    window.addEventListener(
      type,
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      true
    );
  }

  window.piskelReadyCallbacks.push(function () {
    const app = pskl.app;
    const controller = app.piskelController;
    const workspace = document.querySelector("#main-wrapper");
    const header = document.querySelector(".fake-piskelapp-header");
    // Keep the initialized Normal controls and their event listeners.
    const dither = lesson.dither
      ? [
          ...header.querySelectorAll(
            "#shape-dither-options, #dither-options, #dither-gradient-panel"
          )
        ]
      : [];
    header.replaceChildren();
    header.classList.add("lesson-header");
    header.innerHTML =
      `<div class="lesson-title"><strong>Lesson ${lesson.id}</strong><span>${lesson.title} · Student version</span></div>` +
      '<p class="lesson-status" role="status"></p>' +
      '<div class="lesson-actions"><button type="button" data-lesson-reset>Reset project</button>' +
      '<button type="button" data-lesson-backups disabled>Browser backups</button>' +
      '<button type="button" class="button-primary" data-lesson-save disabled>Save as GIF</button></div>';
    if (lesson.dither) {
      const row = document.createElement("div");
      row.className = "lesson-dither";
      row.append(...dither);
      header.append(row);
    }
    const reset = header.querySelector("[data-lesson-reset]");
    const save = header.querySelector("[data-lesson-save]");
    const status = header.querySelector(".lesson-status");
    const backups = header.querySelector("[data-lesson-backups]");
    backups.addEventListener("click", () =>
      app.dialogsController.showDialog("browse-backups")
    );
    const templates = new Map();
    const drawings = new Map();
    const history = app.historyService;
    const service = app.backupService;
    const session = app.sessionId;
    let busy = false;
    const picker = document.createElement("div");
    const label = (id) => id[0].toUpperCase() + id.slice(1);
    if (lesson.shapes) {
      const icons = {
        sphere: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z",
        egg: "M12 2C8 2 4.5 10 4.5 14a7.5 7.5 0 0 0 15 0C19.5 10 16 2 12 2Z",
        cylinder: "M5 5a7 3 0 1 0 14 0 7 3 0 1 0-14 0Zm0 0v14a7 3 0 0 0 14 0V5",
        cone: "M12 2 3 19C4 23 20 23 21 19Z",
        fish: "M2 13Q9 4 17 11L22 8V18L17 15Q9 21 2 13ZM9 8 12 5 16 10M10 18 13 21 14 17M6 12v1",
        pose: "M19 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM15 8l-5 5H4l5 4M10 13l3 4 7 5M15 8l-5-2 2-5M15 8l1 3-2 3",
        hand: "M5 22l1-8 2-6 4 1 6-2q2 1 0 3l-5 6-2 1v5ZM6 16l5 1M8 8l5-2 3-3q2 0 1 2l-3 3M10 7l3-6h2l-2 5M11 5l-1-4h1l1 2M11 9l5 1-3 3"
      };
      picker.className = "lesson-shapes";
      picker.setAttribute("role", "group");
      picker.setAttribute("aria-label", "Choose a shape");
      header.querySelector(".lesson-title").after(picker);
      for (const id of Object.keys(lesson.shapes)) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.shape = id;
        button.setAttribute("aria-pressed", String(id === active));
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[id]}"/></svg>${label(id)}`;
        button.addEventListener("click", (event) => {
          if (event.detail) {
            button.blur();
          }
          if (id !== active || !pskl.lessonReady) {
            restore(id);
          }
        });
        picker.append(button);
      }
      // Existing unsuffixed 2.3 sessions belong to the original sphere.
      // Scope both the backup picker and the retention limit to the shape.
      const database = service.backupDatabase;
      const getSessions = database.getSessions.bind(database);
      database.getSessions = async () => {
        const shape = active;
        return (await getSessions()).filter(
          (item) => (item.id.split(":")[1] || lesson.subject) === shape
        );
      };
      window.addEventListener("beforeunload", (event) => {
        if ([...drawings.values()].some((drawing) => drawing.dirty)) {
          event.preventDefault();
          event.returnValue = true;
        }
      });
    }

    async function rememberDrawing() {
      if (app.selectionManager.currentSelection) {
        app.selectionManager.commit();
      }
      const model = controller.getWrappedPiskelController();
      const project = model.getPiskel();
      if (service.backupDatabase.db && service.lastHash !== project.getHash()) {
        // Switching still works in memory when browser storage is unavailable.
        try {
          await service.backup();
        } catch {
          service.lastHash = null;
        }
      }
      drawings.set(active, {
        project,
        layer: model.getCurrentLayerIndex(),
        frame: model.getCurrentFrameIndex(),
        layerCounter: model.layerIdCounter,
        states: history.stateQueue,
        index: history.currentIndex,
        saved: app.savedStatusService.lastSavedStateIndex,
        dirty: app.savedStatusService.isDirty(),
        hash: service.lastHash,
        next: service.nextSnapshotDate
      });
    }
    const gif = new pskl.controller.settings.exportimage.GifExportController(
      controller,
      { getExportZoom: () => 1 }
    );
    gif.downloadDetails_ = { askName: true };

    function startShading() {
      const prefs = pskl.UserSettings;
      const previous = prefs.get(prefs.DITHER_SETTINGS);
      prefs.set(
        prefs.DITHER_SETTINGS,
        pskl.utils.DitherPaintUtils.settings({
          paint: "pen",
          mode: "density",
          density: 52,
          scale: "1",
          colors: "primary",
          fill: "pattern",
          gradient: previous?.gradient
        })
      );
      prefs.set(prefs.BRUSH_OPACITY, 100);
      app.penSizeService.setPenSize(1);
      $.publish(Events.SELECT_PRIMARY_COLOR, [Constants.DEFAULT_PEN_COLOR]);
      $.publish(Events.SELECT_TOOL, ["tool-dithering"]);
    }

    async function starter(id) {
      if (!templates.has(id)) {
        const file = lesson.shapes?.[id] || lesson.file;
        const response = await fetch(`lessons/${file}`, { cache: "no-cache" });
        if (!response.ok) {
          throw new Error("Starter file unavailable");
        }
        templates.set(id, await response.text());
      }
      return new Promise((resolve, reject) => {
        const timeout = window.setTimeout(
          () => reject(new Error("Starter file could not be read")),
          10000
        );
        const done = (callback) => (value) => {
          window.clearTimeout(timeout);
          callback(value);
        };
        pskl.utils.PiskelFileUtils.decodePiskelFile(
          templates.get(id),
          done(resolve),
          done(reject)
        );
      });
    }

    async function restore(id = active) {
      if (
        busy ||
        pskl.utils.DownloadNaming.isOpen() ||
        gif.versionedDownloadPending_
      ) {
        return;
      }
      busy = true;
      reset.disabled = save.disabled = backups.disabled = true;
      workspace.inert = true;
      header.classList.remove("lesson-error");
      status.textContent = `Loading the ${id} project…`;
      try {
        // Resolve the incoming starter before disturbing the current drawing.
        const drawing = drawings.get(id);
        const project = drawing?.project || (await starter(id));
        const switching = pskl.lessonReady && active !== id;
        if (switching) {
          await rememberDrawing();
        }
        $.publish(Events.SELECTION_DISMISSED);
        active = id;
        drawings.delete(id);
        if (lesson.shapes) {
          app.sessionId = id === lesson.subject ? session : `${session}:${id}`;
          service.lastHash = drawing ? drawing.hash : project.getHash();
          service.nextSnapshotDate = drawing?.next ?? -1;
        }
        controller.setPiskel(project, { noSnapshot: true });
        const model = controller.getWrappedPiskelController();
        model.setCurrentLayerIndex(
          drawing?.layer ?? project.getLayers().length - 1
        );
        model.setCurrentFrameIndex(drawing?.frame ?? 0);
        history.stateQueue = drawing?.states || [];
        history.currentIndex = drawing?.index ?? -1;
        if (drawing) {
          model.layerIdCounter = drawing.layerCounter;
          app.savedStatusService.lastSavedStateIndex = drawing.saved;
        } else {
          history.saveState({ type: pskl.service.HistoryService.SNAPSHOT });
          $.publish(Events.PISKEL_SAVED);
        }
        $.publish(Events.PISKEL_RESET);
        $.publish(Events.PISKEL_DESCRIPTOR_UPDATED);
        if (lesson.dither && !switching) {
          startShading();
        }
        for (const button of picker.children) {
          button.setAttribute(
            "aria-pressed",
            String(button.dataset.shape === id)
          );
        }
        reset.title = `Reset only the ${id}`;
        status.textContent = lesson.shapes
          ? "Press T for dithering. Switch shapes to return to your work. Back up each shape before closing."
          : "Save a GIF to submit. Browser backups keep editable work on this device.";
        if (id === "fish") {
          status.innerHTML =
            'Press T for dithering. Fish outline adapted from <a href="https://skfb.ly/6UvGL" target="_blank" rel="noopener">Fishes by VivernaNeva</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).';
        } else if (id === "pose") {
          status.innerHTML =
            'Press T for dithering. Pose outline adapted from <a href="https://sketchfab.com/3d-models/ball-joint-doll-basemesh-df21b9e5b2f34283aafb8bacee141496" target="_blank" rel="noopener">Ball Joint Doll Basemesh by ChamberSu1996</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).';
        } else if (id === "hand") {
          status.innerHTML =
            'Press T for dithering. Hand outline adapted from <a href="https://sketchfab.com/3d-models/mano-ikea-modelo-3-050bdf10452f40a28a465be87bba8c8a" target="_blank" rel="noopener">mano_ikea_Modelo_3 by finorris</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>).';
        }
        pskl.lessonReady = true;
      } catch (_error) {
        header.classList.add("lesson-error");
        status.textContent = pskl.lessonReady
          ? `Could not load the ${id}. Your ${active} is still open. Try again.`
          : `Could not load the ${id}. Choose Reset project to retry.`;
        templates.delete(id);
      } finally {
        busy = false;
        workspace.inert = save.disabled = backups.disabled = !pskl.lessonReady;
        reset.disabled = false;
      }
    }

    function download() {
      if (busy || save.disabled || pskl.utils.DownloadNaming.isOpen()) {
        return;
      }
      if (app.selectionManager.currentSelection) {
        app.selectionManager.commit();
      }
      gif.onDownloadButtonClick_();
    }
    reset.addEventListener("click", () => {
      if (
        !pskl.lessonReady ||
        window.confirm(
          `Reset Lesson ${lesson.id} to the original ${active}? Your current changes will be removed. Use Browser backups first to keep an editable copy, or Save as GIF to keep an image.`
        )
      ) {
        restore();
      }
    });
    save.addEventListener("click", download);
    // Header button keys must not paint or activate drawing shortcuts.
    header.addEventListener("keydown", (event) => {
      if (!(event.ctrlKey || event.metaKey)) {
        event.stopPropagation();
      }
    });
    const shortcuts = pskl.service.keyboard.Shortcuts.STORAGE;
    for (const key of [shortcuts.SAVE, shortcuts.SAVE_AS]) {
      app.shortcutService.unregisterShortcut(key);
      app.shortcutService.registerShortcut(key, download);
    }
    restore();
  });
})();
