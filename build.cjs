const fs=require("node:fs");
const {createHash}=require("node:crypto");
const read=p=>fs.readFileSync(p,"utf8").replace(/\r\n?/g,"\n");
const contents=p=>"\n"+read(p).replace(/<\/script/gi,"<\\/script")+"\n";
const core=contents("flowcheck.js"), ui=contents("ui.js");
const hashes=[core,ui].map(s=>"'sha256-"+createHash("sha256").update(s).digest("base64")+"'");
const policy="default-src 'none'; script-src "+hashes.join(" ")+"; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const embed=s=>"<script>"+s+"</script>";
fs.writeFileSync("index.html",read("page.html")
  .replace("<!-- CSP -->",()=>'<meta http-equiv="Content-Security-Policy" content="'+policy+'">')
  .replace("<!-- CORE -->",()=>embed(core)).replace("<!-- UI -->",()=>embed(ui)));
