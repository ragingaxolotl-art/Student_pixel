(function () {
  const ns = $.namespace("pskl.utils");
  const versions = new WeakMap();
  let pending = null;

  function clean(value) {
    return String(value || "")
      .trim()
      .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, "-")
      .replace(/[. ]+$/g, "");
  }
  function projectName(value) {
    return String(value || "")
      .trim()
      .replace(/\.(gif|piskel)$/i, "")
      .trim();
  }
  function isUnnamed(value) {
    const name = clean(projectName(value));
    // Older exports may append a timestamp, version or browser copy number.
    const base = name
      .replace(/\s*\(\d+\)$/, "")
      .replace(/-(?:\d{8}-\d{6}(?: - .+)?|v\d+(?:\.\d+)*)$/i, "");
    return /^(new\s+piskel|untitled(?:\s+piskel)?)?$/i.test(base);
  }
  function basename(name) {
    let base = clean(projectName(name)).slice(0, 80);
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(base)) {
      base = "_" + base;
    }
    return base;
  }
  function filename(name, version, extension) {
    const base = basename(name);
    const revision = clean(version)
      .replace(/^v(?=\d)/i, "")
      .slice(0, 40);
    return base + "-v" + revision + "." + extension;
  }

  ns.DownloadNaming = {
    getVersion: (piskel) => versions.get(piskel) || null,
    rememberVersion: (piskel, version) => {
      if (version) {
        versions.set(piskel, version);
      }
    },
    isUnnamed,
    basename,
    filename,
    isOpen: () => !!pending,
    request: function (piskel, extension, details) {
      // One modal per editor. Repeated clicks must not start extra downloads.
      if (pending) {
        return Promise.resolve(null);
      }
      const descriptor = piskel.getDescriptor();
      const name = projectName(
        details && details.name !== undefined ? details.name : descriptor.name
      );
      const needsName = isUnnamed(name) || !!(details && details.askName);
      const initialVersion = versions.get(piskel) || "1";
      const resultFor = (title, version) => ({
        name: title,
        version,
        description: details?.description ?? descriptor.description,
        filename: filename(title, version, extension)
      });
      if (!needsName && details?.useSavedVersion) {
        return Promise.resolve(resultFor(name, initialVersion));
      }
      const previousFocus = document.activeElement;
      const dialog = document.createElement("dialog");
      dialog.className = "download-name-dialog";
      dialog.setAttribute("aria-labelledby", "download-name-heading");
      dialog.innerHTML =
        '<form><h2 id="download-name-heading">Download ' +
        (extension === "gif" ? "GIF" : ".piskel project") +
        '</h2><p class="download-project-name"></p>' +
        '<label class="download-name-field">Name<input name="projectName" autocomplete="off" maxlength="80" required></label>' +
        '<label>Version<input name="version" autocomplete="off" maxlength="40" placeholder="1, 2, 2.1…" required></label>' +
        '<p class="download-filename-label">File name</p><output class="download-filename" aria-live="polite"></output>' +
        '<div class="download-name-actions"><button type="button" data-download-cancel>Cancel</button>' +
        '<button type="submit" class="button-primary">Download</button></div></form>';
      const form = dialog.querySelector("form");
      const nameInput = form.elements.projectName;
      const versionInput = form.elements.version;
      const nameField = dialog.querySelector(".download-name-field");
      nameField.hidden = !needsName;
      nameInput.disabled = !needsName;
      nameInput.value = needsName ? "" : name;
      versionInput.value = initialVersion;
      const caption = dialog.querySelector(".download-project-name");
      caption.hidden = needsName;
      caption.textContent = name;
      const output = dialog.querySelector("output");
      const refresh = function () {
        const selectedName = needsName ? projectName(nameInput.value) : name;
        const validName = !isUnnamed(selectedName);
        const validVersion = clean(versionInput.value);
        nameInput.setCustomValidity(validName ? "" : "Enter a project name.");
        versionInput.setCustomValidity(validVersion ? "" : "Enter a version.");
        output.textContent = filename(
          validName ? selectedName : "Your artwork",
          validVersion ? versionInput.value : "…",
          extension
        );
      };
      form.addEventListener("input", refresh);
      // Keep drawing and studio shortcuts out of the naming form.
      dialog.addEventListener("keydown", (event) => event.stopPropagation());
      dialog.addEventListener("click", (event) => event.stopPropagation());
      document.body.appendChild(dialog);
      return new Promise((resolve) => {
        pending = dialog;
        const finish = function (result) {
          pending = null;
          dialog.close();
          dialog.remove();
          if (previousFocus && previousFocus.isConnected) {
            previousFocus.focus();
          }
          resolve(result);
        };
        dialog.addEventListener("cancel", (event) => {
          event.preventDefault();
          finish(null);
        });
        dialog
          .querySelector("[data-download-cancel]")
          .addEventListener("click", () => finish(null));
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          refresh();
          if (!form.reportValidity()) {
            return;
          }
          const selectedName = needsName ? projectName(nameInput.value) : name;
          finish(resultFor(selectedName, versionInput.value.trim()));
        });
        refresh();
        dialog.showModal();
        (needsName ? nameInput : versionInput).focus();
        (needsName ? nameInput : versionInput).select();
      });
    },
    apply: function (piskel, result) {
      versions.set(piskel, result.version);
      piskel.setDescriptor(
        new pskl.model.piskel.Descriptor(result.name, result.description)
      );
    }
  };
})();
