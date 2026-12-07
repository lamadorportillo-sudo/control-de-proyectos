const fs = require('node:fs');
const path = require('node:path');

function publishV2Assets(root = process.cwd()) {
  const source = path.join(root, 'frontend-v2', 'dist', 'assets');
  const target = path.join(root, 'assets');
  if (!fs.existsSync(source) || !fs.statSync(source).isDirectory() || !fs.readdirSync(source).length) {
    throw new Error('Faltan los recursos compilados de V2; se conserva la publicación anterior.');
  }
  // assets también contiene documentos, fichas FHIS e imágenes de la interfaz
  // conservada. Copiar los archivos compilados no debe eliminar esos recursos.
  fs.cpSync(source, target, { recursive: true });
}
if (require.main === module) publishV2Assets();
module.exports = { publishV2Assets };
