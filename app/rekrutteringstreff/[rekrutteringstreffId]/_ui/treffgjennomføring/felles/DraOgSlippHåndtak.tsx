'use client';

import { cn } from '@/lib/utils';
import { DragHorizontalIcon, DragVerticalIcon } from '@navikt/aksel-icons';
import type { DragEventHandler, FC, ReactNode } from 'react';

interface Props {
  deaktivert?: boolean;
  onDragStart: DragEventHandler<HTMLSpanElement>;
  onDragEnd: DragEventHandler<HTMLSpanElement>;
  horisontalIkonRetning?: boolean;
  children?: ReactNode;
  className?: string;
}

const DraOgSlippHåndtak: FC<Props> = ({
  deaktivert = false,
  onDragStart,
  onDragEnd,
  horisontalIkonRetning = false,
  children,
  className,
}) => (
  <span
    draggable={!deaktivert}
    onDragStart={onDragStart}
    onDragEnd={onDragEnd}
    className={cn(
      'inline-flex shrink-0 items-center select-none',
      children && 'min-w-0 flex-1',
      deaktivert ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing',
      className,
    )}
  >
    <span
      aria-hidden
      className='inline-flex size-6 shrink-0 items-center justify-center'
    >
      {horisontalIkonRetning ? (
        <DragHorizontalIcon fontSize={'1.5rem'} aria-hidden />
      ) : (
        <DragVerticalIcon fontSize={'1.5rem'} aria-hidden />
      )}
    </span>
    {children}
  </span>
);

export default DraOgSlippHåndtak;
