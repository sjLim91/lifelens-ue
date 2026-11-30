const fs = require('node:fs');
const path = require('node:path');
const ts = require(path.resolve('web/node_modules/typescript'));
const configPath = 'web/tsconfig.json';
const config = ts.readConfigFile(configPath, ts.sys.readFile);
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, 'web').options;
const files = fs.readFileSync(0,"utf8").split('\0')
  .filter(file=>/\.tsx?$/.test(file));
const tracked = new Set(files);
const modules={};
for (const file of files) {
  const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  const edges=[];
  const exports=[];
  const add = (kind,ref) => {
    if (!ref || !ts.isStringLiteralLike(ref)) return;
    const specifier=ref.text;
    const resolved=ts.resolveModuleName(specifier,file,options,ts.sys).resolvedModule;
    const target=resolved ? path.relative(process.cwd(),path.resolve(resolved.resolvedFileName)) : specifier;
    edges.push({kind,specifier,target,line:source.getLineAndCharacterOfPosition(ref.getStart()).line+1});
  };
  const walk=node=>{
    if (ts.isImportDeclaration(node)) add(node.importClause?.isTypeOnly?'type':'static',node.moduleSpecifier);
    if (ts.isExportDeclaration(node)) add(node.isTypeOnly?'type':'re-export',node.moduleSpecifier);
    if (ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword) add('dynamic',node.arguments[0]);
    if (ts.getModifiers(node)?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword) && node.name)
      exports.push(node.name.getText(source));
    if (ts.isVariableStatement(node)&&ts.getModifiers(node)?.some(mod=>mod.kind===ts.SyntaxKind.ExportKeyword))
      exports.push(...node.declarationList.declarations.map(d=>d.name.getText(source)));
    ts.forEachChild(node,walk);
  };
  walk(source);
  modules[file]={edges,exports,incoming:[],entryPath:null};
}
for(const [file,{edges}] of Object.entries(modules))
  for(const edge of edges) if(tracked.has(edge.target)) modules[edge.target].incoming.push({file,kind:edge.kind,line:edge.line});
const entry='web/src/main.tsx';
const queue=[[entry,[]]];
for(let i=0;i<queue.length;i++){
  const [file,parent]=queue[i];
  if(modules[file].entryPath) continue;
  modules[file].entryPath=[...parent,file];
  for(const {kind,target} of modules[file].edges){
    if(kind!=='type'&&tracked.has(target)) queue.push([target,modules[file].entryPath]);
  }
}
console.log(JSON.stringify({entry,modules},null,2));
