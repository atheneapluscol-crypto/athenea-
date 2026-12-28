import { LoginForm } from '@/components/login';

export const metadata = { title: 'Entrar al panel' };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { volver } = await searchParams;
  // Solo rutas del panel: un enlace manipulado no puede llevar a otro sitio
  return <LoginForm back={typeof volver === 'string' && /^\/panel(\/(?!\/)|\?|$)/.test(volver) ? volver : '/panel'} />;
}
