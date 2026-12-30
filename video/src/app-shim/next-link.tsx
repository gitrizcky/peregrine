import React from 'react';

/** Stand-in for next/link: the clips have no router, so a plain anchor is enough. */
const Link = React.forwardRef<HTMLAnchorElement, React.AnchorHTMLAttributes<HTMLAnchorElement> & {href: string; prefetch?: boolean}>(
  ({prefetch: _prefetch, ...props}, ref) => <a ref={ref} {...props} />,
);
Link.displayName = 'Link';
export default Link;
