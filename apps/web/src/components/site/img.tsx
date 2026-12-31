'use client';
import type { ComponentProps } from 'react';

const nothing = () => undefined;
/**
 * Una imagen que no frena el paso de una página a otra. Dentro de `<ViewTransition>` (`template.tsx`), React espera hasta 800 ms
 * a que lleguen todas las de la página nueva antes de mostrarla, menos las que alguien ya vigila con `onLoad`: por eso está, aunque no haga nada.
 * Solo para las que van con `eager`: las que esperan a estar cerca no frenan, y así no le cuestan nada a la página al despertar.
 */
export const Img = ({ alt, ...props }: ComponentProps<'img'>) => <img {...props} alt={alt} onLoad={nothing} />;
