// Included only in the original editor. Ordinary editor links are unaffected.
(function () {
  if (new URLSearchParams(window.location.search).get("lesson") !== "2.2") {
    return;
  }

  // Lesson sessions must never add to the regular editor's project library
  // or recovery history. These constants are set before app.init().
  pskl.database.PiskelDatabase.DB_NAME = "Lesson22PiskelDatabase";
  pskl.database.BackupDatabase.DB_NAME = "Lesson22PiskelSessionsDatabase";
  pskl.UserSettings.storagePrefix_ = "LESSON_22_PISKEL_";

  // Disallow project replacement through settings, shortcuts and file drops.
  pskl.controller.settings.SettingsController.prototype.loadSetting_ =
    function () {};
  const dialogs = pskl.controller.dialogs.DialogsController.prototype;
  const showDialog = dialogs.showDialog;
  dialogs.showDialog = function (id) {
    if (["cheatsheet", "create-palette", "unsupported-browser"].includes(id)) {
      return showDialog.apply(this, arguments);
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
    header.replaceChildren();
    header.classList.add("lesson-header");
    header.innerHTML =
      '<div class="lesson-title"><strong>Lesson 2.2</strong><span>Vase Lighting · Normal Piskel</span></div>' +
      '<p class="lesson-status" role="status">Loading the vase project…</p>' +
      '<div class="lesson-actions"><button type="button" data-lesson-reset>Reset project</button>' +
      '<button type="button" class="button-primary" data-lesson-save disabled>Save .piskel</button></div>';
    const reset = header.querySelector("[data-lesson-reset]");
    const save = header.querySelector("[data-lesson-save]");
    const status = header.querySelector(".lesson-status");
    let template = null;
    let busy = false;

    async function restore() {
      if (busy || pskl.utils.DownloadNaming.isOpen()) {
        return;
      }
      busy = true;
      reset.disabled = save.disabled = true;
      workspace.inert = true;
      status.textContent = "Loading the vase project…";
      try {
        if (!template) {
          const response = await fetch("lessons/vase-lighting.piskel");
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
        status.textContent =
          "Save a .piskel file before closing. Reset restores the starter.";
        pskl.lessonReady = true;
      } catch (_error) {
        status.textContent =
          "Could not load the vase. Choose Reset project to retry.";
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
      app.storageService
        .saveToFileDownload(controller.getPiskel())
        .catch(() => {
          status.textContent = "Save failed. Please try Save .piskel again.";
        });
    }
    reset.addEventListener("click", () => {
      if (
        !pskl.lessonReady ||
        window.confirm(
          "Reset Lesson 2.2 to the original vase? Your current changes will be removed. Save a .piskel file first if you want to keep them."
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
