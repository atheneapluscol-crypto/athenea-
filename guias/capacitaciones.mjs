const COPIAR = 'Mensajes listos para copiar. Cámbialos a tu manera y reemplaza lo que va entre corchetes.';

/**
 * Cómo se organizan las capacitaciones. Primero la inicial, que lleva al registro; después, aprender a vender; y al final, la guía de cada línea para tenerla a la mano.
 * `video`: la parte del nombre del archivo que lo identifica. `guia`: el PDF que hace `hacer.mjs`. En `texto`, una línea en mayúsculas es un título.
 */
export const CAPACITACIONES = [
  {
    slug: 'empieza-con-athenea', title: 'Empieza con ATHENEA+', initial: true,
    description: 'Qué es ATHENEA+, qué puedes vender y cuándo te pagan. Al terminar, te registras y empiezas.',
    piezas: [
      {
        title: 'Conoce ATHENEA+', summary: 'Quiénes somos, qué puedes vender y las dos formas de ganar.', video: '05', durationSeconds: 236,
        texto: `LO QUE DEBES RECORDAR
- Afiliarte no cuesta nada: sin inscripción, sin matrícula y sin cuotas.
- Puedes vender telecomunicaciones, servicios digitales, créditos, videojuegos, viajes y productos de la tienda.
- En unas líneas cobras tú primero. En las demás te pagamos la comisión el viernes de la semana siguiente.`,
      },
      {
        title: 'Cómo se vende en cada línea', summary: 'El paso a paso de cada venta, desde el primer mensaje del cliente hasta tu pago.', video: '01', guia: 'guia-del-distribuidor', durationSeconds: 352,
        texto: `LO QUE DEBES RECORDAR
- Lo que factures de lunes a domingo se paga el viernes de la semana siguiente.
- En servicios digitales, videojuegos y ventas con pago adelantado te quedas con tu ganancia de una vez.
- En créditos nunca se le cobra nada por adelantado al cliente. Hacerlo es fraude.
- Con tu cédula identificamos tus ventas. La cuenta bancaria te la pedimos solo para pagarte la primera comisión.`,
      },
    ],
  },
  {
    slug: 'aprende-a-vender', title: 'Aprende a vender',
    description: 'De tu primera venta a manejar un cliente que duda. Míralos en orden: cada uno sigue donde termina el anterior.',
    piezas: [
      {
        title: 'Cómo moverte por la página desde el celular', summary: 'El menú de abajo, cómo buscar y ordenar, y cómo consultar un producto por chat.', video: 'celular', durationSeconds: 102,
        texto: `EN TU CELULAR
- Abajo siempre tienes Inicio, Catálogo, Capacitaciones, Gestiones y Escríbenos.
- En Catálogo escoges la línea y después la sección.
- Si ya sabes el nombre, escríbelo en el buscador y ordena los resultados por precio.
- En la ficha escoge la duración y la cantidad, y pulsa Consultar por chat. Con eso todavía no estás comprando.`,
      },
      {
        title: 'Cómo vender tu primera cuenta', summary: 'De la consulta al cierre por chat, en cinco pasos.', video: '02', durationSeconds: 194,
        texto: `EN CADA VENTA
- Confirma por chat que esté disponible.
- Escoge bien la duración y la cantidad.
- Define tu ganancia.
- Recibe el pago del cliente antes de pedir la entrega.
- Acompáñalo con su garantía hasta el último día.`,
      },
      {
        title: 'Entender lo que el cliente necesita', summary: 'Tres preguntas antes de cotizar, y el dato que se confirma en cada línea.', video: '03', durationSeconds: 282,
        texto: `LAS TRES PREGUNTAS
- ¿Qué necesitas resolver hoy?
- ¿Para cuándo y para quién lo necesitas?
- ¿Cómo prefieres pagarlo o recibirlo?`,
      },
      {
        title: 'Qué incluye cada cuenta', summary: 'Pantalla, cuenta completa, correo del cliente o código. Explicarlo evita los reclamos.', video: '04', durationSeconds: 251,
        texto: `ANTES DE ENTREGAR
- Lee la modalidad exacta en la ficha.
- Explica qué incluye y qué no, antes de cobrar.
- En videojuegos, aclara si es cuenta principal o secundaria.
- Si va en el correo del cliente, revísalo letra por letra.`,
      },
      {
        title: 'Comparar planes sin enredos', summary: 'Cuatro criterios para comparar y por qué mostrar máximo tres opciones.', video: '06', durationSeconds: 234,
        texto: `COMPARA SIEMPRE CUATRO COSAS
- Si llega a su dirección, o funciona en su equipo.
- Qué incluye y qué no.
- Cuánto dura y qué requisitos pide.
- Cuánto paga en total, no solo la cuota más baja.`,
      },
      {
        title: 'Qué responder cuando el cliente duda', summary: 'Respuestas cortas para copiar, cambiar a tu manera y enviar.', durationSeconds: 180,
        texto: `Una duda no es un no. Responde con calma, con un dato concreto y con una pregunta que siga la conversación. Lo que va entre corchetes lo cambias tú.

¿ES SEGURO?
Sí. Trabajo con ATHENEA+ y tienes soporte todos los días, también los festivos. Si algo falla, me escribes y lo revisamos. ¿Quieres que confirme si está disponible?

¿Y SI LA CUENTA FALLA?
Tiene garantía durante todo el tiempo que compres. Si pasa algo, me escribes por aquí y lo soluciono con el equipo.

ESTÁ MUY CARO
Te entiendo. Comparemos lo que recibes: son [30] días de [servicio] con garantía y soporte. También tengo una opción más económica. ¿Te la muestro?

LO PIENSO Y TE AVISO
Claro, sin afán. Para dejarte lo que de verdad te sirve, ¿qué te hace dudar, el precio o lo que incluye?

¿CUÁNTO SE DEMORA?
Un servicio digital, máximo 5 minutos después de confirmar el pago. Un videojuego, máximo 15. Un plan de internet depende de la visita de instalación, y te aviso apenas la agenden.

¿POR QUÉ ME PIDES LA CÉDULA?
Es para registrar el servicio a tu nombre con el operador. Solo se usa para ese trámite y se envía en el formulario oficial.

¿TENGO QUE PAGAR PARA QUE ME ESTUDIEN EL CRÉDITO?
No. El estudio no tiene costo y nunca pedimos dinero por adelantado. Si alguien te lo pide a nombre nuestro, no pagues y avísame.

SI NO SABES LA RESPUESTA
Dame un momento y lo confirmo con el equipo para no decirte algo que no es. Esa respuesta da más confianza que una promesa.`,
      },
    ],
  },
  {
    slug: 'guias-por-linea', title: 'Guías por línea de negocio',
    description: 'Una guía corta por cada línea, para leerla antes de vender o tenerla a la mano con el cliente. Cada una trae mensajes listos para copiar.',
    piezas: [
      {
        title: 'Vender internet, televisión y telefonía', summary: 'Cobertura, datos, documentos y qué pasa después de digitar.', guia: 'telecomunicaciones', durationSeconds: 240,
        texto: `${COPIAR}

PARA VALIDAR LA COBERTURA
¡Hola, [nombre]! Para decirte qué planes llegan a tu casa necesito la dirección completa, el barrio, la ciudad y el estrato. Con eso reviso todos los operadores.

CUANDO HAY COBERTURA
Ya revisé y en tu dirección sí hay red de [operador]. Te dejo dos opciones: [plan económico] y [plan recomendado]. Para lo que me cuentas te sirve más la segunda. ¿La dejamos lista?

PARA PEDIR LOS DATOS
Para registrar tu servicio necesito tu nombre completo, número de cédula, fecha de nacimiento, fecha de expedición de la cédula, correo y dos números de teléfono.

SI ES TIGO, ETB O MOVISTAR
También necesito una foto de tu cédula por cada lado y una foto tuya sosteniéndola. El operador las pide para confirmar que eres tú.`,
      },
      {
        title: 'Vender créditos y servicios financieros', summary: 'A quién le sirve, cómo se valida el cupo y la regla que nunca se rompe.', guia: 'servicios-financieros', durationSeconds: 180,
        texto: `${COPIAR}

PARA CONOCER AL CLIENTE
¡Hola, [nombre]! Para buscarte la mejor opción, cuéntame dos cosas. ¿Para qué necesitas el crédito? ¿Eres empleado del Estado o independiente?

MIENTRAS LLEGA EL RESULTADO
Ya envié tu solicitud. La respuesta toma de 30 minutos a 24 horas y te llega con el cupo, las cuotas y la tasa de cada banco. El estudio no tiene costo.

CUANDO LLEGA EL RESULTADO
Ya tengo tu resultado. Te envío el PDF para que veas cuánto te aprueban, a cuántas cuotas y qué te piden. ¿Lo revisamos juntos?`,
      },
      {
        title: 'Vender servicios digitales sin reclamos', summary: 'Las modalidades, cuánto ganas y qué revisar antes de entregar.', guia: 'servicios-digitales', durationSeconds: 180,
        texto: `${COPIAR}

PARA OFRECER
¡Hola, [nombre]! De [servicio] tengo pantalla para un solo dispositivo o cuenta completa. ¿Dónde lo vas a ver, y por cuánto tiempo lo quieres?

AL ENTREGAR UNA PANTALLA
Aquí están tus datos de acceso. Úsalos en un solo dispositivo y no cambies la clave ni los otros perfiles, para que no pierdas la garantía. Te funciona hasta el [fecha].

PARA RENOVAR
¡Hola, [nombre]! Tu [servicio] vence el [fecha]. ¿Te lo renuevo para que no te quedes sin él?`,
      },
      {
        title: 'Vender videojuegos', summary: 'Cuenta principal o secundaria, y qué preguntar antes de cobrar.', guia: 'videojuegos', durationSeconds: 120,
        texto: `${COPIAR}

PARA OFRECER
¡Hola, [nombre]! Sí tengo [juego]. ¿En qué consola juegas? Con la cuenta principal juegas desde tu propio perfil. Con la secundaria juegas desde la cuenta que te entrego, y es más económica.

AL ENTREGAR
Aquí está tu juego, con las indicaciones para instalarlo. Síguelas en orden y, si algo no te sale, me escribes antes de cambiar nada.`,
      },
      {
        title: 'Vender viajes y turismo', summary: 'Los datos para cotizar, cuánto ganas y cómo cerrar.', guia: 'viajes-y-turismo', durationSeconds: 120,
        texto: `${COPIAR}

PARA COTIZAR
¡Hola, [nombre]! Para buscarte opciones necesito cuatro datos. A dónde quieres ir, en qué fechas, desde qué ciudad sales y cuántas personas van, contando si hay menores de edad.

CUANDO LLEGA LA COTIZACIÓN
Ya tengo tus opciones. Te envío el PDF con lo que incluye cada una. Los precios de viaje cambian rápido, así que si te gusta alguna la confirmamos hoy mismo.`,
      },
      {
        title: 'Vender productos sin inventario', summary: 'El envío, tu precio y las dos formas de cobrar.', guia: 'tienda', durationSeconds: 120,
        texto: `${COPIAR}

PARA CONFIRMAR EL ENVÍO
¡Hola, [nombre]! Para darte el precio con envío incluido necesito la ciudad, el barrio y la dirección exacta.

PARA CERRAR
Tu [producto] queda en [precio] con envío hasta tu casa. Puedes pagarlo ahora o cuando lo recibas. ¿Cómo prefieres?`,
      },
    ],
  },
];
