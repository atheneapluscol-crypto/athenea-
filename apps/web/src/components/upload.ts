import { UploadInput } from '@athenea/contracts';
import { api } from '@/lib/api';

/** Sube el archivo directo al almacenamiento, sin pasar por la API, y devuelve su enlace. */
export async function uploadFile(file: File, wrong = 'Usa una imagen JPG, PNG, WebP o AVIF de máximo 10 MB'): Promise<string> {
  const input = UploadInput.safeParse({ contentType: file.type, size: file.size });
  if (!input.success) throw new Error(wrong);
  const target = await api<{ uploadUrl: string; publicUrl: string; headers: Record<string, string> }>('/admin/media/uploads', { method: 'POST', body: input.data });
  const res = await fetch(target.uploadUrl, { method: 'PUT', body: file, headers: target.headers }).catch(() => undefined);
  if (!res?.ok) throw new Error('No se pudo subir el archivo. Intenta de nuevo.');
  return target.publicUrl;
}
