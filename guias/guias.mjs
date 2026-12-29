/** Lo que dice cada guía. Cada elemento de `hojas` es una hoja; las piezas (pasos, captura, chat…) están en `piezas.mjs`. */
import { aviso, barra, boton, captura, casillas, chat, cierre, cifra, fichas, lista, pasos, semanas, tabla, texto, titulo } from './piezas.mjs';

const VIERNES = 'Lo que factures de lunes a domingo se paga el viernes de la semana siguiente.';
const ESCRIBENOS = ['Escríbenos', '/#contacto'], GUIAS_POR_LINEA = ['Ver las guías por línea', '/capacitaciones/guias-por-linea'];

export const GUIAS = [
  {
    archivo: 'guia-del-distribuidor', titulo: 'Guía del distribuidor', bajada: 'Qué puedes vender, cómo se hace cada venta y cuándo recibes tu dinero.', figura: 'network',
    hojas: [
      titulo('Un solo lugar para vender de todo', 'Internet, servicios digitales, créditos, videojuegos, viajes y productos. Tú consigues al cliente; nosotros te respaldamos.')
        + cifra('$0', 'Afiliarte no cuesta nada: sin inscripción, sin matrícula y sin cuotas.')
        + lista([['Publicidad gratis', 'pide tus piezas cuando las necesites.'], ['Acompañamiento', 'te orientamos en cada venta.'], ['Capacitaciones gratis', 'videos, guías y sesiones en vivo.'], ['Sin experiencia', 'te enseñamos cada línea paso a paso.']]),
      titulo('Cómo ganas', 'Hay dos formas, según lo que vendas.')
        + fichas(['Cobras tú primero', 'Servicios digitales, videojuegos y productos con pago adelantado. Le pones tu precio, te quedas con la diferencia y nos envías el valor base.'], ['Te pagamos la comisión', 'Internet, créditos, viajes y productos con pago contra entrega.'])
        + barra('Ejemplo: vendes en $10.000 una cuenta que tiene un valor base de $4.000', ['Valor base', 4000], ['Tu ganancia', 6000])
        + texto('Es un ejemplo. El precio vigente es siempre el de la página.', 'nota'),
      titulo('Cuándo te pagan')
        + semanas(VIERNES)
        + texto('Si vendes el martes 5 de enero, te pagamos el viernes 15, en horario nocturno.')
        + fichas(['Tu cédula', 'Con ella identificamos tus ventas y tus clientes.'], ['Tu cuenta bancaria', 'Te la pedimos solo cuando vayamos a pagarte la primera comisión.'], ['Si no ves tu pago', 'Escribe a nuestras líneas de soporte y revisamos tu caso.']),
      titulo('Encuentra qué vender', 'Todo está en el catálogo, con su precio y su información.')
        + captura('catalogo', [['Busca', 'por el nombre de lo que te pidieron.'], ['O entra por la línea', 'y mira todo lo que tiene.']])
        + boton('Abrir el catálogo', '/catalogo'),
      titulo('Telecomunicaciones', 'Internet, televisión y telefonía de Claro, Tigo, Movistar y ETB, para hogar y empresas.', 'signal')
        + pasos([['Valida la cobertura', 'Escríbenos la dirección y revisamos.'], ['Presenta el plan', 'Y confirma que el cliente lo acepta.'], ['Pide sus datos', 'Son seis, y están en la guía de esta línea.'], ['Pulsa «Digitar venta»', 'Está en la página de cada plan.'], ['Nosotros seguimos', 'Agendamos la instalación y te avisamos.']])
        + texto('Tu comisión aparece en los detalles de cada plan.', 'pago'),
      titulo('Servicios financieros', 'Crédito, libranza y compra de cartera con cerca de 20 entidades aliadas.', 'coin')
        + pasos([['Pregunta para qué lo necesita', 'Y en qué trabaja.'], ['Llena la validación de cupo', 'Está en la página de cada entidad.'], ['Espera el resultado', 'De 30 minutos a 24 horas.'], ['El cliente decide', 'Si acepta, sigue con los documentos.']])
        + aviso('Nunca cobres por adelantado', 'Ni pidas un porcentaje del crédito: eso es fraude. Tu ganancia es la comisión que te paga ATHENEA+.'),
      titulo('Servicios digitales', 'Streaming, música, inteligencia artificial, diseño, licencias y combos.', 'screen')
        + pasos([['Busca el servicio', 'Ahí ves su valor base y los plazos.'], ['Confirma por chat', 'Que esté disponible y al mismo precio.'], ['Ponle tu precio', 'Lo que cobres de más es tu ganancia.'], ['Cobra y envíanos el valor base', 'A las cuentas oficiales de ATHENEA+.'], ['Entrega el acceso', 'Te llega en máximo 5 minutos después de confirmar el pago.']]),
      titulo('Videojuegos', 'Para PlayStation, Xbox, Nintendo y PC. Se venden como un servicio digital y los recibes en máximo 15 minutos.', 'pad')
        + fichas(['Cuenta principal', 'El cliente juega desde su propio perfil.'], ['Cuenta secundaria', 'Juega desde el usuario que le entregamos, y es más económica.'])
        + texto('Explica esta diferencia antes de cobrar: es lo que más evita reclamos.')
        + texto('Todos los juegos tienen soporte de por vida.', 'pago'),
      titulo('Viajes y turismo', 'Vuelos, hoteles, paquetes, cruceros, tours, seguros y visas.', 'plane')
        + pasos([['Pregunta qué viaje quiere', 'Ciudad de salida, destino, fechas y cuántas personas van.'], ['Escríbenos esos datos', 'Con ellos buscamos opciones.'], ['Recibe la cotización', 'Un PDF con precios, de 30 minutos a 2 horas.'], ['Cierra la que escoja', 'Y nosotros lo acompañamos durante el viaje.']])
        + texto('Ganas el 5% del valor de la venta.', 'pago'),
      titulo('Tienda', 'Productos físicos que vendes sin tener inventario. Nosotros los despachamos.', 'parcel')
        + pasos([['Elige el producto', 'Su publicidad está en la descripción.'], ['Pide el valor del envío', 'Dinos la ciudad y la dirección.'], ['Ponle tu precio', 'Por encima del producto más el envío.']])
        + barra('Ejemplo: vendes unos audífonos en $70.000', ['Producto', 30000], ['Envío', 20000], ['Tu ganancia', 20000]),
      titulo('Presenta a alguien y gana también', 'Si conoces a una persona que quiere vender, regístrala en Referidos.')
        + cifra('$10.000', 'por cada venta de telecomunicaciones, de hogar o de empresas, que haga esa persona.')
        + texto('No hay mínimo ni máximo: cada vez que vuelva a vender, vuelves a ganar.')
        + boton('Registrar un referido', '/referidos')
        + texto('Muy pronto en ATHENEA+: Vanti, EPM y tres servicios más para ofrecerles a tus clientes.', 'pago'),
      titulo('Tus formularios', 'Están juntos en el Centro de gestiones.')
        + captura('gestiones', [['Una venta', 'de internet, televisión o telefonía.'], ['Un crédito', 'para validar el cupo de tu cliente.'], ['Publicidad', 'para pedir tus piezas.']], 256),
      titulo('Para empezar hoy', 'Son tres pasos y toman pocos minutos.')
        + pasos([['Mira la capacitación inicial', 'Son dos videos cortos.'], ['Regístrate', 'Tres preguntas de lo que viste, tu nombre, tu WhatsApp y tu cédula.'], ['Empieza a vender', 'Se te abren todas las capacitaciones y te agregamos a los grupos informativos.']])
        + boton('Unirme', '/unirme')
        + casillas('Antes de cerrar una venta', ['Confirma el precio y la vigencia en la página.', 'Verifica los datos del cliente.', 'Usa siempre los formularios oficiales.']),
      cierre('Pregunta antes de prometer', 'Si algo no te queda claro, escribe a nuestras líneas de soporte. Están en el botón «Escríbenos» de la página.', ESCRIBENOS, GUIAS_POR_LINEA),
    ],
  },
  {
    archivo: 'telecomunicaciones', titulo: 'Vender internet, televisión y telefonía', bajada: 'Cobertura, datos, documentos y qué pasa después de digitar.', figura: 'signal',
    hojas: [
      titulo('Primero la cobertura', 'Nunca prometas un plan antes de saber si llega a esa dirección. Escríbenos con estos datos y revisamos todos los operadores.')
        + lista([['Dirección exacta', 'con torre y apartamento.'], ['Barrio y ciudad', 'hay direcciones que se repiten.'], ['Estrato', 'de él depende el precio.'], ['Hogar o empresa', 'los planes son distintos.']])
        + chat([['yo', 'Hola, ¿me ayudas con esta cobertura? Calle 45 # 18-32, apto 302, barrio Laureles, Medellín. Estrato 4, para hogar.'], ['ellos', 'Con gusto. Reviso y te confirmo qué operadores tienen red ahí.']])
        + texto('La dirección es inventada.', 'nota'),
      titulo('Lo que ves en cada plan')
        + captura('plan', [['Escoge el estrato', 'porque cambia el precio.'], ['Digita la venta', 'cuando el cliente ya aceptó.'], ['Tu comisión', 'está en los detalles.']], 278),
      titulo('Los datos del cliente', 'Pídelos todos de una vez. Un dato mal escrito devuelve la venta.')
        + casillas(null, ['Nombre completo, como está en la cédula', 'Número de cédula', 'Fecha de nacimiento', 'Fecha de expedición de la cédula', 'Correo electrónico', 'Dos números de teléfono'])
        + texto('Debajo de esta guía, en la página, tienes el mensaje listo para copiar.', 'nota'),
      titulo('Las fotos', 'Dependen del operador.')
        + tabla(['Operador', 'Qué adjuntas'], [['Tigo, ETB y Movistar', 'La cédula por ambas caras y el cliente sosteniéndola'], ['Claro', 'No pide fotos']])
        + casillas('Que se vean bien', ['Completas, sin cortar las esquinas.', 'Sin reflejos ni sombras.', 'Con los números legibles.']),
      titulo('Digita la venta')
        + pasos([['Abre el plan que aceptó', 'Con el mismo operador y el mismo estrato.'], ['Pulsa «Digitar venta»', 'Se abre el formulario oficial.'], ['Complétalo y adjunta las fotos', 'Revisa cada dato antes de enviarlo.']])
        + boton('Ir a los planes', '/categoria/telecomunicaciones')
        + aviso('No prometas la fecha', 'El día de la instalación lo confirma el operador.'),
      titulo('Lo que sigue lo hacemos nosotros')
        + pasos([['Validación', 'Revisamos la información con el operador.'], ['Agendamiento', 'Te contamos el día de la instalación.'], ['Instalación', 'Te avisamos si el técnico va en camino, si empezó o si hubo un problema.'], ['Instalado', 'Queda registrada tu comisión.']], 'a')
        + semanas(VIERNES),
      titulo('Después de instalar', 'Tu cliente tiene 30 días de soporte con nosotros. Escríbenos si:')
        + lista(['Se le fue el internet. Revisamos si hay fallas en la zona.', 'No puede entrar a su cuenta del operador o ver la factura.', 'Quiere activar lo que trae su plan, como una plataforma de streaming.'])
        + casillas('Antes de prometer', ['La cobertura está confirmada.', 'El cliente sabe si su plan es solo internet, o también televisión y telefonía.', 'Sabe qué documentos le van a pedir.']),
      cierre('Tu próxima venta empieza por una dirección', 'Pídela completa y escríbenos: te decimos qué operadores llegan y cuál plan le sirve.', ESCRIBENOS, ['Ver los planes', '/categoria/telecomunicaciones']),
    ],
  },
  {
    archivo: 'servicios-financieros', titulo: 'Vender créditos y servicios financieros', bajada: 'A quién le sirve, cómo se valida el cupo y la regla que nunca se rompe.', figura: 'coin',
    hojas: [
      titulo('Conoce a tu cliente', 'Antes de hablar de montos, pregunta en qué trabaja y para qué necesita el dinero.')
        + fichas(['Trabaja con el Estado', 'Es nuestro fuerte. Se estudia aunque esté reportado.'], ['Es independiente y declara renta', 'Crédito con las entidades aliadas, con su declaración.'], ['No declara renta', 'Crédito digital con Banco de Bogotá, de respuesta inmediata.']),
      titulo('Qué le puedes ofrecer')
        + lista([['Libranza', 'la cuota se descuenta de la nómina o la pensión.'], ['Compra de cartera', 'junta sus deudas en una sola.'], ['Libre inversión', 'para lo que necesite.'], ['Vehículo y vivienda', 'crédito vehicular e hipotecario.']])
        + texto('Trabajamos con cerca de 20 entidades, entre ellas BBVA, Banco de Bogotá, Pichincha y AV Villas.', 'pago')
        + boton('Ver las entidades', '/categoria/servicios-financieros'),
      titulo('Valida el cupo', 'Entra a la página de la entidad que le sirve a tu cliente.')
        + captura('banco', [['Validar cupo', 'abre el formulario con los datos del cliente.'], ['Consultar por chat', 'si tienes una duda antes de enviarlo.']]),
      titulo('De la solicitud a la respuesta')
        + pasos([['Envías el formulario', 'Con los datos completos.'], ['Nosotros lo gestionamos', 'Consultamos con las entidades.'], ['Recibes el resultado', 'De 30 minutos a 24 horas, en un PDF.'], ['El cliente decide', 'Si acepta, firma digital o en la oficina.']])
        + lista(['Cuánto cupo le aprueban.', 'A cuántas cuotas.', 'La tasa de interés.', 'Los requisitos para continuar.'], 'Qué trae el PDF'),
      titulo('Cuánto ganas', 'La mayoría de las entidades paga $10.000 por cada millón desembolsado.')
        + tabla(['Le desembolsan', 'Tu comisión'], [['$5.000.000', '$50.000'], ['$10.000.000', '$100.000'], ['$20.000.000', '$200.000']], 'dinero')
        + texto('Algunas pagan más o menos. El valor exacto está en los detalles de cada entidad.', 'nota')
        + semanas(VIERNES),
      aviso('$0 por adelantado', 'Al cliente no se le cobra nada: ni por el estudio, ni por el trámite, ni un porcentaje del desembolso. Hacerlo es fraude.', true)
        + lista([['No prometas un cupo', 'lo define la entidad.'], ['No prometas una tasa', 'depende del cliente.'], ['No pidas claves ni códigos', 'del banco o del celular.']])
        + chat([['ellos', '¿Tengo que pagar algo para que me lo estudien?'], ['yo', 'Nada. El estudio no tiene costo. Si alguien te pide dinero a nombre nuestro, no pagues y avísame.']]),
      cierre('Dos preguntas y empiezas', '¿En qué trabajas? ¿Para qué necesitas el crédito? Con eso ya sabes qué ofrecerle.', ['Ver las entidades', '/categoria/servicios-financieros'], ESCRIBENOS),
    ],
  },
  {
    archivo: 'servicios-digitales', titulo: 'Vender servicios digitales sin reclamos', bajada: 'Qué recibe el cliente en cada modalidad, cuánto ganas y qué revisar antes de entregar.', figura: 'screen',
    hojas: [
      titulo('Las cuatro modalidades', 'El nombre del producto dice cuál es. Explícala antes de cobrar.')
        + fichas(['Pantalla', 'Acceso para un solo dispositivo. Es la más económica.', 'No cambies la clave ni toques otros perfiles.'], ['Cuenta completa', 'Toda la cuenta por el plazo que eligió.', 'Es tuya hasta el último día.'], ['En su correo', 'Se activa en la cuenta del cliente.', 'Escríbeme tu correo exacto.'], ['Código o licencia', 'Una clave que él mismo activa.', 'Sigue las instrucciones.']),
      titulo('Lo que ves en cada servicio')
        + captura('cuenta', [['El valor base', 'es lo que nos envías a nosotros.'], ['El plazo', 'lo escoge tu cliente.'], ['Consultar por chat', 'nos envía el mensaje ya escrito.']], 286),
      titulo('De la consulta a la entrega')
        + pasos([['Envía el mensaje tal cual', 'Lleva un código para ubicar tu consulta.'], ['Espera la confirmación', 'De que está disponible y al mismo precio.'], ['Cobra tu precio', 'Quédate con tu ganancia y envíanos el valor base.'], ['Entrega el acceso', 'Te llega en máximo 5 minutos después de confirmar el pago.'], ['Anota cuándo vence', 'Y escríbele unos días antes: renovar es más fácil que vender de nuevo.']]),
      titulo('Cuánto ganas', 'Lo que cobres por encima del valor base es tuyo, y lo recibes de una vez.')
        + barra('Ejemplo: vendes en $10.000 una cuenta de 30 días', ['Valor base', 4000], ['Tu ganancia', 6000])
        + tabla(['Plazo', 'Valor base', 'Cada 30 días'], [['30 días', '$4.000', '$4.000'], ['90 días', '$10.000', '$3.333'], ['365 días', '$37.000', '$3.041']], 'dinero')
        + texto('Ofrece también el plazo largo: a tu cliente le sale mejor y tú vendes más.')
        + texto('Valores de una pantalla de Prime Video el 29 de diciembre de 2026. El vigente está en la página.', 'nota'),
      titulo('Qué cubre y qué no')
        + fichas(['Sí incluye', 'Acceso, garantía y soporte durante todo el plazo, según la ficha. Atención todos los días, también festivos.'], ['No incluye', 'Devolución por una compra equivocada, cambiar claves en pantallas compartidas ni extras que la ficha excluye.'])
        + casillas('Antes de entregar', ['El cliente sabe qué incluye y qué no.', 'Sabe por cuántos días es.', 'Si es un combo, sabe cuáles plataformas trae.', 'Si va en su correo, lo revisaste letra por letra.']),
      cierre('Busca el servicio que te pidieron', 'Escoge el plazo, confirma por chat y ponle tu precio.', ['Ver servicios digitales', '/categoria/servicios-digitales'], ESCRIBENOS),
    ],
  },
  {
    archivo: 'videojuegos', titulo: 'Vender videojuegos', bajada: 'Cuenta principal o secundaria, y qué preguntar antes de cobrar.', figura: 'pad',
    hojas: [
      titulo('Principal o secundaria', 'Es lo primero que se aclara. El juego es el mismo; cambia desde dónde se juega.')
        + tabla(['', 'Principal', 'Secundaria'], [['Juega desde', 'Su propio perfil', 'El usuario que le entregamos'], ['Sus avances', 'Quedan en su perfil', 'Quedan en ese usuario'], ['Precio', 'Más alto', 'Más económico']])
        + chat([['ellos', '¿Cuál es la diferencia? Una vale menos.'], ['yo', 'Con la principal juegas desde tu perfil. Con la secundaria entras con el usuario que te entrego, y por eso cuesta menos. ¿En qué consola juegas?']]),
      titulo('Lo que ves en cada juego')
        + captura('juego', [['Escoge la cuenta', 'y compara los dos precios.'], ['Consultar por chat', 'nos envía el mensaje ya escrito.']])
        + texto('El precio que ves es tu valor base. Lo que cobres de más es tu ganancia.', 'pago'),
      titulo('La venta, paso a paso')
        + pasos([['Pregunta la consola', 'PlayStation, Xbox, Nintendo o PC.'], ['Explica las dos cuentas', 'Y espera a que el cliente escoja.'], ['Confirma por chat', 'Que esté disponible y al mismo precio.'], ['Cobra y envíanos el valor base', 'La diferencia es tu ganancia.'], ['Entrega el juego', 'Te llega en máximo 15 minutos, con las indicaciones para instalarlo.']]),
      titulo('Antes de cobrar')
        + casillas(null, ['La consola es la correcta: no es lo mismo PS4 que PS5.', 'El cliente sabe si es principal o secundaria.', 'Va a seguir las indicaciones de instalación.'])
        + lista(['Ayuda para instalar y configurar.', 'Ayuda para entrar a la cuenta.', 'Orientación si algo falla.'], 'Soporte de por vida')
        + texto('Si tu cliente tiene un problema, escríbenos y lo resolvemos contigo.', 'pago'),
      cierre('¿En qué consola juegas?', 'Con esa pregunta empieza la venta. Busca el juego y compara las dos cuentas.', ['Ver los juegos', '/categoria/juegos-2'], ESCRIBENOS),
    ],
  },
  {
    archivo: 'viajes-y-turismo', titulo: 'Vender viajes y turismo', bajada: 'Los datos que necesitas para cotizar, y cómo cerrar.', figura: 'plane',
    hojas: [
      titulo('Qué puedes vender')
        + lista([['Vuelos', 'nacionales e internacionales.'], ['Hoteles y alojamiento', 'solos o con el vuelo.'], ['Paquetes turísticos', 'con todo organizado.'], ['Cruceros y viajes especiales', 'para planes distintos.'], ['Tours y experiencias', 'en el destino.'], ['Seguros y asistencia', 'para viajar tranquilo.'], ['Visas y asesorías', 'para los trámites.']])
        + boton('Ver viajes y turismo', '/categoria/viajes-y-turismo'),
      titulo('Sin estos datos no hay precio', 'Pídelos todos antes de escribirnos.')
        + casillas(null, ['Ciudad de salida', 'Destino', 'Fecha de ida y de regreso, y si pueden moverse', 'Cuántos adultos y cuántos niños, con sus edades'])
        + chat([['yo', 'Hola, quiero cotizar un viaje. Salida desde Bogotá, destino Cartagena, del 1 al 5 de febrero. Son 4 adultos y 2 niños de 5 y 8 años.'], ['ellos', 'Listo. Busco opciones y te envío el PDF.']]),
      titulo('De la cotización al viaje')
        + pasos([['Envíanos los datos', 'Por chat, en un solo mensaje.'], ['Recibe el PDF', 'De 30 minutos a 2 horas, con opciones y precios.'], ['Muestra dos o tres', 'La económica y la que tú recomiendas.'], ['Cierra la que escoja', 'Los precios cambian rápido: confirma antes de cobrar.'], ['Lo acompañamos', 'Tu cliente tiene un chat exclusivo de atención para su viaje.']]),
      titulo('Cuánto ganas')
        + cifra('5%', 'del valor de cada venta confirmada.')
        + tabla(['Vendes un viaje de', 'Tu comisión'], [['$1.000.000', '$50.000'], ['$4.000.000', '$200.000'], ['$8.000.000', '$400.000']], 'dinero')
        + semanas(VIERNES)
        + texto('El cliente queda registrado con tu cédula.', 'nota'),
      cierre('¿A dónde quiere ir tu cliente?', 'Pídele la salida, el destino, las fechas y cuántos van. Con eso te cotizamos.', ESCRIBENOS, ['Ver viajes y turismo', '/categoria/viajes-y-turismo']),
    ],
  },
  {
    archivo: 'tienda', titulo: 'Vender productos sin inventario', bajada: 'Tienda: el envío, tu precio y las dos formas de cobrar.', figura: 'parcel',
    hojas: [
      titulo('Tú vendes, nosotros despachamos', 'No compras mercancía ni guardas cajas.')
        + pasos([['Escoge el producto', 'Su publicidad está en la descripción.'], ['Pide el valor del envío', 'Escríbenos con el producto, la ciudad y la dirección exacta.'], ['Haz la cuenta', 'Producto más envío es tu costo.'], ['Ponle tu precio', 'Siempre por encima de ese costo.']])
        + lista(['Tecnología, celulares y computación.', 'Hogar, electrodomésticos y herramientas.', 'Ropa, cuidado personal y familia.'], 'Qué vas a encontrar'),
      titulo('Cuida el envío', 'Va aparte y cambia según la ciudad. Si se te olvida, sale de tu ganancia.')
        + barra('Ejemplo: vendes unos audífonos en $70.000', ['Producto', 30000], ['Envío', 20000], ['Tu ganancia', 20000])
        + texto('Valores de ejemplo. El precio vigente es el de la página.', 'nota')
        + chat([['yo', 'Hola, ¿cuánto vale el envío de estos audífonos a la carrera 20 # 15-40, barrio Centro, Pereira?'], ['ellos', 'Son $20.000. ¿Lo despachamos?']]),
      titulo('Dos formas de cobrar')
        + fichas(['Pago adelantado', 'El cliente te paga a ti. Te quedas con tu ganancia y nos envías el valor del producto y el envío.'], ['Pago contra entrega', 'El cliente paga cuando recibe, y nosotros te pagamos tu ganancia.'])
        + semanas(`Contra entrega: ${VIERNES[0].toLowerCase()}${VIERNES.slice(1)}`),
      titulo('Antes de despachar')
        + casillas(null, ['El valor del envío está confirmado.', 'La dirección está completa, con barrio y ciudad.', 'Tienes el teléfono de quien recibe.', 'El cliente sabe el total y cómo va a pagar.'])
        + chat([['yo', 'Tus audífonos quedan en $70.000 con envío hasta tu casa. Puedes pagarlos ahora o cuando los recibas. ¿Cómo prefieres?']]),
      cierre('Vende sin guardar una sola caja', 'Mira la tienda, escoge un producto y pregúntanos cuánto vale el envío.', ['Ver la tienda', '/categoria/tienda'], ESCRIBENOS),
    ],
  },
];
