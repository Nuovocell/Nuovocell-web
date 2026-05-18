export default {
  name: 'configuracion',
  title: 'Configuración',
  type: 'document',
  __experimental_actions: ['update', 'publish'],
  fieldsets: [
    { name: 'tasas',    title: 'Tasas de cambio',  options: { collapsible: true, collapsed: false } },
    { name: 'margenes', title: 'Márgenes de venta', options: { collapsible: true, collapsed: false } },
    { name: 'display',  title: 'Visualización',     options: { collapsible: true, collapsed: true  } },
  ],
  fields: [
    // ============= TASAS =============
    {
      name: 'tasaCambio',
      title: 'Tasa BCV (Bs. por $1)',
      type: 'number',
      fieldset: 'tasas',
      description: 'Tasa oficial del BCV. Se usa para mostrar precios en Bs. al cliente.',
      validation: Rule => Rule.required().positive(),
    },
    {
      name: 'tasaInterna',
      title: 'Tasa interna (Bs. por $1)',
      type: 'number',
      fieldset: 'tasas',
      description: 'Tasa "de calle" que usa Nuovocell. El factor de ajuste cambiario es Tasa Interna / Tasa BCV. Actualizar diariamente.',
      validation: Rule => Rule.positive(),
    },

    // ============= MÁRGENES =============
    {
      name: 'margenCasheaBajo',
      title: 'Margen Cashea — costo < umbral',
      type: 'number',
      fieldset: 'margenes',
      description: 'Margen aplicado a productos con costo menor al umbral. Ej: 0.44 = 44%',
      initialValue: 0.44,
      validation: Rule => Rule.min(0).max(5),
    },
    {
      name: 'margenCasheaAlto',
      title: 'Margen Cashea — costo ≥ umbral',
      type: 'number',
      fieldset: 'margenes',
      description: 'Margen aplicado a productos con costo igual o mayor al umbral. Ej: 0.34 = 34%',
      initialValue: 0.34,
      validation: Rule => Rule.min(0).max(5),
    },
    {
      name: 'umbralCashea',
      title: 'Umbral de costo (USD)',
      type: 'number',
      fieldset: 'margenes',
      description: 'Costo en USD que separa el margen bajo del alto. Ej: 100',
      initialValue: 100,
      validation: Rule => Rule.positive(),
    },
    {
      name: 'margenKrece',
      title: 'Margen Krece / Weppa',
      type: 'number',
      fieldset: 'margenes',
      description: 'Margen único para Krece/Weppa. Ej: 0.20 = 20%',
      initialValue: 0.20,
      validation: Rule => Rule.min(0).max(5),
    },

    // ============= DISPLAY =============
    {
      name: 'mostrarBs',
      title: 'Mostrar precios en Bolívares',
      type: 'boolean',
      fieldset: 'display',
      description: 'Activar/desactivar la conversión de precios en la página',
      initialValue: true,
    },
    {
      name: 'labelMoneda',
      title: 'Etiqueta de la moneda',
      type: 'string',
      fieldset: 'display',
      description: 'Ej: Bs., BS.D, Bs.S',
      initialValue: 'Bs.',
    },
  ],
  preview: {
    select: { bcv: 'tasaCambio', interna: 'tasaInterna' },
    prepare({ bcv, interna }) {
      const factor = (bcv && interna) ? (interna / bcv).toFixed(4) : '—';
      return {
        title: `BCV: Bs. ${bcv || '—'} | Interna: Bs. ${interna || '—'}`,
        subtitle: `Factor ajuste: ×${factor}`,
      };
    },
  },
};
