import React from 'react';

// Card component
export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: string | React.ReactNode;
  icon?: string;
  iconColorClass?: string;
  rightHeaderAction?: React.ReactNode;
  noPadding?: boolean;
}

export const Card: React.FC<CardProps> = ({
  title,
  icon,
  iconColorClass = 'text-primary',
  rightHeaderAction,
  noPadding = false,
  children,
  className = '',
  ...props
}) => {
  return (
    <div
      className={`bg-surface-container-lowest rounded-[16px] shadow-[0_1px_3px_rgba(0,0,0,0.05)] border border-outline-variant/30 transition-all hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col ${className}`}
      {...props}
    >
      {(title || icon || rightHeaderAction) && (
        <div className="px-lg py-md border-b border-outline-variant/20 flex justify-between items-center bg-surface-container-highest/10 shrink-0">
          <div className="flex items-center gap-sm">
            {icon && <span className={`material-symbols-outlined ${iconColorClass}`}>{icon}</span>}
            {title && typeof title === 'string' ? (
              <h3 className="font-title-md text-title-md text-on-surface">{title}</h3>
            ) : (
              title
            )}
          </div>
          {rightHeaderAction && <div>{rightHeaderAction}</div>}
        </div>
      )}
      <div className={noPadding ? 'flex-1 overflow-auto' : 'p-lg flex-1 flex flex-col justify-between'}>
        {children}
      </div>
    </div>
  );
};

// Button component
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  icon?: string;
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  icon,
  isLoading,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const baseClasses = 'flex items-center justify-center gap-sm px-md py-sm font-label-lg text-label-lg rounded-lg shadow-sm transition-all duration-200 cursor-pointer select-none active:scale-95 disabled:opacity-50 disabled:pointer-events-none';
  
  const variantClasses = {
    primary: 'bg-primary text-on-primary hover:bg-on-primary-fixed-variant border border-transparent',
    secondary: 'bg-secondary text-on-secondary hover:bg-on-secondary-fixed-variant border border-transparentDimmed',
    outline: 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low',
    danger: 'bg-error text-on-error hover:bg-on-error-container/80 border border-transparent',
    ghost: 'bg-transparent text-on-surface-variant hover:bg-surface-container hover:text-primary shadow-none',
  };

  return (
    <button
      className={`${baseClasses} ${variantClasses[variant]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
      ) : icon ? (
        <span className="material-symbols-outlined text-[18px]">{icon}</span>
      ) : null}
      {children}
    </button>
  );
};

// StatusBadge component
export interface StatusBadgeProps {
  status: string;
  label?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const normStatus = status.toLowerCase();
  
  let colorClasses = 'bg-surface-variant text-on-surface border-outline-variant/30';
  let dotClass = 'bg-outline';
  let pulse = false;

  if (
    normStatus === 'online' ||
    normStatus === 'connected' ||
    normStatus === 'synced' ||
    normStatus === 'ready' ||
    normStatus === 'valid' ||
    normStatus === 'live' ||
    normStatus === 'active' ||
    normStatus === 'sent'
  ) {
    colorClasses = 'bg-primary-container/20 text-on-primary-container border-primary-container/30';
    dotClass = 'bg-primary';
    pulse = normStatus === 'live' || normStatus === 'online';
  } else if (
    normStatus === 'pending' ||
    normStatus === 'idle' ||
    normStatus === 'pending time' ||
    normStatus === 'waiting'
  ) {
    colorClasses = 'bg-tertiary-container/30 text-on-tertiary-container border-tertiary-container/30';
    dotClass = 'bg-tertiary';
  } else if (
    normStatus === 'failed' ||
    normStatus === 'invalid' ||
    normStatus === 'offline' ||
    normStatus === 'disconnected'
  ) {
    colorClasses = 'bg-error-container/30 text-on-error-container border-error-container/30';
    dotClass = 'bg-error';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${colorClasses}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass} ${pulse ? 'animate-pulse' : ''}`}></span>
      {label || status}
    </span>
  );
};

// LoadingSpinner component
export const LoadingSpinner: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center p-xl">
      <div className="relative w-12 h-12">
        <div className="absolute top-0 left-0 w-full h-full border-4 border-primary/20 rounded-full"></div>
        <div className="absolute top-0 left-0 w-full h-full border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
      <span className="mt-md text-on-surface-variant font-label-md text-label-md">Loading components...</span>
    </div>
  );
};

// EmptyState component
interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center text-center p-lg border border-dashed border-outline-variant/50 rounded-xl bg-surface-container-low/50">
      <div className="w-12 h-12 rounded-full bg-surface-container flex items-center justify-center mb-md text-on-surface-variant">
        <span className="material-symbols-outlined text-[28px]">{icon}</span>
      </div>
      <h4 className="font-title-md text-title-md text-on-surface mb-xs">{title}</h4>
      <p className="font-body-md text-body-md text-on-surface-variant max-w-sm mb-md">{description}</p>
      {actionLabel && onAction && (
        <Button variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
