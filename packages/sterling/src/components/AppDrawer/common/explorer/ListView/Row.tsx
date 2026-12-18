import { ButtonHTMLAttributes, HTMLAttributes } from 'react';

const Row = (props: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button
    type='button'
    className='group grid w-full grid-cols-[minmax(0,1fr)_auto_auto] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent focus-visible:-outline-offset-2'
    {...props}
  />
);

const RowItem = ({ className, ...rest }: HTMLAttributes<HTMLSpanElement>) => (
  <span
    className={`truncate px-1 py-1 first:pl-2 last:pr-2 text-sm group-hover:bg-accent group-hover:text-on-accent ${
      className ?? ''
    }`}
    {...rest}
  />
);

export { Row, RowItem };
