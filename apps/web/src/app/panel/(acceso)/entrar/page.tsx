import { LoginForm } from '@/components/login';

export const metadata = { title: 'Entrar al panel' };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { volver, listo } = await searchParams;
  // Solo rutas del panel: un enlace manipulado no puede llevar a otro sitio
  const back = typeof volver === 'string' && /^\/panel(\/(?!\/)|\?|$)/.test(volver) ? volver : '/panel';
  return <LoginForm back={back} notice={listo === undefined ? undefined : 'Contraseña guardada. Ya puedes entrar.'} />;
}
