(function () {
  var ns = $.namespace("pskl.controller");
  var SHOW_MORE_CLASS = "show-more";

  ns.TransformationsController = function () {
    this.tools = [
      new pskl.tools.transform.Flip(),
      new pskl.tools.transform.Rotate(),
      new pskl.tools.transform.Rotate(45),
      new pskl.tools.transform.Clone(),
      new pskl.tools.transform.Center(),
      new pskl.tools.transform.Crop()
    ];

    this.toolIconBuilder = new pskl.tools.ToolIconBuilder();
  };

  ns.TransformationsController.prototype.init = function () {
    this.container = document.querySelector(".transformations-container");
    this.container.addEventListener(
      "click",
      this.onTransformationClick_.bind(this)
    );

    this.showMoreLink = this.container.querySelector(
      ".transformations-show-more-link"
    );
    this.showMoreLink.addEventListener(
      "click",
      this.toggleShowMoreTools_.bind(this)
    );

    this.createToolsDom_();
    this.updateShowMoreLink_();

    $.subscribe(
      Events.USER_SETTINGS_CHANGED,
      this.onUserSettingsChange_.bind(this)
    );
  };

  ns.TransformationsController.prototype.applyTool = function (toolId, evt) {
    this.tools.forEach(
      function (tool) {
        if (tool.toolId === toolId) {
          $.publish(Events.TRANSFORMATION_EVENT, [toolId, evt]);
          tool.applyTransformation(evt);
        }
      }.bind(this)
    );
  };

  ns.TransformationsController.prototype.onTransformationClick_ = function (
    evt
  ) {
    var toolId = evt.target.dataset.toolId;
    if (toolId) {
      this.applyTool(toolId, evt);
    }
  };

  ns.TransformationsController.prototype.toggleShowMoreTools_ = function (evt) {
    var showMore = pskl.UserSettings.get(pskl.UserSettings.TRANSFORM_SHOW_MORE);
    pskl.UserSettings.set(pskl.UserSettings.TRANSFORM_SHOW_MORE, !showMore);
  };

  ns.TransformationsController.prototype.onUserSettingsChange_ = function (
    evt,
    settingName
  ) {
    if (settingName == pskl.UserSettings.TRANSFORM_SHOW_MORE) {
      this.updateShowMoreLink_();
    }
  };

  ns.TransformationsController.prototype.updateShowMoreLink_ = function () {
    var showMoreEnabled = pskl.UserSettings.get(
      pskl.UserSettings.TRANSFORM_SHOW_MORE
    );
    this.container.classList.toggle(SHOW_MORE_CLASS, showMoreEnabled);

    // Hide the link in case there are 4 or less tools available.
    const slots = this.container.querySelector(".tools-wrapper").children;
    this.showMoreLink.classList.toggle("hidden", slots.length < 5);
  };

  ns.TransformationsController.prototype.createToolsDom_ = function () {
    const toolsContainer = this.container.querySelector(".tools-wrapper");
    const rotations = document.createElement("li");
    rotations.className = "rotation-tools";
    rotations.setAttribute("role", "group");
    rotations.setAttribute("aria-label", "Rotate");
    this.tools.forEach((tool) => {
      if (!(tool instanceof pskl.tools.transform.Rotate)) {
        toolsContainer.insertAdjacentHTML(
          "beforeend",
          this.toolIconBuilder.createIcon(tool, "left")
        );
        return;
      }
      if (!rotations.parentNode) {
        toolsContainer.appendChild(rotations);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.toolId = tool.toolId;
      button.dataset.testId = "tool-" + tool.toolId;
      button.setAttribute("aria-label", tool.helpText);
      button.setAttribute("rel", "tooltip");
      button.dataset.placement = "left";
      button.title = this.toolIconBuilder.getTooltipText(tool);
      button.textContent = tool.angle + "°";
      rotations.appendChild(button);
    });
    // Use the key event itself so modifiers survive keyboard activation.
    rotations.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        evt.stopPropagation();
        if (!evt.repeat) {
          this.onTransformationClick_(evt);
        }
      }
    });
  };
})();
