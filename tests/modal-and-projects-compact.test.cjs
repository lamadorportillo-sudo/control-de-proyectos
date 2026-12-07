const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');

test('los modales largos conservan desplazamiento vertical',()=>{
  const immersive=read('immersive-engineering-experience-v1.js');
  assert.match(immersive,/\.modal\s*\{[\s\S]*?overflow-y:auto!important;/);
  assert.doesNotMatch(
    immersive,
    /\.modal,\s*\n\s*body:not\(\.print-report\) \.auth-card\{position:relative;overflow:hidden/
  );
  assert.match(immersive,/-webkit-overflow-scrolling:touch/);
});

test('el portafolio usa expedientes compactos sin portadas pesadas',()=>{
  const portfolio=read('portfolio-gallery-v1.js');
  assert.match(portfolio,/VISTA COMPACTA DE EXPEDIENTES/);
  assert.match(portfolio,/\.project-grid-v3,\.project-grid-v3\.compact\{grid-template-columns:1fr!important/);
  assert.match(portfolio,/\.project-v3-cover\{display:none!important\}/);
  assert.match(portfolio,/\.filter-row\{position:sticky!important/);
  assert.match(portfolio,/querySelectorAll\('\.project-v3-cover'\)\.forEach\(cover=>cover\.remove\(\)\)/);
});

test('las versiones publicadas conservan una sola autoridad de carga',()=>{
  const index=read('legacy.html');
  const serviceWorker=read('service-worker-v1.js');
  const runtime=read('performance-runtime-v1.js');
  const stabilizer=read('stabilize-core-v1.cjs');
  const portal=read('portal-web-v2.js');
  const dashboard=read('dashboard-simplified-v4.js');
  const routes=read('portal-route-bridge-v1.js');
  assert.match(index,/project-tabs-complete-v1\.js\?v=20260831-tabscomplete34/);
  assert.match(index,/portfolio-gallery-v1\.js\?v=20260828-gallery3/);
  assert.match(read('project-tabs-complete-v1.js'),/immersive-engineering-experience-v1\.js\?v=20260828-immersive2/);
  assert.match(serviceWorker,/const CACHE='cc-static-v1-20260915-layout8'/);
  assert.match(serviceWorker,/Network-first/i);
  assert.match(serviceWorker,/fetch\(request,\{cache:'no-store'\}\)/);
  assert.match(runtime,/COORDINADOR DE RENDIMIENTO DEL DOM V8\.1 · INTERFAZ ORDENADA/);
  assert.match(runtime,/service-worker-v1\.js\?v=20260914-sw-master1/);
  assert.match(stabilizer,/portal-web-v2\.js\?v=20260915-aux2/);
  assert.match(stabilizer,/dashboard-simplified-v4\.js\?v=20260915-minimal-home9/);
  assert.match(portal,/PORTAL WEB V4 · PRESENTACIÓN ESTABLE/);
  assert.match(portal,/if\(el\.textContent!==next\)el\.textContent=next/);
  assert.match(dashboard,/DASHBOARD SIMPLIFICADO V6 · ESTABLE/);
  assert.match(dashboard,/setText\(badge,/);
  for(const file of ['portal-web-v2.js','project-detail-v2.js','dashboard-simplified-v4.js','payments-center-v1.js','guarantees-center-v1.js','visits-center-v1.js','reports-center-v1.js','alerts-center-v1.js','audit-center-v1.js','portal-route-bridge-v1.js','ui-stability-v1.js']){
    assert.ok(!runtime.includes(file),`performance-runtime no debe cargar ${file}`);
  }
  const centers={contratos:'Contracts',pagos:'Payments',garantias:'Guarantees',visitas:'Visits',reportes:'Reports',alertas:'Alerts',auditoria:'Audit'};
  for(const route of Object.keys(centers)){
    const opened=[],closed=[];let click;
    const window={addEventListener(){}};
    for(const [name,center] of Object.entries(centers))window[`__cc${center}Center`]={open:()=>opened.push(name),close:()=>closed.push(name)};
    const document={body:{classList:{contains:()=>false}},querySelector:()=>null,querySelectorAll:()=>[],getElementById:()=>null,documentElement:{},addEventListener(name,handler){if(name==='click')click=handler;}};
    require('node:vm').runInNewContext(routes,{window,document,setTimeout(){}});
    click({target:{closest:()=>({dataset:{route}})},preventDefault(){},stopImmediatePropagation(){}});
    assert.deepEqual(opened,[route],`la ruta ${route} debe abrir su centro una sola vez`);
    assert.equal(closed.length,6,'debe cerrar los demás centros');
    assert.ok(!closed.includes(route),'el centro seleccionado no debe cerrarse');
  }
});
