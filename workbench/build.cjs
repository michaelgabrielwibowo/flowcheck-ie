const {readFileSync,writeFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const wasm=readFileSync("target/wasm32-unknown-unknown/release/engineering_workbench.wasm").toString("base64");
const text=p=>readFileSync(p,"utf8").replace(/\r\n?/g,"\n");
const data=p=>JSON.parse(text(p));
const literal=o=>JSON.stringify(o).replace(/</g,"\\u003c");
const build=(page,ui,output,constants)=>{
 const code="\nconst WASM="+literal(wasm)+";\n"+Object.entries(constants)
   .map(([k,v])=>"const "+k+"="+literal(v)+";\n").join("")+text(ui)+"\n";
 if(/<\/script/i.test(code))throw Error("Invalid embedded script marker");
 const digest=createHash("sha256").update(code).digest("base64");
 const csp="default-src 'none'; script-src 'sha256-"+digest+"' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'";
 writeFileSync(output,text(page).replace("<!-- POLICY -->",()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'">').replace("<!-- SCRIPT -->",()=>"<script>"+code+"</script>"));
};
build("web/page.html","web/ui.js","index.html",{CATALOG:data("catalog.json")});
build("recreate/page.html","recreate/ui.js","recreate/index.html",{
 DEFAULT_SCENE:data("recreate/ramp-example.json"),DEFAULT_OBJ:text("recreate/sculta-block.obj"),SCULTA_SOURCE:text("recreate/reference.sculta")});
