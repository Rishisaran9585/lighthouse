import React from 'react';

interface BrandWordmarkProps {
  className?: string;
}

export function BrandWordmark({ className = '' }: BrandWordmarkProps) {
  return (
    <span className={`inline-flex items-baseline whitespace-nowrap tracking-[0.01em] ${className}`}>
      <span className="font-oldenglish text-[1.12em] leading-none mr-[0.02em]">L</span>
      <span className="font-kelly">ighthouse</span>
      <span className="font-oldenglish text-[1.12em] leading-none ml-[0.02em] mr-[0.04em]">K</span>
      <span className="font-kelly">eyes</span>
    </span>
  );
}
