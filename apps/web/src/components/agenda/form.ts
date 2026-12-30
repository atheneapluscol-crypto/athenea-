import type { AdminLiveSession } from '@athenea/contracts';
import type { Item, Slot } from '@/lib/agenda';

export interface Form extends Slot { kind: Item['kind']; title: string; weeks: number; joinUrl: string; host: string; description: string; done: boolean }
/** Lo que se está escribiendo. `full`: en la ficha completa y no en la tarjeta rápida. `at`: la hora que se tocó, si se tocó una. */
export interface Draft { id?: string; saved: Form; full: boolean; at: string | null }
export type Errors = Record<string, string>;
export type Patch = (change: Partial<Form>) => void;

export const fromItem = (item: Item): Form => {
  const base = { kind: item.kind, title: item.title, day: item.day, time: item.time, minutes: item.minutes, weeks: 1, done: false, joinUrl: '', host: '', description: '' };
  return item.kind === 'task' ? { ...base, done: item.task.done } : { ...base, joinUrl: item.session.joinUrl ?? '', host: item.session.host ?? '', description: item.session.description ?? '' };
};
/** Mover de lugar una nueva no cuenta como haber escrito algo. */
export const wrote = (form: Form, { id, saved }: Draft) => (id ? JSON.stringify(form) !== JSON.stringify(saved) : (['title', 'joinUrl', 'host', 'description'] as const).some((key) => form[key].trim() !== saved[key].trim()));
/** Las que siguen en la misma serie. */
export const later = (session: AdminLiveSession | undefined, all: AdminLiveSession[]) => (session?.seriesId ? all.filter((s) => s.seriesId === session.seriesId && s.id !== session.id && s.startsAt > session.startsAt) : []);
export const lastLink = (all: AdminLiveSession[], except?: string) => [...all].sort((a, b) => b.id.localeCompare(a.id)).find((s) => s.joinUrl && s.id !== except)?.joinUrl ?? undefined;
