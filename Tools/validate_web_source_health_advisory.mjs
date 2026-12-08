#!/usr/bin/env node
// Report only: node Tools/validate_web_source_health_advisory.mjs
// No network lookups, writes, package installation, or deletion verdicts.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire, isBuiltin } from 'node:module';

const root = path.resolve(import.meta.dirname, '..');
const web = path.join(root, 'web');
const src = path.join(web, 'src');
const requireWeb = createRequire(path.join(web, 'package.json'));
const ts = requireWeb('typescript');
const fromRoot = f => path.relative(root, f).split(path.sep).join('/');
const safeRead = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
const isCode = name => /\.(?:[cm]?[jt]sx?)$/.test(name);
const scanLimit = 1024 * 1024;
const skipDirs = new Set(['.git', 'node_modules', 'dist', 'public', 'vendor', '__pycache__']);

function descend(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, {withFileTypes:true})
    .sort((a,b) => a.name.localeCompare(b.name, 'en'))
    .flatMap(item => {
      const next = path.join(directory, item.name);
      if (item.isFile()) return [next];
      return item.isDirectory() && !skipDirs.has(item.name) ? descend(next) : [];
    });
}
const list = descend(src).filter(isCode);
const sourceFiles = new Set(list);
const tsconfigPath = path.join(web, 'tsconfig.json');
const config = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
const parsedConfig = ts.parseJsonConfigFileContent(config.config ?? {}, ts.sys, web);
const compilerFiles = new Set(parsedConfig.fileNames.map(f => path.resolve(f)));
const compilerNotes = [config.error, ...parsedConfig.errors].filter(Boolean)
  .map(note => ts.flattenDiagnosticMessageText(note.messageText, ' '));
const host = {
  fileExists: ts.sys.fileExists,
  readFile: ts.sys.readFile,
  directoryExists: ts.sys.directoryExists,
  getDirectories: ts.sys.getDirectories,
};
const resolveOptions = ['','.ts','.tsx','.js','.mjs','.cjs','.css','.json',
  '/index.ts','/index.tsx','/index.js','/index.mjs'];
const packageName = s => s.startsWith('@') ? s.split('/').slice(0,2).join('/') : s.split('/')[0];
const tryPath = f => resolveOptions.map(suffix => f+suffix)
  .find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
const resolveLocal = (from, specifier) => (
  tryPath(path.resolve(path.dirname(from), specifier))
  ?? ts.resolveModuleName(specifier, from, parsedConfig.options, host).resolvedModule?.resolvedFileName
);

const htmlPath = path.join(web, 'index.html');
const html = safeRead(htmlPath);
const entries = [];
const boundaryNotes = [];
const htmlScripts = html.matchAll(/<script\b[^>]*>/gi);
for (const [tag] of htmlScripts) {
  if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue;
  const specifier = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
  if (!specifier || /^(?:[\w+.-]+:|\/\/)/.test(specifier)) {
    boundaryNotes.push({kind:'inline-or-external-html-module',file:fromRoot(htmlPath),specifier:specifier ?? null});
    continue;
  }
  const target = tryPath(path.resolve(web, specifier.replace(/^\/+/, '')));
  if (target) entries.push(target);
  else boundaryNotes.push({kind:'unresolved-html-module',file:fromRoot(htmlPath),specifier});
}

