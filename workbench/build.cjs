const {readFileSync,writeFileSync}=require("node:fs");
const {createHash}=require("node:crypto");
const wasm=readFileSync("target/wasm32-unknown-unknown/release/engineering_workbench.wasm").toString("base64");
const data=JSON.parse(readFileSync("catalog.json","utf8"));
const code="\nconst WASM="+JSON.stringify(wasm)+";\nconst CATALOG="+JSON.stringify(data).replace(/</g,"\\u003c")+";\n"+readFileSync("web/ui.js","utf8").replace(/\r\n?/g,"\n")+"\n";
if(/<\/script/i.test(code)) throw Error("Invalid embedded script marker");
const digest=createHash("sha256").update(code).digest("base64");
const csp="default-src 'none'; script-src 'sha256-"+digest+"' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'";
writeFileSync("index.html",readFileSync("web/page.html","utf8").replace("<!-- POLICY -->",()=>'<meta http-equiv="Content-Security-Policy" content="'+csp+'">').replace("<!-- SCRIPT -->",()=>"<script>"+code+"</script>"));
