import React from 'react';
import type { ProblemSeverity, ProblemStatus, VerificationStatus } from '../../types';

export function BrandEmblem({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="#6933D3" />
      <path d="M10 14.5C10 11.462 12.462 9 15.5 9H25V13.5H15.8C15.082 13.5 14.5 14.082 14.5 14.8V21.2C14.5 21.918 15.082 22.5 15.8 22.5H25V27H15.5C12.462 27 10 24.538 10 21.5V14.5Z" fill="#FFFFFF" />
      <path d="M20 15.8L26.5 18L20 20.2L21.5 18L20 15.8Z" fill="#00AD5B" />
      <rect x="17" y="16.5" width="9" height="3" rx="1.5" fill="#00AD5B" />
    </svg>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-white border border-[#E5E7F0] rounded-xl ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight text-[#160B2E] leading-snug">
          {title}
        </h2>
        {subtitle && (
          <p className="text-sm text-[#5A5470] mt-0.5 max-w-3xl">{subtitle}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#6933D3] hover:bg-[#5824BF] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6933D3]/40 focus-visible:ring-offset-1 ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#160B2E] bg-white hover:bg-[#F7F8FC] border border-[#E5E7F0] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6933D3]/30 ${className}`}
    >
      {children}
    </button>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center bg-white border border-dashed border-[#D3D6E4] rounded-xl">
      <h3 className="text-base font-semibold text-[#160B2E]">{title}</h3>
      <p className="text-sm text-[#5A5470] mt-1.5 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function severityTextClass(severity: ProblemSeverity): string {
  if (severity === 'High') return 'text-[#B91C1C] font-medium';
  if (severity === 'Medium') return 'text-[#B45309] font-medium';
  return 'text-[#5A5470] font-medium';
}

export function statusTextClass(status: ProblemStatus | string): string {
  if (status === 'Resolved' || status === 'Approved' || status === 'Success' || status === 'Completed' || status === 'Published') {
    return 'text-[#008746] font-medium';
  }
  if (status === 'Investigating' || status === 'In Review' || status === 'Pending' || status === 'Needs Approval' || status === 'Running') {
    return 'text-[#B45309] font-medium';
  }
  if (status === 'Solution identified' || status === 'Scheduled') {
    return 'text-[#6933D3] font-medium';
  }
  if (status === 'Failure' || status === 'Failed') {
    return 'text-[#B91C1C] font-medium';
  }
  return 'text-[#5A5470] font-medium';
}

export function verificationTextClass(v: VerificationStatus): string {
  if (v === 'Verified from official documentation') return 'text-[#008746] font-medium';
  if (v === 'Needs verification') return 'text-[#B45309] font-medium';
  if (v === 'Internal assumption') return 'text-[#6933D3] font-medium';
  return 'text-[#5A5470] font-medium';
}

export function ToastBanner({
  toast,
  onClose,
}: {
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onClose: () => void;
}) {
  if (!toast) return null;
  const styles =
    toast.type === 'success'
      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
      : toast.type === 'error'
      ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
      : 'bg-[#F5F3FF] border-[#DDD6FE] text-[#3B0764]';
  return (
    <div
      role="status"
      className={`fixed bottom-5 right-5 z-50 max-w-md px-4 py-3 border rounded-lg shadow-sm flex items-center gap-3 text-sm ${styles}`}
    >
      <span className="flex-1">{toast.message}</span>
      <button
        onClick={onClose}
        className="text-xs font-medium underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  );
}
