describe("DownloadNaming", function () {
  it("recognizes unnamed projects without mistaking named artwork", function () {
    ["", "  ", "New Piskel", "new piskel", "Untitled"].forEach(function (name) {
      expect(pskl.utils.DownloadNaming.isUnnamed(name)).toBe(true);
    });
    expect(pskl.utils.DownloadNaming.isUnnamed("My New Piskel")).toBe(false);
  });
  it("uses the project and version with exactly one extension", function () {
    expect(pskl.utils.DownloadNaming.filename("Bird.gif", "v2.1", "gif")).toBe("Bird-v2.1.gif");
    expect(pskl.utils.DownloadNaming.filename("Bird.piskel", "3", "piskel")).toBe("Bird-v3.piskel");
  });
  it("keeps Unicode and removes filename path characters and control codes", function () {
    expect(pskl.utils.DownloadNaming.filename("鸟 / bird", "2/3", "gif")).toBe("鸟 - bird-v2-3.gif");
    expect(pskl.utils.DownloadNaming.filename("CON", "1", "gif")).toBe("_CON-v1.gif");
  });
});
