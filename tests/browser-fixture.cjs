// Shared local-only fixture: serves the app with a fake config.js, never contacts Supabase.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const mockConfig = `
window.fixtureWrites=[]; window.fixtureFailed=false;
const stamp = new Date(); stamp.setDate(stamp.getDate()-21);
const fixtureRow = key=>({character:key,attempt_count:2,best_reward:2,perfect_count:0,last_reward:2,updated_at:stamp.toISOString()});
const fixtureRows=['大','ㄅ','大人','A','p2_小'].map(fixtureRow);
const fixtureUser={id:'fixture-owner',email:'parent@example.test'};
const sb={rpc:async()=>({data:false,error:null}),auth:{getSession:async()=>({data:{session:new URLSearchParams(location.search).has('anonymous')?null:{user:fixtureUser}}}),getUser:async()=>({data:{user:fixtureUser}}),onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}}},from(table){let operation='select',payload;
 const query={select(){return query},eq(){return query},insert(value){operation='insert';payload=value;return query},upsert(value){operation='upsert';payload=value;return query},update(value){operation='update';payload=value;return query},
 maybeSingle(){return Promise.resolve({data:{id:1,coins:8}})},
 then(resolve,reject){if(operation!=='select'){window.fixtureWrites.push({table,operation,payload});const items=Array.isArray(payload)?payload:[payload];items.forEach(item=>{if(!item.character)return;const index=fixtureRows.findIndex(row=>row.character===item.character);if(index<0)fixtureRows.push(item);else fixtureRows[index]=item;});}
 return Promise.resolve({data:operation==='select'?fixtureRows:null,error:window.fixtureFailed?{message:'fixture offline'}:null}).then(resolve,reject)}};return query}};
`;
const server = http.createServer((req,res)=>{
  const pathname = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(pathname==='/config.js') {res.setHeader('Content-Type','application/javascript');res.end(mockConfig);return;}
  const file = path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
  const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.WAV':'audio/wav'};
  if(!mime[path.extname(file)] || !fs.existsSync(file)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]);res.end(fs.readFileSync(file));
});
module.exports = {server, root};
