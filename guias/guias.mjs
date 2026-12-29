/** Lo que dice cada guía. Cada elemento de `hojas` es una hoja; las piezas (pasos, tabla, chat…) están en `piezas.mjs`. */
import { aviso, barra, casillas, chat, dos, lista, pasos, semana, tabla, texto, titulo } from './piezas.mjs';

const VIERNES = 'Lo que factures de lunes a domingo se te paga el viernes siguiente.';
const HORARIO = tabla(null, [['Lunes a viernes', '8:00 a. m. a 10:00 p. m.'], ['Sábados, domingos y festivos', '9:00 a. m. a 10:00 p. m.']]);
const DOCUMENTOS = tabla(['Operador', 'Qué adjuntas'], [['Tigo, ETB y Movistar', 'Foto de la cédula por ambas caras y foto del cliente sosteniéndola'], ['Claro', 'No pide fotografías']]);

export const GUIAS = [
  {
    archivo: 'guia-del-distribuidor', titulo: 'Guía del distribuidor', bajada: 'Qué puedes vender, cómo se hace cada venta y cuándo recibes tu dinero.', figura: 'network',
    hojas: [
      titulo('Un solo lugar para vender de todo', 'ATHENEA+ reúne telecomunicaciones, servicios digitales, créditos, videojuegos, viajes y productos físicos. Tú consigues al cliente; nosotros te respaldamos en el resto.')
        + `<div class="cero"><b>$0</b><p>Afiliarte no cuesta nada. Sin inscripción, sin matrícula y sin cuotas.</p></div>`
        + lista([['Publicidad gratis', 'pide tus piezas por chat las veces que las necesites.'], ['Acompañamiento', 'te orientamos en cada venta y resolvemos tus dudas.'], ['Capacitaciones gratis', 'videos, guías y sesiones en vivo.'], ['Comunidad', 'grupos informativos con novedades y campañas.'], ['Sin experiencia', 'te enseñamos a trabajar cada línea paso a paso.']])
        + texto('La afiliación es gratis. Cada producto tiene su propio precio y sus condiciones.', 'nota'),
      titulo('Cómo ganas', 'Hay dos formas, según lo que vendas.')
        + dos(['Tú cobras primero', 'Servicios digitales, videojuegos y productos de la tienda con pago adelantado. Le pones tu precio, te quedas con la diferencia y nos envías solo el valor base.'], ['Te pagamos la comisión', 'Telecomunicaciones, servicios financieros, viajes y productos con pago contra entrega. Se paga cada semana.'])
        + barra('Ejemplo: vendes una cuenta en $10.000', ['Valor base para ATHENEA+', 4000], ['Tu ganancia', 6000])
        + semana(VIERNES)
        + texto('Los valores son un ejemplo. El precio vigente es siempre el de la página.', 'nota'),
      titulo('Telecomunicaciones', 'Internet, televisión y telefonía para hogar y empresa, con Claro, Tigo, Movistar y ETB.', 'signal')
        + pasos([['Valida la cobertura', 'Escríbenos la dirección y revisamos los operadores.'], ['Presenta la oferta', 'Y confirma que el cliente la acepta.'], ['Pide sus datos', 'Los seis están en la guía de telecomunicaciones.'], ['Pulsa «Digitar venta»', 'Está en la página de cada plan.'], ['Adjunta los documentos', 'Fotos de la cédula y del cliente. Claro no las pide.'], ['Nosotros seguimos', 'Agendamos la instalación y te avisamos.']])
        + texto(VIERNES, 'pago'),
      titulo('Servicios financieros', 'Crédito, libranza y compra de cartera con cerca de 20 bancos aliados.', 'coin')
        + pasos([['Identifica qué necesita', 'Libre inversión, libranza, compra de cartera, vehículo o vivienda.'], ['Mira las opciones', 'Los bancos y las líneas de crédito están en la página.'], ['Llena la validación de cupo', 'Con los datos del cliente.'], ['Espera el resultado', 'De 30 minutos a 24 horas recibes un PDF con cupo, cuotas, tasa y requisitos.'], ['El cliente decide', 'Si acepta, firma digital o en la oficina del banco.']])
        + aviso('Nunca cobres por adelantado', 'Ni pidas un porcentaje del crédito: eso es fraude. Tu ganancia es solo la comisión que te paga ATHENEA+.'),
      titulo('Servicios digitales', 'Más de 400 plataformas de entretenimiento, inteligencia artificial, diseño y productividad.', 'screen')
        + pasos([['Busca el servicio', 'En el catálogo ves su precio base y los plazos.'], ['Confirma por chat', 'Que esté disponible y que el precio siga igual.'], ['Ponle tu precio', 'Lo que cobres de más es tu ganancia.'], ['Cobra y envíanos el valor base', 'A las cuentas oficiales de ATHENEA+.'], ['Entrega el acceso', 'Lo recibes en máximo 5 minutos después de confirmar el pago.']])
        + texto('La cuenta tiene garantía y soporte durante todo el plazo que compró tu cliente.', 'pago'),
      titulo('Videojuegos', 'Juegos digitales para PlayStation, Xbox, Nintendo y PC. Se venden igual que un servicio digital, y los recibes en máximo 15 minutos.', 'pad')
        + dos(['Cuenta principal', 'El cliente descarga el juego y juega desde su propio perfil.'], ['Cuenta secundaria', 'Juega desde la cuenta que le entregamos. Es más económica.'])
        + texto('Explica esta diferencia antes de cobrar. Es lo que más evita reclamos.')
        + lista([['Confirma la consola', 'no es lo mismo PS4 que PS5.'], ['Entrega las indicaciones', 'te las enviamos junto con el juego.'], ['Soporte de por vida', 'según las condiciones del servicio.']]),
      titulo('Viajes y turismo', 'Vuelos, paquetes, cruceros y planes nacionales e internacionales.', 'plane')
        + pasos([['Pregunta qué viaje quiere', 'Destino, fechas, ciudad de salida y cuántas personas van.'], ['Escríbenos', 'Con esos cuatro datos buscamos opciones.'], ['Recibe la cotización', 'De 30 minutos a 2 horas te enviamos un PDF con precios.'], ['Presenta las opciones', 'Y cierra la que el cliente escoja.'], ['Lo acompañamos', 'Tu cliente tiene un WhatsApp exclusivo de atención para su viaje.']])
        + texto('El cliente queda registrado con tu cédula, para reconocerte futuras comisiones según las condiciones.', 'pago'),
      titulo('Tienda y dropshipping', 'Productos físicos que vendes sin tener inventario. Nosotros los despachamos.', 'parcel')
        + pasos([['Elige el producto', 'La publicidad para promocionarlo está en su descripción.'], ['Consulta el envío', 'Dinos la ciudad y la dirección. Cambia según el destino.'], ['Suma y pon tu precio', 'Producto más envío es tu costo. Vende por encima de eso.'], ['Elige cómo se cobra', 'Por adelantado, o contra entrega.']])
        + barra('Ejemplo: vendes unos audífonos en $70.000', ['Producto', 30000], ['Envío', 20000], ['Tu ganancia', 20000]),
      titulo('Para empezar hoy', 'Son tres pasos y no toman más que unos minutos.')
        + pasos([['Mira la capacitación inicial', 'Dos videos cortos en atheneaplus.com/unirme.'], ['Regístrate', 'Nombre completo, WhatsApp y número de cédula.'], ['Empieza a vender', 'Te agregamos a la base y a los grupos informativos.']])
        + dos(['¿Para qué la cédula?', 'Con ella identificamos tus ventas y tus clientes, y te pagamos lo que ganas.'], ['¿Y la cuenta bancaria?', 'Te la pedimos solo cuando vayamos a pagarte tu primera comisión.']),
      titulo('Siempre a la mano', 'Si algo no te queda claro, pregunta antes de prometerlo.')
        + HORARIO
        + casillas('Antes de cerrar cualquier venta', ['Usa siempre los formularios oficiales.', 'Verifica los datos del cliente.', 'Confirma el precio y la vigencia en la página.', 'Habla claro y con buen trato.', 'Haz seguimiento a tus ventas.', 'Participa en las campañas y las capacitaciones.'])
        + texto('Escríbenos desde el botón «Escríbenos» de atheneaplus.com. Ahí están siempre las líneas oficiales.', 'pago'),
    ],
  },
  {
    archivo: 'telecomunicaciones', titulo: 'Vender internet, televisión y telefonía', bajada: 'Cobertura, datos, documentos y qué pasa después de digitar.', figura: 'signal',
    hojas: [
      titulo('Primero la cobertura', 'Nunca prometas un plan ni un precio antes de saber si llega a esa dirección. Escríbenos con estos datos y revisamos todos los operadores.')
        + lista([['Dirección exacta', 'con torre y apartamento, si aplica.'], ['Barrio y ciudad', 'hay direcciones que se repiten en varios barrios.'], ['Estrato', 'cambia los planes disponibles.'], ['Hogar o empresa', 'los planes y los requisitos son distintos.']])
        + chat([['yo', 'Hola, ¿me ayudas a validar cobertura? Calle 45 # 18-32, apto 302, barrio Laureles, Medellín. Estrato 4, para hogar.'], ['ellos', 'Con gusto. Reviso todos los operadores y te confirmo cuáles tienen red ahí.']])
        + texto('La dirección del ejemplo es inventada.', 'nota'),
      titulo('Los datos del cliente', 'Con el plan aceptado, pídelos todos de una vez. Un dato mal escrito devuelve la venta.')
        + casillas(null, ['Nombre completo, como está en la cédula', 'Número de cédula', 'Fecha de nacimiento', 'Fecha de expedición de la cédula', 'Correo electrónico', 'Dos números de teléfono'])
        + DOCUMENTOS
        + texto('Las fotos deben verse completas, sin reflejos y con los números legibles.', 'nota'),
      titulo('Digita la venta')
        + pasos([['Abre el plan en la página', 'El que aceptó el cliente, con el mismo operador.'], ['Pulsa «Digitar venta»', 'Se abre el formulario oficial.'], ['Complétalo y adjunta', 'Revisa cada dato antes de enviarlo.']])
        + titulo('Lo que sigue lo hacemos nosotros', null, null, 3)
        + pasos([['Validación', 'Revisamos la información con el operador.'], ['Agendamiento', 'Te contamos el día de la instalación.'], ['Instalación', 'Te avisamos si el técnico va en camino, si ya empezó o si hubo algún problema.'], ['Instalado', 'Queda registrada tu comisión.']], 'a')
        + texto(VIERNES, 'pago'),
      titulo('Después de instalar', 'Tu cliente tiene 30 días de soporte con nosotros. Escríbenos si necesita ayuda con:')
        + lista(['Se le fue el internet: revisamos si hay fallas en la zona.', 'No puede entrar a su cuenta del operador o ver la factura.', 'Quiere activar los servicios que trae su plan, como una plataforma de streaming.'])
        + casillas('Repasa antes de prometer', ['La cobertura está confirmada.', 'El cliente sabe si su plan es solo internet, o también televisión y telefonía.', 'Sabe qué documentos le va a pedir su operador.', 'Tiene claro que la fecha de instalación la confirma el operador.']),
    ],
  },
  {
    archivo: 'servicios-financieros', titulo: 'Vender créditos y servicios financieros', bajada: 'A quién le sirve, cómo se valida el cupo y la regla que nunca se rompe.', figura: 'coin',
    hojas: [
      titulo('Conoce a tu cliente', 'Antes de hablar de montos, pregunta en qué trabaja y para qué necesita el dinero.')
        + tabla(['Tu cliente', 'Qué le puedes ofrecer'], [['Trabaja con el Estado', 'Es nuestro fuerte. Se estudia aunque esté reportado.'], ['Independiente que declara renta', 'Crédito con los bancos aliados, con su declaración.'], ['No declara renta', 'Crédito digital con Banco de Bogotá, de respuesta inmediata.']])
        + lista([['Libranza', 'la cuota se descuenta de la nómina.'], ['Compra de cartera', 'junta sus deudas en una sola.'], ['Libre inversión', 'para lo que necesite.'], ['Vehículo y vivienda', 'crédito vehicular e hipotecario.']])
        + texto('Trabajamos con cerca de 20 bancos, entre ellos BBVA, Bancolombia, Davivienda y Banco de Bogotá.', 'nota'),
      titulo('De la solicitud a la respuesta')
        + pasos([['Elige el banco o la línea', 'Revisa en la página los requisitos de cada oferta.'], ['Pulsa «Validar cupo»', 'Y llena el formulario con los datos del cliente.'], ['Nosotros lo gestionamos', 'Consultamos con los bancos.'], ['Recibes el resultado', 'En 30 minutos a 24 horas.'], ['El cliente acepta', 'Sigue con la documentación, digital o en la oficina del banco.']])
        + titulo('Qué trae el PDF del resultado', null, null, 3)
        + lista(['Cuánto cupo le aprueba cada banco.', 'A cuántas cuotas.', 'La tasa de interés.', 'Los requisitos para continuar.'])
        + texto(VIERNES, 'pago'),
      aviso('$0 por adelantado', 'Al cliente no se le cobra nada: ni por el estudio, ni por el trámite, ni un porcentaje del desembolso. Hacerlo es fraude.', true)
        + titulo('Cómo ganas', 'Solo con la comisión que te paga ATHENEA+ cuando la venta se cierra.', null, 3)
        + lista([['No prometas un cupo', 'lo define el banco después del estudio.'], ['No prometas una tasa', 'depende del perfil del cliente.'], ['No pidas claves ni códigos', 'del banco, de la tarjeta o del celular.']])
        + chat([['ellos', '¿Tengo que pagar algo para que me lo estudien?'], ['yo', 'Nada. El estudio no tiene costo y nunca te vamos a pedir dinero por adelantado. Si alguien te lo pide a nombre nuestro, no pagues y avísame.']]),
    ],
  },
  {
    archivo: 'servicios-digitales', titulo: 'Vender servicios digitales sin reclamos', bajada: 'Qué recibe el cliente en cada modalidad, cuánto ganas y qué revisar antes de entregar.', figura: 'screen',
    hojas: [
      titulo('Las cuatro modalidades', 'El nombre del producto dice cuál es. Explícala siempre antes de cobrar.')
        + tabla(['Modalidad', 'Qué recibe el cliente', 'Dile esto'], [['Pantalla', 'Acceso para un solo dispositivo. Es la más económica.', 'No cambies la clave ni toques otros perfiles.'], ['Cuenta completa', 'Acceso a toda la cuenta por el plazo que eligió.', 'Es tuya hasta el último día del plazo.'], ['En su correo', 'Se activa en la cuenta personal del cliente.', 'Escríbeme tu correo exacto.'], ['Código o licencia', 'Una clave que él mismo activa.', 'Sigue las instrucciones de la ficha.']])
        + texto('Un combo reúne de 2 a 5 plataformas en una sola compra. Confirma cuáles trae y por cuántos días.'),
      titulo('De la consulta a la entrega')
        + pasos([['Abre la ficha', 'Elige el plazo y la cantidad.'], ['Pulsa «Consultar por chat»', 'El mensaje sale escrito, con un código para ubicar tu consulta. Envíalo tal cual.'], ['Espera la confirmación', 'Disponibilidad y precio base vigente.'], ['Cobra tu precio', 'Quédate con tu ganancia y envíanos el valor base.'], ['Entrega', 'Recibes el acceso en máximo 5 minutos después de confirmar el pago.']])
        + barra('Ejemplo: vendes en $15.000 una cuenta de 30 días', ['Valor base', 9000], ['Tu ganancia', 6000])
        + texto('Valores de ejemplo. Confirma el precio vigente en la página.', 'nota'),
      titulo('Qué cubre y qué no')
        + dos(['Sí incluye', 'Acceso durante todo el plazo. Garantía y soporte según la ficha. Atención todos los días, también festivos.'], ['No incluye', 'Devolución por una compra equivocada. Cambiar claves en pantallas compartidas. Extras que la ficha excluye, como canales deportivos.'])
        + casillas('Antes de entregar', ['Leíste la modalidad exacta en la ficha.', 'El cliente sabe qué incluye y qué no.', 'Sabe por cuántos días es.', 'Si va en su correo, lo revisaste letra por letra.', 'Conoce las reglas de uso y los horarios de soporte.'])
        + texto('Anota la fecha de vencimiento y escríbele unos días antes. Renovar es más fácil que vender de nuevo.', 'pago'),
    ],
  },
  {
    archivo: 'videojuegos', titulo: 'Vender videojuegos', bajada: 'Cuenta principal o secundaria, y qué preguntar antes de cobrar.', figura: 'pad',
    hojas: [
      titulo('Principal o secundaria', 'Es lo primero que se aclara. El juego es el mismo; cambia desde dónde se juega.')
        + tabla(['', 'Principal', 'Secundaria'], [['Desde dónde juega', 'Su propio perfil', 'La cuenta que le entregamos'], ['Avances y trofeos', 'Quedan en su perfil', 'Quedan en esa cuenta'], ['Precio', 'Más alto', 'Más económico'], ['Ideal para', 'Quien juega siempre en su consola', 'Quien busca gastar menos']])
        + chat([['ellos', '¿Cuál es la diferencia? Una vale menos.'], ['yo', 'Con la principal juegas desde tu perfil y tus avances quedan ahí. Con la secundaria entras con la cuenta que te entrego, y por eso cuesta menos. ¿En qué consola juegas?']]),
      titulo('La venta, paso a paso')
        + pasos([['Pregunta la consola', 'PlayStation, Xbox, Nintendo o PC.'], ['Busca el juego', 'En el catálogo, con su precio base.'], ['Explica la modalidad', 'Y espera a que el cliente la escoja.'], ['Confirma por chat', 'Disponibilidad y precio vigente.'], ['Cobra y envíanos el valor base', 'La diferencia es tu ganancia.'], ['Entrega el juego', 'Te llega en máximo 15 minutos, con indicaciones.']])
        + casillas('Antes de cobrar', ['La consola es la correcta: no es lo mismo PS4 que PS5.', 'El cliente sabe si es principal o secundaria.', 'Va a seguir las indicaciones de instalación.'])
        + texto('Soporte de por vida, según las condiciones del servicio.', 'pago'),
    ],
  },
  {
    archivo: 'viajes-y-turismo', titulo: 'Vender viajes y turismo', bajada: 'Los cuatro datos que necesitas para cotizar, y cómo cerrar.', figura: 'plane',
    hojas: [
      titulo('Cuatro datos y cotizamos', 'Vuelos, paquetes vacacionales, cruceros y viajes nacionales o internacionales. Sin estos datos no hay precio real.')
        + lista([['Destino', 'la ciudad, el país o el tipo de viaje.'], ['Fechas', 'de ida y de regreso, y si pueden moverse.'], ['Ciudad de salida', 'desde dónde viajan.'], ['Personas', 'cuántas van y si hay menores de edad.']])
        + chat([['yo', 'Hola, quiero cotizar un viaje a Santa Marta. Somos 8 personas, del 1 al 5 de enero, saliendo desde Bogotá. Todos mayores de edad.'], ['ellos', 'Listo. Busco opciones y te envío el PDF.']])
        + texto('Entre más exactas las fechas, más parecido el precio al que va a pagar tu cliente.', 'nota'),
      titulo('De la cotización al viaje')
        + pasos([['Envíanos los datos', 'Por chat, en un solo mensaje.'], ['Recibe el PDF', 'De 30 minutos a 2 horas, con opciones y precios.'], ['Muestra dos o tres', 'La económica, la que recomiendas y, si la pidió, la más completa.'], ['Cierra la que escoja', 'Los precios de viaje cambian rápido: confirma antes de cobrar.'], ['Lo acompañamos', 'Tu cliente recibe atención en un WhatsApp exclusivo para su viaje.']])
        + texto('El cliente queda registrado con tu cédula, para reconocerte futuras comisiones según las condiciones.')
        + texto(VIERNES, 'pago'),
    ],
  },
  {
    archivo: 'tienda-y-dropshipping', titulo: 'Vender productos sin inventario', bajada: 'Tienda y dropshipping: el envío, tu precio y las dos formas de cobrar.', figura: 'parcel',
    hojas: [
      titulo('Tú vendes, nosotros despachamos', 'No compras mercancía ni guardas cajas. Solo cuida una cuenta: el envío va aparte y cambia según la ciudad.')
        + pasos([['Escoge el producto', 'En su descripción está la publicidad para descargar.'], ['Pide el valor del envío', 'Escríbenos con el producto, la ciudad y la dirección exacta.'], ['Haz la cuenta', 'Producto más envío es tu costo.'], ['Ponle tu precio', 'Siempre por encima de ese costo.']])
        + barra('Ejemplo: vendes unos audífonos en $70.000', ['Producto', 30000], ['Envío', 20000], ['Tu ganancia', 20000])
        + texto('Valores de ejemplo. El precio vigente es el de la página.', 'nota'),
      titulo('Dos formas de cobrar')
        + dos(['Pago adelantado', 'El cliente te paga a ti. Te quedas con tu ganancia en ese momento y nos envías el valor del producto y el envío.'], ['Pago contra entrega', 'El cliente paga cuando recibe. Nosotros te pagamos tu ganancia el viernes siguiente.'])
        + semana(VIERNES)
        + casillas('Antes de despachar', ['El valor del envío está confirmado.', 'La dirección está completa, con barrio y ciudad.', 'Tienes el teléfono de quien recibe.', 'El cliente sabe el total y cómo va a pagar.']),
    ],
  },
];
