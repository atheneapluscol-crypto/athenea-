'use client';
import { useLayoutEffect, useRef, type ComponentProps } from 'react';

/** Una fila que se desliza. Al abrir la página, lo elegido queda en el centro: nadie tiene que buscar dónde está. */
export function Rail(props: ComponentProps<'ul'>) {
  const row = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const box = row.current!, on = box.querySelector('[aria-current]')?.getBoundingClientRect(), all = box.getBoundingClientRect();
    if (on) box.scrollLeft += on.left - all.left - (all.width - on.width) / 2;
  }, []);
  return <ul ref={row} {...props} />;
}
