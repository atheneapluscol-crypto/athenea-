import type { SessionUser } from '@athenea/contracts';
import { cx } from './ui';

export const initials = (name: string) => { const words = name.trim().split(/\s+/); return ((words[0]?.[0] ?? '') + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase(); };

/** Su foto o, mientras no la ponga, sus iniciales. */
export const Avatar = ({ user, className }: { user: Pick<SessionUser, 'name' | 'photo'>; className?: string }) => (user.photo
  ? <img src={`/api${user.photo}`} alt="" className={cx('shrink-0 object-cover', className)} />
  : <span aria-hidden className={cx('grid shrink-0 place-items-center bg-brand-wash font-semibold text-brand', className)}>{initials(user.name)}</span>);
