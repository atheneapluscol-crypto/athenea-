'use client';
import { useSearchParams } from 'next/navigation';
import { CategoryEditor } from '@/components/category-editor';

export default function NewCategory() { const inside = useSearchParams().get('dentro') ?? ''; return <CategoryEditor key={inside} inside={inside} />; }
