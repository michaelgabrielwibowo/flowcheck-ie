(async()=>{
"use strict";
const $=id=>document.getElementById(id);
function el(tag,text,klass){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(klass)e.className=klass;return e;}
const clone=x=>JSON.parse(JSON.stringify(x));
const nums=new Intl.NumberFormat("en",{maximumSignificantDigits:8,useGrouping:false});
const fmt=x=>x!==0&&(Math.abs(x)<1e-5||Math.abs(x)>=1e8)?x.toExponential(5):nums.format(x);
const normal=[[1,4,0,""],[2,6,4,1],[3,3,10,2],[3,2,13,3]];
const failed=[[1,4,0,""],[2,6,4,1],[3,3,5,2],[3,2,6,3]];
const memory=new Map();
let project,state,report;
try{
 const bin=Uint8Array.from(atob(WASM),c=>c.charCodeAt(0));
 const {instance}=await WebAssembly.instantiate(bin);
 const api=instance.exports;
 function addButton(label,fn,primary=false){const b=el("button",label,primary?"primary":"");b.type="button";b.onclick=fn;$("actions").append(b);return b;}
 function warn(s){$("report").replaceChildren(el("p",s,"bad"));report=null;}
 function metric(group,name,value,unit){
   const d=el("div",undefined,"metric");d.append(el("div",name,"help"),el("div",fmt(value)+(unit?" "+unit:""),"number"));group.append(d);
 }
 function show(){
   $("form").replaceChildren();$("actions").replaceChildren();report=null;
   for(const [id,val] of [["field",project.field],["name",project.name],["intro",project.intro],["law",project.law],["assume",project.assumptions]])$(id).textContent=val;
   for(const b of $("labs").children)b.setAttribute("aria-pressed",String(b.dataset.id===project.id));
   if(project.code===0) {
     const wrap=el("div",undefined,"table-wrap"),table=el("table"),thead=el("thead"),heading=el("tr"),tbody=el("tbody");
     $("form").append(el("p","Tasks are numbered by row. Resource IDs run from 1 to 32. Enter earlier or later task numbers as comma-separated predecessors. All durations and starts are in minutes.","help"));
     for(const s of ["Task","Resource","Duration","Start","Predecessors","Remove"])heading.append(el("th",s));
     thead.append(heading);table.append(thead,tbody);wrap.append(table);$("form").append(wrap);
     state.forEach((row,i)=>{
       const tr=el("tr"), number=el("td",String(i+1));number.dataset.label="Task";tr.append(number);
       ["Resource","Duration","Start","Predecessors"].forEach((label,j)=>{
          const td=el("td"), input=el("input");td.dataset.label=label;input.value=String(row[j]??"");
          input.setAttribute("aria-label",label+" for task "+(i+1));if(j!==3)input.inputMode="numeric";
          input.oninput=()=>{row[j]=input.value;};td.append(input);tr.append(td);
       });
       const td=el("td"),remove=el("button","Remove");remove.type="button";remove.disabled=state.length===1;
       remove.onclick=()=>{
         state.splice(i,1);
         state.forEach(r=>{const s=String(r[3]);if(/^\s*(?:\d+\s*(?:,\s*\d+\s*)*)?$/.test(s)){
           r[3]=s.split(",").filter(x=>x.trim()).map(Number).filter(n=>n!==i+1).map(n=>n>i+1?n-1:n).join(",");
         }});
         show();
       };
       remove.setAttribute("aria-label","Remove task "+(i+1));td.dataset.label="Remove";td.append(remove);tr.append(td);tbody.append(tr);
     });
     addButton("Check schedule",run,true);
     addButton("Add task",()=>{if(state.length<32){state.push([1,1,0,""]);show();}}).disabled=state.length>=32;
     addButton("Try conflicts",()=>{state=clone(failed);memory.set(project.id,state);show();});
   } else {
     const grid=el("div",undefined,"controls");
     project.inputs.forEach(([label],i)=>{
        const [,defaultVal,units]=project.inputs[i];
        const l=el("div",undefined,"control"), name=el("label",label), pair=el("div"), input=el("input"), unit=el("select",undefined,"unit");
        name.htmlFor="value"+i;input.id="value"+i;input.type="number";input.step="any";input.value=state[i][0];input.placeholder=defaultVal;
        unit.setAttribute("aria-label",label+" unit");
        units.forEach(u=>{const op=el("option",CATALOG.units[u]);op.value=u;unit.append(op);});unit.value=state[i][1];
        input.oninput=()=>{state[i][0]=input.value;};unit.onchange=()=>{state[i][1]=Number(unit.value);};
        pair.append(input,unit);l.append(name,pair);grid.append(l);
     });
     $("form").append(grid);
     addButton("Run calculation",run,true);
   }
   addButton("Reset example",()=>{memory.delete(project.id);select(project);});
   addButton("Download JSON",()=>{run();if(!report)return;const a=el("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+"\n"],{type:"application/json"}));a.download=project.id+"-result.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);});
   run();
 }
 function run(){
   if(project.code===0){
      const data=[];
      const integer=(s,min,max)=>{s=String(s).trim();if(!/^\d+$/.test(s))return NaN;const n=Number(s);return n>=min&&n<=max?n:NaN;};
      for(const [i,r] of state.entries()){
         const resource=integer(r[0],1,32),duration=integer(r[1],1,1e6),start=integer(r[2],0,1e6),deps=String(r[3]).trim();
         const p=deps?deps.split(",").map(x=>integer(x,1,state.length)):[];
         if([resource,duration,start,...p].some(Number.isNaN)||new Set(p).size!==p.length)return warn("Task "+(i+1)+": enter whole-number values, a resource from 1–32, and unique existing predecessor numbers.");
         const mask=p.reduce((m,x)=>m|(1<<(x-1)),0);
         data.push([resource-1,duration,start,mask>>>0]);
      }
      if(api.schedule_reset(data.length)<0)return warn("Use one to 32 tasks.");
      data.forEach((r,i)=>api.schedule_step(i,...r));
      const n=api.schedule_run();
      if(n<0){
        warn(n===-2?"Circular dependencies prevent a valid schedule.":"The Rust model rejected this schedule.");
        if(n===-2)report={version:1,lab:project.id,inputs:data,ok:false,error:"cycle"};
        return;
      }
      const h=el("p",n===0?"Schedule passes the model checks.":n+" schedule conflicts.",n===0?"good":"bad"),g=el("div",undefined,"results");
      $("report").replaceChildren(h,g);
      const lower=api.schedule_result(0,3);
      metric(g,"Dependency-only lower bound",lower,"min");
      $("report").append(el("p","The lower bound does not account for tasks competing for the same resource.","help"));
      const conflicts=Array.from({length:n},(_,i)=>[0,1,2].map(j=>api.schedule_result(i,j)));
      if(n){
        const list=el("ol");
        for(const [k,a,b] of conflicts.slice(0,32)){
          list.append(el("li",k===1?"Task "+(a+1)+" starts before task "+(b+1)+" finishes.":"Tasks "+(a+1)+" and "+(b+1)+" use the same resource at the same time."));
        }
        $("report").append(list);
        if(n>32)$("report").append(el("p","First 32 conflicts shown; the JSON includes all of them.","help"));
      }
      report={version:1,lab:project.id,inputs:data,ok:n===0,dependency_lower_bound:lower,conflicts};
   } else {
      const v=state.map(([x,u])=>[x===""?NaN:Number(x),u]);
      const args=v.flat();while(args.length<8)args.push(0,0);
      const results=project.outputs.map((_,i)=>api.lab_value(project.code,i,...args));
      if(results.some(x=>!Number.isFinite(x)))return warn("The Rust model rejected these inputs. Check the units, finite values and positive denominators in the assumptions.");
      const group=el("div",undefined,"results");project.outputs.forEach(([name,unit],i)=>metric(group,name,results[i],unit));
      $("report").replaceChildren(group);
      if(project.code===1&&results[2]>0.05)$("report").append(el("p","Deflection is over 5% of span. This is a teaching warning, not a design limit; the small-deflection assumption may be poor.","bad"));
      report={version:1,lab:project.id,inputs:v,outputs:results.map((value,i)=>({name:project.outputs[i][0],unit:project.outputs[i][1],value}))};
   }
 }
 function select(p){project=p;state=memory.get(p.id)??(p.code===0?clone(normal):p.inputs.map(x=>[String(x[1]),x[3]]));memory.set(p.id,state);show();}
 for(const p of CATALOG.labs){const b=el("button");b.dataset.id=p.id;const name=el("span");name.append(el("span",p.glyph,"glyph"),el("span",p.name));b.append(name,el("small",p.field));b.onclick=()=>select(p);$("labs").append(b);}
 select(CATALOG.labs[0]);
} catch(err){$("name").textContent="Rust labs couldn’t start";$("report").textContent="Open this file in a browser with WebAssembly support. "+err.message;}
})();
