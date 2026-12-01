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
    const buttons = Array.from(tabs.querySelectorAll("[role=tab]"));
    function select(mode, focus) {
      if (mode === active) {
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
        frame.title = "Normal Piskel editor";
        frame.className = "normal-editor-frame";
        frame.id = "normal-piskel-editor";
        frame.src = "normal/index.html";
        // Keep the frame mounted: changing tabs must never reload its artwork.
        document.body.appendChild(frame);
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
        localStorage.setItem("STUDENT_PIXEL_EDITOR_MODE", mode);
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
        preferred = localStorage.getItem("STUDENT_PIXEL_EDITOR_MODE");
      } catch (_error) {
        preferred = "custom";
      }
    }
    if (preferred === "normal") {
      select("normal", false);
    }
  });
})();
