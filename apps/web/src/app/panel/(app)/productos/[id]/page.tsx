'use client';
import { useParams } from 'next/navigation';
import { ProductEditor } from '@/components/product-editor';

export default function EditProduct() { const { id } = useParams<{ id: string }>(); return <ProductEditor key={id} id={id} />; }
