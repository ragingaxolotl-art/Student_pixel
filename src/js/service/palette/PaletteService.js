(function () {
  var ns = $.namespace("pskl.service.palette");

  ns.PaletteService = function () {
    this.dynamicPalettes = [];
    // Exposed for tests.
    this.localStorageGlobal = window.localStorage;
    this.cachedPalettes_ = null;
    this.fallbackStarted_ = false;
    this.lastSave_ = Promise.resolve("none");
  };

  ns.PaletteService.prototype.getPalettes = function () {
    var palettesString = this.readLegacy_();
    if (
      !this.fallbackStarted_ &&
      this.localStorageGlobal === window.localStorage
    ) {
      this.fallbackStarted_ = true;
      this.fallback_("readonly")
        .then(
          function (record) {
            if (
              record &&
              record.legacy === this.readLegacy_() &&
              this.cachedPalettes_ === null
            ) {
              this.cachedPalettes_ = record.palettes;
              $.publish(Events.PALETTE_LIST_UPDATED);
              // Old palette records supplied selection while preferences had
              // no fallback. An independently saved preference is newer and
              // must not be replaced when palette data arrives asynchronously.
              var selectionKey =
                (pskl.UserSettings.storagePrefix_ || "") +
                pskl.UserSettings.SELECTED_PALETTE;
              if (
                record.selected &&
                !pskl.utils.PreferenceStorage.hasSavedCopy(selectionKey)
              ) {
                pskl.UserSettings.set(
                  pskl.UserSettings.SELECTED_PALETTE,
                  record.selected
                );
              }
            }
          }.bind(this)
        )
        .catch(function () {});
    }
    var palettes;
    try {
      palettes = this.cachedPalettes_ || JSON.parse(palettesString) || [];
    } catch (_error) {
      palettes = [];
    }
    palettes = palettes.map(function (palette) {
      return pskl.model.Palette.fromObject(palette);
    });

    return this.dynamicPalettes.concat(palettes);
  };

  ns.PaletteService.prototype.getPaletteById = function (paletteId) {
    var palettes = this.getPalettes();
    return this.findPaletteInArray_(paletteId, palettes);
  };

  ns.PaletteService.prototype.savePalette = function (palette) {
    var palettes = this.getPalettes();
    var existingPalette = this.findPaletteInArray_(palette.id, palettes);
    if (existingPalette) {
      var currentIndex = palettes.indexOf(existingPalette);
      palettes.splice(currentIndex, 1, palette);
    } else {
      palettes.push(palette);
    }

    var saved = this.savePalettes_(palettes, palette.id);
    if (!saved) {
      return;
    }

    $.publish(Events.SHOW_NOTIFICATION, [
      { content: "Palette " + palette.name + " successfully saved !" }
    ]);
    window.setTimeout($.publish.bind($, Events.HIDE_NOTIFICATION), 2000);
  };

  ns.PaletteService.prototype.addDynamicPalette = function (palette) {
    this.dynamicPalettes.push(palette);
  };

  ns.PaletteService.prototype.deletePaletteById = function (id) {
    var palettes = this.getPalettes();
    var filteredPalettes = palettes.filter(function (palette) {
      return palette.id !== id;
    });

    this.savePalettes_(filteredPalettes);
  };

  ns.PaletteService.prototype.savePalettes_ = function (palettes, selected) {
    palettes = palettes.filter(
      function (palette) {
        return this.dynamicPalettes.indexOf(palette) === -1;
      }.bind(this)
    );
    var saved = true;
    this.lastSave_ = Promise.resolve("local");
    try {
      this.localStorageGlobal.setItem(
        "piskel.palettes",
        JSON.stringify(palettes)
      );
      this.cachedPalettes_ = null;
    } catch (_error) {
      saved = false;
      this.cachedPalettes_ = palettes;
      this.lastSave_ = this.fallback_("readwrite", {
        legacy: this.readLegacy_(),
        palettes: palettes,
        selected: selected || null
      })
        .then(function () {
          $.publish(Events.SHOW_NOTIFICATION, [
            { content: "Palette saved in browser database.", hideDelay: 4000 }
          ]);
          return "database";
        })
        .catch(function () {
          $.publish(Events.SHOW_NOTIFICATION, [
            {
              content:
                "Palette is available for this session. Browser storage is unavailable; export the palette to keep a copy.",
              hideDelay: 10000
            }
          ]);
          return "session";
        });
    }
    $.publish(Events.PALETTE_LIST_UPDATED);
    return saved;
  };

  ns.PaletteService.prototype.readLegacy_ = function () {
    try {
      return this.localStorageGlobal.getItem("piskel.palettes");
    } catch (_error) {
      return null;
    }
  };
  ns.PaletteService.prototype.fallback_ = function (mode, value) {
    return new Promise(function (resolve, reject) {
      var request = window.indexedDB.open("PiskelPaletteFallback", 1);
      request.onupgradeneeded = function () {
        request.result.createObjectStore("palettes");
      };
      request.onerror = function () {
        reject(request.error);
      };
      request.onsuccess = function () {
        var db = request.result;
        var tx = db.transaction("palettes", mode),
          store = tx.objectStore("palettes");
        var op = value ? store.put(value, "library") : store.get("library");
        tx.oncomplete = function () {
          db.close();
          resolve(op.result);
        };
        tx.onabort = function () {
          db.close();
          reject(tx.error);
        };
        tx.onerror = function () {};
      };
    });
  };

  ns.PaletteService.prototype.findPaletteInArray_ = function (
    paletteId,
    palettes
  ) {
    var match = null;

    palettes.forEach(function (palette) {
      if (palette.id === paletteId) {
        match = palette;
      }
    });

    return match;
  };
})();
