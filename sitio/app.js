/* Catálogo Compuclick x Nuovocell: lee el inventario en vivo y lo muestra. Sin dependencias. */
(function () {
  "use strict";
  var S = window.SITIO;
  var $ = function (id) { return document.getElementById(id); };
  var POR_PAGINA = 24;
  var NOMBRE_TIPO = { laptops: "Laptops", telefonos: "Teléfonos y tablets", iphone: "iPhone", otros: "Otros equipos" };
  var ICONO_TIPO = { "": "🛍️", laptops: "💻", telefonos: "📱", iphone: "🍎", otros: "🎮" };

  var estado = { productos: [], tipos: [], tipo: "", q: "", sede: "", orden: "", ram: 0, cpu: "", tactil: false, mostrar: POR_PAGINA };
  var sedePorInventario = {};
  S.sedes.forEach(function (s, i) {
    s.i = i;
    s.inventario.forEach(function (n) { sedePorInventario[norm(n)] = s; });
  });

  // ---------------------------------------------------------------- utilidades

  function norm(t) {
    return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  }
  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function precio(x) {
    if (x == null) return "";
    var entero = Math.abs(x - Math.round(x)) < 0.005;
    var t = entero ? Math.round(x).toLocaleString("es-VE") : x.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return "$" + t;
  }
  function wa(texto) {
    // api.whatsapp.com directo: wa.me redirige y en el camino cambia los emojis por «�»
    return "https://api.whatsapp.com/send/?phone=" + S.whatsapp + "&text=" + encodeURIComponent(texto);
  }
  function titulo(p) {
    // «LENOVO THINKPAD 11E» → «Lenovo ThinkPad 11e»: solo bajamos lo que viene TODO en mayúsculas
    var t = p.titulo || "";
    if (t !== t.toUpperCase()) return t;
    return t.toLowerCase().replace(/(^|[\s\-\/(])([a-záéíóúñ])/g, function (m, a, b) { return a + b.toUpperCase(); })
      .replace(/\bThinkpad\b/g, "ThinkPad").replace(/\bProbook\b/g, "ProBook").replace(/\bElitebook\b/g, "EliteBook")
      .replace(/\bIphone\b/g, "iPhone").replace(/\bIpad\b/g, "iPad").replace(/\bHp\b/g, "HP").replace(/\b(\d+)gb\b/gi, "$1 GB")
      .replace(/\b(\d+)tb\b/gi, "$1 TB").replace(/\bSsd\b/g, "SSD").replace(/\bRam\b/g, "RAM").replace(/\bG(\d)\b/g, "G$1")
      .replace(/\bX360\b/g, "x360").replace(/\bPs(\d)\b/g, "PS$1").replace(/\bUsb\b/g, "USB")
      .replace(/\bGb\b/g, "GB").replace(/\b(\d)g\b/g, "$1G").replace(/\bTb\b/g, "TB").replace(/\bIii\b/g, "III").replace(/\bIi\b/g, "II")
      .replace(/\bTactil\b/g, "Táctil").replace(/\bNo Táctil\b/g, "no táctil").replace(/\bAsus\b/g, "ASUS").replace(/\bTuf\b/g, "TUF");
  }
  function sedesDe(p) {
    return p.sedes.map(function (n) { return sedePorInventario[norm(n)]; }).filter(Boolean)
      .sort(function (a, b) { return a.i - b.i; });
  }
  function textoBusqueda(p) {
    return norm([p.titulo, p.marca, p.specs, p.detalle, p.procesador, NOMBRE_TIPO[p.tipo], p.condicion,
      p.ram_gb ? p.ram_gb + "gb" : ""].join(" "));
  }
  function cpuNivel(p) {
    var m = /\bi([3579])\b|core\s*i([3579])|ultra\s*([579])|ryzen\s*([3579])/i.exec(p.procesador || p.specs || "");
    if (!m) return 0;
    return Number(m[1] || m[2] || m[3] || m[4]);
  }
  function mensajeProducto(p) {
    var s = estado.sede ? S.sedes[Number(estado.sede)] : null;
    var t = "Hola Compuclick 👋 Vi en la web: *" + titulo(p) + "*";
    if (p.specs) t += " (" + p.specs + ")";
    if (p.precio != null) t += " a " + precio(p.precio);
    t += ". ¿Está disponible?";
    if (s) t += " Me queda cerca " + s.nombre + " (" + s.ciudad + ").";
    return t;
  }

  // ---------------------------------------------------------------- imágenes de relleno (cuando aún no hay foto)

  var COLORES = { laptops: ["#8b4cf7", "#c0157f"], telefonos: ["#ff4fb5", "#8b4cf7"], iphone: ["#3a86ff", "#8b4cf7"], otros: ["#ffb020", "#c0157f"] };
  function relleno(p) {
    var c = COLORES[p.tipo] || COLORES.otros;
    var dibujo = p.tipo === "laptops"
      ? '<rect x="58" y="40" width="184" height="118" rx="10" fill="#221d4d" stroke="#fff" stroke-opacity=".25" stroke-width="3"/><rect x="68" y="50" width="164" height="98" rx="4" fill="url(#g' + p.id + ')"/><path d="M36 160h228a4 4 0 0 1 4 4c0 8-8 14-18 14H50c-10 0-18-6-18-14a4 4 0 0 1 4-4z" fill="#2e2864"/>'
      : p.tipo === "otros"
        ? '<rect x="90" y="48" width="120" height="120" rx="22" fill="#221d4d" stroke="#fff" stroke-opacity=".25" stroke-width="3"/><circle cx="150" cy="108" r="34" fill="url(#g' + p.id + ')"/>'
        : '<rect x="112" y="28" width="76" height="150" rx="16" fill="#221d4d" stroke="#fff" stroke-opacity=".25" stroke-width="3"/><rect x="119" y="40" width="62" height="126" rx="9" fill="url(#g' + p.id + ')"/><rect x="138" y="33" width="24" height="4" rx="2" fill="#fff" fill-opacity=".35"/>';
    return '<svg viewBox="0 0 300 200" aria-hidden="true" class="relleno"><defs><linearGradient id="g' + p.id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs>' + dibujo + "</svg>";
  }

  // ---------------------------------------------------------------- filtros y tarjetas

  function filtrados() {
    var palabras = norm(estado.q).split(" ").filter(Boolean);
    var sede = estado.sede !== "" ? S.sedes[Number(estado.sede)] : null;
    var lista = estado.productos.filter(function (p) {
      if (estado.tipo && p.tipo !== estado.tipo) return false;
      if (sede && !p.sedes.some(function (n) { return sedePorInventario[norm(n)] === sede; })) return false;
      if (estado.tipo === "laptops") {
        if (estado.ram && !(p.ram_gb >= estado.ram)) return false;
        if (estado.cpu === "i5" && cpuNivel(p) < 5) return false;
        if (estado.tactil && !p.tactil) return false;
      }
      if (palabras.length) {
        var t = p._busca || (p._busca = textoBusqueda(p));
        for (var i = 0; i < palabras.length; i++) if (t.indexOf(palabras[i]) < 0) return false;
      }
      return true;
    });
    if (estado.orden === "precio") lista.sort(function (a, b) { return (a.precio == null) - (b.precio == null) || a.precio - b.precio; });
    if (estado.orden === "precio_desc") lista.sort(function (a, b) { return (b.precio || 0) - (a.precio || 0); });
    return lista;
  }

  function tarjeta(p) {
    var sedes = sedesDe(p);
    var donde = sedes.length
      ? (sedes.length === 1 ? sedes[0].nombre : sedes.length + " tiendas")
      : "Pregunta disponibilidad";
    var etiquetas = "";
    if (p.condicion === "nueva") etiquetas += '<span class="tag tag-nueva">Nueva</span>';
    else if (p.condicion === "reacondicionada") etiquetas += '<span class="tag">Reacondicionada</span>';
    if (p.disponibles === 1) etiquetas += '<span class="tag tag-ultima">¡Última!</span>';
    var img = p.foto
      ? '<img src="' + esc(p.foto) + '" alt="" loading="lazy" decoding="async" width="400" height="300">'
      : relleno(p);
    return '<article class="prod t-' + esc(p.tipo) + '">' +
      '<button type="button" class="prod-abrir" data-id="' + esc(p.id) + '" aria-label="Ver ' + esc(titulo(p)) + '">' +
        '<div class="prod-img' + (p.foto ? " con-foto" : "") + '">' + img + '<div class="tags">' + etiquetas + "</div></div>" +
        '<div class="prod-info">' +
          '<span class="prod-tipo">' + esc(NOMBRE_TIPO[p.tipo] || p.tipo) + "</span>" +
          "<h3>" + esc(titulo(p)) + "</h3>" +
          (p.specs || p.detalle ? '<p class="specs">' + esc(p.specs || p.detalle) + "</p>" : "") +
          '<p class="donde"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-pin"/></svg>' + esc(donde) + "</p>" +
        "</div>" +
      "</button>" +
      '<div class="prod-pie">' +
        (p.precio != null ? '<span class="precio">' + precio(p.precio) + "</span>" : '<span class="precio consultar">Consultar</span>') +
        '<a class="btn btn-wa btn-small" href="' + esc(wa(mensajeProducto(p))) + '" target="_blank" rel="noopener">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-wa"/></svg>Lo quiero</a>' +
      "</div>" +
    "</article>";
  }

  function pintar() {
    var lista = filtrados();
    var visibles = lista.slice(0, estado.mostrar);
    $("grid").innerHTML = visibles.map(tarjeta).join("");
    $("vacio").hidden = lista.length > 0;
    $("mas").hidden = lista.length <= estado.mostrar;
    $("mas").textContent = "Ver más (" + (lista.length - visibles.length) + ")";
    var n = lista.length;
    $("conteo").textContent = n === 1 ? "1 equipo disponible" : n + " equipos disponibles";
    $("chips").hidden = estado.tipo !== "laptops";
    document.querySelectorAll("#tipos button").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.dataset.tipo === estado.tipo));
    });
    document.querySelectorAll("#chips button").forEach(function (b) {
      var on = (b.dataset.ram && Number(b.dataset.ram) === estado.ram) || (b.dataset.cpu && b.dataset.cpu === estado.cpu) || (b.dataset.tactil && estado.tactil);
      b.setAttribute("aria-pressed", String(!!on));
    });
  }

  function pintarTipos() {
    var cuenta = {};
    estado.productos.forEach(function (p) { cuenta[p.tipo] = (cuenta[p.tipo] || 0) + 1; });
    // Sin botón «Todo»: sin ninguna categoría marcada se ve todo; la marcada se quita tocándola otra vez
    var botones = estado.tipos.filter(function (t) { return cuenta[t.slug]; }).map(function (t) {
      return { slug: t.slug, nombre: NOMBRE_TIPO[t.slug] || t.nombre, n: cuenta[t.slug] };
    });
    $("tipos").innerHTML = botones.map(function (t) {
      var ic = ICONO_TIPO[t.slug] ? '<span aria-hidden="true">' + ICONO_TIPO[t.slug] + "</span> " : "";
      return '<button type="button" role="tab" data-tipo="' + esc(t.slug) + '">' + ic + esc(t.nombre) + ' <small>' + t.n + '</small><span class="quitar" aria-hidden="true">×</span></button>';
    }).join("");
  }

  // ---------------------------------------------------------------- ficha (detalle)

  function abrir(id, sinHistorial) {
    var p = estado.productos.find(function (x) { return x.id === id; });
    if (!p) return;
    var sedes = sedesDe(p);
    var fotos = p.fotos.length ? p.fotos : (p.foto ? [p.foto] : []);
    var galeria = fotos.length
      ? '<div class="galeria">' + fotos.map(function (f, i) {
          return '<img src="' + esc(f) + '" alt="' + esc(titulo(p)) + " · foto " + (i + 1) + '" loading="' + (i ? "lazy" : "eager") + '" decoding="async">';
        }).join("") + "</div>" + (fotos.length > 1 ? '<p class="galeria-nota">Desliza para ver ' + fotos.length + " fotos</p>" : "")
      : '<div class="galeria galeria-vacia">' + relleno(p) + "<p>Te mandamos fotos y video reales por WhatsApp</p></div>";
    var datos = [];
    if (p.tipo === "laptops") {
      if (p.procesador) datos.push(["Procesador", p.procesador]);
      if (p.ram_gb) datos.push(["Memoria RAM", p.ram_gb + " GB"]);
      if (p.disco_gb) datos.push(["Disco", p.disco_gb + " GB " + (p.disco_tipo || "")]);
      if (p.pantalla) datos.push(["Pantalla", p.pantalla + '"' + (p.tactil ? " táctil" : "")]);
      datos.push(["Estado", p.condicion === "nueva" ? "Nueva" : "Reacondicionada, 100 % funcional"]);
      // Las Mac no traen Windows: a esas no les ponemos la línea de «Incluye»
      if (!/apple|mac/i.test((p.marca || "") + " " + (p.titulo || ""))) datos.push(["Incluye", "Cargador, Windows + Office, mouse y mouse pad de regalo"]);
      datos.push(["Garantía", "3 meses"]);
    } else if (p.detalle) {
      datos.push(["Características", p.detalle]);
    }
    var listaSedes = sedes.length
      ? '<ul class="ficha-sedes">' + sedes.map(function (s) {
          return '<li><a href="' + esc(s.mapa) + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-pin"/></svg>' +
            "<span><strong>" + esc(s.nombre) + "</strong> · " + esc(s.ciudad) + "<small>" + esc(s.direccion) + "</small></span></a></li>";
        }).join("") + "</ul><p class=\"nota\">¿Estás en otra ciudad? Te la enviamos a todo el país.</p>"
      : "<p class=\"nota\">Escríbenos y te decimos en qué tienda está.</p>";
    $("ficha-in").innerHTML =
      '<button type="button" class="cerrar" id="cerrar" aria-label="Cerrar">×</button>' +
      galeria +
      '<div class="ficha-cuerpo">' +
        '<span class="prod-tipo">' + esc(NOMBRE_TIPO[p.tipo] || p.tipo) + "</span>" +
        '<h2 id="ficha-titulo">' + esc(titulo(p)) + "</h2>" +
        (p.precio != null
          ? '<p class="ficha-precio">' + precio(p.precio) + " <small>en divisas</small></p><p class=\"nota\">También con Cashea, pago móvil o transferencia: pregúntanos el precio.</p>"
          : '<p class="ficha-precio consultar">Consulta el precio</p>') +
        (datos.length ? '<dl class="datos">' + datos.map(function (d) { return "<dt>" + esc(d[0]) + "</dt><dd>" + esc(d[1]) + "</dd>"; }).join("") + "</dl>" : "") +
        "<h3>Disponible en</h3>" + listaSedes +
      "</div>" +
      '<div class="ficha-accion"><a class="btn btn-wa btn-grande" href="' + esc(wa(mensajeProducto(p))) + '" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-wa"/></svg>Lo quiero · escribir por WhatsApp</a></div>';
    var d = $("ficha");
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    $("cerrar").onclick = cerrar;
    if (!sinHistorial && location.hash !== "#p=" + id) history.pushState({ ficha: id }, "", "#p=" + id);
  }
  function cerrar() {
    if (location.hash.indexOf("#p=") === 0) history.back(); else $("ficha").close();
  }

  // ---------------------------------------------------------------- tiendas

  function pintarSedes() {
    var grupos = {};
    S.sedes.forEach(function (s) { (grupos[s.estado] = grupos[s.estado] || []).push(s); });
    $("sedes-lista").innerHTML = Object.keys(grupos).map(function (e) {
      var g = grupos[e];
      return '<div class="estado"><h3>' + esc(e) + " <span>" + g.length + (g.length === 1 ? " tienda" : " tiendas") + "</span></h3>" +
        '<ul class="sedes-grid">' + g.map(function (s) {
          return '<li class="sede"><svg class="pin" viewBox="0 0 24 24" aria-hidden="true"><use href="#ic-pin"/></svg><div>' +
            "<strong>" + esc(s.nombre) + "</strong>" + (s.etiqueta ? ' <em>' + esc(s.etiqueta) + "</em>" : "") +
            "<p>" + esc(s.direccion) + ", " + esc(s.ciudad) + "</p>" +
            '<p class="horario">' + esc(s.horario) + "</p>" +
            '<div class="sede-acciones"><a href="' + esc(s.mapa) + '" target="_blank" rel="noopener">Ver en Maps ↗</a>' +
            '<button type="button" data-sede="' + s.i + '">Ver lo que hay aquí</button></div>' +
          "</div></li>";
        }).join("") + "</ul></div>";
    }).join("");
    $("sede").insertAdjacentHTML("beforeend", Object.keys(grupos).map(function (e) {
      return '<optgroup label="' + esc(e) + '">' + grupos[e].map(function (s) {
        return '<option value="' + s.i + '">' + esc(s.nombre + " · " + s.ciudad) + "</option>";
      }).join("") + "</optgroup>";
    }).join(""));
  }

  // ---------------------------------------------------------------- pagos y crédito

  function sello(x) {
    return '<span class="sello" style="background:' + esc(x.fondo) + ";color:" + esc(x.color || "#fff") + '">' +
      (x.logo ? '<img src="' + esc(x.logo) + '" alt="" loading="lazy" decoding="async">' : esc(x.sello)) + "</span>";
  }
  function pintarPagos() {
    $("pagos-lista").innerHTML = (S.pagos || []).map(function (x) {
      return '<li><a class="pago" target="_blank" rel="noopener" href="' +
        esc(wa("Hola Compuclick 👋 Quiero pagar con " + x.nombre + ". ¿Me pasan los datos?")) + '">' + sello(x) +
        "<strong>" + esc(x.nombre) + "</strong><small>" + esc(x.nota || "") + "</small></a></li>";
    }).join("");
    $("pagos-nota").textContent = S.notaPagos || "";
    $("credito-lista").innerHTML = (S.credito || []).map(function (x) {
      return '<li><a class="pago cred" target="_blank" rel="noopener" href="' +
        esc(wa("Hola Compuclick 👋 Quiero comprar con " + x.nombre + ". ¿Cómo funciona?")) + '">' + sello(x) +
        "<strong>" + esc(x.nombre) + '</strong><small class="aplica">' + esc(x.aplica) + "</small></a></li>";
    }).join("");
  }

  // ---------------------------------------------------------------- arranque

  function cargar() {
    // Para probar en la computadora se puede dejar el catálogo en window.CATALOGO_DEMO (no se publica)
    var pedido = window.CATALOGO_DEMO ? Promise.resolve(window.CATALOGO_DEMO)
      : fetch(S.api, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    pedido
      .then(function (j) {
        estado.productos = (j.productos || []).filter(function (p) { return p.disponibles > 0; });
        estado.tipos = j.tipos || [];
        pintarTipos();
        leerHash();
        pintar();
        var m = /^#p=(.+)$/.exec(location.hash);
        if (m) abrir(decodeURIComponent(m[1]), true);
      })
      .catch(function () {
        $("conteo").innerHTML = "No pudimos cargar el catálogo en este momento. " +
          '<a href="' + esc(wa(S.mensaje)) + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y te decimos qué hay.';
      });
  }

  function leerHash() {
    var m = /^#(laptops|telefonos|iphone|otros)$/.exec(location.hash);
    if (m) estado.tipo = m[1];
  }

  var temporizador;
  $("q").addEventListener("input", function (e) {
    clearTimeout(temporizador);
    temporizador = setTimeout(function () { estado.q = e.target.value; estado.mostrar = POR_PAGINA; pintar(); }, 120);
  });
  $("tipos").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    estado.tipo = estado.tipo === b.dataset.tipo ? "" : b.dataset.tipo;
    if (estado.tipo !== "laptops") limpiarFiltrosLaptop();
    estado.mostrar = POR_PAGINA;
    pintar();
  });
  function limpiarFiltrosLaptop() { estado.ram = 0; estado.cpu = ""; estado.tactil = false; }
  $("chips").addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.ram) estado.ram = estado.ram === Number(b.dataset.ram) ? 0 : Number(b.dataset.ram);
    if (b.dataset.cpu) estado.cpu = estado.cpu ? "" : b.dataset.cpu;
    if (b.dataset.tactil) estado.tactil = !estado.tactil;
    pintar();
  });
  $("sede").addEventListener("change", function (e) { estado.sede = e.target.value; estado.mostrar = POR_PAGINA; pintar(); });
  $("orden").addEventListener("change", function (e) { estado.orden = e.target.value; pintar(); });
  $("mas").addEventListener("click", function () { estado.mostrar += POR_PAGINA; pintar(); });
  $("grid").addEventListener("click", function (e) {
    var b = e.target.closest(".prod-abrir");
    if (b) abrir(b.dataset.id);
  });
  $("sedes-lista").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-sede]");
    if (!b) return;
    estado.sede = b.dataset.sede;
    $("sede").value = b.dataset.sede;
    estado.tipo = "";
    limpiarFiltrosLaptop();
    estado.mostrar = POR_PAGINA;
    pintar();
    $("catalogo").scrollIntoView({ behavior: "smooth" });
  });
  $("ficha").addEventListener("click", function (e) { if (e.target === this) cerrar(); });
  $("ficha").addEventListener("cancel", function (e) { e.preventDefault(); cerrar(); });
  window.addEventListener("popstate", function () {
    var m = /^#p=(.+)$/.exec(location.hash);
    if (m) abrir(decodeURIComponent(m[1]), true); else if ($("ficha").open) $("ficha").close();
  });

  document.querySelectorAll(".js-wa").forEach(function (a) { a.href = wa(S.mensaje); });
  $("anio").textContent = new Date().getFullYear();
  pintarSedes();
  pintarPagos();
  cargar();
})();
