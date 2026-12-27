'use client';
import { useParams } from 'next/navigation';
import { CategoryEditor } from '@/components/category-editor';

export default function EditCategory() { const { id } = useParams<{ id: string }>(); return <CategoryEditor key={id} id={id} />; }
