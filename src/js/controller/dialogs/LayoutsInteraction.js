(function () {
  const p = pskl.controller.dialogs.LayoutsDialogController.prototype;
  const guides = pskl.utils.LayoutGuides;
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

  p.remember = function () {
    this.edits.push({
      index: this.selected,
      settings: structuredClone(this.settings)
    });
    if (this.edits.length > 50) {
      this.edits.shift();
    }
    this.revert.disabled = false;
  };

  p.undoEdit = function () {
    const edit = this.edits.pop();
    if (!edit) {
      return;
    }
    this.settings = edit.settings;
    this.select(edit.index);
    this.revert.disabled = !this.edits.length;
  };

  p.refreshLines = function () {
    const list = this.lines;
    const count = this.settings.length - this.presetCount;
    list.replaceChildren(
      new Option(count ? "Extra guides (" + count + ")" : "Extra guides", "")
    );
    list.firstChild.disabled = true;
    list.disabled = !count;
    for (let i = this.presetCount; i < this.settings.length; i++) {
      list.add(
        new Option(this.settings[i].label || this.settings[i].name, String(i))
      );
    }
    list.toggleAttribute("data-active", this.selected >= this.presetCount);
    list.value = this.selected >= this.presetCount ? String(this.selected) : "";
  };

  p.removeLine = function () {
    if (this.selected < this.presetCount) {
      return;
    }
    this.remember();
    this.settings.splice(this.selected, 1);
    const next =
      this.settings.length > this.presetCount
        ? this.settings.length - 1
        : this.settings.findIndex((g) => g.enabled);
    this.select(Math.max(next, 0));
  };

  p.addGuide = function (index) {
    this.remember();
    const source = this.settings[index];
    const previous = this.settings.filter(
      (g) => g.name === source.name && g.enabled
    );
    const g = structuredClone(previous.at(-1) || source);
    const { width: w, height: h } = this.canvas;
    delete g.box;
    g.enabled = true;
    if (g.parts) {
      for (const part of g.parts) {
        part.thickness = 1;
      }
    } else {
      g.thickness = 1;
    }
    const used = new Set(this.settings.map((item) => item.label));
    let n = 2;
    while (used.has(g.name + " " + n)) {
      n++;
    }
    g.label = g.name + " " + n;
    if (previous.length) {
      if (g.size) {
        g.size = g.size > 20 ? g.size - 15 : Math.min(100, g.size + 70);
      } else {
        const axes = guides.axes(g, w, h);
        if (axes.length) {
          g.positions = {};
          for (const { key, axis, start } of axes) {
            const span = axis === "x" ? w : h;
            const offset = g.cell
              ? Math.max(1, Math.floor(g.cell / 2))
              : Math.max(1, Math.round(span / 10));
            g.positions[key] = (start + offset) % span;
          }
        } else {
          const r = guides.bounds(previous.at(-1), w, h);
          const width = Math.max(1, Math.round(r.width * 0.8));
          const height = g.parts
            ? 1 + Math.round((width - 1) / guides.phi)
            : Math.max(1, Math.round(r.height * 0.8));
          g.box = {
            width,
            height,
            x: Math.round(r.x + (r.width - width) / 2),
            y: Math.round(r.y + (r.height - height) / 2)
          };
        }
      }
    }
    if (this.view === "original") {
      this.view = "result";
    }
    this.settings.push(g);
    this.select(this.settings.length - 1);
  };

  p.addLine = function (axis, point) {
    this.remember();
    const guide = {
      name: "Line " + ++this.lineNumber,
      custom: true,
      enabled: true,
      color: "#62ffb2",
      opacity: 255,
      style: "Solid",
      thickness: 1
    };
    if (point) {
      guide.points = [point, point];
    } else {
      const { width: w, height: h } = this.canvas;
      const span = axis === "x" ? w : h;
      const occupied = new Set();
      for (const g of this.settings) {
        if (!g.enabled) {
          continue;
        }
        for (const line of guides.axes(g, w, h)) {
          if (line.axis === axis) {
            for (let n = 0; n < g.thickness; n++) {
              occupied.add(line.start + n);
            }
          }
        }
      }
      // Prefer open space so a new line doesn't disappear under a preset.
      let best = 0,
        position = Math.floor(span / 2),
        previous = -1;
      for (let n = 0; n <= span; n++) {
        if (n < span && !occupied.has(n)) {
          continue;
        }
        if (n - previous > best + 1) {
          best = n - previous - 1;
          position = previous + Math.ceil(best / 2);
        }
        previous = n;
      }
      guide.axis = axis;
      guide.positions = { [axis + "0"]: position };
    }
    this.settings.push(guide);
    this.select(this.settings.length - 1);
    return guide;
  };

  function resize(g, original, w, h, edge, dx, dy) {
    const r = guides.bounds(original, w, h);
    const right = r.x + r.width - 1,
      bottom = r.y + r.height - 1;
    const west = edge.includes("w"),
      north = edge.includes("n");
    const horizontal = west || edge.includes("e"),
      vertical = north || edge.includes("s");
    let width = horizontal
      ? clamp(r.width + (west ? -dx : dx), 1, west ? right + 1 : w - r.x)
      : r.width;
    let height = vertical
      ? clamp(r.height + (north ? -dy : dy), 1, north ? bottom + 1 : h - r.y)
      : r.height;
    if (g.parts) {
      // Keep golden squares square. Anchor the opposite corner or edge.
      const phi = guides.phi;
      const byHeight =
        vertical && (!horizontal || Math.abs(dy) * phi > Math.abs(dx));
      const maxWidth = horizontal ? (west ? right + 1 : w - r.x) : w;
      const maxHeight = vertical ? (north ? bottom + 1 : h - r.y) : h;
      width = clamp(
        byHeight ? 1 + Math.round((height - 1) * phi) : width,
        1,
        Math.min(maxWidth, 1 + Math.round((maxHeight - 1) * phi))
      );
      height = Math.min(maxHeight, 1 + Math.round((width - 1) / phi));
    }
    const x = horizontal
      ? west
        ? right + 1 - width
        : r.x
      : clamp(Math.round(r.x + (r.width - width) / 2), 0, w - width);
    const y = vertical
      ? north
        ? bottom + 1 - height
        : r.y
      : clamp(Math.round(r.y + (r.height - height) / 2), 0, h - height);
    g.box = { x, y, width, height };
    if (g.size) {
      g.size = Math.max(1, Math.round(100 * Math.max(width / w, height / h)));
    }
    if (original.positions && !g.axis) {
      for (const [key, value] of Object.entries(original.positions)) {
        const axis = key[0],
          span = axis === "x" ? "width" : "height";
        g.positions[key] =
          g.box[axis] +
          Math.round(
            ((value - r[axis]) * (g.box[span] - 1)) / Math.max(1, r[span] - 1)
          );
      }
    }
  }

  function gripBox(g, w, h) {
    const r = guides.bounds(g, w, h);
    if (!g.axis) {
      return r;
    }
    const { start } = guides.axes(g, w, h)[0];
    return g.axis === "x"
      ? { ...r, x: start, width: g.thickness }
      : { ...r, y: start, height: g.thickness };
  }

  p.showBounds = function (g, hint) {
    const c = this.canvas,
      frame = this.boundsOverlay;
    frame.hidden =
      !g.enabled || this.view === "original" || this.drawing || !!g.points;
    if (frame.hidden) {
      return;
    }
    const r = gripBox(g, c.width, c.height);
    const sx = c.offsetWidth / c.width,
      sy = c.offsetHeight / c.height;
    Object.assign(frame.style, {
      left: c.offsetLeft + (r.x + 0.5) * sx + "px",
      top: c.offsetTop + (r.y + 0.5) * sy + "px",
      width: (r.width - 1) * sx + "px",
      height: (r.height - 1) * sy + "px"
    });
    frame.classList.toggle("axis", !!g.axis);
    for (const grip of frame.children) {
      grip.hidden =
        g.axis && !(g.axis === "x" ? "ns" : "we").includes(grip.dataset.edge);
    }
    if (!g.axis) {
      hint.textContent =
        r.width +
        " × " +
        r.height +
        " px · Drag edges to resize. Drag the center to move.";
    }
    if (g.size && g.box) {
      const input = this.options.querySelector('[aria-label="Size"]');
      input.value = g.size;
      input.previousElementSibling.value = g.size + "%";
    }
  };

  p.hitBounds = function (g, point) {
    if (!g.enabled || g.points) {
      return null;
    }
    const c = this.canvas,
      r = gripBox(g, c.width, c.height);
    const x = point.x - r.x,
      y = point.y - r.y;
    const rx = Math.floor((6 * c.width) / c.clientWidth),
      ry = Math.floor((6 * c.height) / c.clientHeight);
    if (x < -rx || y < -ry || x >= r.width + rx || y >= r.height + ry) {
      return null;
    }
    const side = (v, span, pad, low, high) =>
      v < (span - 1) / 2
        ? v <= pad
          ? low
          : ""
        : v >= span - 1 - pad
          ? high
          : "";
    const ew =
      g.axis === "x"
        ? ""
        : r.width === 1 && r.x === c.width - 1
          ? "w"
          : side(x, r.width, rx, "w", "e");
    const ns =
      g.axis === "y"
        ? ""
        : r.height === 1 && r.y === c.height - 1
          ? "n"
          : side(y, r.height, ry, "n", "s");
    const edge = ns + ew;
    if (edge) {
      return { guide: g, axes: [], end: -1, edge };
    }
    return null;
  };

  p.showHandles = function () {
    const canvas = this.canvas,
      g = this.settings[this.selected];
    this.root
      .querySelector('[data-line="draw"]')
      .setAttribute("aria-pressed", !!this.drawing);
    canvas.style.cursor = this.drawing ? "crosshair" : "default";
    const hint = this.root.querySelector("#layout-hint");
    hint.textContent =
      "Drag guides to move them. Hide guide layers before exporting.";
    if (this.view === "original") {
      hint.textContent = "Select Preview or Guides to move lines.";
    } else if (this.drawing) {
      hint.textContent = "Drag across the preview to draw a straight line.";
    } else if (g.points) {
      hint.textContent =
        "Drag either end to reshape the line, or its middle to move it.";
    } else if (g.axis) {
      const line = guides.axes(g, canvas.width, canvas.height)[0];
      hint.textContent =
        g.name +
        " · " +
        g.axis.toUpperCase() +
        " = " +
        line.start +
        " px · Drag ends to resize or the middle to move.";
    }
    this.showBounds(g, hint);
    this.handles.forEach((handle, i) => {
      handle.hidden = this.view === "original" || this.drawing || !g.points;
      if (handle.hidden) {
        return;
      }
      const point = g.points[i];
      handle.style.left =
        canvas.offsetLeft +
        ((point.x + 0.5) * canvas.offsetWidth) / canvas.width +
        "px";
      handle.style.top =
        canvas.offsetTop +
        ((point.y + 0.5) * canvas.offsetHeight) / canvas.height +
        "px";
    });
  };

  function pointAt(canvas, e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: clamp(
        Math.floor(((e.clientX - rect.left) * canvas.width) / rect.width),
        0,
        canvas.width - 1
      ),
      y: clamp(
        Math.floor(((e.clientY - rect.top) * canvas.height) / rect.height),
        0,
        canvas.height - 1
      )
    };
  }

  // Test the actual preview pixels for overlapping shapes. Axis guides
  // expose each line separately so a grid needn't move as a single unit.
  p.hit = function (point) {
    const { width: w, height: h, clientWidth } = this.canvas;
    const active = this.settings[this.selected];
    const grip = this.hitBounds(active, point);
    if (grip) {
      return grip;
    }
    const radius = Math.max(0, Math.round((5 * w) / clientWidth));
    let best = Infinity,
      hit = null;
    for (const layer of this.layers.slice().reverse()) {
      const guide = layer.guide;
      const selected = guide === this.settings[this.selected];
      // Endpoint handles remain draggable even when a dash leaves a gap.
      const end =
        guide.points?.findIndex(
          (p) => Math.hypot(p.x - point.x, p.y - point.y) <= radius
        ) ?? -1;
      let distance = end >= 0 ? 0 : Infinity;
      for (
        let y = Math.max(0, point.y - radius);
        y <= Math.min(h - 1, point.y + radius);
        y++
      ) {
        for (
          let x = Math.max(0, point.x - radius);
          x <= Math.min(w - 1, point.x + radius);
          x++
        ) {
          if (layer.pixels[y * w + x]) {
            distance = Math.min(distance, Math.hypot(point.x - x, point.y - y));
          }
        }
      }
      if (
        distance === Infinity ||
        distance > best ||
        (!selected && distance === best)
      ) {
        continue;
      }
      const axes = [];
      for (const axis of ["x", "y"]) {
        let closest = null,
          delta = Infinity;
        for (const line of guides.axes(guide, w, h)) {
          if (line.axis !== axis) {
            continue;
          }
          const d = Math.abs(
            point[axis] - line.start - (guide.thickness - 1) / 2
          );
          if (d < delta) {
            closest = line;
            delta = d;
          }
        }
        if (closest && delta <= (guide.thickness - 1) / 2 + distance) {
          axes.push(closest);
        }
      }
      hit = { guide, axes, end };
      best = distance;
    }
    if (hit?.guide.name === "Ellipse" || hit?.guide.name === "Frame") {
      // Curved or thick strokes may lie well inside the selection outline.
      const r = guides.bounds(hit.guide, w, h);
      const u = (2 * (point.x - r.x) + 1) / r.width - 1;
      const v = (2 * (point.y - r.y) + 1) / r.height - 1;
      const ew = u < 0 ? "w" : "e",
        ns = v < 0 ? "n" : "s";
      hit.edge =
        Math.abs(u) > Math.abs(v) * 2
          ? ew
          : Math.abs(v) > Math.abs(u) * 2
            ? ns
            : ns + ew;
    }
    if (!hit && active.enabled && !active.custom) {
      const r = guides.bounds(active, w, h);
      if (
        point.x >= r.x &&
        point.x < r.x + r.width &&
        point.y >= r.y &&
        point.y < r.y + r.height
      ) {
        return { guide: active, axes: [], end: -1 };
      }
    }
    return hit;
  };

  function cursor(hit) {
    if (!hit) {
      return "default";
    }
    if (hit.edge) {
      const e = hit.edge;
      if (e.length === 1) {
        return "ns".includes(e) ? "ns-resize" : "ew-resize";
      }
      return e === "nw" || e === "se" ? "nwse-resize" : "nesw-resize";
    }
    if (hit.end >= 0) {
      return "crosshair";
    }
    if (hit.axes.length === 1) {
      return hit.axes[0].axis === "x" ? "ew-resize" : "ns-resize";
    }
    return "move";
  }

  p.moveGuide = function (drag, point) {
    const { guide: g, start, axes, end, original } = drag;
    const { width: w, height: h } = this.canvas;
    const dx = point.x - start.x,
      dy = point.y - start.y;
    if (drag.edge) {
      resize(g, original, w, h, drag.edge, dx, dy);
    } else if (g.points) {
      if (end >= 0) {
        g.points[end] = point;
      } else {
        const [a, b] = original.points;
        const mx = clamp(dx, -Math.min(a.x, b.x), w - 1 - Math.max(a.x, b.x));
        const my = clamp(dy, -Math.min(a.y, b.y), h - 1 - Math.max(a.y, b.y));
        g.points = original.points.map((p) => ({ x: p.x + mx, y: p.y + my }));
      }
    } else if (axes.length) {
      g.positions ??= {};
      const r = guides.bounds(original, w, h);
      for (const line of axes) {
        const horizontal = line.axis === "y",
          origin = r[line.axis];
        const span = horizontal ? r.height : r.width;
        g.positions[line.key] = clamp(
          line.start + (horizontal ? dy : dx),
          origin,
          origin + span - g.thickness
        );
      }
      if (g.axis && original.box) {
        if (g.axis === "x") {
          g.box.y = clamp(r.y + dy, 0, h - r.height);
        } else {
          g.box.x = clamp(r.x + dx, 0, w - r.width);
        }
      }
    } else {
      const r = guides.bounds(original, w, h);
      const x = clamp(r.x + dx, 0, w - r.width),
        y = clamp(r.y + dy, 0, h - r.height);
      g.box = { ...r, x, y };
      for (const [key, value] of Object.entries(original.positions || {})) {
        g.positions[key] = value + (key[0] === "x" ? x - r.x : y - r.y);
      }
    }
    this.update();
  };

  p.bindEditing = function () {
    const canvas = this.canvas;
    this.lineNumber = 0;
    this.edits = [];
    this.revert = this.root.querySelector("[data-revert]");
    this.addEventListener(this.revert, "click", this.undoEdit);
    this.handles = Array.from(canvas.parentNode.querySelectorAll("i"));
    this.boundsOverlay = document.createElement("div");
    this.boundsOverlay.className = "layout-bounds";
    this.boundsOverlay.setAttribute("aria-hidden", "true");
    for (const edge of ["nw", "n", "ne", "w", "e", "sw", "s", "se"]) {
      const grip = document.createElement("span");
      grip.dataset.edge = edge;
      grip.style.left = edge.includes("w")
        ? "0%"
        : edge.includes("e")
          ? "100%"
          : "50%";
      grip.style.top = edge.includes("n")
        ? "0%"
        : edge.includes("s")
          ? "100%"
          : "50%";
      this.boundsOverlay.append(grip);
    }
    canvas.parentNode.append(this.boundsOverlay);
    const observer = new ResizeObserver(() => this.showHandles());
    observer.observe(canvas);
    observer.observe(canvas.parentNode);
    const cleanup = this.destroy;
    this.destroy = function () {
      observer.disconnect();
      cleanup.call(this);
    };
    this.lines = document.createElement("select");
    this.lines.setAttribute("aria-label", "Extra guides");
    this.list.append(this.lines);
    this.addEventListener(this.lines, "change", () =>
      this.select(Number(this.lines.value))
    );
    for (const button of this.root.querySelectorAll("[data-line]")) {
      this.addEventListener(button, "click", () => {
        if (this.view === "original") {
          this.view = "result";
        }
        const axis = button.dataset.line;
        if (axis === "draw") {
          this.drawing = !this.drawing;
          this.paint();
        } else {
          this.addLine(axis);
        }
        canvas.focus({ preventScroll: true });
      });
    }

    let drag = null;
    this.addEventListener(canvas, "pointerdown", (e) => {
      if (this.view === "original" || e.button !== 0 || drag) {
        return;
      }
      const start = pointAt(canvas, e);
      let hit;
      if (this.drawing) {
        hit = {
          guide: this.addLine(null, start),
          axes: [],
          end: 1,
          added: true
        };
      } else {
        hit = this.hit(start);
        if (!hit) {
          return;
        }
        this.select(this.settings.indexOf(hit.guide));
      }
      drag = {
        ...hit,
        start,
        id: e.pointerId,
        original: structuredClone(hit.guide)
      };
      this.draggingGuide = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
      canvas.style.cursor = cursor(hit);
      e.preventDefault();
    });
    const move = (e) => {
      const point = pointAt(canvas, e);
      if (!drag) {
        if (!this.drawing && this.view !== "original") {
          canvas.style.cursor = cursor(this.hit(point));
        }
        return;
      }
      if (e.pointerId !== drag.id) {
        return;
      }
      if (!drag.moved) {
        if (drag.start.x === point.x && drag.start.y === point.y) {
          return;
        }
        if (!drag.added) {
          this.remember();
        }
        drag.moved = true;
      }
      this.moveGuide(drag, point);
      canvas.style.cursor = cursor(drag);
    };
    this.addEventListener(canvas, "pointermove", move);
    this.addEventListener(canvas, "pointerup", (e) => {
      if (!drag || e.pointerId !== drag.id) {
        return;
      }
      move(e);
      const empty = !this.layers.some(
        (l) => l.guide === drag.guide && l.pixels.some(Boolean)
      );
      if (
        (empty && (drag.moved || drag.added)) ||
        (drag.added && !drag.moved)
      ) {
        this.undoEdit();
      }
      this.draggingGuide = false;
      drag = null;
    });
    this.addEventListener(canvas, "lostpointercapture", (e) => {
      if (drag?.id === e.pointerId) {
        if (drag.added || drag.moved) {
          this.undoEdit();
        }
        this.draggingGuide = false;
        drag = null;
      }
    });
    this.addEventListener(canvas, "keydown", (e) => {
      if (drag || this.view === "original") {
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        this.removeLine();
        return;
      }
      const delta = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      }[e.key];
      const guide = this.settings[this.selected];
      if (!delta || !guide.enabled) {
        return;
      }
      e.preventDefault();
      this.remember();
      this.moveGuide(
        {
          guide,
          start: { x: 0, y: 0 },
          original: structuredClone(guide),
          end: -1,
          axes: guide.axis
            ? guides.axes(guide, canvas.width, canvas.height)
            : []
        },
        { x: delta[0], y: delta[1] }
      );
    });
  };
})();