const graph = new Map();
const unresolved = [];
const uncertain = [];
for (const file of list) {
  const source = ts.createSourceFile(file, safeRead(file), ts.ScriptTarget.Latest, true);
  const edges = [];
  const line = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line+1;
  const add = (specifier, kind, node) => {
    // Vite transforms local query suffixes; dependency reachability concerns
    // the backing path, while receipts retain the original specifier.
    const local = specifier.startsWith('.') || specifier.startsWith('/');
    if (local) {
      const clean = specifier.split(/[?#]/,1)[0];
      const to = specifier.startsWith('/') ? tryPath(path.join(web, clean.slice(1))) : resolveLocal(file, clean);
      if (!to) unresolved.push({from:fromRoot(file),line:line(node),kind,specifier});
      else edges.push({to:path.resolve(to),kind,external:false,specifier,line:line(node)});
      return;
    }
    if (/^\w[\w+.-]*:/.test(specifier) && !isBuiltin(specifier)) {
      uncertain.push({from:fromRoot(file),line:line(node),kind:'external-url',expression:specifier});
      return;
    }
    // A TS paths alias may look like a package. Keep a resolved project alias
    // in the local graph; preserve true package references separately.
    const resolved = ts.resolveModuleName(specifier, file, parsedConfig.options, host).resolvedModule;
    const projectFile = resolved && path.resolve(resolved.resolvedFileName);
    if (projectFile && sourceFiles.has(projectFile)) edges.push({to:projectFile,kind,external:false,specifier,line:line(node)});
    else edges.push({to:specifier,kind,external:true,specifier,line:line(node)});
  };
  function visit(node) {
    if ((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))
      && node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      const decl = ts.isImportDeclaration(node) ? node.importClause : node;
      const members = (decl?.namedBindings ?? decl?.exportClause)?.elements;
      const allInlineType = !decl?.name && members?.length && members.every(member => member.isTypeOnly);
      add(node.moduleSpecifier.text, decl?.isTypeOnly || allInlineType ? 'type' : 'static', node);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
      && ts.isStringLiteralLike(node.argument.literal)) {
      add(node.argument.literal.text,'type',node);
    } else if (ts.isCallExpression(node) && (node.expression.kind===ts.SyntaxKind.ImportKeyword
      || node.expression.getText(source)==='require' || node.expression.getText(source)==='import.meta.glob')) {
      const arg=node.arguments[0];
      if (arg && ts.isStringLiteralLike(arg) && node.expression.getText(source)!=='import.meta.glob') {
        add(arg.text,node.expression.kind===ts.SyntaxKind.ImportKeyword?'dynamic':'require',node);
      } else uncertain.push({from:fromRoot(file),line:line(node),kind:'computed-import-or-glob',
        expression:node.getText(source).slice(0,180)});
    } else if (ts.isNewExpression(node) && node.expression.getText(source)==='URL'
      && node.arguments?.[1]?.getText(source)==='import.meta.url') {
      const target=node.arguments[0];
      if (target && ts.isStringLiteralLike(target) && target.text.startsWith('.')) add(target.text,'relative-module-url',node);
      else uncertain.push({from:fromRoot(file),line:line(node),kind:'computed-or-external-url',
        expression:node.getText(source).slice(0,180)});
    }
    ts.forEachChild(node,visit);
  }
  visit(source);
  graph.set(file,edges);
}

function reach(includeTypes) {
  const queue = [...entries];
  const seen = new Set();
  const routes = [];
  const packages = new Map();
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const edge of graph.get(file) ?? []) {
      if (!includeTypes && edge.kind==='type') continue;
      if (!edge.external) queue.push(edge.to);
      else if (!isBuiltin(edge.to)) {
        const name = packageName(edge.to);
        const imports = packages.get(name) ?? new Set();
        imports.add(edge.specifier);
        packages.set(name,imports);
      }
      if (!['type','static'].includes(edge.kind)) routes.push({from:fromRoot(file),line:edge.line,
        kind:edge.kind,to:edge.external ? edge.to : fromRoot(edge.to)});
    }
  }
  return {seen,routes,packages};
}

const runtime = reach(false);
const inclusive = reach(true);
const outside = list.filter(f => !inclusive.seen.has(f));
const auxiliaryReads = [
  ['test-or-fixture-reference',path.join(web,'tests')],
  ['tooling-reference',path.join(web,'scripts')],
  ['tooling-reference',path.join(web,'tools')],
  ['backend-reference',path.join(web,'backend')],
  ['tooling-reference',path.join(root,'Tools')],
  ['evidence-reference',path.join(root,'docs')],
  ['workflow-reference',path.join(root,'.github')],
];
const ancillary = new Map(outside.map(f => [f,new Map()]));
const byName = new Map();
for (const f of outside) {
  const key = path.basename(f).replace(/\.(?:[cm]?[jt]sx?)$/,'');
  byName.set(key,[...(byName.get(key)??[]),f]);
}
const pathMentions = [...byName].map(([name,candidates]) => {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return {candidates,pattern:new RegExp('(^|[^\\w.-])'+escaped+'(?:\\.(?:[cm]?[jt]sx?))?(?![\\w.-])','m')};
});
let ancillaryFilesInspected = 0, ancillaryOversizeSkipped = 0;
for (const [category,directory] of auxiliaryReads) {
  for (const file of descend(directory)) {
    if (!(isCode(file)||/\.(?:md|ya?ml|json|py|sh|html|csv)$/i.test(file)) || file===process.argv[1]) continue;
    if (fs.statSync(file).size>scanLimit) {ancillaryOversizeSkipped++; continue;}
    ancillaryFilesInspected++;
    const body = safeRead(file);
    // Include exact path/basename text to catch custom test-loader calls and
    // evidence tools, but do not assert that the text means executable use.
    for (const {pattern,candidates} of pathMentions) {
      if (!pattern.test(body)) continue;
      for (const candidate of candidates) {
        const categories=ancillary.get(candidate);
        const records=categories.get(category)??{count:0,samples:[]};
        if (records.samples.length<12) records.samples.push(fromRoot(file));
        records.count++;
        categories.set(category,records);
      }
    }
  }
}

