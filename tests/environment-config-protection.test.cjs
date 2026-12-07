const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
test('private environment files are ignored at root and in nested apps',()=>{
 for(const file of ['.env','.env.local','.env.production','frontend-v2/.env.local','nested/.env.preview']){
  const result=spawnSync('git',['check-ignore','--no-index',file],{encoding:'utf8'});assert.ifError(result.error);assert.equal(result.status,0,file);
 }
});
test('safe environment examples remain versionable',()=>{
 for(const file of ['.env.example','.env.template','frontend-v2/.env.example','nested/.env.template']){
  const result=spawnSync('git',['check-ignore','--no-index',file],{encoding:'utf8'});assert.ifError(result.error);assert.equal(result.status,1,file);
 }
});
