import type { SVGProps } from 'react';

export const Icons = {
  logo: (props: SVGProps<SVGSVGElement>) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M19.5 5H9a4 4 0 0 0-4 4v6a4 4 0 0 0 4 4h10.5" />
      <path d="M12 9.5h5" />
      <path d="M12 14.5h5" />
    </svg>
  ),
};
