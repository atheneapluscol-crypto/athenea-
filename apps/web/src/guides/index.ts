/**
 * Las guías interactivas. No repiten los videos: son para practicar, hacer cuentas y tener a la mano al vender.
 * Una sola cosa por paso. De aquí sale también el PDF de cada una (`npm run guias`), por eso no importa nada del sitio.
 * El dueño decide desde el panel dónde va cada guía; lo que dicen se cambia aquí.
 */

/** El momento de un video que explica ese paso: se busca por su título, y si ya no está publicado no se ofrece. */
interface Seen { title: string; at: number }
/** Una respuesta posible. `good`: la que conviene. `why`: qué pasa si se envía esa. */
export interface Reply { text: string; good?: true; why: string }
export interface Option { name: string; figure?: string; text?: string; facts?: [string, string][]; message?: string }
export interface Blank { id: string; label: string; placeholder: string; options?: string[]; optional?: true }

/** `print`: lo que dice la hoja del PDF cuando `text` pide tocar algo. */
export type Step = { title: string; text?: string; print?: string; video?: Seen } & (
  /** Se elige algo y se ve lo que le corresponde. `message`: lo que se le escribe al cliente, listo para copiar. */
  | { kind: 'choose'; options: Option[] }
  /** Lo que cuesta y a cuánto se vende. Con `terms`, el costo cambia según el plazo. */
  | { kind: 'price'; costs: [string, number][]; terms?: [string, number][]; note: string }
  /** Una comisión: `rate` por cada unidad de lo que se mueve. */
  | { kind: 'earn'; label: string; unit: 'money' | 'sales'; rate: number; min: number; max: number; step: number; start: number; note: string }
  /** El día en que se vende y el viernes en que se paga. */
  | { kind: 'payday'; note: string }
  /** Un mensaje que se arma llenando unos datos. En `message`, cada dato va entre llaves. */
  | { kind: 'write'; to: 'us' | 'client'; blanks: Blank[]; message: string }
  /** Un cliente escribe y se escoge qué responder. */
  | { kind: 'practice'; rounds: { client: string; replies: Reply[] }[] }
  /** Lo que se revisa antes de seguir. `done`: qué se puede hacer cuando ya está todo. */
  | { kind: 'check'; items: string[]; done: string }
  /** Una captura de la página (`npm run guias:capturas`) con puntos que se tocan. */
  | { kind: 'page'; shot: string; notes: [string, string][] }
);
export interface Guide { title: string; text: string; figure: string; steps: Step[]; end: { title: string; text: string; go: [string, string] } }

const FRIDAY = 'Lo que factures de lunes a domingo se paga el viernes de la semana siguiente, en horario nocturno.';
const START = 'Conoce ATHENEA+', LINES = 'Cómo se vende en cada línea', FIRST = 'Cómo vender tu primera cuenta', LISTEN = 'Entender lo que el cliente necesita', INCLUDED = 'Qué incluye cada cuenta', COMPARE = 'Comparar planes sin enredos';

