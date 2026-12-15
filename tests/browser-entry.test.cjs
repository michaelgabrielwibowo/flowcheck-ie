// Dependency-free DOM integration smoke test. Does not test browser rendering.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
class Element {
 constructor(tag){this.tag=tag;this.textContent="";this.dataset={};this.value="";this.children=[];}
 append(...nodes){for(const n of nodes)n.parent=this;this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(){}
 querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.querySelectorAll(tag)]);}
 querySelector(tag){return this.querySelectorAll(tag)[0];}
 get rows(){return this.children;}
 click(){this.onclick?.();}
 focus(){}
 remove(){this.parent.children=this.parent.children.filter(x=>x!==this);}
 text(){return this.textContent+" "+this.children.map(x=>x.text()).join(" ");}
 addEventListener(){}
}
test("generated browser entry: valid and broken examples, editing, and file round trip",async()=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const elements={};
 for(const m of html.matchAll(/<([\w-]+)[^<>]*\bid="([^"]*)"[^<>]*>/g))elements[m[2]]=new Element(m[1]);
 const blobs=[];
 const context=vm.createContext({
   document:{getElementById:id=>elements[id],createElement:t=>new Element(t),querySelector:t=>new Element(t)},
   URL:{createObjectURL(blob){blobs.push(blob);return "blob:test";},revokeObjectURL(){}},
   Blob,setTimeout:f=>f()
 });
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
 assert.match(elements.result.text(),/Draft schedule passes/);
 elements.broken.click();
 assert.match(elements.result.text(),/3 findings/);
 elements.report.click();
 assert.equal(JSON.parse(await blobs.at(-1).text()).schedule_status,"invalid");
 elements.reset.click();
 elements.add.click();
 assert.equal(elements.ops.rows.length,5);
 elements.ops.rows[4].querySelector("button").click();
 assert.match(elements.result.text(),/Draft schedule passes/);
 elements.ops.rows[2].querySelectorAll("input").find(x=>x.dataset.key==="start").value="5";
 elements.check.click();
 assert.match(elements.result.text(),/starts before drill finishes/);
 elements.reset.click();
 elements.export.click();
 const exported=await blobs.at(-1).text();
 assert.deepEqual(JSON.parse(exported),require("../examples/assembly.json"));
 for(const [source,message] of [[exported,/Imported test.json/],["{",/Import failed/]]) {
   const target={files:[{size:source.length,name:"test.json",text:async()=>source}],value:"test.json"};
   await elements.file.onchange({target});
   assert.match(elements.notice.textContent,message);
 }
 assert.match(elements.result.text(),/Draft schedule passes/);
});
test("portable artifact pins both scripts and disallows network connections",()=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
 const {createHash}=require("node:crypto");
 const actual=scripts.map(s=>createHash("sha256").update(s).digest("base64"));
 const pinned=[...policy.matchAll(/'sha256-([^']+)'/g)].map(x=>x[1]);
 assert.deepEqual(actual,pinned);assert.equal(actual.length,2);
 assert.match(policy,/default-src 'none';/);assert.match(policy,/connect-src 'none';/);
 assert.doesNotMatch(policy.match(/script-src[^;]*/)[0],/unsafe/);
});
