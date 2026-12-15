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
      `<div class="lesson-title"><strong>Lesson ${lesson.id}</strong><span>${lesson.title} · Normal Piskel</span></div>` +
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
    let template = null;
    let busy = false;
    const gif = new pskl.controller.settings.exportimage.GifExportController(
      controller,
      { getExportZoom: () => 1 }
    );
    gif.downloadDetails_ = { askName: true };

    async function restore() {
      if (busy || pskl.utils.DownloadNaming.isOpen()) {
        return;
      }
      busy = true;
      reset.disabled = save.disabled = backups.disabled = true;
      workspace.inert = true;
      status.textContent = `Loading the ${lesson.subject} project…`;
      try {
        if (!template) {
          const response = await fetch(`lessons/${lesson.file}`, {
            cache: "no-cache"
          });
          if (!response.ok) {
            throw new Error("Starter file unavailable");
          }
          template = await response.text();
        }
        // Decode afresh so editing cannot change the reset template.
        const project = await new Promise((resolve, reject) => {
          const timeout = window.setTimeout(
            () => reject(new Error("Starter file could not be read")),
            10000
          );
          const done = (callback) => (value) => {
            window.clearTimeout(timeout);
            callback(value);
          };
          pskl.utils.PiskelFileUtils.decodePiskelFile(
            template,
            done(resolve),
            done(reject)
          );
        });
        $.publish(Events.SELECTION_DISMISSED);
        controller.setPiskel(project, { noSnapshot: true });
        controller
          .getWrappedPiskelController()
          .setCurrentLayerIndex(project.getLayers().length - 1);
        app.historyService.stateQueue = [];
        app.historyService.currentIndex = -1;
        app.historyService.saveState({
          type: pskl.service.HistoryService.SNAPSHOT
        });
        $.publish(Events.PISKEL_RESET);
        $.publish(Events.PISKEL_DESCRIPTOR_UPDATED);
        $.publish(Events.PISKEL_SAVED);
        workspace.inert = false;
        save.disabled = false;
        backups.disabled = false;
        status.textContent = lesson.dither
          ? "Press T for dithering. Back up editable work in this browser. Save a GIF to submit."
          : "Save a GIF to submit. Browser backups keep editable work on this device.";
        pskl.lessonReady = true;
      } catch (_error) {
        status.textContent = `Could not load the ${lesson.subject}. Choose Reset project to retry.`;
        template = null;
      } finally {
        busy = false;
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
          `Reset Lesson ${lesson.id} to the original ${lesson.subject}? Your current changes will be removed. Use Browser backups first to keep an editable copy, or Save as GIF to keep an image.`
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
