/* SPDX-License-Identifier: MIT */
(() => {
const EXAMPLE = {"version":1,"unit":"minutes","resources":["Saw","Drill","Bench"],"operations":[{"id":"cut","resource":"Saw","duration":4,"after":[],"start":0},{"id":"drill","resource":"Drill","duration":6,"after":["cut"],"start":4},{"id":"deburr","resource":"Bench","duration":3,"after":["drill"],"start":10},{"id":"inspect","resource":"Bench","duration":2,"after":["deburr"],"start":13}]};
const $ = id => document.getElementById(id);
const el = (tag,text) => { const n=document.createElement(tag); if(text!==undefined)n.textContent=text; return n; };
const split = s => s.split(",").map(x=>x.trim()).filter(Boolean);
let last;
function row(o={id:"",resource:"",duration:"",after:[]}) {
  const tr=el("tr");
  for(const [key,label,val] of [
    ["id","Operation ID",o.id],["resource","Resource",o.resource],["duration","Duration",o.duration],
    ["after","After",o.after.join(", ")],["start","Start",o.start??""]
  ]) {
    const td=el("td"), i=el("input"); td.dataset.label=label;
    i.dataset.key=key; i.value=String(val); i.setAttribute("aria-label",label);
    i.autocomplete="off"; if(key==="start"||key==="duration")i.inputMode="numeric";
    td.append(i); tr.append(td);
  }
  const td=el("td"), b=el("button","Remove");
  b.setAttribute("aria-label","Remove operation"); b.onclick=()=>{tr.remove(); refresh();};
  td.append(b); tr.append(td); $("ops").append(tr); return tr;
}
const num = s => /^\d+$/.test(s) ? Number(s) : s;
function plan() {
  return {version:1,unit:$("unit").value,resources:split($("resources").value),
    operations:[...$("ops").rows].map(tr=>{
      const o={};
      for(const i of tr.querySelectorAll("input")){
        const k=i.dataset.key,v=i.value.trim();
        if(k==="start"&&!v)continue;
        o[k]=k==="after"?split(v):k==="duration"||k==="start"?num(v):v;
      } return o;
    })};
}
function set(p){$("unit").value=p.unit;$("resources").value=p.resources.join(", ");$("ops").replaceChildren();p.operations.forEach(row);refresh();}
function refresh() {
 const r=last=FlowCheck.check(plan()), target=$("result");
 const title=el("p",r.ok?(r.schedule_status==="valid"?"Draft schedule passes the checks.":"Process plan passes. No schedule was supplied."):
   r.issue_count+" finding"+(r.issue_count===1?"":"s")+" to review.");
 title.className=r.ok?"stats good":"stats bad";target.replaceChildren(title);
 if(r.issues.length){
   const list=el("ol");
   for(const issue of r.issues.slice(0,100)) {
     const sample=issue.operations.slice(0,8).join(", ");
     const more=issue.operations.length>8?" + "+(issue.operations.length-8)+" more":"";
     list.append(el("li",issue.message+(sample?" ["+sample+more+"]":"")+" ("+issue.path+")"));
   }
   target.append(list);
   if(r.issue_count>100)target.append(el("p","Showing the first 100. The JSON report contains up to 1,000 findings."));
 }
 if(r.precedence_lower_bound!==null){
   target.append(el("p","Shortest possible time from dependencies alone: "+r.precedence_lower_bound+" "+r.unit+". This ignores competition for resources."));
   const list=el("ul");for(const w of r.workloads)list.append(el("li",w.resource+": "+w.total_duration+" "+r.unit+" of work."));target.append(list);
 }
}
function download(name,data){const a=el("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
$("check").onclick=refresh;
$("add").onclick=()=>{row().querySelector("input").focus();refresh();};
$("reset").onclick=()=>{$("notice").textContent="";set(EXAMPLE);};
$("broken").onclick=()=>{$("notice").textContent="";const p=JSON.parse(JSON.stringify(EXAMPLE));p.operations[2].start=5;p.operations[3].start=6;set(p);};
$("export").onclick=()=>download("flowcheck-plan.json",plan());
$("report").onclick=()=>{refresh();download("flowcheck-report.json",last);};
$("load").onclick=()=>$("file").click();
$("file").onchange=async(e)=>{
 try {
   const f=e.target.files[0];if(!f)return;
   if(f.size>2*1024*1024)throw Error("File exceeds the 2 MiB import limit.");
   const p=JSON.parse(await f.text()), r=FlowCheck.check(p);
   const structural=r.issues.find(i=>!["dependency_cycle","self_dependency","starts_before_predecessor_finishes","resource_overlap","incomplete_schedule","unknown_predecessor","duplicate_dependency","unknown_resource","duplicate_resource","duplicate_operation"].includes(i.code));
   if(structural)throw Error(structural.message+" "+structural.path);
   set(p);$("notice").textContent="Imported "+f.name+".";
 } catch(err){$("notice").textContent="Import failed: "+err.message;} finally{e.target.value="";}
};
document.querySelector("main").addEventListener("change",e=>{if(e.target.id!=="file")refresh();});
set(EXAMPLE);
})();
