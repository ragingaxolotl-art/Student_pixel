(function () {
  const { Shortcut, Shortcuts } = pskl.service.keyboard;
  const dialogs = pskl.controller.dialogs;

  Shortcuts.STUDIO = {
    PUPPET: new Shortcut("open-puppet", "Puppet Studio", "shift+P"),
    PARTICLES: new Shortcut("open-particles", "Particle Studio", "shift+F"),
    TILES: new Shortcut("open-tiles", "Tile Studio", "shift+T"),
    ASSETS: new Shortcut("open-assets", "Asset Library", "shift+A"),
    SAVE_ASSET: new Shortcut("save-asset", "Save as asset", "shift+S"),
    ...Shortcuts.STUDIO
  };

  pskl.controller.initTestingStudios = function (app) {
    const rail = document.querySelector(".action-rail");
    function register(button, id, controller) {
      dialogs.DialogsController.register(id, controller);
      rail
        .querySelector("[data-open-" + button + "]")
        .addEventListener("click", () =>
          $.publish(Events.DIALOG_SHOW, [{ dialogId: id }])
        );
    }
    register("puppet", "puppet-studio", dialogs.PuppetStudioDialogController);
    register(
      "particles",
      "particle-studio",
      dialogs.ParticleStudioDialogController
    );
    register("tiles", "tile-studio", dialogs.TileStudioDialogController);
    app.assetLibraryController = new pskl.controller.AssetLibraryController(
      app.piskelController
    );
    app.assetLibraryService = app.assetLibraryController.service;
    app.assetLibraryController.init();
  };
})();
