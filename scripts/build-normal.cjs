// Offline, pinned original Piskel build with the same download naming adapter.
// The archive contains upstream source and license, not a precompiled editor.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const AdmZip = require('adm-zip');
const { execFileSync } = require('node:child_process');
const { build } = require('vite');
const concatScripts = require('../vite-plugins/concat-scripts');
const htmlInclude = require('../vite-plugins/html-include');

const lessons = [
  { id: '2.2', title: 'Vase Lighting', file: 'vase-lighting.piskel', subject: 'vase', dither: false },
  { id: '2.3', title: 'Lights and Shadows', file: 'shadows-and-light.piskel', subject: 'sphere', dither: true,
    shapes: { sphere: 'shadows-and-light.piskel', egg: 'lighting-egg.piskel',
      cylinder: 'lighting-cylinder.piskel', cone: 'lighting-cone.piskel', fish: 'lighting-fish.piskel',
      pose: 'lighting-pose.piskel', hand: 'lighting-hand.piskel' } }
];

async function main() {
  const root = path.resolve(__dirname, '..');
  const archive = fs.readFileSync(path.join(root, 'vendor/piskel-original.zip'));
  const hash = crypto.createHash('sha256').update(archive).digest('hex');
  if (hash !== '12190bcc16f107daf6eb877eabdb524626bcc9206934c520b2b0eb03995c93b7') {
    throw new Error('Original Piskel source archive checksum mismatch');
  }
  const staging = path.join(root, '.normal-build');
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  new AdmZip(archive).extractAllTo(staging, true);
  const src = path.join(staging, 'src');
  const read = (p) => fs.readFileSync(path.join(src, p), 'utf8');
  const write = (p, text) => fs.writeFileSync(path.join(src, p), text);
  for (const file of ['piskel-boot.js', 'js/utils/PreferenceStorage.js', 'js/utils/PaletteHelperUtils.js', 'js/controller/PaletteHelperController.js', 'css/palette-helper.css', 'img/icons/palette-helper.svg', 'img/icons/flask.webp', 'templates/lab-sim.html', 'templates/settings/save.html', 'templates/settings/export/gif.html', 'js/utils/DownloadNaming.js', 'js/utils/VersionedDownloads.js', 'js/utils/SharedProjectState.js', 'js/controller/LessonController.js', 'js/service/FileDropperService.js', 'css/editor-versions.css', 'css/lesson.css']) {
    fs.copyFileSync(path.join(root, 'src', file), path.join(src, file));
  }
  // The classic tools/UI share lossless project serialization and compositing,
  // so groups, FX and studio metadata survive editing in either view.
  const commonCore = ["js/utils/UserSettings.js","js/controller/UserWarningController.js","js/lib/spectrum/spectrum.js","js/controller/PaletteController.js","js/service/palette/PaletteService.js","js/model/Piskel.js", "js/model/Layer.js", "js/utils/FrameUtils.js", "js/utils/LayerUtils.js", "js/controller/piskel/PiskelController.js", "js/utils/serialization/Serializer.js", "js/utils/serialization/Deserializer.js", "js/utils/serialization/arraybuffer/ArrayBufferSerializer.js", "js/utils/serialization/arraybuffer/ArrayBufferDeserializer.js"];
  const extras = ["js/utils/NormalMapUtils.js", "js/utils/SpriteEffectsUtils.js", "js/utils/LayerBlendUtils.js", "js/utils/LayerEffectDefinitions.js", "js/utils/LayerPixelOps.js", "js/utils/LayerEffects.js", "js/utils/LayerGroupUtils.js", "js/utils/LayerGroupRendering.js", "js/utils/LayerMaskUtils.js"];
  const transformFiles = ['js/controller/TransformationsController.js', 'js/tools/transform/Rotate.js',
    'js/tools/transform/CleanRotate.js', 'js/controller/StudentToolbar.js', 'css/student-toolbar.css',
    'js/tools/transform/AbstractTransformTool.js', 'js/tools/transform/TransformUtils.js',
    'js/service/HistoryService.js', 'css/transformations.css', 'img/icons/rotate-arrow.svg'];
  for (const file of commonCore.concat(extras, transformFiles)) {
    fs.copyFileSync(path.join(root, 'src', file), path.join(src, file));
  }
  const ditherFiles = ['js/utils/DitherPatterns.js', 'js/utils/DitherPaintUtils.js',
    'js/controller/DitherOptionsController.js', 'js/controller/DitherGradientController.js',
    'js/controller/NormalDitherController.js', 'css/dither-options.css', 'css/paint-options.css',
    'css/normal-dither.css', 'templates/dither-options.html', 'templates/dither-gradient.html'];
  for (const file of ditherFiles) {
    fs.copyFileSync(path.join(root, 'src', file), path.join(src, file));
  }
  // Use the same Studio controllers and artwork model inside both editors.
  // Keep the list bounded so Testing experiments stay out of Student.
  const {scripts} = require('../src/piskel-script-list');
  const start = scripts.indexOf('js/utils/PuppetOutlineUtils.js');
  const end = scripts.indexOf('js/controller/dialogs/StudioPanels.js');
  if (start < 0 || end < start) throw new Error('Shared Studio modules missing');
  const dialogs = scripts.slice(start, end + 1);
  const studios = ['js/utils/AssetUtils.js','js/service/AssetLibraryService.js',
    'js/controller/AssetLibraryController.js','js/service/keyboard/StudioShortcuts.js',
    'js/controller/StudioRail.js'];
  const studioStyles = ['css/asset-library.css','css/puppet-studio.css','css/particle-studio.css',
    'css/pixel-dialogs.css','css/studio-rail.css','css/tile-studio.css'];
  const studioTemplates = ['templates/asset-library.html', ...['puppet-studio','particle-studio',
    'tile-studio','edge-dither','layouts'].map(name=>'templates/dialogs/'+name+'.html')];
  for(const file of [...dialogs,...studios,...studioStyles,...studioTemplates,
    'js/controller/dialogs/DialogsController.js','js/controller/dialogs/CheatsheetController.js',
    'templates/dialogs/cheatsheet.html','js/service/keyboard/ShortcutService.js',
    'js/service/keyboard/Shortcuts.js','templates/studio-launchers.html','templates/settings.html']) {
    fs.copyFileSync(path.join(root,'src',file),path.join(src,file));
  }
  write('piskel-script-list.js',read('piskel-script-list.js')
    .replace('"js/controller/dialogs/DialogsController.js"', dialogs.map(f=>JSON.stringify(f)).join(',')+', $&')
    .replace('"js/app.js"', studios.map(f=>JSON.stringify(f)).join(',')+', $&'));
  write('piskel-style-list.js',read('piskel-style-list.js').replace('"css/dialogs.css"',
    '$&, '+studioStyles.map(f=>JSON.stringify(f)).join(',')));
  write('index.html',read('index.html').replace("@@include('templates/dialogs/cheatsheet.html', {})",
    studioTemplates.map(f=>"@@include('"+f+"', {})").join('\n')+'\n$&'));
  write('js/app.js',read('js/app.js').replace('this.initTooltips_();', `
    if (!window.piskelLesson) pskl.controller.initStudioRail(this);
    else {
      document.querySelector('.studio-launchers').remove();
      document.querySelector('[data-toggle-layouts]').remove();
      document.querySelector('.action-rail').replaceWith(...document.querySelector('.action-buttons').children);
    }
    this.initTooltips_();`));
  write('js/service/keyboard/Shortcuts.js',read('js/service/keyboard/Shortcuts.js')+`
    delete pskl.service.keyboard.Shortcuts.SELECTION.LIFT;
    if (window.piskelLesson) pskl.service.keyboard.Shortcuts.STUDIO = {};
  `);
  // Only the vase lesson uses the original brush and shapes.
  for (const tool of ['DitheringTool', 'ShapeTool', 'Rectangle', 'Circle', 'Stroke']) {
    const file = 'js/tools/drawing/' + tool + '.js';
    write(file, read(file) + '\nif (window.piskelLesson?.dither !== false) {\n' +
      fs.readFileSync(path.join(root, 'src', file), 'utf8') +
      (tool === 'ShapeTool' ? '\npskl.tools.drawing.ShapeTool.prototype.outlineOnly_ = true;\n' : '') + '\n}\n');
  }
  write('piskel-script-list.js', read('piskel-script-list.js').replace(
    '"js/tools/transform/TransformUtils.js"', '"js/tools/transform/CleanRotate.js", "js/tools/transform/TransformUtils.js", "js/controller/StudentToolbar.js"'
  ).replace(
    '"js/utils/UserSettings.js"', '"js/utils/PreferenceStorage.js", "js/utils/PaletteHelperUtils.js", "js/utils/DitherPatterns.js", "js/utils/DitherPaintUtils.js", "js/utils/UserSettings.js"'
  ).replace(
    '"js/app.js"', extras.map(file => JSON.stringify(file)).join(', ') +
    ', "js/controller/PaletteHelperController.js", "js/controller/DitherGradientController.js", "js/controller/DitherOptionsController.js", "js/controller/NormalDitherController.js", "js/app.js", "js/utils/DownloadNaming.js", "js/utils/VersionedDownloads.js", "js/utils/SharedProjectState.js", "js/normal-integration.js", "js/controller/LessonController.js"'
  ));
  write('piskel-style-list.js', read('piskel-style-list.js').replace(
    '"css/widgets-wizard.css"', '"css/widgets-wizard.css", "css/editor-versions.css", "css/dither-options.css", "css/paint-options.css", "css/normal-dither.css", "css/lesson.css", "css/palette-helper.css", "css/student-toolbar.css"'
  ));
  const appInit = read('js/app.js');
  const paletteInit = 'this.palettesListController.init();';
  if (!appInit.includes(paletteInit)) throw new Error('Original palette initialization not found');
  write('js/app.js', appInit.replace(paletteInit, paletteInit +
    '\n      this.paletteHelperController = new pskl.controller.PaletteHelperController();\n      this.paletteHelperController.init();\n      if (!window.piskelLesson) pskl.controller.initStudentToolbar();'));
  const penInit = 'this.penSizeController.init();';
  if (!appInit.includes(penInit)) throw new Error('Original pen-size initialization not found');
  write('js/app.js', read('js/app.js').replace(penInit, penInit +
    '\n      if (window.piskelLesson?.dither !== false) {\n        this.normalDitherController = new pskl.controller.NormalDitherController();\n        this.normalDitherController.init();\n      }'));
  // Keep browser saves and backups separate from the enhanced editor's data.
  for (const file of ['js/database/PiskelDatabase.js', 'js/database/BackupDatabase.js']) {
    write(file, read(file).replace(/PiskelDatabase/g, 'NormalPiskelDatabase').replace(/PiskelSessionsDatabase/g, 'NormalPiskelSessionsDatabase'));
    write(file, read(file).replace(/var DB_NAME = "([^"]+)";/, (_, name) =>
      `var DB_NAME = window.piskelLesson ? 'Lesson' + window.piskelLesson.id.replace('.', '') + '${name.replace('Normal', '')}' : '${name}';`));
  }
  write('js/controller/dialogs/backups/steps/SelectSession.js', read('js/controller/dialogs/backups/steps/SelectSession.js').replace(
    'session.id === pskl.app.sessionId', "session.id === pskl.app.sessionId && !window.piskelLesson"
  ));
  // The public constructor names must stay compatible with upstream callers.
  write('js/database/PiskelDatabase.js', read('js/database/PiskelDatabase.js').replace(/ns.NormalPiskelDatabase/g, 'ns.PiskelDatabase'));
  for (const file of ['js/service/storage/LocalStorageService.js', 'js/database/migrate/MigrateLocalStorageToIndexedDb.js']) {
    write(file, read(file).replace(/"piskel\./g, '"normal-piskel.'));
  }
  write('js/normal-integration.js', `
(function () {
  if (!window.piskelLesson) {
    const drawing = pskl.controller.DrawingController.prototype;
    const fit = drawing.calculateZoom_;
    // Keep a border around the drawing and avoid oversized starter pixels.
    drawing.calculateZoom_ = function () {
      this.studentFitZoom_ = Math.max(1, Math.min(16, fit.call(this) * 0.8));
      return this.studentFitZoom_;
    };
    // Upstream scales zoom by width alone, which can magnify a short window
    // far beyond its height. Refit only if the user was still at fit zoom.
    drawing.relayout_ = function () {
      const width = this.getContainerWidth_(), height = this.getContainerHeight_();
      if (width <= 0 || height <= 0) return;
      const renderer = this.compositeRenderer;
      const zoom = renderer.getZoom();
      renderer.setDisplaySize(width, height);
      renderer.setZoom(zoom === this.studentFitZoom_ ? this.calculateZoom_() : zoom);
      $.publish(Events.ZOOM_CHANGED);
    };
  }
  const originalDown = pskl.controller.DrawingController.prototype.onMousedown_;
  pskl.controller.DrawingController.prototype.onMousedown_ = function (event) {
    const layer = this.piskelController.getCurrentLayer();
    const group = pskl.utils.LayerGroupUtils;
    if ((layer.isLocked() || group.hidden(this.piskelController.getLayers(), layer) || group.isGroup(layer)) &&
        event.button !== Constants.MIDDLE_BUTTON && !event.altKey && this.currentToolBehavior.toolId !== 'tool-colorpicker') {
      $.publish(Events.SHOW_NOTIFICATION, [{content:'Select an unlocked, visible artwork layer before drawing.'}]);
      return;
    }
    return originalDown.call(this, event);
  };
  // Keep classic preferences independent, using the same safe fallback.
  pskl.UserSettings.storagePrefix_ = 'NORMAL_PISKEL_';
})();
`);
  write('index.html', read('index.html').replace('<head>', `<head>
  <script>
    window.piskelLesson = ${JSON.stringify(lessons)}.find(
      lesson => lesson.id === new URLSearchParams(location.search).get('lesson')
    );
    if (window.piskelLesson) {
      document.documentElement.classList.add('lesson-mode');
      document.title = 'Lesson ' + window.piskelLesson.id + ' · ' + window.piskelLesson.title;
    } else if(window.top===window.self){window.location.replace('../?editor=normal');}
  </script>`));
  write('templates/debug-header.html', read('templates/debug-header.html').replace('href="index.html"', 'href="../?editor=normal"') +
    "\n@@include('lab-sim.html', {})\n");
  write('templates/debug-header.html', read('templates/debug-header.html').replace(
    '<span class="piskel-name"></span>', '<span class="piskel-name"></span>\n' +
    "@@include('dither-options.html', {})\n@@include('dither-gradient.html', {})"
  ));
  execFileSync(process.execPath, [path.join(root, 'scripts/sprite.js')], {env: {...process.env, PISKEL_SOURCE_ROOT: staging}, stdio: 'inherit'});
  await build({
    configFile: false,
    root: staging,
    logLevel: 'warn',
    plugins: [
      { name: 'normal-entry', resolveId: (id) => id === 'virtual:normal' ? '\0normal' : null, load: (id) => id === '\0normal' ? '// normal editor' : null },
      htmlInclude({ rootDir: staging }),
      concatScripts({ rootDir: staging })
    ],
    build: {
      outDir: path.join(root, 'dest/prod/normal'),
      emptyOutDir: true,
      minify: false,
      rollupOptions: { input: 'virtual:normal', output: { entryFileNames: '_entry.js' } }
    }
  });
  fs.copyFileSync(path.join(staging, 'LICENSE'), path.join(root, 'dest/prod/normal/LICENSE.txt'));
  fs.mkdirSync(path.join(root, 'dest/prod/normal/lessons'), {recursive: true});
  for (const file of lessons.flatMap(lesson => lesson.shapes ? Object.values(lesson.shapes) : [lesson.file])) {
    fs.copyFileSync(path.join(root, 'lessons', file), path.join(root, 'dest/prod/normal/lessons', file));
  }
  console.log('Built Normal Piskel from upstream e394f4fd with shared versioned downloads.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
