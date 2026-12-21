(function () {
  window.piskelReadyCallbacks = window.piskelReadyCallbacks || [];
  window.piskelReadyCallbacks.push(function () {
    const tabs = document.querySelector(".editor-version-tabs");
    if (!tabs) {
      return;
    }
    let frame = null;
    let active = "custom";
    let previousFocus = null;
    let switching = false;
    let normalReady = null;
    const buttons = Array.from(tabs.querySelectorAll("[role=tab]"));
    pskl.projectFileQueue = new pskl.controller.ProjectFileQueueController(
      tabs.querySelector(".project-file-picker"),
      () => (active === "normal" && frame ? frame.contentWindow : window),
      () => switching
    );
    const recorder = new pskl.controller.TimeLapseController(tabs);
    async function select(mode, focus) {
      if (switching || pskl.projectFileQueue.busy || mode === active) {
        return;
      }
      const currentWindow =
        active === "normal" && frame ? frame.contentWindow : window;
      if (
        currentWindow.pskl &&
        currentWindow.pskl.utils.DownloadNaming.isOpen()
      ) {
        return;
      }
      if (mode === "normal" && !frame) {
        frame = document.createElement("iframe");
        frame.title = "Student version";
        frame.className = "normal-editor-frame";
        frame.id = "normal-piskel-editor";
        frame.src = "normal/index.html";
        normalReady = new Promise((resolve, reject) => {
          const timeout = window.setTimeout(
            () =>
              reject(
                new Error(
                  "Student version did not finish loading. Please try again."
                )
              ),
            20000
          );
          frame.addEventListener(
            "load",
            () => {
              const done = () => {
                window.clearTimeout(timeout);
                resolve();
              };
              if (
                frame.contentWindow.pskl &&
                frame.contentWindow.pskl.editorReady
              ) {
                done();
              } else {
                frame.contentWindow.addEventListener(
                  "piskel-editor-ready",
                  done,
                  { once: true }
                );
              }
            },
            { once: true }
          );
          frame.addEventListener(
            "error",
            () => {
              window.clearTimeout(timeout);
              reject(new Error("Could not load Student version."));
            },
            { once: true }
          );
        });
        frame.hidden = true;
        document.body.appendChild(frame);
      }
      const source = currentWindow.pskl.app;
      if (
        source.dialogsController.currentDialog_ ||
        (source.layersListController &&
          source.layersListController.pendingLayer)
      ) {
        currentWindow.$.publish(currentWindow.Events.SHOW_NOTIFICATION, [
          {
            content:
              "Close the open dialog, or apply/cancel the layer preview, before switching editors."
          }
        ]);
        return;
      }
      switching = true;
      tabs.setAttribute("aria-busy", "true");
      buttons.forEach((button) => {
        button.disabled = true;
      });
      try {
        if (mode === "normal") {
          await normalReady;
        }
        if (
          currentWindow.pskl.utils.DownloadNaming.isOpen() ||
          source.dialogsController.currentDialog_ ||
          (source.layersListController &&
            source.layersListController.pendingLayer)
        ) {
          return;
        }
        const destination = mode === "normal" ? frame.contentWindow : window;
        if (source.selectionManager.currentSelection) {
          source.selectionManager.commit();
        }
        const state = currentWindow.pskl.utils.SharedProjectState.capture();
        destination.pskl.utils.SharedProjectState.apply(state);
        pskl.projectFileQueue.editorSelected(destination);
      } catch (error) {
        if (
          frame &&
          !(frame.contentWindow.pskl && frame.contentWindow.pskl.editorReady)
        ) {
          frame.remove();
          frame = null;
          normalReady = null;
        }
        $.publish(Events.SHOW_NOTIFICATION, [
          {
            content: "Could not switch editors: " + error.message,
            hideDelay: 8000
          }
        ]);
        return;
      } finally {
        switching = false;
        tabs.removeAttribute("aria-busy");
        buttons.forEach((button) => {
          button.disabled = false;
        });
      }
      if (mode === "normal") {
        previousFocus = document.activeElement;
      }
      document.body.classList.toggle("normal-editor-active", mode === "normal");
      Array.from(document.body.children).forEach(function (element) {
        if (
          element !== tabs &&
          element !== frame &&
          element.tagName !== "SCRIPT"
        ) {
          element.inert = mode === "normal";
        }
      });
      if (frame) {
        frame.hidden = mode !== "normal";
      }
      active = mode;
      recorder.observe(mode === "normal" ? frame.contentWindow : window);
      buttons.forEach(function (button) {
        const selected = button.dataset.editorVersion === mode;
        button.setAttribute("aria-selected", String(selected));
        button.tabIndex = selected ? 0 : -1;
        if (selected && focus) {
          button.focus();
        }
      });
      if (mode === "custom") {
        window.dispatchEvent(new Event("resize"));
        if (!focus && previousFocus && previousFocus.isConnected) {
          previousFocus.focus();
        }
      }
      const url = new URL(window.location.href);
      url.searchParams.set("editor", mode);
      window.history.replaceState(null, "", url);
      try {
        pskl.utils.PreferenceStorage.writeText(
          "STUDENT_PIXEL_EDITOR_MODE",
          mode
        );
      } catch (_error) {
        // A full preference store must not prevent switching editors.
      }
    }
    // Parent shortcuts must not edit the hidden custom canvas while focus is
    // on the version tabs. Keyboard input inside the iframe stays in that editor.
    tabs.addEventListener("keydown", function (event) {
      if (
        active === "normal" &&
        ![
          "ArrowLeft",
          "ArrowRight",
          "Home",
          "End",
          "Tab",
          "Enter",
          " "
        ].includes(event.key)
      ) {
        event.stopPropagation();
        const shortcutService =
          frame &&
          frame.contentWindow.pskl &&
          frame.contentWindow.pskl.app.shortcutService;
        if (shortcutService) {
          shortcutService.onKeyDown_(event);
        }
      }
    });
    buttons.forEach(function (button, index) {
      button.addEventListener("click", () =>
        select(button.dataset.editorVersion, true)
      );
      button.addEventListener("keydown", function (event) {
        let target;
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          target = buttons[1 - index];
        } else if (event.key === "Home") {
          target = buttons[0];
        } else if (event.key === "End") {
          target = buttons[1];
        }
        if (target) {
          event.preventDefault();
          event.stopPropagation();
          select(target.dataset.editorVersion, true);
        }
      });
    });
    let preferred = new URL(window.location.href).searchParams.get("editor");
    if (!preferred) {
      try {
        preferred =
          pskl.utils.PreferenceStorage.readText("STUDENT_PIXEL_EDITOR_MODE") ||
          "normal";
      } catch (_error) {
        preferred = "normal";
      }
    }
    if (preferred === "normal") {
      select("normal", false);
    }
  });
})();
