#!/usr/bin/env node
/* SPDX-License-Identifier: MIT */
const fs=require("node:fs");
const {check}=require("./flowcheck.js");
const args=process.argv.slice(2);
if(args.length===1 && ["--help","-h"].includes(args[0])){
  console.log("Usage: node check.cjs <plan.json|->\nReturns JSON. Exit 0: passes; 1: findings; 2: input or usage error.");
}else{
 try{
   if(args.length!==1 || args[0].startsWith("--")) throw Error("Usage: node check.cjs <plan.json|->");
   const fd=args[0]==="-" ? 0 : fs.openSync(args[0],"r"), chunks=[];
   try {
     const block=Buffer.alloc(16384);let total=0,n;
     while((n=fs.readSync(fd,block,0,block.length,null))){
       total+=n;if(total>2*1024*1024)throw Error("Input exceeds 2 MiB.");
       chunks.push(Buffer.from(block.subarray(0,n)));
     }
   }finally{if(fd!==0)fs.closeSync(fd);}
   const plan=JSON.parse(Buffer.concat(chunks).toString("utf8").replace(/^\uFEFF/,""));
   const report=check(plan);
   console.log(JSON.stringify(report,null,2));process.exitCode=report.ok?0:1;
 }catch(err){
   console.error(JSON.stringify({error:"input_error",message:err.message}));
   process.exitCode=2;
 }
}
