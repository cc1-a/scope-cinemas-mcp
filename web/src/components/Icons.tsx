import React from 'react';

export const PebbleFlowerLogo: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 28 28"
    fill="none"
    aria-hidden="true"
  >
    {/* Top petal - Pink */}
    <ellipse cx="14" cy="7.5" rx="4.4" ry="5.6" fill="#FF6B9E" />
    {/* Right petal - Orange */}
    <ellipse cx="20.5" cy="14" rx="5.6" ry="4.4" fill="#FF8A3D" />
    {/* Bottom petal - Green */}
    <ellipse cx="14" cy="20.5" rx="4.4" ry="5.6" fill="#34D399" />
    {/* Left petal - Blue */}
    <ellipse cx="7.5" cy="14" rx="5.6" ry="4.4" fill="#60A5FA" />
    {/* Crisp dark center */}
    <circle cx="14" cy="14" r="3.1" fill="#101010" />
  </svg>
);

export const SyncravixWordmark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span className={`syncravix-wordmark ${className}`.trim()}>
    <span className="syncravix-wordmark__sync">Sync</span>
    <span className="syncravix-wordmark__ravix">ravix</span>
  </span>
);

export const SlackIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.5 15a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5Z"
      fill="#E01E5A"
    />
    <path
      d="M9 5.5a2 2 0 1 1 2-2v2H9Zm0 1a2 2 0 1 1 0 4H4a2 2 0 1 1 0-4h5Z"
      fill="#36C5F0"
    />
    <path
      d="M18.5 9a2 2 0 1 1 2 2h-2V9Zm-1 0a2 2 0 1 1-4 0V4a2 2 0 1 1 4 0v5Z"
      fill="#2EB67D"
    />
    <path
      d="M15 18.5a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5Z"
      fill="#ECB22E"
    />
  </svg>
);

export const MailIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="3.5" fill="#2F7BF6" />
    <path
      d="M5 7.5L12 13l7-5.5"
      stroke="#F5F5F5"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const IMessageIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 3.5C6.75 3.5 2.5 7.08 2.5 11.5c0 2.38 1.24 4.52 3.22 5.99-.18 1.22-.77 2.28-1.57 3.01 1.66-.1 3.31-.66 4.48-1.45 1.05.3 2.19.45 3.37.45 5.25 0 9.5-3.58 9.5-8S17.25 3.5 12 3.5Z"
      fill="#2F7BF6"
    />
  </svg>
);

/* Monochrome integration icons for "Works with" */
export const NotionIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5.2 4.6L15.4 3.8c1-.1 1.4.1 2 .6l2.4 1.7c.4.3.5.5.5.9v11.6c0 .8-.3 1.2-1.1 1.3l-11.9.7c-.7 0-1.1-.2-1.5-.7l-2.3-3c-.3-.4-.4-.7-.4-1.2V6c0-.8.4-1.3 2.1-1.4Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M8.7 16.5V9.1l1-.1 4.2 6.3V9.1l1-.1"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const LinearIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
    <path
      d="M5.5 13.5l5 5M4.5 10.2l9.3 9.3M7.5 6.8l9.7 9.7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const GoogleCalendarIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect
      x="4"
      y="4.5"
      width="16"
      height="15.5"
      rx="3"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path d="M4 9.5h16" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M9.5 14.5h1.5v3M13.5 13.5h2.2l-1.3 4"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const GitHubIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2.75a9.25 9.25 0 0 0-2.92 18.03c.46.08.63-.2.63-.44v-1.56c-2.57.56-3.11-1.24-3.11-1.24-.42-1.07-1.03-1.35-1.03-1.35-.84-.57.06-.56.06-.56.93.07 1.42.95 1.42.95.83 1.42 2.17 1.01 2.7.77.08-.6.32-1.01.59-1.24-2.05-.23-4.21-1.03-4.21-4.56 0-1.01.36-1.83.95-2.48-.1-.23-.41-1.17.09-2.44 0 0 .78-.25 2.54.95a8.87 8.87 0 0 1 4.62 0c1.76-1.2 2.54-.95 2.54-.95.5 1.27.19 2.21.09 2.44.59.65.95 1.47.95 2.48 0 3.54-2.16 4.33-4.22 4.55.33.29.63.85.63 1.72v2.54c0 .25.17.53.64.44A9.25 9.25 0 0 0 12 2.75Z"
    />
  </svg>
);

export const StripeIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect
      x="3.5"
      y="3.5"
      width="17"
      height="17"
      rx="4"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M11.6 10.6c0-.8.7-1.1 1.7-1.1 1.1 0 2 .3 2.7.7V8.1c-.8-.3-1.7-.5-2.7-.5-2.3 0-3.9 1.2-3.9 3.2 0 3.1 4.3 2.6 4.3 3.9 0 .9-.8 1.2-1.9 1.2-1.2 0-2.3-.4-3.1-.9v2.2c.9.4 2 .6 3.1.6 2.4 0 4.1-1.1 4.1-3.2 0-3.4-4.3-2.8-4.3-4Z"
      fill="currentColor"
    />
  </svg>
);

export const CloseIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M5 5l10 10M15 5L5 15"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

export const MenuIcon: React.FC<{ size?: number }> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M3.5 6.25h13M3.5 13.75h13"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

export const CopyIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <rect
      x="7"
      y="7"
      width="9.5"
      height="9.5"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5h-6A1.5 1.5 0 0 0 4 5v6A1.5 1.5 0 0 0 5.5 12.5H7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const CheckIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M4.5 10.5l3.5 3.5 7.5-8"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const FilePdfIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M5.5 2.75h6l4 4v10.5a1.25 1.25 0 0 1-1.25 1.25h-8.5a1.25 1.25 0 0 1-1.25-1.25V4A1.25 1.25 0 0 1 5.5 2.75Z"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    <path d="M11.5 2.75v4h4" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);
