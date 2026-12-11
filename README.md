# nuovocell.com.ve — Catálogo Compuclick x Nuovocell

Página liviana (HTML + CSS + JavaScript, sin frameworks) que muestra **en vivo** lo que hay en el inventario:
laptops, teléfonos y tablets, iPhone y otros equipos, con foto, precio en divisas y en qué tienda está.
El botón «Lo quiero» abre WhatsApp (0412-362-1133) con el modelo, el precio y la tienda.

## De dónde salen los datos

- **Productos y precios**: `https://inventario.nuovocell.com.ve/api/publico/catalogo` (inventario FastAPI del repo
  `kommoCompuclick`, archivo `inventario/app/publico.py`). Solo lectura y sin clave; nunca trae costos, fórmulas,
  seriales ni notas internas. Se actualiza cada minuto.
- **Tiendas, horarios, WhatsApp y redes**: `sitio/datos.js` (copiados de `bot/conocimiento.md` y compuclick.com.ve).
  Para cambiar una dirección u horario se edita ese archivo.

## Carpetas

```
sitio/        la página: index.html, styles.css, datos.js, app.js, img/
build.js      arma build/ (copia sitio/ y le pone versión a los archivos)
api/          funciones de Vercel del sitio anterior (Cashea, admin, chat), se dejaron como estaban
vercel.json   publica build/; redirige las rutas viejas (/catalogo, /sucursales…) a la página nueva
```

## Probar en la computadora

```
node build.js
npx serve build      # o cualquier servidor estático
```

## Publicar

Vercel publica solo al hacer push: `main` → nuovocell.com.ve; cualquier otra rama → vista previa.

## Sitio anterior (React + Sanity)

Quedó guardado en la etiqueta `respaldo-sitio-react-2026-12-11`. Para volver a él: `git revert` del commit del
catálogo nuevo, o publicar esa etiqueta.
