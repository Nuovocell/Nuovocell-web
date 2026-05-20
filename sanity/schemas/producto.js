export default {
  name: 'producto',
  title: 'Producto',
  type: 'document',
  fields: [
    {
      name: 'nombre',
      title: 'Nombre del producto',
      type: 'string',
      validation: Rule => Rule.required(),
    },
    {
      name: 'slug',
      title: 'Slug (URL)',
      type: 'slug',
      options: { source: 'nombre' },
      validation: Rule => Rule.required(),
    },
    {
      name: 'categoria',
      title: 'Categoría',
      type: 'string',
      options: {
        list: [
          { title: 'iPhone',               value: 'iphone' },
          { title: 'Smartphones (Android)', value: 'smartphones' },
          { title: 'Laptops',              value: 'laptops' },
          { title: 'Accesorios',           value: 'accesorios' },
          { title: 'Tablets',              value: 'tablets' },
          { title: 'Internet Portátil',    value: 'internet' },
          { title: 'Usados Certificados',  value: 'usados' },
          { title: 'Repuestos',            value: 'repuestos' },
          { title: 'Filamentos',           value: 'filamentos' },
        ],
      },
      validation: Rule => Rule.required(),
    },
    {
      name: 'marca',
      title: 'Marca',
      type: 'string',
      options: {
        list: ['Apple', 'Samsung', 'Xiaomi / Redmi', 'Honor', 'Infinix', 'Tecno', 'Itel', 'Huawei', 'Dell', 'HP', 'Lenovo', 'Otro'],
      },
    },
    {
      name: 'descripcion',
      title: 'Descripción',
      type: 'text',
      rows: 3,
    },
    {
      name: 'imagen',
      title: 'Imagen principal',
      type: 'image',
      options: { hotspot: true },
    },
    {
      name: 'imagenes',
      title: 'Galería de imágenes',
      type: 'array',
      of: [{ type: 'image', options: { hotspot: true } }],
    },
    {
      name: 'especificaciones',
      title: 'Especificaciones técnicas',
      type: 'array',
      of: [
        {
          type: 'object',
          fields: [
            { name: 'clave', title: 'Característica', type: 'string' },
            { name: 'valor', title: 'Valor', type: 'string' },
          ],
        },
      ],
    },

    // ============= PRECIOS =============
    // Convivencia: costoUSD (fórmula) tiene prioridad sobre precio (manual).
    {
      name: 'costoUSD',
      title: 'Costo en USD (cálculo automático)',
      type: 'number',
      description: 'Si está definido, el precio de venta se calcula con la fórmula del Excel (margen + tasa interna / BCV). Si está vacío, se usa el campo "Precio (USD) manual" de abajo.',
      validation: Rule => Rule.min(0),
    },
    {
      name: 'precio',
      title: 'Precio (USD) — manual',
      type: 'number',
      description: 'Precio fijo en USD. Solo se usa si "Costo en USD" está vacío.',
    },
    {
      name: 'pvpTienda',
      title: 'PVP TIENDA (USD)',
      type: 'number',
      description: 'Precio físico de la tienda en USD. Usado por la fórmula de iPhone y Laptops en el Excel.',
    },
    {
      name: 'precioAnterior',
      title: 'Precio anterior — tachado (opcional)',
      type: 'number',
    },

    // ============= ESTADO =============
    {
      name: 'orden',
      title: 'Orden en catálogo',
      type: 'number',
      description: 'Número para ordenar en el catálogo. Menor número = aparece primero.',
    },
    {
      name: 'disponible',
      title: 'Disponible',
      type: 'boolean',
      initialValue: true,
    },
    {
      name: 'destacado',
      title: 'Producto destacado (homepage)',
      type: 'boolean',
      initialValue: false,
    },
    {
      name: 'esOferta',
      title: 'En oferta',
      type: 'boolean',
      initialValue: false,
    },
    {
      name: 'esNuevo',
      title: 'Nuevo ingreso',
      type: 'boolean',
      initialValue: false,
    },
  ],
  preview: {
    select: {
      title: 'nombre',
      subtitle: 'categoria',
      media: 'imagen',
      costo: 'costoUSD',
      precio: 'precio',
    },
    prepare({ title, subtitle, media, costo, precio }) {
      const precioStr = costo ? `costo $${costo} (calc)` : (precio ? `$${precio}` : 'sin precio');
      return {
        title,
        subtitle: `${subtitle || ''} · ${precioStr}`,
        media,
      };
    },
  },
};
