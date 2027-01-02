import type { SiteKey, SiteValue } from './index.js';
import { LEGAL } from './legales.js';

const weekday = { open: true, from: '08:00', to: '22:00' };
const weekend = { open: true, from: '09:00', to: '22:00' };

/**
 * Los textos de la página: portada, contacto, líneas, preguntas, gestiones y legales. Viven aquí y no en la base: se publican
 * con el código, quedan en su historial, y lo que se ve en local es lo que sale en producción.
 * Los legales, por largos, van en legales.ts.
 */
export const CONTENT: { [K in SiteKey]: SiteValue<K> } = {
  hero: { title: 'Todo lo que puedes vender, en un solo lugar', subtitle: 'Conectamos, escuchamos y vendemos', bannerUrl: null, bannerMobileUrl: null, logoUrl: null },
  contact: {
    instagram: 'https://instagram.com/atheneaplusco', facebook: 'https://www.facebook.com/share/1Kc39qyPh3/', tiktok: 'https://tiktok.com/@atheneaplusco',
    youtube: null, x: null, linkedin: null, reddit: null, threads: null, bluesky: null,
    hours: { monday: weekday, tuesday: weekday, wednesday: weekday, thursday: weekday, friday: weekday, saturday: weekend, sunday: weekend },
  },
  // En el orden en que se ofrecen. Una que aún no existe va con `url: null` y sale como "Muy pronto"
  channels: [
    { app: 'whatsapp', name: 'Soporte principal', phone: '573028219763' },
    { app: 'whatsapp', name: 'Soporte secundario', phone: '573028219763' },
    { app: 'telegram', name: 'Soporte principal', url: null },
    { app: 'telegram', name: 'Soporte secundario', url: null },
    { app: 'discord', name: 'Soporte principal', url: null },
    { app: 'discord', name: 'Soporte secundario', url: null },
  ],
  // Vanti y EPM son tiendas aparte, con su propio catálogo: no van dentro de Tienda
  soon: {
    title: 'Vanti, EPM y tres servicios más', text: 'Prepárate: están próximos a llegar.',
    stores: [
      { name: 'Vanti', text: 'Tu cliente de Cundinamarca financia la compra con el recibo del gas.' },
      { name: 'EPM', text: 'Para tus clientes de toda Antioquia.' },
    ],
  },
  faqs: [
    { question: '💰 ¿Cuándo se pagan las comisiones?', answer: 'Las comisiones generadas de lunes a domingo se liquidan y pagan el viernes de la semana siguiente, durante el horario nocturno, de acuerdo con las ventas válidas y debidamente registradas.' },
    { question: '💼 ¿Cómo puedo generar ingresos con ATHENEA+?', answer: 'Puedes generar ingresos comercializando los productos y servicios disponibles en nuestro portafolio y aprovechando las oportunidades comerciales que ofrece ATHENEA+.' },
    { question: '📊 ¿Dónde puedo consultar información sobre mis comisiones?', answer: 'Abre el chat de soporte de esta página e ingresa con tu cédula: ahí consultas tus comisiones, tus pedidos y resuelves dudas sobre tu actividad comercial.' },
    { question: '🛍️ ¿Qué productos y servicios puedo ofrecer?', answer: 'En el portal encontrarás diferentes categorías, como telecomunicaciones, servicios digitales, tecnología, tienda virtual y otras soluciones disponibles en nuestro catálogo comercial.' },
    { question: '🚀  ¿Cómo puedo comenzar a vender?', answer: 'Explora el catálogo del portal, conoce las opciones disponibles y utiliza la información comercial para ofrecer los productos y servicios a tus clientes. Si necesitas orientación, abre el chat de soporte de la página.' },
    { question: '🎓 ¿Cómo puedo recibir capacitación y acompañamiento?', answer: 'Las capacitaciones son gratis y están en esta página. Entra a Unirme, mira la primera, responde tres preguntas y deja tus datos: con eso se abren todas las demás. Si necesitas acompañamiento, escribe por el chat de soporte de la página.' },
    { question: '📱 ¿Cuáles son los medios oficiales de contacto?', answer: 'Toda la atención y el seguimiento de pedidos se hacen por el chat de soporte integrado en esta página, al que entras con tu número de documento. Los demás canales del pie de página son para publicidad, novedades y comunicación.' },
    { question: '👥 ¿Cómo puedo invitar a otras personas a ser distribuidores?', answer: 'Regístralas en la sección Referidos de esta página. Ganas $ 10.000 por cada venta de telecomunicaciones, de hogar o de empresas, que haga una persona que registraste. No hay mínimo ni máximo: cada vez que vuelva a vender, vuelves a ganar.' },
    { question: '🧾 ¿Qué hago si tengo inconvenientes con una venta?', answer: 'Abre el chat de soporte con tu documento, ubica el pedido o escribe el código de la consulta y nuestro equipo te responderá en el mismo chat.' },
    { question: '🏦 ¿Qué hago si no recibo mi comisión en la fecha prevista?', answer: 'Si tu comisión no se refleja después de la fecha programada, escríbenos por el chat de soporte para que revisen tu caso y te informen el estado de tu pago.' },
    { question: '🔐¿Cómo puedo actualizar mis datos personales o bancarios?', answer: 'Solicita la actualización en el chat de soporte de la página y sigue las indicaciones del equipo para hacer el cambio.' },
    { question: '📢 ¿Cómo puedo enterarme de novedades, promociones y oportunidades comerciales?', answer: 'Solicita acceso a nuestro canal informativo de WhatsApp. Allí podrás mantenerte al tanto de las novedades, actualizaciones y oportunidades comerciales comunicadas por ATHENEA+.' },
    { question: '🤝 ¿Las comisiones son iguales para todos los productos?', answer: 'Las comisiones pueden variar según el producto o servicio y las condiciones comerciales vigentes. Para consultar los valores y las condiciones aplicables, escríbenos por el chat de soporte.' },
    { question: '📅 ¿Qué ocurre si se presenta un retraso en el calendario de pagos?', answer: 'Si surge alguna novedad que afecte el calendario de pagos, ATHENEA+ comunicará la información correspondiente por sus canales oficiales. Para consultar tu caso particular, escribe por el chat de soporte de la página.' },
    { question: '🌐 ¿Cómo puedo acceder al canal de WhatsApp de ATHENEA+?', answer: 'Pide el enlace por nuestras líneas de soporte. Nuestro equipo te indicará cómo unirte y recibir las comunicaciones informativas del canal.' },
  ],
  legal: LEGAL,
  tools: [
    { title: 'Digitación de venta hogar y empresarial', description: 'Registra la venta de un plan de internet, televisión o telefonía.', action: { type: 'url', url: 'https://docs.google.com/forms/d/e/1FAIpQLSe6mdnfllBY15Kzaj5h9Bj5yRcjK1QkHJXVVt4rwe3WDduUpw/viewform' } },
    { title: 'Validación financiera', description: 'Envía los datos de tu cliente para validar un producto financiero.', action: { type: 'url', url: 'https://forms.gle/A4x9QMUK7TmGP5Ms5' } },
    { title: 'Solicitud de publicidad', description: 'Pide piezas para promocionar tus ofertas.', action: { type: 'whatsapp', message: 'Hola ATHENEA+, necesito material publicitario.' } },
  ],
};
