/* SPDX-License-Identifier: MIT */
(function(root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FlowCheck = factory();
})(globalThis, function() {
  "use strict";
  const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}(?![\s\S])/;
  const MAX = 1000;
  const MAX_DEPS = 64, MAX_FINDINGS = 1000;
  const isObj = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const isInt = (v, min) => Number.isSafeInteger(v) && v >= min && v <= 1e9;
  const isToken = v => typeof v === "string" && TOKEN.test(v);
  const units = ["seconds", "minutes", "hours"];
  function check(plan) {
    const issues = [];
    let issueCount = 0;
    const add = (code, path, message, operations = []) => {
      issueCount++;
      if (issues.length < MAX_FINDINGS) issues.push({code, path, message, operations});
    };
    const result = {report_version:1, ok:false, unit:null, operations:0, schedule_status:"not_checked", precedence_lower_bound:null, workloads:[], issues};
    const finish = () => ({...result, ok:issueCount === 0, issue_count:issueCount});
    const extra = (value, allowed, path) => {
      for (const k of Object.keys(value)) if (!allowed.includes(k))
        add("unknown_field", path + "/" + k.replace(/~/g,"~0").replace(/\//g,"~1"), "Unrecognized field.");
    };
    if (!isObj(plan)) { add("invalid_plan","","Expected a JSON object."); return finish(); }
    extra(plan, ["version","unit","resources","operations"], "");
    if (plan.version !== 1) add("invalid_version","/version","Expected format version 1.");
    if (units.includes(plan.unit)) result.unit = plan.unit;
    else add("invalid_unit","/unit","Choose seconds, minutes, or hours.");
    const resources = new Set();
    if (!Array.isArray(plan.resources) || !plan.resources.length || plan.resources.length > MAX) {
      add("invalid_resources","/resources","Supply 1 to 1000 resource IDs.");
    } else {
      plan.resources.forEach((id,i) => {
        if (!isToken(id)) add("invalid_id","/resources/"+i,"Expected a resource ID such as CNC-1.");
        else if (resources.has(id)) add("duplicate_resource","/resources/"+i,"Resource already listed: "+id);
        else resources.add(id);
      });
    }
    if (!Array.isArray(plan.operations) || !plan.operations.length || plan.operations.length > MAX) {
      add("invalid_operations","/operations","Supply 1 to 1000 operations."); return finish();
    }
    result.operations = plan.operations.length;
    const ops = new Map();
    let supplied = 0;
    plan.operations.forEach((v,i) => {
      const path = "/operations/"+i;
      if (!isObj(v)) { add("invalid_operation",path,"Expected an operation object."); return; }
      extra(v, ["id","resource","duration","after","start"], path);
      const ids = isToken(v.id) ? [v.id] : [];
      if (!ids.length) add("invalid_id",path+"/id","Expected an operation ID such as cut-1.");
      else if (ops.has(v.id)) add("duplicate_operation",path+"/id","Operation ID already listed.",ids);
      else ops.set(v.id,{v,path});
      if (!isToken(v.resource) || !resources.has(v.resource)) add("unknown_resource",path+"/resource","Use a resource from the resources list.",ids);
      if (!isInt(v.duration,1)) add("invalid_duration",path+"/duration","Use a whole number from 1 to 1000000000.",ids);
      if (!Array.isArray(v.after) || v.after.length > MAX_DEPS) add("invalid_dependencies",path+"/after","Supply up to 64 predecessor IDs; use [] if none.",ids);
      if (Object.hasOwn(v,"start")) {
        supplied++;
        if (!isInt(v.start,0)) add("invalid_start",path+"/start","Use a whole number from 0 to 1000000000.",ids);
      }
    });
    for (const [id,{v,path}] of ops) {
      if (!Array.isArray(v.after) || v.after.length > MAX_DEPS) continue;
      const seen = new Set();
      v.after.forEach((dep,i) => {
        if (!isToken(dep) || !ops.has(dep)) add("unknown_predecessor",path+"/after/"+i,"Predecessor does not match an operation ID.",[id]);
        else if (dep === id) add("self_dependency",path+"/after/"+i,"An operation cannot wait for itself.",[id]);
        else if (seen.has(dep)) add("duplicate_dependency",path+"/after/"+i,"Predecessor already listed.",[id,dep]);
        seen.add(dep);
      });
    }
    if (issues.length) return finish();
    const incoming = new Map(), successors = new Map(), earliest = new Map();
    const queue = [], load = new Map();
    for (const [id,{v}] of ops) {
      incoming.set(id,v.after.length);
      successors.set(id,[]);
      earliest.set(id,0);
      if (!v.after.length) queue.push(id);
      load.set(v.resource,(load.get(v.resource) || 0)+v.duration);
    }
    result.workloads = [...resources].map(resource => ({resource,total_duration:load.get(resource) || 0}));
    for (const [id,{v}] of ops) for (const dep of v.after) successors.get(dep).push(id);
    let lower = 0;
    for (let i=0; i<queue.length; i++) {
      const id = queue[i];
      const end = earliest.get(id) + ops.get(id).v.duration;
      lower = Math.max(lower,end);
      for (const next of successors.get(id)) {
        earliest.set(next,Math.max(earliest.get(next),end));
        incoming.set(next,incoming.get(next)-1);
        if (!incoming.get(next)) queue.push(next);
      }
    }
    if (queue.length !== ops.size) {
      add("dependency_cycle","/operations","Circular dependencies block these operations. The list also includes downstream operations.",[...incoming].filter(([,n])=>n>0).map(([id])=>id));
      return finish();
    }
    result.precedence_lower_bound = lower;
    if (!supplied) { result.schedule_status = "not_provided"; return finish(); }
    result.schedule_status = "invalid";
    if (supplied !== ops.size) {
      add("incomplete_schedule","/operations","Give every operation a start time, or omit all start times.",[...ops].filter(([,o])=>!Object.hasOwn(o.v,"start")).map(([id])=>id));
      return finish();
    }
    const perResource = new Map([...resources].map(r=>[r,[]]));
    for (const [id, op] of ops) {
      const {v,path} = op;
      for (const dep of v.after) {
        const prev = ops.get(dep).v;
        if (v.start < prev.start + prev.duration)
          add("starts_before_predecessor_finishes",path+"/start",id+" starts before "+dep+" finishes.",[id,dep]);
      }
      perResource.get(v.resource).push(op);
    }
    for (const [resource,items] of perResource) {
      items.sort((a,b)=>a.v.start-b.v.start);
      let active = null;
      for (const item of items) {
        const {v,path} = item;
        if (active && v.start < active.v.start + active.v.duration)
          add("resource_overlap",path+"/start",v.id+" overlaps "+active.v.id+" on "+resource+".",[v.id,active.v.id]);
        if (!active || v.start + v.duration > active.v.start + active.v.duration) active = item;
      }
    }
    if (!issues.length) result.schedule_status = "valid";
    return finish();
  }
  return {check};
});
