const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function endpoint(overrides = {}) {
  let handler; let reads = 0;
  const record = { id:'qa-report', public_access_enabled:true, mime_type:'text/html', file_name:'qa.html', storage_path:'qa.html', public_view_count:0, ...overrides };
  const chain = { select(){return this;}, eq(){return this;}, update(){return this;}, async maybeSingle(){reads++;return {data:record};}, then(resolve){resolve({error:null});} };
  const db = { from(){return chain;}, storage:{ from(){return {async download(){return {data:new Blob(['<script>window.qa=true</script>'])};}};} } };
  const source = fs.readFileSync('supabase/functions/document-public/index.ts','utf8').replace(/^import .*;\r?$/gm,'');
  vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, {
    Deno:{env:{get:()=>''},serve:fn=>handler=fn}, createClient:()=>db, URL, Response, Blob, exports:{}, console:{error(){}}
  });
  return { request: token=>handler(new Request('https://qa.local/?t='+token)), reads:()=>reads };
}
const valid = '11111111-1111-4111-8111-111111111111';
test('HTML with a public token is downloaded with no-referrer and restrictive CSP', async () => {
  const response = await endpoint().request(valid);
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-disposition'), /^attachment;/);
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  assert.equal(response.headers.get('x-frame-options'),'DENY');
  assert.match(response.headers.get('content-security-policy'), /^sandbox; default-src 'none'/);
  assert.match(response.headers.get('content-security-policy'), /connect-src 'none'/);
  assert.match(response.headers.get('cache-control'), /no-store/);
});
test('invalid tokens never query records', async () => {
  const api=endpoint(); assert.equal((await api.request('invalid')).status,400); assert.equal(api.reads(),0);
});
test('disabled and expired publication deny access', async () => {
  assert.equal((await endpoint({public_access_enabled:false}).request(valid)).status,404);
  assert.equal((await endpoint({public_access_expires_at:'2000-01-01T00:00:00Z'}).request(valid)).status,410);
});
