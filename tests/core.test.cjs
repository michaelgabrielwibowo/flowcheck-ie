const {test}=require("node:test");
const assert=require("node:assert/strict");
const {execFileSync,spawnSync}=require("node:child_process");
const {check}=require("../flowcheck.js");
const assembly=require("../examples/assembly.json");
const broken=require("../examples/broken.json");
const root=require("node:path").resolve(__dirname,"..");
const c=()=>structuredClone(assembly);
const codes=p=>check(p).issues.map(x=>x.code);
test("boundary-touching starts are feasible and totals match",()=>{
 const r=check(assembly);assert.equal(r.ok,true);assert.equal(r.schedule_status,"valid");
 assert.equal(r.precedence_lower_bound,15);assert.deepEqual(r.workloads.map(w=>w.total_duration),[4,6,5]);
});
test("both overlap and precedence are reported",()=>{
 const r=check(broken);assert.equal(r.schedule_status,"invalid");
 assert.equal(r.issues.filter(x=>x.code==="starts_before_predecessor_finishes").length,2);
 assert.equal(r.issues.filter(x=>x.code==="resource_overlap").length,1);
});
test("missing starts means no schedule, not a schedule pass",()=>{
 const p=c();p.operations.forEach(o=>delete o.start);const r=check(p);
 assert.equal(r.ok,true);assert.equal(r.schedule_status,"not_provided");
});
test("partial schedule is rejected",()=>{
 const p=c();delete p.operations[1].start;assert.deepEqual(codes(p),["incomplete_schedule"]);
});
test("circular dependencies blocked including downstream nodes",()=>{
 const p=c();p.operations[0].after=["drill"];const r=check(p);
 assert.equal(r.precedence_lower_bound,null);
 assert.deepEqual(r.issues[0].operations,["cut","drill","deburr","inspect"]);
 assert.deepEqual(codes(p),["dependency_cycle"]);
});
test("operation IDs, references, extra fields and numbers checked",()=>{
 const p=c();p.operations[1].after=["cut","cut","missing","drill"];
 p.operations[1].duration=0.5;p.operations[2].resource="Missing";p.operations[2]["**/~"]=4;
 const r=check(p);
 for(const code of ["duplicate_dependency","unknown_predecessor","self_dependency","invalid_duration","unknown_resource","unknown_field"])assert.ok(r.issues.some(i=>i.code===code));
 assert.ok(r.issues.some(i=>i.path==="/operations/2/**~1~0"));
});
test("names matching built-in object keys are safe",()=>{
 const p={version:1,unit:"hours",resources:["constructor"],operations:[{id:"toString",resource:"constructor",duration:2,after:[]}]};
 assert.equal(check(p).ok,true);assert.equal(check(p).workloads[0].total_duration,2);
});
test("nested overlap does not hide a later overlap",()=>{
 const p={version:1,unit:"minutes",resources:["bench"],operations:
 [0,1,2].map((start,i)=>({id:"step"+i,resource:"bench",duration:i===0?10:1,after:[],start}))};
 assert.equal(codes(p).filter(x=>x==="resource_overlap").length,2);
});
test("1,000-step chain avoids recursive graph walk",()=>{
 const p={version:1,unit:"minutes",resources:["bench"],operations:
 Array.from({length:1000},(_,i)=>({id:"step"+i,resource:"bench",duration:1,after:i?["step"+(i-1)]:[]}))};
 assert.equal(check(p).precedence_lower_bound,1000);
});
test("CLI file matches core exactly",()=>{
 const r=execFileSync(process.execPath,["check.cjs","examples/assembly.json"],{cwd:root,encoding:"utf8"});
 assert.deepEqual(JSON.parse(r),check(assembly));
});
test("CLI stdin distinguishes findings and bad JSON",()=>{
 const run=input=>spawnSync(process.execPath,["check.cjs","-"],{input,encoding:"utf8",cwd:root});
 const r=run(JSON.stringify(broken));assert.equal(r.status,1);assert.deepEqual(JSON.parse(r.stdout),check(broken));
 const bad=run("{");assert.equal(bad.status,2);assert.equal(JSON.parse(bad.stderr).error,"input_error");
});
test("CLI rejects oversized input",()=>{
 const r=spawnSync(process.execPath,["check.cjs","-"],{input:" ".repeat(2097153),encoding:"utf8",cwd:root});
 assert.equal(r.status,2);assert.match(r.stderr,/exceeds 2 MiB/);
});
test("2,000 deterministic generated schedules agree with independent pairwise check",()=>{
 let state=7331;
 const next=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
 for(let k=0;k<2000;k++){
   const p={version:1,unit:"minutes",resources:["M1","M2","M3"],operations:[]};
   for(let i=0,count=1+next(9);i<count;i++){
     const resource=p.resources[next(3)],duration=1+next(7),start=next(25);
     const after=p.operations.filter(()=>next(5)===0).map(o=>o.id);
     p.operations.push({id:"Op"+i,resource,duration,start,after});
   }
   const a=p.operations, lookup=new Map(a.map(o=>[o.id,o]));
   const badAfter=a.some(o=>o.after.some(id=>lookup.get(id).start+lookup.get(id).duration>o.start));
   const overlap=a.some((x,i)=>a.slice(i+1).some(y=>x.resource===y.resource &&
     Math.max(x.start,y.start)<Math.min(x.start+x.duration,y.start+y.duration)));
   const r=check(p);
   assert.equal(r.ok,!badAfter&&!overlap,"case "+k);
   assert.equal(r.issues.some(i=>i.code==="resource_overlap"),overlap,"overlap, case "+k);
   assert.equal(r.issues.some(i=>i.code==="starts_before_predecessor_finishes"),badAfter,"precedence, case "+k);
 }
});
test("cycle acceptance matches independent transitive closure on all 4,096 four-node directed graphs",()=>{
 const edges=[];
 for(let i=0;i<4;i++) for(let j=0;j<4;j++) if(i!==j)edges.push([i,j]);
 for(let bits=0;bits<(1<<edges.length);bits++){
   const p={version:1,unit:"minutes",resources:["M"],operations:Array.from({length:4},(_,i)=>({id:"N"+i,resource:"M",duration:1,after:[]}))};
   const reach=Array.from({length:4},()=>Array(4).fill(false));
   edges.forEach(([i,j],k)=>{if(bits&(1<<k)){p.operations[j].after.push("N"+i);reach[i][j]=true;}});
   for(let k=0;k<4;k++)for(let i=0;i<4;i++)for(let j=0;j<4;j++)reach[i][j] ||= reach[i][k] && reach[k][j];
   const cycle=reach.some((row,i)=>row[i]);
   assert.equal(check(p).ok,!cycle,"edge mask "+bits);
 }
});
test("strict IDs, predecessor limits and report caps",()=>{
 const p=c();p.resources[0]="Saw\n";
 assert.ok(codes(p).includes("invalid_id"));
 const q=c();q.operations[1].after=Array(65).fill("cut");
 assert.ok(codes(q).includes("invalid_dependencies"));
 const many={version:1,unit:"minutes",resources:["M"],operations:Array.from({length:1000},()=>({id:"",resource:"missing",duration:0,after:[]}))};
 const r=check(many);
 assert.equal(r.ok,false);assert.equal(r.issues.length,1000);assert.equal(r.issue_count,3000);
});
