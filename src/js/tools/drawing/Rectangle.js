/**
 * @provide pskl.tools.drawing.Rectangle
 *
 * @require pskl.utils
 */
(function () {
  var ns = $.namespace("pskl.tools.drawing");

  ns.Rectangle = function () {
    ns.ShapeTool.call(this);

    this.toolId = "tool-rectangle";
    this.helpText = "Rectangle tool";
    this.shortcut = pskl.service.keyboard.Shortcuts.TOOL.RECTANGLE;
  };

  pskl.utils.inherit(ns.Rectangle, ns.ShapeTool);

  /**
   * @override
   */
  ns.Rectangle.prototype.draw = function (
    col,
    row,
    color,
    targetFrame,
    penSize,
    style
  ) {
    var rectangle = pskl.PixelUtils.getOrderedRectangleCoordinates(
      this.startCol,
      this.startRow,
      col,
      row
    );

    style = style || { mode: "empty" };
    if (style.dither && style.dither.target === "fill") {
      color = pskl.utils.DitherPaintUtils.opacity(
        style.dither.reverse ? style.dither.secondary : style.dither.primary,
        style.dither.opacity
      );
    }
    if (style.mode === "none") {
      return;
    }
    var bounds = {
      minX: rectangle.x0,
      minY: rectangle.y0,
      maxX: rectangle.x1,
      maxY: rectangle.y1
    };
    var outlineFrame = pskl.utils.DitherPaintUtils.shapeFrame(
        targetFrame,
        style.dither,
        bounds,
        "outline"
      ),
      fillFrame = pskl.utils.DitherPaintUtils.shapeFrame(
        targetFrame,
        style.dither,
        bounds,
        "fill"
      );
    for (
      var x = Math.max(0, rectangle.x0);
      x <= Math.min(targetFrame.getWidth() - 1, rectangle.x1);
      x++
    ) {
      for (
        var y = Math.max(0, rectangle.y0);
        y <= Math.min(targetFrame.getHeight() - 1, rectangle.y1);
        y++
      ) {
        var edge =
          x > rectangle.x1 - penSize ||
          x < rectangle.x0 + penSize ||
          y > rectangle.y1 - penSize ||
          y < rectangle.y0 + penSize;
        if (style.mode !== "fill-only" && edge) {
          outlineFrame.setPixel(x, y, color);
        } else if (style.mode !== "empty") {
          fillFrame.setPixel(x, y, style.fillColor);
        }
      }
    }
  };
})();
