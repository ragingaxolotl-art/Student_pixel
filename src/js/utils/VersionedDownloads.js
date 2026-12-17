// Shared by the original and enhanced builds. Keep all GIF/project download
// entry points on the same naming flow, including downloads from a studio.
(function () {
  const naming = pskl.utils.DownloadNaming;
  const storage = pskl.service.storage;
  storage.StorageService.prototype.saveToFileDownload = function (
    piskel,
    details
  ) {
    if (this.isSaving()) {
      return Promise.resolve(false);
    }
    return naming.request(piskel, "piskel", details).then((result) => {
      if (!result) {
        return false;
      }
      naming.apply(piskel, result);
      return this.delegateSave_(
        pskl.app.fileDownloadStorageService,
        piskel,
        result.filename
      ).then(() => true);
    });
  };
  storage.FileDownloadStorageService.prototype.save = function (
    piskel,
    filename
  ) {
    return Promise.resolve().then(() => {
      const serialized = pskl.utils.serialization.Serializer.serialize(piskel);
      const blob = new Blob([serialized], { type: "application/piskel+json" });
      pskl.utils.FileUtils.downloadAsFile(blob, filename);
    });
  };
  pskl.controller.settings.SaveController.prototype.saveToFileDownload_ =
    function (event) {
      return pskl.app.storageService
        .saveToFileDownload(this.piskelController.getPiskel(), {
          name: this.nameInput.value,
          description: this.descriptionInput.value,
          useSavedVersion: !event?.shiftKey
        })
        .then((saved) => {
          if (saved) {
            this.onSaveSuccess_();
          }
        })
        .catch(() => {
          // StorageService displays the error and leaves the save panel available.
        });
    };

  const gif =
    pskl.controller.settings.exportimage.GifExportController.prototype;
  gif.onDownloadButtonClick_ = function (event) {
    if (this.versionedDownloadPending_) {
      return;
    }
    this.versionedDownloadPending_ = true;
    const piskel = this.piskelController.getPiskel();
    const zoom = this.getZoom_();
    const fps = this.piskelController.getFPS();
    naming
      .request(piskel, "gif", {
        ...this.downloadDetails_,
        useSavedVersion: !event?.shiftKey
      })
      .then((result) => {
        if (!result) {
          this.versionedDownloadPending_ = false;
          return;
        }
        naming.apply(piskel, result);
        this.renderAsImageDataAnimatedGIF(zoom, fps, (imageData) => {
          pskl.utils.BlobUtils.dataToBlob(imageData, "image/gif", (blob) => {
            pskl.utils.FileUtils.downloadAsFile(blob, result.filename);
            this.versionedDownloadPending_ = false;
          });
        });
      })
      .catch((error) => {
        this.versionedDownloadPending_ = false;
        $.publish(Events.HIDE_PROGRESS);
        $.publish(Events.SHOW_NOTIFICATION, [
          {
            content: "GIF download failed: " + error.message,
            hideDelay: 7000
          }
        ]);
      });
  };
})();
