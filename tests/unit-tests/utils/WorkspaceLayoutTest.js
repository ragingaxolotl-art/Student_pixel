describe("Workspace layout", function () {
  var layout = pskl.utils.WorkspaceLayout;
  it("starts with wide Tools, a shared bottom bar, and Preview on the right", function () {
    var state = layout.defaults();
    expect(state.toolsStacked).toBe(true);
    expect(state.sharedRows).toEqual(["bottom"]);
    expect(state.preview).toBe("right");
    expect(state.bottom).toEqual(["frames", "layers"]);
  });
  it("moves and reorders each panel once without mutating its input", function () {
    var original = layout.defaults();
    var next = layout.move(original, "palettes", "left");
    next = layout.move(next, "transform", "left", "palettes");
    expect(next.left).toEqual(["transform", "palettes"]);
    expect(next.right).toEqual(["studios", "options", "gradient"]);
    expect(original).toEqual(layout.defaults());
  });
  it("allows every panel on all four edges and rejects unknown panels", function () {
    var state = layout.defaults();
    ["tools", "preview", "frames", "layers", "transform", "palettes", "studios", "options", "gradient"].forEach(function (id) {
      ["left", "right", "top", "bottom"].forEach(function (zone) {
        expect(layout.zone(layout.move(state, id, zone), id)).toBe(zone);
      });
    });
    expect(layout.move(state, "unknown", "right")).toEqual(state);
  });
  it("repairs duplicates, wrong positions and missing panels", function () {
    var state = layout.normalize({version:1, tools:"top", preview:"left", left:["palettes","layers","palettes"], right:["palettes","unknown"], top:["layers"]});
    expect(state.left).toEqual(["palettes", "studios", "layers"]);
    expect(state.right).toEqual(["transform", "options", "gradient"]);
    expect(state.top).toEqual([]);
    expect(state.bottom).toEqual(["frames"]);
    expect(state.tools).toBe("top");
    expect(state.preview).toBe("left");
  });
  it("ignores unknown preference versions and invalid arrays", function () {
    expect(layout.normalize({version:2})).toEqual(layout.defaults());
    var repaired = layout.normalize({version:1, left:{}, right:null});
    expect(repaired.bottom).toEqual(["frames", "layers"]);
    expect(repaired.toolsStacked).toBe(false);
    expect(repaired.sharedRows).toEqual([]);
  });
  it("adds Studios beside Palettes without resetting an older workspace", function () {
    var state = layout.normalize({version:1,tools:"right",preview:"left",left:["transform"],right:["palettes","options"],top:["layers"],bottom:["frames"]});
    expect(state.tools).toBe("right");
    expect(state.preview).toBe("left");
    expect(state.left).toEqual(["transform"]);
    expect(state.right).toEqual(["palettes","studios","options","gradient"]);
    expect(state.top).toEqual(["layers"]);
    expect(state.bottom).toEqual(["frames"]);
  });
  it("moves rows between top and bottom with a stable insertion order", function () {
    var next = layout.move(layout.defaults(), "layers", "top");
    next = layout.move(next, "frames", "top", "layers");
    expect(next.top).toEqual(["frames", "layers"]);
    expect(next.bottom).toEqual([]);
    expect(layout.zone(next, "frames")).toBe("top");
  });
  it("sanitizes and deduplicates saved collapse states without changing older layouts", function () {
    var input=layout.defaults();input.collapsed=["preview","unknown","layers","preview",null];
    expect(layout.normalize(input).collapsed).toEqual(["preview","layers"]);
    expect(layout.normalize({version:1,collapsed:{layers:true}}).collapsed).toEqual([]);
  });
  it("collapses independently, preserves state when moving panels, and leaves inputs intact", function () {
    var original=layout.defaults(), next=layout.collapse(original,"layers",true);
    next=layout.collapse(next,"palettes",true);next=layout.move(next,"layers","top");
    expect(next.collapsed).toEqual(["layers","palettes"]);
    expect(original.collapsed).toEqual([]);
    expect(layout.collapse(next,"layers",false).collapsed).toEqual(["palettes"]);
    expect(layout.collapse(next,"unknown",true)).toEqual(next);
  });
});
