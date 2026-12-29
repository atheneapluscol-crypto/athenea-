import type { SiteKey, SiteValue } from './index.js';

const weekday = { open: true, from: '08:00', to: '22:00' };
const weekend = { open: true, from: '09:00', to: '22:00' };

/**
 * Los textos de la página: portada, contacto, líneas, preguntas, gestiones y legales. Viven aquí y no en la base: se publican
 * con el código, quedan en su historial, y lo que se ve en local es lo que sale en producción.
 * El texto de `legal.privacy` está en deploy/politica-privacidad.txt, con entre corchetes lo que falta de la empresa. Al ponerlo se
 * cambia también `legal.version`: es la que queda anotada con cada persona que se registra.
 */
export const CONTENT: { [K in SiteKey]: SiteValue<K> } = {
  hero: { title: 'Todo lo que puedes vender, en un solo lugar', subtitle: 'Conectamos, escuchamos y vendemos', bannerUrl: null, bannerMobileUrl: null, logoUrl: null },
  contact: {
    instagram: 'https://instagram.com/atheneaplusco', facebook: 'https://www.facebook.com/share/1Kc39qyPh3/', tiktok: 'https://tiktok.com/@atheneaplusco',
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
  faqs: [
    { question: '💰 ¿Cuándo se pagan las comisiones?', answer: 'Las comisiones generadas de lunes a domingo se liquidan y pagan el viernes de la semana siguiente, durante el horario nocturno, de acuerdo con las ventas válidas y debidamente registradas.' },
    { question: '💼 ¿Cómo puedo generar ingresos con ATHENEA+?', answer: 'Puedes generar ingresos comercializando los productos y servicios disponibles en nuestro portafolio y aprovechando las oportunidades comerciales que ofrece ATHENEA+.' },
    { question: '📊 ¿Dónde puedo consultar información sobre mis comisiones?', answer: 'Contamos con una línea oficial de WhatsApp para atención y soporte, a través de la cual podrás consultar información sobre tus comisiones, resolver inquietudes y recibir orientación sobre tu actividad comercial.' },
    { question: '🛍️ ¿Qué productos y servicios puedo ofrecer?', answer: 'En el portal encontrarás diferentes categorías, como telecomunicaciones, servicios digitales, tecnología, tienda virtual y otras soluciones disponibles en nuestro catálogo comercial.' },
    { question: '🚀  ¿Cómo puedo comenzar a vender?', answer: 'Explora el catálogo del portal, conoce las opciones disponibles y utiliza la información comercial para ofrecer los productos y servicios a tus clientes. Si necesitas orientación, puedes solicitar asistencia por WhatsApp.' },
    { question: '🎓 ¿Cómo puedo recibir capacitación y acompañamiento?', answer: 'Puedes solicitar información sobre las capacitaciones y el acompañamiento disponible a través de nuestra línea oficial de WhatsApp.' },
    { question: '📱 ¿Cuáles son los medios oficiales de contacto?', answer: 'Nuestro canal oficial de atención es WhatsApp. Por este medio podrás comunicarte con el equipo de ATHENEA+ para recibir información, resolver dudas y solicitar soporte.' },
    { question: '👥 ¿Cómo puedo invitar a otras personas a ser distribuidores?', answer: 'Regístralas en la sección Referidos de esta página. Por cada venta de telecomunicaciones que haga una persona que registraste, ganas $ 10.000, sin mínimo ni máximo.' },
    { question: '🧾 ¿Qué hago si tengo inconvenientes con una venta?', answer: 'Comunícate con nuestro equipo a través de WhatsApp y proporciona la información necesaria para identificar tu caso y recibir orientación sobre los pasos a seguir.' },
    { question: '🏦 ¿Qué hago si no recibo mi comisión en la fecha prevista?', answer: 'Si tu comisión no se refleja después de la fecha programada, comunícate con la línea de WhatsApp para solicitar la revisión de tu caso y recibir información sobre el estado de tu pago.' },
    { question: '🔐¿Cómo puedo actualizar mis datos personales o bancarios?', answer: 'Solicita la actualización a través de la línea oficial de WhatsApp y sigue las indicaciones del equipo de soporte para realizar el procedimiento correspondiente.' },
    { question: '📢 ¿Cómo puedo enterarme de novedades, promociones y oportunidades comerciales?', answer: 'Puedes solicitar acceso a nuestro canal informativo de WhatsApp. Allí podrás mantenerte al tanto de las novedades, actualizaciones y oportunidades comerciales comunicadas por ATHENEA+.' },
    { question: '🤝 ¿Las comisiones son iguales para todos los productos?', answer: 'Las comisiones pueden variar según el producto o servicio y las condiciones comerciales vigentes. Para consultar los valores y las condiciones aplicables, comunícate con nuestro equipo por WhatsApp.' },
    { question: '📅 ¿Qué ocurre si se presenta un retraso en el calendario de pagos?', answer: 'Si surge alguna novedad que afecte el calendario de pagos, ATHENEA+ comunicará la información correspondiente por sus canales oficiales. Para consultar tu caso particular, puedes escribir a la línea de WhatsApp.' },
    { question: '🌐 ¿Cómo puedo acceder al canal de WhatsApp de ATHENEA+?', answer: 'Puedes solicitar el enlace de acceso directamente a través de nuestra línea oficial de WhatsApp. Nuestro equipo te indicará cómo unirte y recibir las comunicaciones informativas del canal.' },
  ],
  legal: { version: 'sin-publicar', terms: 'Pendiente de publicar.', privacy: 'Pendiente de publicar.' },
  tools: [
    { title: 'Digitación de venta hogar y empresarial', description: 'Registra la venta de un plan de internet, televisión o telefonía.', action: { type: 'url', url: 'https://docs.google.com/forms/d/e/1FAIpQLSe6mdnfllBY15Kzaj5h9Bj5yRcjK1QkHJXVVt4rwe3WDduUpw/viewform' } },
    { title: 'Validación financiera', description: 'Envía los datos de tu cliente para validar un producto financiero.', action: { type: 'url', url: 'https://forms.gle/A4x9QMUK7TmGP5Ms5' } },
    { title: 'Registro de referidos', description: 'Presenta a alguien que quiere vender y gana $ 10.000 por cada venta de telecomunicaciones que haga.', action: { type: 'referral' } },
    { title: 'Solicitud de publicidad', description: 'Pide piezas para promocionar tus ofertas.', action: { type: 'whatsapp', message: 'Hola ATHENEA+, necesito material publicitario.' } },
  ],
};
