import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
const require = createRequire(import.meta.url);
// Framework request context and persistence are replaced; the production module is executed unchanged.
export function loadModule(path, dependencies = {}, context = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const loadedModule = { exports: {} };
  vm.runInNewContext(code, { module: loadedModule, exports: loadedModule.exports, require: (name) => name in dependencies ? dependencies[name] : require(name), Buffer, process, Date, URL, console, ...context }, { filename: path });
  return loadedModule.exports;
}
export function chain(rows = [], onRead = () => {}) {
  const query = new Proxy({}, { get: (_, name) => name === 'then' ? (resolve) => { onRead(); return Promise.resolve(rows).then(resolve); } : () => query });
  return query;
}
