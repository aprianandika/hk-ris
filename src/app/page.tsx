import { redirect } from 'next/navigation';
import { currentSession, HOME } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const user = await currentSession().catch(() => undefined);
  if (!user) redirect('/login');
  if (user.mustChangePassword) redirect('/akun/password');
  redirect(HOME[user.role]);
}
