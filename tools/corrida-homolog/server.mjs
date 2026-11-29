import http from "node:http";
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const here=path.dirname(fileURLToPath(import.meta.url)), root=path.resolve(here,"../..");
const port=3198,origin="http://127.0.0.1:"+port,secret=randomBytes(32).toString("hex");
const reportPath=path.join(here,"last-report.json");
const env=Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|HOMEDRIVE|HOMEPATH|PROGRAMFILES|PROGRAMFILES\(X86\)|PROGRAMDATA|NUMBER_OF_PROCESSORS)$/i.test(key)));
let busy=false,last=null;
try{last=JSON.parse(await readFile(reportPath,"utf8"))}catch{}
function runNode(args,extra={}){
 return new Promise(resolve=>{
  const child=spawn(process.execPath,args,{cwd:root,env:{...env,NODE_ENV:"test",CI:"true",...extra},windowsHide:true,stdio:["ignore","pipe","pipe"]});
  let output="",finished=false;
  const add=b=>{output=(output+b.toString()).slice(-14000)};
  child.stdout.on("data",add);child.stderr.on("data",add);
  const timer=setTimeout(()=>{child.kill();},180000);
  const finish=(code,error)=>{if(finished)return;finished=true;clearTimeout(timer);resolve({ok:code===0,code,output:output.replace(/\x1b\[[0-9;]*m/g,""),error:error?.message})};
  child.on("error",e=>finish(null,e));child.on("close",code=>finish(code));
 });
}
const vitest=path.join(root,"node_modules/vitest/vitest.mjs"),tsc=path.join(root,"node_modules/typescript/bin/tsc");
async function run(all){
 const start=Date.now();
 const temp=path.join(here,"run-"+randomBytes(8).toString("hex")+".json");
 const result=await runNode([vitest,"run","tools/corrida-homolog/integration.test.ts","--reporter=verbose"],{CORRIDA_LAB_REPORT:temp});
 let report;
 try{report=JSON.parse(await readFile(temp,"utf8"));await (await import("node:fs/promises")).unlink(temp)}catch{report={passed:false,isolated:true,steps:[{name:"Execucao do laboratorio",status:"failed",detail:"O teste nao produziu um relatorio."}],metrics:{}}}
 report.passed=report.passed===true&&result.ok;
 report.checks=[{name:"Fluxo integrado",passed:report.passed}];
 report.log=result.output;
 if(all&&report.passed){
  const type=await runNode([tsc,"--noEmit"]);report.checks.push({name:"TypeScript",passed:type.ok});report.log+="\n"+type.output;
  const labType=await runNode([tsc,"--noEmit","-p","tools/corrida-homolog/tsconfig.json"]);report.checks.push({name:"TypeScript do laboratorio",passed:labType.ok});report.log+="\n"+labType.output;
  const regression=await runNode([vitest,"run","--exclude","**/.tmp/**","--exclude","**/iva-standalone/**","--exclude","**/game-web/**","--reporter=dot"]);report.checks.push({name:"Regressao do projeto",passed:regression.ok});report.log+="\n"+regression.output;
  report.passed=report.passed&&type.ok&&labType.ok&&regression.ok;
 }
 report.elapsedMs=Date.now()-start;report.finishedAt=new Date().toISOString();report.full=all;
 await writeFile(reportPath,JSON.stringify(report,null,2));last=report;
 return report;
}
const server=http.createServer(async(req,res)=>{
 const json=(status,data)=>{res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"});res.end(JSON.stringify(data))};
 if(!["127.0.0.1:"+port,"localhost:"+port].includes(req.headers.host)){return json(403,{error:"Acesso local apenas"})}
 const url=new URL(req.url,origin);
 if(req.method==="GET"&&url.pathname==="/"){const html=(await readFile(path.join(here,"index.html"),"utf8")).replace("__LOCAL_TOKEN__",secret);res.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'","x-content-type-options":"nosniff"});return res.end(html)}
 if(req.method==="GET"&&url.pathname==="/api/status")return json(200,{busy,last});
 if(req.method==="POST"&&url.pathname==="/api/run"){
  if(!["http://localhost:"+port,origin].includes(req.headers.origin)||req.headers["x-lab-token"]!==secret)return json(403,{error:"Origem nao autorizada"});
  if(busy)return json(409,{error:"Teste em execucao"});
  busy=true;try{return json(200,await run(url.searchParams.get("full")==="1"))}catch(e){return json(500,{error:"Falha no executor: "+e.message})}finally{busy=false}
 }
 return json(404,{error:"Nao encontrado"});
});
server.listen(port,"127.0.0.1",()=>console.log("LAB_READY "+origin));