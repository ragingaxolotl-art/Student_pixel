// Browser adaptation of Michael Springer's Aseprite Record (MIT).
// See public/aseprite-record-LICENSE.txt. The parent owns the recording so
// switching editor realms never serializes it into artwork or undo history.
(function () {
  const LIMIT = 64 * 1024 * 1024;

  function pngArchive(frames, name) {
    const zip = new window.JSZip();
    const folder = zip.folder(name + "__record");
    const canvas = document.createElement("canvas");
    canvas.width = frames[0].width;
    canvas.height = frames[0].height;
    const ctx = canvas.getContext("2d");
    frames.forEach((frame, i) => {
      ctx.putImageData(frame, 0, 0);
      folder.file(
        name + "_" + i + ".png",
        pskl.utils.CanvasUtils.getBase64FromCanvas(canvas),
        { base64: true }
      );
    });
    folder.file("_index.txt", String(frames.length));
    return zip.generate({ type: "blob" });
  }

  async function animatedGif(frames, fps, progress) {
    const { width, height } = frames[0];
    const gif = new window.GIF({
      workers: 2,
      quality: 1,
      width,
      height,
      repeat: 0,
      preserveColors: true
    });
    try {
      for (const frame of frames) {
        // Composite alpha onto white for GIF. Preserve the original RGBA
        // snapshots for playback and PNG export, including partially clear pixels.
        const image = new ImageData(width, height);
        const colors = new Set();
        const pixels = new Uint32Array(image.data.buffer);
        for (let i = 0; i < pixels.length; i++) {
          const offset = i * 4;
          const alpha = frame.data[offset + 3] / 255;
          for (let j = offset; j < offset + 3; j++) {
            image.data[j] = 255 + (frame.data[j] - 255) * alpha;
          }
          image.data[offset + 3] = 255;
          if (gif.options.preserveColors && colors.add(pixels[i]).size > 256) {
            gif.options.preserveColors = false;
          }
        }
        gif.addFrame(image, { delay: 1000 / fps });
      }
      return await new Promise((resolve, reject) => {
        gif.on("finished", resolve);
        gif.on("progress", progress);
        gif.render();
        for (const worker of [...gif.activeWorkers, ...gif.freeWorkers]) {
          worker.onerror = reject;
        }
      });
    } finally {
      for (const worker of [...gif.activeWorkers, ...gif.freeWorkers]) {
        worker.terminate();
      }
    }
  }

  pskl.controller.TimeLapseController = function (tabs) {
    const launch = tabs.querySelector(".lapse-launch");
    const dialog = tabs.querySelector(".lapse");
    const find = (selector) => dialog.querySelector(selector);
    const canvas = find("canvas"),
      stage = find(".lapse-stage"),
      range = find('[type="range"]'),
      speed = find("select");
    const interval = find('[type="number"]'),
      status = find('[role="status"]');
    const play = find("[data-play]"),
      toggle = find("[data-toggle]"),
      snap = find("[data-snap]");
    const clear = find("[data-clear]"),
      gif = find("[data-gif]"),
      zip = find("[data-zip]");
    const frames = [];
    let editor, project, descriptor, timer;
    let name = "",
      reason = "",
      running = false,
      busy = false,
      unsaved = false,
      edits = 0,
      index = 0;

    function refresh() {
      const n = frames.length;
      const label = running ? "Recording" : reason ? "Stopped" : "Time lapse";
      launch.classList.toggle("recording", running);
      launch.classList.toggle("paused", !!reason);
      launch.querySelector("span").textContent = label + (n ? " · " + n : "");
      launch.title = "Time lapse — " + label + " (" + n + ")";
      launch.setAttribute("aria-label", launch.title);
      if (!dialog.open) {
        return;
      }
      toggle.textContent = running ? "Stop recording" : "Start recording";
      toggle.disabled = snap.disabled = busy || (!!reason && n > 0);
      gif.disabled = zip.disabled = clear.disabled = busy || !n;
      interval.disabled = busy;
      range.disabled = play.disabled = speed.disabled = busy || n < 2;
      range.max = Math.max(1, n);
      range.value = index + 1;
      find("output").textContent = (n ? index + 1 : 0) + " / " + n;
      canvas.hidden = !n;
      find(".lapse-stage p").hidden = !!n;
      if (n) {
        const frame = frames[index];
        canvas.width = frame.width;
        canvas.height = frame.height;
        const scale = Math.min(
          stage.clientWidth / frame.width,
          stage.clientHeight / frame.height
        );
        canvas.style.width = Math.floor(frame.width * scale) + "px";
        canvas.style.height = Math.floor(frame.height * scale) + "px";
        canvas.getContext("2d").putImageData(frame, 0, 0);
      }
    }
    function pause() {
      clearInterval(timer);
      timer = null;
      play.textContent = "Play";
    }
    function describe() {
      status.textContent =
        reason ||
        (running ? "Recording · " : "Ready · ") +
          (name || project.getDescriptor().name);
    }
    function stop(message) {
      running = false;
      reason = message;
      describe();
      refresh();
    }
    function changedProject() {
      if (frames.length) {
        stop(
          "Drawing changed. Download and clear this recording before starting another."
        );
      } else if (running) {
        stop("");
      }
    }
    function checkProject() {
      const current = editor.pskl.app.piskelController.getPiskel();
      // Undo and redo replace the model but retain its descriptor. Renaming
      // replaces the descriptor on the same model. Neither is a new file.
      if (current !== project && current.getDescriptor() !== descriptor) {
        changedProject();
      }
      project = current;
      descriptor = current.getDescriptor();
      if (
        frames.length &&
        !reason &&
        (project.getWidth() !== frames[0].width ||
          project.getHeight() !== frames[0].height)
      ) {
        stop(
          "Canvas size changed. Download and clear this recording to start at the new size."
        );
      }
      if (!reason && frames.length) {
        name = descriptor.name;
      }
    }
    function capture() {
      try {
        checkProject();
        if (reason || busy) {
          return;
        }
        const c = editor.pskl.app.piskelController;
        const bytes = project.getWidth() * project.getHeight() * 4;
        if ((frames.length + 1) * bytes > LIMIT || frames.length >= 5000) {
          stop(
            frames.length
              ? "Recording full. Download and clear it to continue."
              : "Canvas too large for recording."
          );
          return;
        }
        const render = c.renderFrameAt(c.getCurrentFrameIndex(), true);
        const frame = render
          .getContext("2d")
          .getImageData(0, 0, render.width, render.height);
        const last = frames.at(-1);
        if (last && frame.data.every((value, i) => value === last.data[i])) {
          status.textContent =
            "No visible changes. Skipped duplicate snapshot.";
          return;
        }
        name = descriptor.name;
        frames.push(frame);
        unsaved = true;
        index = frames.length - 1;
        describe();
        refresh();
      } catch (_error) {
        stop("Capture failed. Your previous snapshots are still available.");
      }
    }
    function onEdit() {
      checkProject();
      if (running && ++edits >= interval.valueAsNumber) {
        edits = 0;
        capture();
      }
    }
    this.observe = (next) => {
      // Subscribe only after the destination has received the drawing.
      if (editor) {
        editor.$.unsubscribe(editor.Events.HISTORY_STATE_SAVED, onEdit);
        editor.$.unsubscribe(editor.Events.HISTORY_STATE_LOADED, onEdit);
        editor.$.unsubscribe(editor.Events.PISKEL_RESET, checkProject);
        editor.$.unsubscribe(
          editor.Events.PISKEL_DESCRIPTOR_UPDATED,
          checkProject
        );
      }
      editor = next;
      project = editor.pskl.app.piskelController.getPiskel();
      descriptor = project.getDescriptor();
      editor.$.subscribe(editor.Events.HISTORY_STATE_SAVED, onEdit);
      editor.$.subscribe(editor.Events.HISTORY_STATE_LOADED, onEdit);
      editor.$.subscribe(editor.Events.PISKEL_RESET, checkProject);
      editor.$.subscribe(editor.Events.PISKEL_DESCRIPTOR_UPDATED, checkProject);
    };
    this.observe(window);
    tabs
      .querySelector(".project-file-picker")
      .addEventListener("project-changing", changedProject);
    launch.addEventListener("click", () => {
      if (!pskl.projectFileQueue.available()) {
        return;
      }
      checkProject();
      dialog.showModal();
      describe();
      refresh();
    });
    for (const el of [launch, dialog]) {
      el.addEventListener("keydown", (event) => {
        if (el === dialog || ["Enter", " "].includes(event.key)) {
          event.stopPropagation();
        }
      });
      el.addEventListener("click", (event) => event.stopPropagation());
    }
    dialog.addEventListener("cancel", (event) => {
      if (busy) {
        event.preventDefault();
      }
    });
    dialog.addEventListener("close", pause);
    find("[data-close]").onclick = () => dialog.close();
    window.addEventListener("resize", () => {
      if (dialog.open) {
        refresh();
      }
    });
    snap.onclick = () => {
      pause();
      if (!frames.length) {
        reason = "";
      }
      capture();
    };
    interval.oninput = () => {
      find("[data-unit]").textContent =
        interval.valueAsNumber === 1 ? "edit" : "edits";
    };
    interval.onchange = () => {
      if (!interval.checkValidity()) {
        interval.value = 1;
        interval.oninput();
      }
      edits = 0;
    };
    toggle.onclick = () => {
      pause();
      if (running) {
        stop("");
        return;
      }
      if (!interval.reportValidity()) {
        return;
      }
      reason = "";
      running = true;
      edits = 0;
      refresh();
      dialog.close();
    };
    range.oninput = () => {
      pause();
      index = range.valueAsNumber - 1;
      refresh();
    };
    function startPlayback() {
      pause();
      play.textContent = "Pause";
      timer = setInterval(() => {
        index = (index + 1) % frames.length;
        refresh();
      }, 1000 / Number(speed.value));
    }
    play.onclick = () => {
      if (timer) {
        pause();
      } else {
        startPlayback();
      }
    };
    speed.onchange = () => {
      if (timer) {
        startPlayback();
      }
    };
    clear.onclick = () => {
      pause();
      if (
        !window.confirm(
          "Clear all time-lapse snapshots? Your drawing will stay unchanged."
        )
      ) {
        return;
      }
      frames.length = 0;
      index = edits = 0;
      name = "";
      unsaved = false;
      canvas.width = 1;
      stop("");
    };
    async function download(asGif) {
      pause();
      busy = true;
      find("[data-close]").disabled = true;
      refresh();
      const base = pskl.utils.DownloadNaming.basename(name) || "Drawing";
      try {
        const blob = asGif
          ? await animatedGif(frames, Number(speed.value), (p) => {
              status.textContent = "Building GIF… " + Math.round(100 * p) + "%";
            })
          : pngArchive(frames, base);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = base + (asGif ? "-time-lapse.gif" : "__record.zip");
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        unsaved = false;
        status.textContent = "Download started. " + reason;
      } catch (_error) {
        status.textContent =
          "Download failed. Your recording is still here. Try again.";
      } finally {
        busy = false;
        find("[data-close]").disabled = false;
        refresh();
      }
    }
    gif.onclick = () => download(true);
    zip.onclick = () => download(false);
    window.addEventListener("beforeunload", (event) => {
      if (unsaved) {
        event.preventDefault();
        event.returnValue = "";
      }
    });
  };
})();
