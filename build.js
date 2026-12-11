// Arma la carpeta build/ que publica Vercel: copia sitio/ y le pone versión a styles.css, datos.js y app.js
// (así el navegador nunca usa una copia vieja después de publicar). Sin dependencias.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const origen = path.join(__dirname, "sitio");
const destino = path.join(__dirname, "build");
fs.rmSync(destino, { recursive: true, force: true });
fs.cpSync(origen, destino, { recursive: true });

let html = fs.readFileSync(path.join(destino, "index.html"), "utf8");
for (const archivo of ["styles.css", "datos.js", "app.js"]) {
  const v = crypto.createHash("sha1").update(fs.readFileSync(path.join(destino, archivo))).digest("hex").slice(0, 8);
  html = html.replace(`"${archivo}"`, `"/${archivo}?v=${v}"`);
}
html = html.replace(/(src|href)="img\//g, '$1="/img/');
fs.writeFileSync(path.join(destino, "index.html"), html);
console.log("build/ listo:", fs.readdirSync(destino).join(", "));
