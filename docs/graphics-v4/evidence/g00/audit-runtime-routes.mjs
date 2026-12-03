import {existsSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {relative,resolve,dirname,extname,join} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
const root=resolve(process.argv[2]??'repo');
const req=createRequire(join(root,'web','package.json'));
const ts=req(process.env.LIFELENS_TYPESCRIPT_PATH??'typescript');
const out=process.argv[3]??'runtime-routes.json';
const display=p=>relative(root,p).replaceAll('\\','/');
const pathwalk=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?pathwalk(join(p,e.name)):join(p,e.name));
const src=join(root,'web/src'),html=readFileSync(join(root,'web/index.html'),'utf8');
const m=[...html.matchAll(/<script\s+type="module"\s+src="([^"]+)"/g)];
const entries=m.map(x=>resolve(root,'web',x[1]));
if(entries.length!==1||!entries.every(existsSync))throw Error('unknown production root');
const supported=/\.(?:tsx?|jsx?|mjs|css)$/;
const files=pathwalk(src).filter(x=>supported.test(x)&&!x.endsWith('.d.ts'));
const graph=new Map(),unresolved=[],nonliteral=[];
function add(from,raw,kind,line){
 if(!raw.startsWith('.'))return;
 const name=raw.split(/[?#]/,1)[0];
 const base=resolve(dirname(from),name);
 const poss=[base,...['.ts','.tsx','.js','.jsx','.mjs','.css'].map(e=>base+e),...['.ts','.tsx','.js'].map(e=>join(base,'index'+e))];
 const to=poss.find(p=>files.includes(p));
 if(!to){unresolved.push({from:display(from),raw,kind,line});return;}
 graph.get(from).push({to,kind,line,raw});
}
function typeOnlyImport(n){
 const c=n.importClause;
 if(!c)return false; if(c.isTypeOnly)return true;
 if(c.name)return false;
 const b=c.namedBindings;
 return b&&ts.isNamedImports(b)&&b.elements.length>0&&b.elements.every(e=>e.isTypeOnly);
}
for(const path of files){
 graph.set(path,[]);
 const s=readFileSync(path,'utf8');
 if(path.endsWith('.css')){
  for(const m of s.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g))add(path,m[1],'css-import',s.slice(0,m.index).split('\n').length);
  continue;
 }
 const tree=ts.createSourceFile(path,s,ts.ScriptTarget.Latest,true);
 function visit(node){
  const ln=()=>tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1;
  if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&!typeOnlyImport(node)){
   add(path,node.moduleSpecifier.text,'static',ln());return;
  }
  if(ts.isExportDeclaration(node)&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier)&&!node.isTypeOnly){
   const clauses=node.exportClause;
   if(!clauses||!ts.isNamedExports(clauses)||clauses.elements.some(c=>!c.isTypeOnly))
    add(path,node.moduleSpecifier.text,'re-export',ln());
   return;
  }
  if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword){
   const p=node.arguments[0];
   if(p&&ts.isStringLiteralLike(p))add(path,p.text,'dynamic-literal',ln());
   else nonliteral.push({from:display(path),line:ln(),expression:node.getText(tree).slice(0,180)});
  }
  ts.forEachChild(node,visit);
 }
 visit(tree);
}
const best=new Map(),seen=new Set(),queue=[];
for(const p of entries)queue.push({p,dynamic:0,path:[],css:false});
while(queue.length){
 queue.sort((a,b)=>a.dynamic-b.dynamic||a.path.length-b.path.length);
 const a=queue.shift();
 if(seen.has(a.p))continue;
 seen.add(a.p);best.set(a.p,a);
 for(const e of graph.get(a.p)??[]){
  if(seen.has(e.to))continue;
  queue.push({p:e.to,dynamic:a.dynamic+Number(e.kind==='dynamic-literal'),path:[...a.path,{from:display(a.p),to:display(e.to),line:e.line,kind:e.kind}],css:a.css||e.kind==='css-import'});
 }
}
const targets=files.filter(p=>/^web\/src\/(ui\/|input\/|runtime\/|observer-engine|App|main|styles)/.test(display(p)));
const tests=pathwalk(join(root,'web/tests')).filter(x=>/\.(?:mjs|ts|tsx|js)$/.test(x))
 .map(p=>[display(p),readFileSync(p,'utf8')]);
function testRefs(p){
 const key=display(p).replace(/^web\//,'');const noExt=key.slice(0,-extname(key).length);
 return tests.filter(([_,v])=>v.includes(key)||v.includes(noExt)).map(([p])=>p);
}
const rows=targets.sort().map(p=>{
 const here=best.get(p);
 const incoming=[...graph.entries()].flatMap(([parent,edges])=>edges.filter(e=>e.to===p).map(e=>({from:display(parent),kind:e.kind,line:e.line})));
 return {path:display(p),runtimeGraph:here?'reachable':'no-literal-path',entry:entries.includes(p),literalDynamicSteps:here?.dynamic??null,
   route:here?.path??[],incoming,literalTestReferences:testRefs(p)};
});
const result={sourceGit:execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),entries:entries.map(display),scanned:files.length,rows,unresolvedRelativeImports:unresolved,nonLiteralDynamicImports:nonliteral};
writeFileSync(out,JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({entries:result.entries,scanned:result.scanned,targets:rows.length,reachable:rows.filter(a=>a.runtimeGraph==='reachable').length,dynamicOnly:rows.filter(y=>y.literalDynamicSteps>0).map(y=>y.path),unreachable:rows.filter(y=>y.runtimeGraph!=='reachable').map(y=>y.path),withoutLiteralTests:rows.filter(y=>!y.literalTestReferences.length).length,nonLiteralDynamicImports:nonliteral,unresolved:unresolved.length},null,2));
