// ==== Datos de la página: cambiar aquí ====
// Fuente: bot/conocimiento.md (kommoCompuclick), confirmado por el dueño, y compuclick.com.ve (dic-2026).

window.SITIO = {
  // Catálogo en vivo: lo sirve el inventario (solo lectura, sin costos ni datos internos).
  api: "https://inventario.nuovocell.com.ve/api/publico/catalogo",
  // WhatsApp en formato internacional, sin "+" ni espacios.
  whatsapp: "584123621133",
  mensaje: "Hola Compuclick 👋 Vi su página web y quiero información.",

  // Tiendas. «inventario» = nombres que puede tener la tienda en inventario.nuovocell.com.ve (sin importar mayúsculas ni acentos).
  sedes: [
    { estado: "Carabobo", nombre: "C.C. La Granja", ciudad: "Valencia", inventario: ["Granja", "La Granja"], etiqueta: "Laptops Compuclick",
      direccion: "C.C. La Granja, pasillo EPA, local MK4",
      horario: "Lun a sáb 10 am – 8 pm · dom 10 am – 7 pm",
      mapa: "https://maps.app.goo.gl/U5kMNLZcaMBemfMK8" },
    { estado: "Carabobo", nombre: "C.C. Free Market · Digitel", ciudad: "Naguanagua", inventario: ["Freemarket", "Digitel Freemarket"],
      direccion: "C.C. Free Market, local S-01",
      horario: "Todos los días 9 am – 6 pm",
      mapa: "https://maps.app.goo.gl/e7X3wXQUBd3S59HAA" },
    { estado: "Carabobo", nombre: "C.C. Free Market · Nuovocell", ciudad: "Naguanagua", inventario: ["Nuovocell", "Nuovocell Freemarket"], etiqueta: "Servicio técnico",
      direccion: "Av. Universidad, Urb. La Granja, C.C. Free Market, locales E15-E16",
      horario: "Todos los días 9 am – 6 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=Nuovocell%20C.C.%20Free%20Market%20Naguanagua" },
    { estado: "Carabobo", nombre: "C.C. Free Market · Stand", ciudad: "Naguanagua", inventario: ["Stand", "Stand Freemarket"],
      direccion: "Av. Universidad, C.C. Free Market, local CPB-05",
      horario: "Todos los días 9 am – 6 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=C.C.%20Free%20Market%20Naguanagua%20Carabobo" },
    { estado: "Carabobo", nombre: "Av. Lara", ciudad: "Valencia", inventario: ["Lara", "Av. Lara"],
      direccion: "Av. Lara cruce con Av. Farriar, Res. Mara, PB, local 9",
      horario: "Lun a sáb 8 am – 5:30 pm · dom 8:30 am – 2 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=DIGITEL%20AV.%20LARA%20Nuovocell%20Valencia" },
    { estado: "Carabobo", nombre: "C.C. Goajiros Center", ciudad: "Valencia", inventario: ["Goajiros"],
      direccion: "C.C. Goajiros Center, PB, local L13",
      horario: "Mar a sáb 8 am – 5 pm · lun 8 am – 4 pm · dom 9 am – 4 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=DIGITEL%20C.C.%20GOAJIROS%20NUOVOCELL%20Valencia" },
    { estado: "Carabobo", nombre: "Av. Aranzazu", ciudad: "Valencia", inventario: ["Aranzazu"],
      direccion: "Av. 109 Aranzazu",
      horario: "Todos los días 9 am – 6 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=DIGITEL%20AV.%20ARANZAZU%20NUOVOCELL%20Valencia" },
    { estado: "Carabobo", nombre: "Flor Amarillo", ciudad: "Valencia", inventario: ["Flor Amarillo"],
      direccion: "Local N-1, calle El Rosario c/c Carretera Nacional",
      horario: "Todos los días 10 am – 5:30 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=DIGITEL%20FLOR%20AMARILLO%20NUOVOCELL%20Valencia" },
    { estado: "Carabobo", nombre: "Morón", ciudad: "Morón", inventario: ["Morón"],
      direccion: "C.C. Paseo Morón, local PB07",
      horario: "Todos los días 9 am – 4 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=C.C.%20Paseo%20Mor%C3%B3n%2C%20Mor%C3%B3n%2C%20Carabobo" },
    { estado: "Falcón", nombre: "Yaracal", ciudad: "Yaracal", inventario: ["Yaracal"],
      direccion: "Edificio El Compadrito, local 1 (antiguo Banesco)",
      horario: "Lun a sáb 8 am – 5 pm · dom 8 am – 12 m",
      mapa: "https://maps.app.goo.gl/s5R2gpa16NG2LDRR6" },
    { estado: "Falcón", nombre: "Mirimire", ciudad: "Mirimire", inventario: ["Mirimire"],
      direccion: "Av. Francisco de Miranda",
      horario: "Lun a sáb 8 am – 5 pm · dom 8 am – 1 pm",
      mapa: "https://www.google.com/maps/search/?api=1&query=DIGITEL%20MIRIMIRE%20NUOVOCELL%20Falc%C3%B3n" },
    { estado: "Caracas", nombre: "Baruta", ciudad: "Caracas", inventario: ["Baruta"],
      direccion: "Casco histórico de Baruta, entre calle Bolívar y calle Girardot",
      horario: "Lun a sáb 8:30 am – 5:30 pm · dom 8:30 am – 1 pm",
      mapa: "https://maps.app.goo.gl/HXQRpU2931LgqhXz9" },
  ],

  // Formas de pago (bot/conocimiento.md, sección 4). Al tocar una, se abre WhatsApp pidiendo los datos.
  pagos: [
    { nombre: "Efectivo", sello: "USD", fondo: "#1a7a3f", nota: "Divisas" },
    { nombre: "USDT", sello: "Binance", fondo: "#1e2026", color: "#f0b90b", nota: "Por Binance" },
    { nombre: "PayPal", sello: "PayPal", fondo: "#003087", nota: "Divisas" },
    { nombre: "Banesco Panamá", sello: "Banesco", fondo: "#0033a0", nota: "Divisas" },
    { nombre: "Pago móvil", sello: "Pago móvil", fondo: "#e30613", nota: "Bolívares" },
    { nombre: "Transferencia", sello: "Bs", fondo: "#0f8a5f", nota: "Bolívares" },
    { nombre: "Punto de venta", sello: "POS", fondo: "#5a2fa8", nota: "En tienda" },
    { nombre: "Tarjeta", sello: "Link de pago", fondo: "#22223a", nota: "Enlace de pago" },
  ],
  notaPagos: "Bolívares a la tasa del día. No aceptamos Zelle.",

  // Crédito: Cashea para todo; Krece, Weppa, Chollo y Tu Zona Naranja solo para teléfonos.
  credito: [
    { nombre: "Cashea", logo: "/img/pagos/cashea.webp", fondo: "#fff200", aplica: "Laptops, teléfonos y más" },
    { nombre: "Krece", logo: "/img/pagos/krece.svg", fondo: "#14142b", aplica: "Teléfonos" },
    { nombre: "Weppa", sello: "Weppa", fondo: "#ffc21a", color: "#3a2400", aplica: "Teléfonos" },
    { nombre: "Chollo", logo: "/img/pagos/chollo.webp", fondo: "#1f2ed1", aplica: "Teléfonos" },
    { nombre: "Tu Zona Naranja", logo: "/img/pagos/zona-naranja.svg", fondo: "#14142b", aplica: "Teléfonos" },
  ],
};
