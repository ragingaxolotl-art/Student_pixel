(function () {
  var ns = $.namespace("pskl.controller");

  ns.UserWarningController = function (piskelController, currentColorsService) {
    this.piskelController = piskelController;
    this.currentColorsService = currentColorsService;
  };

  // This method is not attached to the prototype because we want to trigger it
  // from markup generated for a notification message.
  ns.UserWarningController.showPerformanceInfoDialog = function () {
    $.publish(Events.DIALOG_SHOW, {
      dialogId: "performance-info"
    });
  };

  ns.UserWarningController.prototype.init = function () {
    $.subscribe(
      pskl.utils.PreferenceStorage.event,
      this.onPreferenceStorageChanged_.bind(this)
    );
    this.onPreferenceStorageChanged_();
    $.subscribe(
      Events.PERFORMANCE_REPORT_CHANGED,
      this.onPerformanceReportChanged_.bind(this)
    );

    this.performanceLinkEl = document.querySelector(".performance-link");
    pskl.utils.Event.addEventListener(
      this.performanceLinkEl,
      "click",
      ns.UserWarningController.showPerformanceInfoDialog,
      this
    );
  };

  ns.UserWarningController.prototype.onPreferenceStorageChanged_ = function () {
    var status = pskl.utils.PreferenceStorage.status();
    var noticeKey =
      status === "session" || status === "unreadable" ? status : "saved";
    if (!status || (this.storageNotices_ && this.storageNotices_[noticeKey])) {
      return;
    }
    this.storageNotices_ = this.storageNotices_ || {};
    this.storageNotices_[noticeKey] = true;
    var messages = {
      quota:
        "Browser storage is full; preferences and panel layouts are saved in the browser database.",
      fallback:
        "Standard browser storage is unavailable; preferences and panel layouts are saved in the browser database.",
      restored:
        "Saved preferences and panel layouts restored from the browser database.",
      unreadable:
        "Some saved preferences could not be read. Available saved settings or defaults are being used; existing saved data has not been removed.",
      session:
        "Preferences and panel layouts last for this visit only: both browser storage methods are unavailable. Existing saved data has not been removed."
    };
    $.publish(Events.SHOW_NOTIFICATION, [
      {
        content: messages[status],
        hideDelay: noticeKey === "saved" ? 4000 : 10000
      }
    ]);
  };

  ns.UserWarningController.prototype.destroy = function () {
    pskl.utils.Event.removeAllEventListeners(this);
    this.performanceLinkEl = null;
  };

  ns.UserWarningController.prototype.onPerformanceReportChanged_ = function (
    event,
    report
  ) {
    var shouldDisplayWarning = report.hasProblem();

    // Check if a performance warning is already displayed.
    var isWarningDisplayed =
      this.performanceLinkEl.classList.contains("visible");

    // Show/hide the performance warning link depending on the received report.
    if (shouldDisplayWarning) {
      this.performanceLinkEl.classList.add("visible");
    } else {
      this.performanceLinkEl.classList.remove("visible");
    }

    // Show a notification message if the new report indicates a performance issue
    // and we were not displaying a warning before.
    if (shouldDisplayWarning && !isWarningDisplayed) {
      $.publish(Events.SHOW_NOTIFICATION, [
        {
          content:
            "Performance problem detected, " +
            '<a href="#" style="color:red;"' +
            'onclick="pskl.controller.UserWarningController.showPerformanceInfoDialog()">' +
            "learn more?</a>",
          hideDelay: 5000
        }
      ]);
    }
  };
})();
