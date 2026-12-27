import { notFound } from 'next/navigation';

/** Cualquier dirección desconocida muestra el 404 con el menú del sitio. */
export default function Unknown() { notFound(); }