const manifest = JSON.parse(safeRead(path.join(web,'package.json')));
const packageFields = ['dependencies','optionalDependencies','peerDependencies','devDependencies'];
const declared = new Map();
function installedVersion(name) {
  // package.json can be hidden from package exports. Use the ordinary Node
  // search roots rather than executing or importing package code.
  for (const directory of requireWeb.resolve.paths(name) ?? []) {
    const filename = path.join(directory,name,'package.json');
    if (!fs.existsSync(filename)) continue;
    try { return JSON.parse(safeRead(filename)).version ?? null; }
    catch { return null; }
  }
  return null;
}
for (const section of packageFields) for (const [name,range] of Object.entries(manifest[section]??{})) {
  const scopes = declared.get(name)??[];
  scopes.push({section,range});
  declared.set(name,scopes);
}
const lockfiles = ['npm-shrinkwrap.json','package-lock.json','pnpm-lock.yaml','yarn.lock']
  .map(name => path.join(web,name)).filter(file => fs.existsSync(file)).map(fromRoot);
const sourceOutsideEntry = outside.map(f => ({
  file:fromRoot(f),
  classification: /\.d\.[cm]?ts$/.test(f) && compilerFiles.has(f) ? 'compiler-declaration-protected'
    : ancillary.get(f).has('test-or-fixture-reference') ? 'test-or-fixture-reference-protected'
      : ancillary.get(f).has('evidence-reference') ? 'evidence-reference-protected-for-review'
        : ancillary.get(f).size>0 ? 'ancillary-reference-protected-for-review'
          : 'not-reached-review',
  includedByTypeScript:compilerFiles.has(f),
  references:Object.fromEntries(ancillary.get(f)),
}));
console.log(JSON.stringify({
  mode:'report-only',
  limits:'Browser HTML entry closure only. Test/evidence mentions are conservative references, not execution proof. Runtime URL/glob targets, package internals, server boundaries, type inference, generated consumers and external callers may be invisible. No unused/deletion verdict.',
  entries:entries.map(fromRoot),
  noteIfNoEntry:entries.length ? undefined : 'No browser module entry resolved; all reachability counts are unconfirmed.',
  boundaryNotes,
  compilerNotes,
  scannedSourceFiles:list.length,
  browserRuntimeReachable:list.filter(f=>runtime.seen.has(f)).length,
  browserReachableIncludingTypes:list.filter(f=>inclusive.seen.has(f)).length,
  browserTypeOnly:list.filter(f=>inclusive.seen.has(f)&&!runtime.seen.has(f)).map(fromRoot),
  runtimeRoutes:runtime.routes,
  unresolvedRelativeImports:unresolved.map(record=>({...record,
    browserRuntimeReachable:runtime.seen.has(path.join(root,record.from))})),
  uncertainDynamicReferences:uncertain,
  sourceOutsideEntry,
  ancillaryFilesInspected,
  ancillaryOversizeSkipped,
  declaredPackages:[...declared].sort(([a],[b])=>a.localeCompare(b,'en')).map(([name,scopes])=>({
    name,scopes,installed:installedVersion(name),
    observedBrowserRuntimeSpecifiers:[...(runtime.packages.get(name)??[])],
    observedBrowserIncludingTypeSpecifiers:[...(inclusive.packages.get(name)??[])],
  })),
  observedButNotDeclared:[...inclusive.packages].filter(([name])=>!declared.has(name))
    .map(([name,imports])=>({name,browserSpecifiers:[...imports]})),
  lockfiles,
  versionNote:'Installed versions describe this checkout only. A package not seen in browser imports may be tooling, native, transitive, server or outside this scanner scope.',
},null,2));
