/**
 * Cómo se organizan las capacitaciones. Primero la inicial, que lleva al registro; después, aprender a vender; y al final, la guía de cada línea para tenerla a la mano.
 * `video`: la parte del nombre del archivo que lo identifica. `guide`: la guía interactiva, por su nombre en `apps/web/src/guides`. En `texto`, una línea en mayúsculas es un título.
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
        title: 'Cómo se vende en cada línea', summary: 'El paso a paso de cada venta, desde el primer mensaje del cliente hasta tu pago.', video: '01', guide: 'distribuidor', durationSeconds: 352,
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
        title: 'Qué responder cuando el cliente duda', summary: 'Respuestas cortas para copiar, cambiar a tu manera y enviar.', guide: 'dudas', durationSeconds: 180,
      },
    ],
  },
  {
    slug: 'guias-por-linea', title: 'Guías por línea de negocio',
    description: 'Una guía por cada línea para practicar, hacer tus cuentas y copiar mensajes listos mientras hablas con el cliente.',
    piezas: [
      {
        title: 'Vender internet, televisión y telefonía', summary: 'Cobertura, datos, documentos y qué pasa después de digitar.', guide: 'telecomunicaciones', durationSeconds: 180,
      },
      {
        title: 'Vender créditos y servicios financieros', summary: 'A quién le sirve, cómo se valida el cupo y la regla que nunca se rompe.', guide: 'financieros', durationSeconds: 180,
      },
      {
        title: 'Vender servicios digitales sin reclamos', summary: 'Las modalidades, cuánto ganas y qué revisar antes de entregar.', guide: 'digitales', durationSeconds: 180,
      },
      {
        title: 'Vender videojuegos', summary: 'Cuenta principal o secundaria, y qué preguntar antes de cobrar.', guide: 'videojuegos', durationSeconds: 180,
      },
      {
        title: 'Vender viajes y turismo', summary: 'Los datos para cotizar, cuánto ganas y cómo cerrar.', guide: 'viajes', durationSeconds: 180,
      },
      {
        title: 'Vender productos sin inventario', summary: 'El envío, tu precio y las dos formas de cobrar.', guide: 'tienda', durationSeconds: 180,
      },
    ],
  },
];
