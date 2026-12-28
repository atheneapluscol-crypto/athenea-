-- El formulario de un producto es un dato suyo, no un renglón de la descripción: en la página es un botón
ALTER TABLE "products" ADD COLUMN "form_url" TEXT;

-- Los que ya lo traían escrito: el enlace pasa a su campo, y sale el renglón que lo anunciaba
UPDATE "products" SET
  "form_url" = substring("description" FROM 'https://docs\.google\.com/forms/\S+'),
  "description" = NULLIF(btrim(regexp_replace("description", '(📝 FORMULARIO DE CONSULTA DE VIABILIDAD\s+)?[^\n]*:\s*https://docs\.google\.com/forms/\S+\s*', ''), E' \n'), '')
WHERE "description" ~ ':\s*https://docs\.google\.com/forms/\S+';
