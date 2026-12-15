(async()=>{
"use strict";
const $=x=>document.getElementById(x);
const set=(id,text)=>{$(id).textContent=text;};
const note=(s,bad=false)=>{set("notice",s);$("notice").classList.toggle("error",bad);};
const keys=["length_m","angle_deg","mass_kg","gravity_m_s2","static_friction","kinetic_friction"];
const labels=["Ramp length (m)","Ramp angle (°)","Mass (kg)","Gravity (m/s²)","Static friction μs","Kinetic friction μk"];
const inputs=keys.map((name,i)=>{
 const label=document.createElement("label"),input=document.createElement("input");
 label.textContent=labels[i];input.type="number";input.step="any";input.name=name;
 label.append(input);$("fields").append(label);return input;
});
let model={...DEFAULT_SCENE},wire,until=3,playing=false,raf=0,epoch=0,meshEpoch=0,sceneEpoch=0;
let api;
const values=()=>keys.map(k=>model[k]);
const timeFromSlider=()=>until*Number($("time").value)/1000;
const val=(field,t)=>api.ramp_value(field,...values(),t);
const round=(x,n=3)=>Number(x).toFixed(n);
const canvas=$("canvas"), ctx=canvas.getContext("2d");
function displayScene(t,redrawMetrics=true){
 const d=val(0,t), speed=val(1,t), phase=val(9,t), end=val(8,t), effective=val(10,t);
 const [length,degrees]=values(),theta=degrees*Math.PI/180;
 const C=Math.cos(theta), S=Math.sin(theta);
 const width=length*.45, half=width/2, thickness=length*.035;
 const yaw=Number($("orbit").value)*Math.PI/180;
 const cy=Math.cos(yaw),sy=Math.sin(yaw),tilt=.42;
 const pts=(x,y,z)=>[(x-length*C/2)*cy-y*sy,((x-length*C/2)*sy+y*cy)*tilt-z];
 const basis=(s,y,n)=>[C*s+S*n,y,S*(length-s)+C*n+thickness];
 const far=[basis(0,-half,0),basis(length,-half,0),basis(length,half,0),basis(0,half,0)];
 const scale=Math.min(690/(length+width),280/(length*S+width*tilt+thickness+length*.20));
 const proj=p=>{const [x,y]=pts(...p);return [480+x*scale,285+(y+length*S*.46)*scale];};
 function poly(points,fill,stroke,width=2,closed=true){
   ctx.beginPath();points.forEach((p,i)=>{const q=proj(p);if(i===0)ctx.moveTo(...q);else ctx.lineTo(...q);});
   if(closed)ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}
   if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
 }
 ctx.clearRect(0,0,960,510);
 for(let i=-5;i<=5;i++){
  const offset=i*length/5;
  poly([[-length*.5,offset,0],[length*1.5,offset,0]],null,"#ccdeeb",1,false);
  poly([[length*.5+offset,-length,0],[length*.5+offset,length,0]],null,"#ccdeeb",1,false);
 }
 const base=p=>[p[0],p[1],0];
 poly([far[0],far[1],base(far[1]),base(far[0])],"#9bb8cb","#456c85");
 poly([far[2],far[3],base(far[3]),base(far[2])],"#9bb8cb","#456c85");
 poly(far,"#89c0e8","#24557c",3);
 poly([basis(0,0,0),basis(length,0,0)],null,"#eaf6fd",2,false);
 const renderScale=length*.18, start=wire.vertices.map(([x,y,z])=>basis(d+x*renderScale,y*renderScale,z*renderScale));
 ctx.beginPath();
 for(const [i,j] of wire.edges){ctx.moveTo(...proj(start[i]));ctx.lineTo(...proj(start[j]));}
 ctx.strokeStyle="#a33c22";ctx.lineWidth=2.3;ctx.stroke();
 const [px,py]=proj(basis(d,0,0));ctx.beginPath();ctx.arc(px,py,4,0,2*Math.PI);ctx.fillStyle="#752c1d";ctx.fill();
 ctx.font="700 20px system-ui";ctx.fillStyle="#264d65";ctx.fillText("RAMP • "+round(degrees,1)+"°",28,35);
 ctx.font="16px system-ui";ctx.fillText("Orange wireframe = visual only",28,63);
 set("timeLabel",round(effective)+" s");
 if(redrawMetrics){
   const reached=end>0&&t>=end;
   set("summary",phase===1?"Static contact: friction balances gravity along the ramp.":reached?"Reached the ramp boundary. Values are immediately before leaving the model.":"Sliding: the exact constant-acceleration solution is sampled at the selected time.");
   const stats=[["Travel",d,"m"],["Speed",speed,"m/s"],["Acceleration",val(2,t),"m/s²"],["Normal force",val(3,t),"N"],["Friction force",val(4,t),"N"],["Kinetic energy",val(5,t),"J"],["Friction loss",val(6,t),"J"],["Gravity energy released",val(7,t),"J"]];
   for(const [i,stat] of stats.entries())$("stats").children[i].lastChild.textContent=round(stat[1])+" "+stat[2];
 }
}
function fitWire(bytes){
 if(bytes.length>262144)throw Error("OBJ exceeds the 256 KiB size limit.");
 api.mesh_reset();
 for(const b of bytes)if(api.mesh_byte(b)!==0)throw Error("OBJ exceeds the input limit.");
 const p=api.mesh_parse();
 if(p!==0)throw Error(p===-2?"OBJ exceeds mesh limits. Simplify and re-export.":"Invalid or unsupported OBJ. Use polygon faces and finite coordinates.");
 const vertices=Array.from({length:api.mesh_count(0)},(_,i)=>[0,1,2].map(j=>api.mesh_coord(i,j)));
 const edges=Array.from({length:api.mesh_count(1)},(_,i)=>[api.mesh_edge(i,0),api.mesh_edge(i,1)]);
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const v of vertices)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[j]);hi[j]=Math.max(hi[j],v[j]);}
 const scale=Math.max(...hi.map((v,j)=>v-lo[j]));
 if(!(scale>1e-12))throw Error("The mesh has no usable spatial extent.");
 return {vertices:vertices.map(v=>[(v[0]-(lo[0]+hi[0])/2)/scale,(v[1]-(lo[1]+hi[1])/2)/scale,(v[2]-lo[2])/scale]),edges};
}
function stop(){playing=false;epoch++;cancelAnimationFrame(raf);set("play","Play");}
function configure(next){
 if(!next||next.schema_version!==1||next.model!==DEFAULT_SCENE.model||Object.keys(next).length!==keys.length+2
 ||keys.some(k=>typeof next[k]!=="number"||!Number.isFinite(next[k])))throw Error("Expected the version 1 ramp scene and its six numeric measurements.");
 const params=keys.map(k=>next[k]);
 if(Number.isNaN(api.ramp_value(0,...params,0)))throw Error("Outside the model: length 0.05–100 m, angle 0–85°, mass 0.01–100,000 kg, gravity 0.01–100 m/s², and 0 ≤ μk ≤ μs ≤ 2.");
 stop();model={...next};inputs.forEach((e,i)=>e.value=model[keys[i]]);
 const end=val(8,0);until=end<0?5:Math.min(120,end);
 $("time").max="1000";$("time").value="0";displayScene(0);
 note(end>120?"Showing the first 120 seconds of this slow scene.":"Measurements applied.");
}
function activateFromForm(){if(inputs.some(x=>x.value.trim()===""))throw Error("Enter all six measurements.");configure({...model,...Object.fromEntries(keys.map((k,i)=>[k,Number(inputs[i].value)]))});}
function safely(f){try{f();}catch(e){note(e.message,true);}}
function download(filename,content,mime){
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([content],{type:mime}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
try {
 if(!ctx)throw Error("Canvas is not available.");
 const {instance}=await WebAssembly.instantiate(Uint8Array.from(atob(WASM),x=>x.charCodeAt(0)));api=instance.exports;
 wire=fitWire(new TextEncoder().encode(DEFAULT_OBJ));
 for(const name of ["Travel","Speed","Acceleration","Normal force","Friction force","Kinetic energy","Friction loss","Gravity energy released"]){
   const card=document.createElement("div"),n=document.createElement("span"),v=document.createElement("strong");
   card.className="metric";n.textContent=name;card.append(n,v);$("stats").append(card);
 }
 configure(DEFAULT_SCENE);
 $("apply").onclick=()=>{sceneEpoch++;safely(activateFromForm);};
 $("reset").onclick=()=>{sceneEpoch++;safely(()=>configure(DEFAULT_SCENE));};
 $("static").onclick=()=>{sceneEpoch++;safely(()=>configure({...DEFAULT_SCENE,angle_deg:12,static_friction:0.5}));};
 $("rewind").onclick=()=>{stop();$("time").value="0";displayScene(0);};
 $("time").oninput=()=>{stop();displayScene(timeFromSlider());};
 $("orbit").oninput=()=>displayScene(timeFromSlider(),false);
 $("play").onclick=()=>{
   if(playing){stop();return;}
   let initial=timeFromSlider();if(initial>=until-0.001)initial=0;
   playing=true;const own=++epoch;set("play","Pause");let started;
   const tick=now=>{
     if(!playing||own!==epoch)return;if(started===undefined)started=now;
     const t=Math.min(until,initial+(now-started)/1e3);
     $("time").value=String(Math.round(1000*t/until));displayScene(t);
     if(t>=until){stop();return;}
     raf=requestAnimationFrame(tick);
   };
   raf=requestAnimationFrame(tick);
 };
 $("openScene").onclick=()=>$("sceneFile").click();
 $("sceneFile").onchange=async e=>{
   const f=e.target.files[0];e.target.value="";if(!f)return;const n=++sceneEpoch;
   try{if(f.size>16384)throw Error("Scene JSON exceeds 16 KiB.");const data=JSON.parse(await f.text());if(n!==sceneEpoch)return;configure(data);note("Loaded "+f.name+".");}catch(err){if(n===sceneEpoch)note(err.message,true);}
 };
 $("openMesh").onclick=()=>$("meshFile").click();
 $("meshFile").onchange=async e=>{
   const f=e.target.files[0];e.target.value="";if(!f)return;const n=++meshEpoch;
   try{if(f.size>262144)throw Error("OBJ exceeds the 256 KiB size limit.");
     const bytes=new Uint8Array(await f.arrayBuffer());if(n!==meshEpoch)return;wire=fitWire(bytes);
     set("meshStatus",f.name+" · "+wire.vertices.length+" vertices · appearance only");
     displayScene(timeFromSlider());note("Visual mesh loaded. Physics measurements unchanged.");
   }catch(err){if(n===meshEpoch)note(err.message,true);}
 };
 $("defaultMesh").onclick=()=>{meshEpoch++;safely(()=>{wire=fitWire(new TextEncoder().encode(DEFAULT_OBJ));set("meshStatus","Sculta reference block");displayScene(timeFromSlider());});};
 $("saveScene").onclick=()=>download("ramp-scene.json",JSON.stringify(model,null,2)+"\n","application/json");
 $("sculta").onclick=()=>download("reference.sculta",SCULTA_SOURCE,"text/plain");
 $("csv").onclick=()=>{
    const rows=["time_s,distance_m,speed_m_s,acceleration_m_s2,normal_n,friction_n,kinetic_j,dissipated_j,gravity_released_j"];
    for(let i=0;i<=100;i++){const t=until*i/100;rows.push([val(10,t),...[0,1,2,3,4,5,6,7].map(k=>val(k,t))].join(","));}
    download("ramp-trajectory.csv",rows.join("\n")+"\n","text/csv");
 };
} catch(err){note("Recreator could not start: "+err.message,true);}
})();
