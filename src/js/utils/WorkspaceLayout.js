(function () {
  var ns = $.namespace("pskl.utils");
  var sides = ["transform", "palettes", "studios", "options", "gradient"];
  var rows = ["frames", "layers"];
  var zones = ["left", "right", "top", "bottom"];
  var defaults = function () {
    return {
      version: 1,
      tools: "left",
      toolsStacked: true,
      preview: "right",
      left: [],
      right: sides.slice(),
      top: [],
      bottom: rows.slice(),
      sharedRows: ["bottom"],
      collapsed: []
    };
  };
  var allowed = function (id) {
    return sides.concat(rows, ["tools", "preview"]).indexOf(id) !== -1
      ? zones.slice()
      : [];
  };
  var normalize = function (value) {
    var result = defaults();
    if (!value || value.version !== 1) {
      return result;
    }
    result.collapsed = Array.from(
      new Set(Array.isArray(value.collapsed) ? value.collapsed : [])
    ).filter(function (id) {
      return sides.concat(rows, ["tools", "preview"]).indexOf(id) !== -1;
    });
    ["tools", "preview"].forEach(function (id) {
      if (allowed(id).indexOf(value[id]) !== -1) {
        result[id] = value[id];
      }
    });
    result.toolsStacked =
      value.toolsStacked === true &&
      ["left", "right"].indexOf(result.tools) !== -1;
    result.sharedRows = ["top", "bottom"].filter(function (zone) {
      return (
        Array.isArray(value.sharedRows) && value.sharedRows.indexOf(zone) !== -1
      );
    });
    var seen = [];
    zones.forEach(function (zone) {
      result[zone] = [];
      (Array.isArray(value[zone]) ? value[zone] : []).forEach(function (id) {
        if (
          sides.concat(rows).indexOf(id) !== -1 &&
          allowed(id).indexOf(zone) !== -1 &&
          seen.indexOf(id) === -1
        ) {
          result[zone].push(id);
          seen.push(id);
        }
      });
    });
    sides.concat(rows).forEach(function (id) {
      if (seen.indexOf(id) === -1) {
        if (id === "studios") {
          // Older saved workspaces predate the Studios panel. Keep its new
          // launcher beside Palettes without resetting existing placements.
          var side = result.left.indexOf("palettes") !== -1 ? "left" : "right";
          result[side].splice(result[side].indexOf("palettes") + 1, 0, id);
        } else {
          result[sides.indexOf(id) !== -1 ? "right" : "bottom"].push(id);
        }
      }
    });
    return result;
  };
  ns.WorkspaceLayout = {
    storageKey: "student-pixel.workspace.v1",
    defaults: defaults,
    normalize: normalize,
    allowed: allowed,
    collapse: function (state, id, collapsed) {
      var next = normalize(state);
      if (sides.concat(rows, ["tools", "preview"]).indexOf(id) === -1) {
        return next;
      }
      next.collapsed = next.collapsed.filter(function (item) {
        return item !== id;
      });
      if (collapsed) {
        next.collapsed.push(id);
      }
      return next;
    },
    zone: function (state, id) {
      if (id === "tools" || id === "preview") {
        return state[id];
      }
      return zones.find(function (zone) {
        return state[zone].indexOf(id) !== -1;
      });
    },
    move: function (state, id, zone, before) {
      var next = normalize(state);
      if (
        sides.concat(rows, ["tools", "preview"]).indexOf(id) === -1 ||
        allowed(id).indexOf(zone) === -1 ||
        before === id
      ) {
        return next;
      }
      if (id === "tools" || id === "preview") {
        next[id] = zone;
        if (id === "tools" && ["top", "bottom"].indexOf(zone) !== -1) {
          next.toolsStacked = false;
        }
      } else {
        if (rows.indexOf(id) !== -1) {
          next.sharedRows = next.sharedRows.filter(function (side) {
            return side !== zone && next[side].indexOf(id) === -1;
          });
        }
        zones.forEach(function (name) {
          next[name] = next[name].filter(function (item) {
            return item !== id;
          });
        });
        var index = next[zone].indexOf(before);
        next[zone].splice(index < 0 ? next[zone].length : index, 0, id);
      }
      return next;
    }
  };
})();
