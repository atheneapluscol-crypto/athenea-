-- La guía interactiva que lleva cada pieza, por el nombre con el que está en apps/web/src/guides
ALTER TABLE "lessons" ADD COLUMN "guide" TEXT;

-- Las que ya están publicadas toman la suya. El PDF y el texto de antes no se borran: si en el panel se quita la guía, vuelven
UPDATE "lessons" l SET "guide" = g.guide, "duration_seconds" = CASE WHEN l."video_id" IS NULL THEN 180 ELSE l."duration_seconds" END
FROM (VALUES
  ('empieza-con-athenea', 'Cómo se vende en cada línea', 'distribuidor'),
  ('aprende-a-vender', 'Qué responder cuando el cliente duda', 'dudas'),
  ('guias-por-linea', 'Vender internet, televisión y telefonía', 'telecomunicaciones'),
  ('guias-por-linea', 'Vender créditos y servicios financieros', 'financieros'),
  ('guias-por-linea', 'Vender servicios digitales sin reclamos', 'digitales'),
  ('guias-por-linea', 'Vender videojuegos', 'videojuegos'),
  ('guias-por-linea', 'Vender viajes y turismo', 'viajes'),
  ('guias-por-linea', 'Vender productos sin inventario', 'tienda')
) AS g(course, title, guide), "courses" c
WHERE c."slug" = g.course AND l."course_id" = c."id" AND l."title" = g.title;

UPDATE "courses" SET "description" = 'Una guía por cada línea para practicar, hacer tus cuentas y copiar mensajes listos mientras hablas con el cliente.'
WHERE "slug" = 'guias-por-linea' AND "description" = 'Una guía corta por cada línea, para leerla antes de vender o tenerla a la mano con el cliente. Cada una trae mensajes listos para copiar.';
