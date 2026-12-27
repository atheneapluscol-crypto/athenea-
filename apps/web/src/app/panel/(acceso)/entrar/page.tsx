import { LoginForm } from '@/components/login';
import { getAuthOptions } from '@/lib/public-api';

export const metadata = { title: 'Entrar al panel' };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ google }, { volver, listo, google: problem }] = await Promise.all([getAuthOptions(), searchParams]);
  // Solo rutas del panel: un enlace manipulado no puede llevar a otro sitio
  const back = typeof volver === 'string' && /^\/panel(\/(?!\/)|\?|$)/.test(volver) ? volver : '/panel';
  return <LoginForm google={google} back={back} notice={listo === undefined ? undefined : 'Contraseña guardada. Ya puedes entrar.'} problem={typeof problem === 'string' ? problem : undefined} />;
}
