import { LoginForm } from '@/components/login';
import { backTo } from '@/lib/back-to';

export const metadata = { title: 'Entrar al panel' };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { volver } = await searchParams;
  return <LoginForm back={backTo(volver)} />;
}
