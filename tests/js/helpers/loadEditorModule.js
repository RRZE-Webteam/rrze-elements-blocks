const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const ts = require("typescript");

const sourceRoot = path.resolve(__dirname, "../../../src");

/**
 * Loads editor TS, TSX and SVG modules with the supplied WordPress services.
 *
 * @param {string} relativePath Module path relative to the source directory.
 * @param {object} mocks Dependencies supplied by the test.
 * @returns {object} Module exports.
 */
function loadEditorModule(relativePath, mocks) {
  const filename = path.resolve(sourceRoot, relativePath);
  let source = fs.readFileSync(filename, "utf8").replaceAll(
    "import.meta.url",
    JSON.stringify(pathToFileURL(filename).href),
  );
  if (filename.endsWith(".svg")) {
    source = require("@svgr/core").transform.sync(source, { plugins: ["@svgr/plugin-jsx"] });
  }
  const { outputText } = ts.transpileModule(source, {
    fileName: filename.endsWith(".svg") ? `${filename}.tsx` : filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const realRequire = createRequire(filename);

  /**
   * Resolves local source imports with the same mocks as the entry point.
   *
   * @param {string} name Module specifier.
   * @returns {*} Imported module.
   */
  function localRequire(name) {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name.endsWith(".scss")) return {};
    if (name.startsWith(".")) {
      const localPath = path.resolve(path.dirname(filename), name);
      const candidates = name.endsWith(".svg") ? [localPath] : [`${localPath}.tsx`, `${localPath}.ts`];
      const entry = candidates.find((candidate) => fs.existsSync(candidate));
      if (entry) return loadEditorModule(path.relative(sourceRoot, entry), mocks);
    }
    return realRequire(name);
  }

  const module = { exports: {} };
  new Function("require", "module", "exports", outputText)(localRequire, module, module.exports);
  return module.exports;
}

module.exports = loadEditorModule;