export const GUIDES: Record<string, Guide> = {
  distribuidor: {
    title: 'Guía del distribuidor', text: 'Practica lo que viste en los videos: escoge una línea, haz las cuentas y mira qué día te pagan.', figure: 'network',
    steps: [
      {
        kind: 'choose', title: '¿Qué quieres vender?', text: 'Toca una línea y mira cómo ganas con ella.', print: 'Así ganas con cada línea.', video: { title: START, at: 51 },
        options: [
          { name: 'Internet y telefonía', figure: 'signal', text: 'Empieza por la dirección del cliente.', facts: [['Cómo ganas', 'Te pagamos la comisión'], ['Cuándo', 'El viernes de la semana siguiente']] },
          { name: 'Servicios digitales', figure: 'screen', text: 'Es la más fácil para empezar.', facts: [['Cómo ganas', 'Cobras tú primero'], ['Entrega', 'Máximo 5 minutos']] },
          { name: 'Créditos', figure: 'coin', text: 'Pregunta en qué trabaja tu cliente.', facts: [['Cómo ganas', 'Te pagamos la comisión'], ['Respuesta', 'De 30 minutos a 24 horas']] },
          { name: 'Videojuegos', figure: 'pad', text: 'Pregunta en qué consola juega.', facts: [['Cómo ganas', 'Cobras tú primero'], ['Entrega', 'Máximo 15 minutos']] },
          { name: 'Viajes', figure: 'plane', text: 'Pide salida, destino, fechas y cuántos van.', facts: [['Cómo ganas', 'El 5% de la venta'], ['Cotización', 'De 30 minutos a 2 horas']] },
          { name: 'Tienda', figure: 'parcel', text: 'Confirma el envío antes de dar el precio.', facts: [['Pago adelantado', 'Cobras tú primero'], ['Contra entrega', 'Te pagamos la comisión']] },
        ],
      },
      { kind: 'price', title: 'Ponle tu precio', text: 'En lo que cobras tú, la diferencia es tuya de una vez.', video: { title: LINES, at: 186 }, costs: [['Valor base', 4000]], note: 'Es un ejemplo. El valor vigente está en la página de cada producto.' },
      { kind: 'payday', title: '¿Qué día te pagan?', text: 'En lo que te pagamos nosotros, toca el día en que vendiste.', print: 'En lo que te pagamos nosotros, siempre un viernes.', video: { title: LINES, at: 55 }, note: FRIDAY },
      { kind: 'earn', title: 'Presenta a alguien y gana también', text: '¿Cuántas ventas de internet, televisión o telefonía hizo tu referido?', print: 'Según las ventas de internet, televisión o telefonía que haga tu referido.', video: { title: START, at: 130 }, label: 'Ventas de tu referido', unit: 'sales', rate: 10000, min: 1, max: 30, step: 1, start: 5, note: 'Ganas $10.000 por cada una, de hogar o de empresas. No hay mínimo ni máximo.' },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', rounds: [
          { client: 'Quiero un crédito. ¿Cuánto tengo que pagar para que me lo estudien?', replies: [
            { text: 'Son $50.000 y te respondo mañana.', why: 'Eso es fraude. En un crédito nunca se cobra por adelantado.' },
            { text: 'Nada. El estudio no tiene costo.', good: true, why: 'Exacto. Tu ganancia es la comisión que te paga ATHENEA+.' },
          ] },
          { client: 'Necesito internet en mi casa. ¿Qué planes tienes?', replies: [
            { text: '¿Me das tu dirección, barrio, ciudad y estrato?', good: true, why: 'Muy bien. Primero se confirma qué operadores llegan.' },
            { text: 'Todos: Claro, Tigo, Movistar y ETB. Te mando la lista.', why: 'Quizás ninguno de esos llega a su casa. Primero pide la dirección.' },
          ] },
        ],
      },
    ],
    end: { title: 'Ya sabes cómo ganar', text: 'Lo que sigue es escoger qué ofrecer primero.', go: ['Abrir el catálogo', '/catalogo'] },
  },

  telecomunicaciones: {
    title: 'Vender internet, televisión y telefonía', text: 'Pide la cobertura, revisa los datos y digita la venta sin que te la devuelvan.', figure: 'signal',
    steps: [
      {
        kind: 'write', to: 'us', title: 'Consulta la cobertura', text: 'Llena los datos y envíanos el mensaje. Revisamos todos los operadores.', video: { title: LISTEN, at: 83 },
        blanks: [
          { id: 'direccion', label: 'Dirección', placeholder: 'Calle 45 # 18-32, apto 302' }, { id: 'barrio', label: 'Barrio', placeholder: 'Laureles' }, { id: 'ciudad', label: 'Ciudad', placeholder: 'Medellín' },
          { id: 'estrato', label: 'Estrato', placeholder: 'estrato', options: ['1', '2', '3', '4', '5', '6'] }, { id: 'tipo', label: 'Es para', placeholder: 'hogar o empresa', options: ['hogar', 'empresa'] },
        ],
        message: 'Hola, ¿me ayudan con esta cobertura?\n{direccion}, barrio {barrio}, {ciudad}.\nEstrato {estrato}, para {tipo}.',
      },
      { kind: 'page', title: 'Así es un plan por dentro', text: 'Toca cada punto.', print: '', shot: 'plan', notes: [['Escoge el estrato', 'De él depende el precio.'], ['Digita la venta', 'Cuando el cliente ya aceptó. Se abre el formulario oficial.'], ['Tu comisión', 'La ves en los detalles, antes de ofrecer el plan.']] },
      {
        kind: 'choose', title: '¿Qué fotos te piden?', text: 'Depende del operador.', video: { title: LISTEN, at: 104 },
        options: [
          { name: 'Claro', text: 'No pide fotos.', facts: [['Solo necesitas', 'Los datos del cliente']] },
          { name: 'Tigo', text: 'La cédula por ambas caras y el cliente sosteniéndola.', facts: [['Que se vean', 'Completas, sin reflejos y con los números legibles']] },
          { name: 'ETB', text: 'La cédula por ambas caras y el cliente sosteniéndola.', facts: [['Que se vean', 'Completas, sin reflejos y con los números legibles']] },
          { name: 'Movistar', text: 'La cédula por ambas caras y el cliente sosteniéndola.', facts: [['Que se vean', 'Completas, sin reflejos y con los números legibles']] },
        ],
      },
      { kind: 'check', title: 'Los datos del cliente', text: 'Un dato mal escrito devuelve la venta. Marca lo que ya tienes.', video: { title: LINES, at: 97 }, items: ['Nombre completo, como está en la cédula', 'Número de cédula', 'Fecha de nacimiento', 'Fecha de expedición de la cédula', 'Correo electrónico', 'Dos números de teléfono'], done: 'Ya puedes digitar la venta' },
      {
        kind: 'choose', title: 'Mensajes listos', text: 'Cópialos y cambia lo que va entre corchetes.',
        options: [
          { name: 'Sí hay cobertura', message: 'Ya revisé y en tu dirección sí hay red de [operador]. Te dejo dos opciones: [plan económico] y [plan recomendado]. Por lo que me cuentas, te sirve más la segunda. ¿La dejamos lista?' },
          { name: 'Pedir los datos', message: 'Para registrar tu servicio necesito tu nombre completo, número de cédula, fecha de nacimiento, fecha de expedición de la cédula, correo y dos números de teléfono.' },
          { name: 'Pedir las fotos', message: 'También necesito una foto de tu cédula por cada lado y una foto tuya sosteniéndola. El operador las pide para confirmar que eres tú.' },
        ],
      },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', rounds: [
          { client: '¿Y cuándo me instalan?', replies: [
            { text: 'Mañana mismo, tranquilo.', why: 'Si no llegan, el reclamo es para ti. El día lo confirma el operador.' },
            { text: 'El día lo confirma el operador. Te aviso apenas lo agenden.', good: true, why: 'Así no prometes algo que no depende de ti.' },
          ] },
          { client: '¿Para qué necesitas mi cédula?', replies: [
            { text: 'Para registrar el servicio a tu nombre con el operador. Solo se usa en ese trámite.', good: true, why: 'Una razón clara da confianza, y es la verdad.' },
            { text: 'Es obligatorio. Sin eso no puedo hacer nada.', why: 'Es cierto, pero suena a que ocultas algo. Mejor cuéntale para qué es.' },
          ] },
          { client: 'Me instalaron hace una semana y se me fue el internet.', replies: [
            { text: 'Eso ya es con el operador.', why: 'Durante 30 días cuenta con nuestro soporte. Si lo dejas solo, no te vuelve a comprar.' },
            { text: 'Ya lo reviso con el equipo y te cuento.', good: true, why: 'Tiene 30 días de soporte con nosotros. Escríbenos y revisamos si hay fallas en la zona.' },
          ] },
        ],
      },
    ],
    end: { title: 'Tu próxima venta empieza por una dirección', text: 'Pídela completa y escríbenos.', go: ['Ver los planes', '/categoria/telecomunicaciones'] },
  },

  financieros: {
    title: 'Vender créditos y servicios financieros', text: 'Descubre qué le sirve a tu cliente, cuánto ganas y qué no puedes prometer.', figure: 'coin',
    steps: [
      {
        kind: 'choose', title: '¿En qué trabaja tu cliente?', text: 'Con esa respuesta ya sabes qué ofrecerle.', video: { title: LISTEN, at: 118 },
        options: [
          { name: 'Trabaja con el Estado', text: 'Libranza o compra de cartera. Se estudia aunque esté reportado.', facts: [['Por qué le sirve', 'La cuota se descuenta de su nómina']] },
          { name: 'Es independiente y declara renta', text: 'Crédito con las entidades aliadas.', facts: [['Qué necesita', 'Su declaración de renta']] },
          { name: 'No declara renta', text: 'Crédito digital con Banco de Bogotá.', facts: [['Por qué le sirve', 'La respuesta es inmediata']] },
        ],
      },
      { kind: 'earn', title: '¿Cuánto ganas?', text: 'Mueve el monto que le desembolsan.', print: 'Según lo que le desembolsan a tu cliente.', label: 'Le desembolsan', unit: 'money', rate: 0.01, min: 1_000_000, max: 50_000_000, step: 1_000_000, start: 10_000_000, note: 'La mayoría de las entidades paga $10.000 por cada millón. El valor exacto está en los detalles de cada una.' },
      { kind: 'page', title: 'Valida el cupo', text: 'Está en la página de cada entidad. Toca cada punto.', print: 'Está en la página de cada entidad.', shot: 'banco', notes: [['Validar cupo', 'Abre el formulario con los datos de tu cliente. La respuesta llega en un PDF, de 30 minutos a 24 horas.'], ['Consultar por chat', 'Si tienes una duda antes de enviarlo.']] },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', video: { title: LINES, at: 168 }, rounds: [
          { client: '¿Tengo que pagar algo para que me lo estudien?', replies: [
            { text: 'Nada. Si alguien te pide dinero a nombre nuestro, no pagues y avísame.', good: true, why: 'Perfecto. Cobrar por adelantado es fraude.' },
            { text: 'Solo un porcentaje cuando te lo aprueben.', why: 'Tampoco se puede. Pedir un porcentaje del crédito es fraude.' },
          ] },
          { client: '¿Cuánto me van a prestar?', replies: [
            { text: 'Fijo te sacan 20 millones.', why: 'El cupo lo define la entidad. Si le aprueban menos, pierdes su confianza.' },
            { text: 'Eso lo define la entidad. Hagamos el estudio, que no tiene costo.', good: true, why: 'No prometes nada y la venta sigue.' },
          ] },
        ],
      },
      {
        kind: 'choose', title: 'Mensajes listos', text: 'Cópialos y cambia lo que va entre corchetes.',
        options: [
          { name: 'Conocerlo', message: '¡Hola, [nombre]! Para buscarte la mejor opción, cuéntame dos cosas. ¿Para qué necesitas el crédito? ¿Trabajas con el Estado o eres independiente?' },
          { name: 'Mientras responden', message: 'Ya envié tu solicitud. La respuesta toma de 30 minutos a 24 horas y te llega con el cupo, las cuotas y la tasa de cada banco. El estudio no tiene costo.' },
          { name: 'Llegó el resultado', message: 'Ya tengo tu resultado. Te envío el PDF para que veas cuánto te aprueban, a cuántas cuotas y qué te piden. ¿Lo revisamos juntos?' },
        ],
      },
      { kind: 'check', title: 'Antes de enviar la solicitud', text: 'Marca lo que ya hiciste.', items: ['Sé en qué trabaja y para qué necesita el dinero', 'Sabe que el estudio no tiene costo', 'No le prometí un cupo ni una tasa', 'No le pedí claves ni códigos'], done: 'Ya puedes validar su cupo' },
    ],
    end: { title: 'Dos preguntas y empiezas', text: '¿En qué trabajas? ¿Para qué necesitas el crédito?', go: ['Ver las entidades', '/categoria/servicios-financieros'] },
  },

  digitales: {
    title: 'Vender servicios digitales sin reclamos', text: 'Explica bien qué recibe el cliente, calcula tu ganancia y revisa antes de entregar.', figure: 'screen',
    steps: [
      {
        kind: 'choose', title: '¿Qué va a recibir tu cliente?', text: 'El nombre del producto dice cuál es. Toca una y mira qué decirle.', print: 'El nombre del producto dice cuál es.', video: { title: INCLUDED, at: 28 },
        options: [
          { name: 'Pantalla', text: 'Un acceso para un solo dispositivo. Es la más económica.', message: 'Aquí están tus datos. Úsalos en un solo dispositivo y no cambies la clave ni los otros perfiles, para que no pierdas la garantía.' },
          { name: 'Cuenta completa', text: 'Toda la cuenta, por el plazo que eligió.', message: 'Aquí están los datos de tu cuenta. Es toda tuya hasta el último día.' },
          { name: 'En su correo', text: 'Se activa en la cuenta del cliente.', message: 'Para activarlo necesito tu correo. Escríbemelo completo y revísalo letra por letra, por favor.' },
          { name: 'Código', text: 'Una clave que él mismo activa.', message: 'Este es tu código. Sigue las instrucciones en orden y, si algo no te sale, me escribes.' },
        ],
      },
      { kind: 'price', title: '¿Cuánto ganas?', text: 'Escoge el plazo y muévele al precio.', print: 'Un ejemplo con cada plazo.', video: { title: FIRST, at: 100 }, costs: [], terms: [['30 días', 4000], ['60 días', 7000], ['90 días', 10000], ['120 días', 13000], ['180 días', 19000], ['365 días', 37000]], note: 'Valores de una pantalla de Prime Video el 29 de diciembre de 2026. El vigente está en la página.' },
      { kind: 'page', title: 'Así es un servicio por dentro', text: 'Toca cada punto.', print: '', video: { title: FIRST, at: 47 }, shot: 'cuenta', notes: [['El valor base', 'Es lo que nos envías. Lo que cobres de más es tuyo.'], ['El plazo', 'Lo escoge tu cliente. Uno largo le sale mejor por mes.'], ['Consultar por chat', 'Nos llega el mensaje ya escrito. Envíalo tal cual.']] },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', video: { title: FIRST, at: 131 }, rounds: [
          { client: '¿Puedo cambiarle la clave a la pantalla?', replies: [
            { text: 'Sí, ponle la que quieras.', why: 'Dejas por fuera a los demás y tu cliente pierde la garantía.' },
            { text: 'No, porque la cuenta se comparte. Si quieres una toda tuya, tengo la cuenta completa.', good: true, why: 'Le explicas por qué y, de paso, le ofreces algo mejor.' },
          ] },
          { client: '¿Y si la cuenta falla?', replies: [
            { text: 'Tiene garantía todo el tiempo que compres. Me escribes y lo soluciono.', good: true, why: 'Así es. Atendemos todos los días, también los festivos.' },
            { text: 'No falla nunca.', why: 'Eso no se puede prometer. Lo que sí tiene es garantía.' },
          ] },
          { client: 'Compré el que no era. ¿Me devuelves la plata?', replies: [
            { text: 'Claro, ya te la devuelvo.', why: 'Las compras equivocadas no tienen devolución: el dinero saldría de tu bolsillo.' },
            { text: 'Una vez entregado no tiene devolución. Por eso te confirmé todo antes de cobrar.', good: true, why: 'Por eso se confirma el servicio y el plazo antes de recibir el pago.' },
          ] },
        ],
      },
      { kind: 'check', title: 'Antes de entregar', text: 'Marca lo que ya revisaste.', video: { title: INCLUDED, at: 205 }, items: ['El cliente sabe qué incluye y qué no', 'Sabe por cuántos días es', 'Si es un combo, sabe qué plataformas trae', 'Si va en su correo, lo revisé letra por letra'], done: 'Ya puedes entregar' },
      {
        kind: 'write', to: 'client', title: 'Que te vuelva a comprar', text: 'Escríbele unos días antes de que se le venza. Renovar es más fácil que vender de nuevo.',
        blanks: [{ id: 'nombre', label: 'Nombre del cliente', placeholder: 'Laura' }, { id: 'servicio', label: 'Servicio', placeholder: 'Prime Video' }, { id: 'fecha', label: 'Cuándo vence', placeholder: '15 de enero' }],
        message: '¡Hola, {nombre}! Tu {servicio} vence el {fecha}. ¿Te lo renuevo para que no te quedes sin él?',
      },
    ],
    end: { title: 'Busca el servicio que te pidieron', text: 'Escoge el plazo, confirma por chat y ponle tu precio.', go: ['Ver servicios digitales', '/categoria/servicios-digitales'] },
  },

  videojuegos: {
    title: 'Vender videojuegos', text: 'Aclara la cuenta, confirma la consola y entrega sin reclamos.', figure: 'pad',
    steps: [
      {
        kind: 'choose', title: '¿Principal o secundaria?', text: 'El juego es el mismo. Explica la diferencia antes de cobrar.', video: { title: INCLUDED, at: 100 },
        options: [
          { name: 'Cuenta principal', text: 'El cliente descarga el juego y juega desde su propio perfil.', message: 'Con la cuenta principal descargas el juego y juegas desde tu propio perfil.' },
          { name: 'Cuenta secundaria', text: 'El juego está en la cuenta que le entregamos, y lo puede compartir con su cuenta principal. Es más económica.', message: 'Con la secundaria el juego está en la cuenta que te entrego, y lo puedes compartir con tu cuenta principal. Por eso es más económica.' },
        ],
      },
      { kind: 'page', title: 'Así es un juego por dentro', text: 'Toca cada punto.', print: '', shot: 'juego', notes: [['Escoge la cuenta', 'Compara los dos precios. El que ves es tu valor base: lo que cobres de más es tuyo.'], ['Consultar por chat', 'Nos llega el mensaje ya escrito. Envíalo tal cual.']] },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', rounds: [
          { client: 'Hola, ¿tienes el 2K27?', replies: [
            { text: 'Sí, vale $120.000.', why: 'Todavía no sabes para cuál consola es, y el precio puede ser otro.' },
            { text: '¡Sí! ¿En qué consola juegas?', good: true, why: 'Es la primera pregunta: no es lo mismo PS4 que PS5.' },
          ] },
          { client: 'No me deja instalarlo.', replies: [
            { text: 'Dime qué te aparece y lo resolvemos con el equipo.', good: true, why: 'Todos los juegos tienen soporte de por vida. Escríbenos y te ayudamos.' },
            { text: 'Borra todo y vuelve a empezar.', why: 'Así no sabes qué pasó, y puede quedar peor. Primero pregunta qué le aparece.' },
          ] },
        ],
      },
      {
        kind: 'choose', title: 'Mensajes listos', text: 'Cópialos y cambia lo que va entre corchetes.',
        options: [
          { name: 'Ofrecer', message: '¡Hola, [nombre]! Sí tengo [juego]. ¿En qué consola juegas?' },
          { name: 'Entregar', message: 'Aquí está tu juego, con las indicaciones para instalarlo. Síguelas en orden y, si algo no te sale, me escribes antes de cambiar nada.' },
        ],
      },
      { kind: 'check', title: 'Antes de cobrar', text: 'Marca lo que ya confirmaste.', items: ['La consola es la correcta', 'Sabe si es cuenta principal o secundaria', 'Va a seguir las indicaciones de instalación', 'Confirmé por chat que está disponible'], done: 'Ya puedes cobrar. Lo recibes en máximo 15 minutos' },
    ],
    end: { title: '¿En qué consola juegas?', text: 'Con esa pregunta empieza la venta.', go: ['Ver los juegos', '/categoria/juegos-2'] },
  },

  viajes: {
    title: 'Vender viajes y turismo', text: 'Arma la solicitud completa, calcula tu comisión y cierra a tiempo.', figure: 'plane',
    steps: [
      {
        kind: 'write', to: 'us', title: 'Pide la cotización', text: 'Llena los datos y envíanos el mensaje. Te respondemos con un PDF, de 30 minutos a 2 horas.', video: { title: LISTEN, at: 179 },
        blanks: [
          { id: 'salida', label: 'Sale desde', placeholder: 'Bogotá' }, { id: 'destino', label: 'Va para', placeholder: 'Cartagena' }, { id: 'ida', label: 'Ida', placeholder: '1 de febrero' }, { id: 'regreso', label: 'Regreso', placeholder: '5 de febrero' },
          { id: 'adultos', label: 'Adultos', placeholder: '4' }, { id: 'ninos', label: 'Niños y sus edades', placeholder: '2, de 5 y 8 años', optional: true },
        ],
        message: 'Hola, quiero cotizar un viaje.\nDe {salida} a {destino}, del {ida} al {regreso}.\nAdultos: {adultos}. Niños: {ninos}.',
      },
      { kind: 'earn', title: '¿Cuánto ganas?', text: 'Mueve el valor del viaje.', print: 'Según el valor del viaje.', label: 'El viaje vale', unit: 'money', rate: 0.05, min: 500_000, max: 20_000_000, step: 500_000, start: 4_000_000, note: 'Ganas el 5% de cada venta confirmada.' },
      {
        kind: 'practice', title: 'Te escribe un cliente', text: '¿Qué le respondes?', rounds: [
          { client: 'Me gustó. ¿Me lo guardas hasta el domingo?', replies: [
            { text: 'Claro, te lo guardo al mismo precio.', why: 'Los precios de viaje cambian rápido, y ese no lo controlas tú.' },
            { text: 'Los precios cambian rápido. Si te gusta, lo confirmamos hoy mismo.', good: true, why: 'Le dices la verdad y lo ayudas a decidir.' },
          ] },
          { client: 'Quiero ir a San Andrés. ¿Cuánto vale?', replies: [
            { text: '¿En qué fechas, desde qué ciudad y cuántos van?', good: true, why: 'Sin esos datos no hay precio. Pídelos todos de una vez.' },
            { text: 'Más o menos dos millones.', why: 'Si después vale más, va a sentir que le subiste el precio.' },
          ] },
        ],
      },
      {
        kind: 'choose', title: 'Mensajes listos', text: 'Cópialos y cambia lo que va entre corchetes.',
        options: [
          { name: 'Pedir los datos', message: '¡Hola, [nombre]! Para buscarte opciones necesito cuatro datos: a dónde quieres ir, en qué fechas, desde qué ciudad sales y cuántas personas van, contando los menores de edad.' },
          { name: 'Llegó la cotización', message: 'Ya tengo tus opciones. Te envío el PDF con lo que incluye cada una. Los precios de viaje cambian rápido: si te gusta alguna, la confirmamos hoy mismo.' },
        ],
      },
      { kind: 'payday', title: '¿Qué día te pagan?', text: 'Toca el día en que quedó confirmada la venta.', print: 'Cuenta desde el día en que quedó confirmada la venta.', video: { title: START, at: 142 }, note: FRIDAY },
    ],
    end: { title: '¿A dónde quiere ir tu cliente?', text: 'Muéstrale dos o tres opciones, nunca más.', go: ['Ver viajes y turismo', '/categoria/viajes-y-turismo'] },
  },

  tienda: {
    title: 'Vender productos sin inventario', text: 'Suma el envío, ponle tu precio y escoge cómo cobrar.', figure: 'parcel',
    steps: [
      {
        kind: 'write', to: 'us', title: 'Pregunta cuánto vale el envío', text: 'Va aparte y cambia según la ciudad. Si se te olvida, sale de tu ganancia.', video: { title: LINES, at: 276 },
        blanks: [{ id: 'producto', label: 'Producto', placeholder: 'Audífonos inalámbricos' }, { id: 'direccion', label: 'Dirección', placeholder: 'Carrera 20 # 15-40' }, { id: 'barrio', label: 'Barrio', placeholder: 'Centro' }, { id: 'ciudad', label: 'Ciudad', placeholder: 'Pereira' }],
        message: 'Hola, ¿cuánto vale el envío de este producto?\n{producto}\nPara {direccion}, barrio {barrio}, {ciudad}.',
      },
      { kind: 'price', title: 'Ponle tu precio', text: 'El producto más el envío es tu costo. Lo demás es tuyo.', video: { title: LINES, at: 281 }, costs: [['Producto', 30000], ['Envío', 20000]], note: 'Es un ejemplo. El precio vigente está en la página de cada producto.' },
      {
        kind: 'choose', title: '¿Cómo te va a pagar?', text: 'Tu cliente escoge, y de eso depende cuándo ganas.', video: { title: LINES, at: 291 },
        options: [
          { name: 'Pago adelantado', text: 'El cliente te paga a ti y nos envías el valor del producto y el envío.', facts: [['Tu ganancia', 'De una vez']], message: 'Te queda en [precio] con envío hasta tu casa. ¿Te paso los datos para el pago?' },
          { name: 'Contra entrega', text: 'El cliente paga cuando lo recibe.', facts: [['Tu ganancia', 'El viernes de la semana siguiente']], message: 'Te queda en [precio] con envío hasta tu casa, y lo pagas cuando lo recibas. ¿Lo despachamos?' },
        ],
      },
      { kind: 'check', title: 'Antes de despachar', text: 'Marca lo que ya confirmaste.', items: ['El valor del envío', 'La dirección completa, con barrio y ciudad', 'El teléfono de quien recibe', 'El cliente sabe el total y cómo va a pagar'], done: 'Ya lo podemos despachar' },
    ],
    end: { title: 'Vende sin guardar una sola caja', text: 'Escoge un producto y pregúntanos cuánto vale el envío.', go: ['Ver la tienda', '/categoria/tienda'] },
  },

  dudas: {
    title: 'Qué responder cuando el cliente duda', text: 'Busca lo que te dijo tu cliente, copia la respuesta y cámbiala a tu manera.', figure: 'bubble',
    steps: [
      {
        kind: 'choose', title: '¿Qué te dijo tu cliente?', text: 'Una duda no es un no. Lo que va entre corchetes lo cambias tú.', video: { title: FIRST, at: 131 },
        options: [
          { name: '¿Es seguro?', message: 'Sí. Trabajo con ATHENEA+ y tienes soporte todos los días, también los festivos. Si algo falla, me escribes y lo revisamos. ¿Quieres que confirme si está disponible?' },
          { name: '¿Y si falla?', message: 'Tiene garantía durante todo el tiempo que compres. Si pasa algo, me escribes por aquí y lo soluciono con el equipo.' },
          { name: 'Está muy caro', message: 'Te entiendo. Comparemos lo que recibes: son [30] días de [servicio] con garantía y soporte. También tengo una opción más económica. ¿Te la muestro?' },
          { name: 'Lo pienso y te aviso', message: 'Claro, sin afán. Para dejarte lo que de verdad te sirve, ¿qué te hace dudar, el precio o lo que incluye?' },
          { name: '¿Cuánto se demora?', message: 'Un servicio digital, máximo 5 minutos después de confirmar el pago. Un videojuego, máximo 15. Un plan de internet depende de la visita de instalación, y te aviso apenas la agenden.' },
          { name: '¿Por qué me pides la cédula?', message: 'Es para registrar el servicio a tu nombre con el operador. Solo se usa para ese trámite y se envía en el formulario oficial.' },
          { name: '¿Hay que pagar el estudio?', message: 'No. El estudio del crédito no tiene costo y nunca pedimos dinero por adelantado. Si alguien te lo pide a nombre nuestro, no pagues y avísame.' },
          { name: 'Algo que no sé', message: 'Dame un momento y lo confirmo con el equipo para no decirte algo que no es.' },
        ],
      },
      {
        kind: 'practice', title: 'Ahora sin ayuda', text: '¿Qué le respondes?', video: { title: COMPARE, at: 170 }, rounds: [
          { client: '¿Qué planes tienes?', replies: [
            { text: 'Te mando los doce y escoges.', why: 'Con tantas opciones se confunde y no decide. Máximo dos o tres.' },
            { text: '¿Para qué lo necesitas? Así te muestro los dos que más te sirven.', good: true, why: 'Preguntas primero y le das pocas opciones: decide más rápido.' },
          ] },
          { client: 'Lo pienso y te aviso.', replies: [
            { text: 'Claro. ¿Qué te hace dudar, el precio o lo que incluye?', good: true, why: 'La conversación sigue, y ya sabes qué resolver.' },
            { text: 'Listo, quedo atento.', why: 'Es amable, pero ahí se acaba la venta.' },
          ] },
          { client: '¿Ese plan trae Win+?', replies: [
            { text: 'Creo que sí.', why: 'Si no lo trae, el reclamo es tuyo. Cuando no sepas, confirma.' },
            { text: 'Dame un momento y lo confirmo con el equipo.', good: true, why: 'Eso da más confianza que una promesa.' },
          ] },
        ],
      },
    ],
    end: { title: 'Con calma, un dato y una pregunta', text: 'Así se responde cualquier duda.', go: ['Abrir el catálogo', '/catalogo'] },
  },
};