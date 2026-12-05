import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Sharp, minimalist inline SVG logo:
 * Blue rounded ID card with a clean portrait + lines mark and a crisp "1" page badge.
 * Contains zero tiny unreadable text.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 36, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    {/* Primary Blue Rounded Base */}
    <rect width="40" height="40" rx="10" fill="#2563EB" />

    {/* Inner ID Card Frame (Subtle Rounded Card) */}
    <rect
      x="6"
      y="10"
      width="24"
      height="20"
      rx="3.5"
      fill="#FFFFFF"
      fillOpacity="0.16"
      stroke="#FFFFFF"
      strokeWidth="1.75"
    />

    {/* Portrait Avatar Silhouette (Left of ID Card) */}
    <circle cx="13" cy="17.5" r="2.6" fill="#FFFFFF" />
    <path
      d="M9.4 24.5C9.4 22.5 11 21.2 13 21.2C15 21.2 16.6 22.5 16.6 24.5"
      stroke="#FFFFFF"
      strokeWidth="1.75"
      strokeLinecap="round"
    />

    {/* Two Crisp Detail Lines (Right of ID Card) */}
    <line
      x1="19.5"
      y1="17"
      x2="26"
      y2="17"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <line
      x1="19.5"
      y1="21.5"
      x2="24.2"
      y2="21.5"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeOpacity="0.85"
    />

    {/* Clean Corner Page Badge with Sharp Geometric "1" */}
    <rect
      x="22"
      y="4"
      width="14"
      height="15"
      rx="3.5"
      fill="#FFFFFF"
      stroke="#2563EB"
      strokeWidth="1.5"
    />
    <path
      d="M27.3 9.2L29.3 7.6V15.4M27.5 15.4H31.1"
      stroke="#2563EB"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface BrandLockupProps {
  size?: number;
  textClassName?: string;
}

export const BrandLockup: React.FC<BrandLockupProps> = ({
  size = 36,
  textClassName = 'text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-white',
}) => (
  <span className="inline-flex items-center gap-2 sm:gap-2.5 min-w-0 max-w-[150px] xs:max-w-[200px] sm:max-w-none shrink">
    <BrandLogo size={size} className="shrink-0" />
    <span className={`${textClassName} leading-tight truncate`}>
      <span className="hidden sm:inline">ID Card in 1 Page - PDF Tool</span>
      <span className="sm:hidden font-bold">ID Card PDF</span>
    </span>
  </span>
);

export default BrandLogo;
