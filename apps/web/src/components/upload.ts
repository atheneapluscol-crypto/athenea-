import { UploadInput } from '@athenea/contracts';
import { api } from '@/lib/api';

/** Sube el archivo y devuelve su enlace. */
export async function uploadFile(file: File, wrong = 'Usa una imagen JPG, PNG, WebP o AVIF de máximo 10 MB'): Promise<string> {
  if (!UploadInput.safeParse({ contentType: file.type, size: file.size }).success) throw new Error(wrong);
  const body = new FormData();
  body.set('file', file);
  return (await api<{ url: string }>('/admin/media/uploads', { method: 'POST', body })).url;
}
