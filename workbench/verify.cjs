"use strict";
const fs=require("node:fs"), assert=require("node:assert/strict"),cp=require("node:child_process"), crypto=require("node:crypto");
const catalog=require("./catalog.json");
const index=fs.readFileSync(process.argv[2]||"index.html","utf8");
const code=index.match(/<script>([\s\S]*?)<\/script>/)[1];
const bytes=Buffer.from(code.match(/const WASM="([^"]+)"/)[1],"base64");
assert.ok(index.includes("sha256-"+crypto.createHash("sha256").update(code).digest("base64")));
const moduleWasm=new WebAssembly.Module(bytes);
assert.deepEqual(WebAssembly.Module.imports(moduleWasm),[],"Wasm must have no host imports");
const rust=new WebAssembly.Instance(moduleWasm).exports;
const cli=(process.platform==="win32"?"target/debug/engineering_workbench.exe":"./target/debug/engineering_workbench");
function invoke(args,input){
 const r=cp.spawnSync(cli,args,{input,encoding:"utf8"});
 if(r.error) throw r.error;
 return {status:r.status,data:JSON.parse(r.stdout||r.stderr)};
}
for(const lab of catalog.labs.filter(x=>x.code!==0)){
 const values=lab.inputs.map(x=>[x[1],x[3]]);
 const flat=values.flat();while(flat.length<8)flat.push(0,0);
 for(let i=0;i<3;i++){
   const r=invoke(["eval",String(lab.code),...values.map(x=>x.join(":"))]);
   assert.equal(r.status,0);
   const native=r.data.outputs_si[i], wasm=rust.lab_value(lab.code,i,...flat);
   assert.ok(Math.abs(native-wasm)<=1e-14*Math.max(1,Math.abs(native)),lab.id+" output "+i);
 }
}
function schedule(steps){
 assert.equal(rust.schedule_reset(steps.length),0);
 steps.forEach((r,i)=>assert.equal(rust.schedule_step(i,...r),0));
 const n=rust.schedule_run();
 const r=invoke(["schedule"],steps.map(s=>s.join(" ")).join("\n")+"\n");
 if(n<0){assert.equal(n,-2);assert.equal(r.data.error,"cycle");return;}
 assert.equal(n,r.data.conflicts.length);
 assert.equal(rust.schedule_result(0,3),r.data.dependency_lower_bound);
 assert.deepEqual(Array.from({length:n},(_,i)=>[0,1,2].map(f=>rust.schedule_result(i,f))),r.data.conflicts);
}
schedule([[0,4,0,0],[1,6,4,1],[2,3,10,2],[2,2,13,4]]);
schedule([[0,4,0,0],[1,6,4,1],[2,3,5,2],[2,2,6,4]]);
schedule([[0,1,0,2],[1,1,0,1]]);
assert.ok(Number.isNaN(rust.lab_value(2,0,12,20,5,51,1,51,0,0)));
console.log("Verified offline CSP hash, import-free Wasm, parity for all six lab models, two invalid fixtures, and unit rejection.");
const sceneHTML=fs.readFileSync("recreate/index.html","utf8");
const sceneCode=sceneHTML.match(/<script>([\s\S]*?)<\/script>/)[1];
assert.ok(sceneHTML.includes("sha256-"+crypto.createHash("sha256").update(sceneCode).digest("base64")));
assert.deepEqual(Buffer.from(sceneCode.match(/const WASM="([^"]+)"/)[1],"base64"),bytes);
for(const angle of [12,30,50]) for(const time of [0,0.25,1,5]){
 const p=[4,angle,2,9.81,0.30,0.20,time];
 const r=invoke(["ramp",...p.map(String)]);
 assert.equal(r.status,0);
 const names=["distance_m","speed_m_s","acceleration_m_s2","normal_n","friction_n","kinetic_j","dissipated_j","gravity_released_j","end_time_s","static_contact","effective_time_s"];
 names.forEach((name,i)=>{
   const w=rust.ramp_value(i,...p), n=r.data[name]===null?-1:Number(r.data[name]);
   assert.ok(Math.abs(w-n)<=1e-14*Math.max(1,Math.abs(n)),name);
 });
}
for (const file of ["reference.obj","sculta-block.obj"]){
const obj=fs.readFileSync("recreate/"+file);
assert.equal(rust.mesh_reset(),0);
for(const b of obj)assert.equal(rust.mesh_byte(b),0);
assert.equal(rust.mesh_parse(),0);
assert.equal(rust.mesh_count(0),8);
assert.equal(rust.mesh_count(1),24);
}
console.log("Verified ramp physics parity in 12 cases, artifact integrity, and reference OBJ parsing.");
