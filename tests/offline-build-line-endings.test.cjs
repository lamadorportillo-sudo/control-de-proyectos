const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const patch=path.resolve('patch-offline-field.cjs');
function fixture(core){
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'qa-offline-build-'));
 fs.writeFileSync(path.join(root,'offline-core-v1.js'),'window.__CC_OFFLINE_FIELD_CORE_V1__=true; window.qaValue="$&";');
 fs.writeFileSync(path.join(root,'offline-field-v1.js'),'window.qaField=true;');
 fs.writeFileSync(path.join(root,'manifest.webmanifest'),'{}');
 fs.writeFileSync(path.join(root,'index.html'),'<html><head></head><body data-qa-original="preserve"><script>'+core+'</script></body></html>');
 return root;
}
for(const [name,first,second] of [['LF','\n','\n'],['CRLF','\r\n','\r\n'],['mixed','\r\n','\n']]){
 test('offline patch accepts '+name+' and preserves original content',()=>{
  const root=fixture('window.ccHydrateCanonicalState=hydrateCanonicalState;'+first+'})();'+second+'render();');
  try{
   const run=()=>execFileSync(process.execPath,[patch],{cwd:root,stdio:'pipe'});run();run();
   const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
   assert.equal((html.match(/window\.__CC_OFFLINE_FIELD_CORE_V1__/g)||[]).length,1);
   assert.ok(html.indexOf('window.__CC_OFFLINE_FIELD_CORE_V1__')<html.indexOf('render();'));
   assert.ok(html.includes('window.qaValue="$&"'));
   assert.ok(html.includes('data-qa-original="preserve"'));
   assert.equal((html.match(/src="offline-field-v1.js/g)||[]).length,1);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
 });
}
test('unknown core fails before modifying the file',()=>{
 const root=fixture('unknownCore();');
 try{
  const before=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.throws(()=>execFileSync(process.execPath,[patch],{cwd:root,stdio:'pipe'}));
  assert.equal(fs.readFileSync(path.join(root,'index.html'),'utf8'),before);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
