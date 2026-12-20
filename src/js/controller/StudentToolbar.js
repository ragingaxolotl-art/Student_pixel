(function () {
  const ns = $.namespace("pskl.controller");

  // Student has a fixed tool strip beside Frames, without Testing's docks.
  ns.initStudentToolbar = function () {
    const root = document.querySelector("#main-wrapper");
    const settings = pskl.UserSettings;
    const key = settings.WORKSPACE_LAYOUT;
    const grip = document.createElement("button");
    const saved = settings.get(key)?.toolsWidth;
    let width, drag;
    grip.type = "button";
    grip.className = "student-tools-grip";
    grip.setAttribute("role", "separator");
    grip.setAttribute("aria-orientation", "vertical");
    grip.setAttribute("aria-label", "Resize tools width");
    grip.setAttribute("aria-valuemin", "54");
    grip.setAttribute("aria-valuemax", "198");
    grip.title =
      "Resize tools width · drag or use arrow keys · double-click to reset";
    root.classList.add("student-resizable");
    root.append(grip);

    function resize(value) {
      width = Math.max(54, Math.min(198, Math.round(value)));
      root.style.setProperty("--student-tools-width", width + "px");
      root.classList.toggle("student-single-column", width < 100);
      grip.setAttribute("aria-valuenow", String(width));
      pskl.app.drawingController?.requestRelayout_();
    }
    function save() {
      settings.set(key, { ...settings.get(key), toolsWidth: width });
    }
    function reset() {
      resize(100);
      save();
    }
    resize(Number.isFinite(saved) ? saved : 100);
    grip.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || drag) {
        return;
      }
      drag = { id: event.pointerId, x: event.clientX, width };
      grip.focus({ preventScroll: true });
      grip.setPointerCapture(drag.id);
      event.preventDefault();
    });
    grip.addEventListener("pointermove", (event) => {
      if (drag?.id === event.pointerId) {
        resize(drag.width + event.clientX - drag.x);
      }
    });
    function finish(event) {
      if (!drag || drag.id !== event.pointerId) {
        return;
      }
      if (event.type === "pointerup") {
        save();
      } else {
        resize(drag.width);
      }
      drag = null;
    }
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      grip.addEventListener(type, finish);
    }
    grip.addEventListener("dblclick", reset);
    grip.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drag) {
        grip.releasePointerCapture(drag.id);
        resize(drag.width);
        drag = null;
      } else if (event.key === "Home") {
        reset();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const step = event.shiftKey ? 1 : 10;
        resize(width + (event.key === "ArrowLeft" ? -step : step));
        save();
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    });
  };
})();
