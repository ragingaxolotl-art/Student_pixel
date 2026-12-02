(function () {
  var ns = $.namespace("pskl.utils");
  // Only callers' preference keys enter this database. Artwork, palettes and
  // backups keep their existing stores; nothing is cleared or bulk migrated.
  ns.PreferenceStorage = {
    records_: Object.create(null),
    problems_: Object.create(null),
    notice_: null,
    event: "PREFERENCE_STORAGE_STATUS",
    ready: function () {
      if (this.ready_) {
        return this.ready_;
      }
      this.ready_ = new Promise(
        function (resolve) {
          var finished = false;
          var finish = function (db) {
            if (finished) {
              if (db) {
                db.close();
              }
              return;
            }
            finished = true;
            window.clearTimeout(timer);
            this.db_ = db;
            resolve();
          }.bind(this);
          var timer = window.setTimeout(function () {
            finish(null);
          }, 3000);
          try {
            var request = window.indexedDB.open("PiskelPreferenceFallback", 1);
            request.onupgradeneeded = function () {
              request.result.createObjectStore("values", { keyPath: "key" });
            };
            request.onerror = request.onblocked = function () {
              finish(null);
            };
            request.onsuccess = function () {
              var db = request.result;
              if (finished) {
                db.close();
                return;
              }
              var tx;
              var read;
              try {
                tx = db.transaction("values", "readonly");
                read = tx.objectStore("values").getAll();
              } catch (_error) {
                db.close();
                finish(null);
                return;
              }
              tx.oncomplete = function () {
                if (finished) {
                  db.close();
                  return;
                }
                read.result.forEach(function (record) {
                  this.records_[record.key] = record;
                }, this);
                db.onversionchange = function () {
                  db.close();
                  this.db_ = null;
                }.bind(this);
                finish(db);
              }.bind(this);
              tx.onabort = function () {
                db.close();
                finish(null);
              };
              tx.onerror = function () {};
            }.bind(this);
          } catch (_error) {
            finish(null);
          }
        }.bind(this)
      );
      return this.ready_;
    },
    legacy_: function (key) {
      try {
        return { raw: window.localStorage.getItem(key), readable: true };
      } catch (_error) {
        return { raw: null, readable: false };
      }
    },
    hasSavedCopy: function (key) {
      return Object.prototype.hasOwnProperty.call(this.records_, key);
    },
    readText: function (key) {
      return this.read(key, true);
    },
    writeText: function (key, value) {
      return this.write(key, value, true);
    },
    read: function (key, text) {
      var legacy = this.legacy_(key);
      var record = this.records_[key];
      // A later valid legacy value supersedes an older fallback. An unchanged
      // legacy value must not replace the newer save made during quota failure.
      var useRecord =
        record && (!legacy.readable || record.legacy === legacy.raw);
      var raw = useRecord ? record.value : legacy.raw;
      if (raw === null) {
        if (!legacy.readable && !useRecord) {
          this.problems_[key] = "unreadable";
          this.changed_();
        }
        return undefined;
      }
      try {
        var value = text ? raw : JSON.parse(raw);
        delete this.problems_[key];
        if (useRecord && (!legacy.readable || record.value !== legacy.raw)) {
          this.notice_ = "restored";
          this.changed_();
        }
        return value;
      } catch (_error) {
        if (!useRecord && record) {
          try {
            var recovered = text ? record.value : JSON.parse(record.value);
            delete this.problems_[key];
            this.notice_ = "restored";
            this.changed_();
            return recovered;
          } catch (_invalidBackup) {
            // Keep both stored copies untouched if neither can be decoded.
          }
        }
        this.problems_[key] = "damaged";
        this.changed_();
        return undefined;
      }
    },
    write: function (key, value, text) {
      var raw = text ? String(value) : JSON.stringify(value);
      var saved = false;
      var cause;
      try {
        window.localStorage.setItem(key, raw);
        saved = true;
        delete this.problems_[key];
      } catch (error) {
        cause = error.name === "QuotaExceededError" ? "quota" : "blocked";
      }
      var legacy = this.legacy_(key);
      var record = { key: key, value: raw, legacy: legacy.raw };
      this.records_[key] = record;
      // Serialize writes in the same transaction order as user actions. A
      // successful local save also updates its mirror, retiring stale fallback.
      var result = this.ready().then(
        function () {
          return new Promise(
            function (resolve, reject) {
              if (!this.db_) {
                reject(new Error("Preference database unavailable"));
                return;
              }
              try {
                var tx = this.db_.transaction("values", "readwrite");
                tx.objectStore("values").put(record);
                tx.oncomplete = resolve;
                tx.onabort = function () {
                  reject(tx.error);
                };
                tx.onerror = function () {};
              } catch (error) {
                reject(error);
              }
            }.bind(this)
          );
        }.bind(this)
      );
      return result.then(
        function () {
          delete this.problems_[key];
          if (!saved) {
            this.notice_ = cause === "quota" ? "quota" : "fallback";
          }
          this.changed_();
          return saved ? "local" : "database";
        }.bind(this),
        function () {
          if (!saved) {
            this.problems_[key] = "session";
          }
          this.changed_();
          return saved ? "local" : "session";
        }.bind(this)
      );
    },
    status: function () {
      var problems = Object.values(this.problems_);
      if (problems.indexOf("session") !== -1) {
        return "session";
      }
      if (problems.length) {
        return "unreadable";
      }
      return this.notice_;
    },
    changed_: function () {
      $.publish(this.event);
    }
  };
})();
