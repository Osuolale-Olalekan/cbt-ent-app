'use client'

import { forwardRef, ButtonHTMLAttributes, InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { clsx } from 'clsx'

// ─── Button ───────────────────────────────────────────────────────────────────
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'warning'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  fullWidth?: boolean
}

const btnBase = 'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500'

const btnVariants: Record<ButtonVariant, string> = {
  primary:   'bg-blue-600 hover:bg-blue-700 text-white border border-blue-600',
  secondary: 'bg-[#1e2640] hover:bg-[#252d4a] text-[#e8eaf0] border border-[#2a3350] hover:border-[#3a4a6a]',
  ghost:     'bg-transparent hover:bg-[#141929] text-[#9aa3c0] hover:text-[#e8eaf0] border border-[#2a3350]',
  danger:    'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20',
  success:   'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20',
  warning:   'bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20',
}

const btnSizes: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-base',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', loading, fullWidth, className, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      className={clsx(btnBase, btnVariants[variant], btnSizes[size], fullWidth && 'w-full', className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />}
      {children}
    </button>
  )
)
Button.displayName = 'Button'

// ─── Badge ────────────────────────────────────────────────────────────────────
type BadgeVariant = 'green' | 'red' | 'amber' | 'blue' | 'purple' | 'gray' | 'cyan'

interface BadgeProps {
  variant?: BadgeVariant
  children: React.ReactNode
  className?: string
  dot?: boolean
}

const badgeVariants: Record<BadgeVariant, string> = {
  green:  'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  red:    'bg-red-500/10 text-red-400 border border-red-500/20',
  amber:  'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  blue:   'bg-blue-500/10 text-blue-400 border border-blue-500/20',
  purple: 'bg-violet-500/10 text-violet-400 border border-violet-500/20',
  gray:   'bg-[#1e2640] text-[#6b7494] border border-[#2a3350]',
  cyan:   'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
}

export function Badge({ variant = 'gray', children, className, dot }: BadgeProps) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-semibold', badgeVariants[variant], className)}>
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full', variant === 'green' ? 'bg-emerald-400 animate-pulse-dot' : variant === 'red' ? 'bg-red-400' : 'bg-current')} />}
      {children}
    </span>
  )
}

// ─── Card ─────────────────────────────────────────────────────────────────────
interface CardProps {
  children: React.ReactNode
  className?: string
  padding?: boolean
  hover?: boolean
}

export function Card({ children, className, padding = false, hover = false }: CardProps) {
  return (
    <div className={clsx(
      'bg-[#141929] border border-[#2a3350] rounded-xl overflow-hidden',
      padding && 'p-5',
      hover && 'hover:border-[#3a4a6a] transition-colors cursor-pointer',
      className
    )}>
      {children}
    </div>
  )
}

export function CardHeader({ title, subtitle, children, className }: { title?: string; subtitle?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('px-5 py-4 border-b border-[#2a3350] flex items-center justify-between gap-3 flex-wrap', className)}>
      <div>
        {title && <h3 className="text-sm font-semibold text-[#e8eaf0]">{title}</h3>}
        {subtitle && <p className="text-xs text-[#6b7494] mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function CardBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={clsx('p-5', className)}>{children}</div>
}

// ─── Input ────────────────────────────────────────────────────────────────────
interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className, ...props }, ref) => (
    <div className="w-full">
      {label && <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">{label}</label>}
      <input
        ref={ref}
        className={clsx(
          'w-full px-3 py-2.5 bg-[#151b2e] border rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] transition-colors',
          'focus:outline-none focus:border-blue-500',
          error ? 'border-red-500/50' : 'border-[#2a3350] hover:border-[#3a4a6a]',
          className
        )}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
      {hint && !error && <p className="mt-1 text-xs text-[#6b7494]">{hint}</p>}
    </div>
  )
)
Input.displayName = 'Input'

// ─── Select ───────────────────────────────────────────────────────────────────
interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
  options: Array<{ value: string; label: string }>
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, options, className, ...props }, ref) => (
    <div className="w-full">
      {label && <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">{label}</label>}
      <select
        ref={ref}
        className={clsx(
          'w-full px-3 py-2.5 bg-[#151b2e] border rounded-lg text-[#e8eaf0] text-sm transition-colors',
          'focus:outline-none focus:border-blue-500',
          error ? 'border-red-500/50' : 'border-[#2a3350] hover:border-[#3a4a6a]',
          className
        )}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#141929]">{o.label}</option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  )
)
Select.displayName = 'Select'

// ─── Textarea ─────────────────────────────────────────────────────────────────
interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, className, ...props }, ref) => (
    <div className="w-full">
      {label && <label className="block text-xs font-semibold text-[#9aa3c0] mb-1.5">{label}</label>}
      <textarea
        ref={ref}
        className={clsx(
          'w-full px-3 py-2.5 bg-[#151b2e] border rounded-lg text-[#e8eaf0] text-sm placeholder:text-[#6b7494] transition-colors resize-none',
          'focus:outline-none focus:border-blue-500',
          error ? 'border-red-500/50' : 'border-[#2a3350] hover:border-[#3a4a6a]',
          className
        )}
        rows={4}
        {...props}
      />
      {error && <p className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  )
)
Textarea.displayName = 'Textarea'

// ─── Stat Card ────────────────────────────────────────────────────────────────
type StatColor = 'blue' | 'green' | 'amber' | 'purple' | 'red' | 'cyan'

const statColors: Record<StatColor, string> = {
  blue:   'border-t-blue-500',
  green:  'border-t-emerald-500',
  amber:  'border-t-amber-500',
  purple: 'border-t-violet-500',
  red:    'border-t-red-500',
  cyan:   'border-t-cyan-500',
}

interface StatCardProps {
  label: string
  value: string | number
  change?: string
  changeDir?: 'up' | 'down' | 'neutral'
  color?: StatColor
  icon?: React.ReactNode
}

export function StatCard({ label, value, change, changeDir = 'neutral', color = 'blue', icon }: StatCardProps) {
  return (
    <div className={clsx('bg-[#141929] border border-[#2a3350] border-t-2 rounded-xl p-5', statColors[color])}>
      <div className="flex items-start justify-between mb-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#6b7494]">{label}</p>
        {icon && <span className="text-[#6b7494]">{icon}</span>}
      </div>
      <p className="text-2xl font-bold text-[#e8eaf0] tracking-tight mb-1">{value}</p>
      {change && (
        <p className={clsx('text-xs', changeDir === 'up' ? 'text-emerald-400' : changeDir === 'down' ? 'text-red-400' : 'text-[#6b7494]')}>
          {changeDir === 'up' ? '↑' : changeDir === 'down' ? '↓' : ''} {change}
        </p>
      )}
    </div>
  )
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────
interface ProgressBarProps {
  value: number
  max?: number
  color?: string
  height?: number
  showLabel?: boolean
}

export function ProgressBar({ value, max = 100, color = '#4f7cff', height = 6, showLabel = false }: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100))
  const barColor = pct >= 70 ? '#22d3a0' : pct >= 50 ? '#f59e0b' : '#ef4444'

  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 rounded-full overflow-hidden" style={{ height, background: '#1e2640' }}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: color !== '#4f7cff' ? color : barColor }}
        />
      </div>
      {showLabel && <span className="text-xs text-[#9aa3c0] w-8 text-right">{Math.round(pct)}%</span>}
    </div>
  )
}

// ─── Loading Spinner ──────────────────────────────────────────────────────────
export function Spinner({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <div
      className={clsx('border-2 border-current border-t-transparent rounded-full animate-spin', className)}
      style={{ width: size, height: size }}
    />
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 bg-[#1e2640] rounded-xl flex items-center justify-center mb-4">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6b7494" strokeWidth="1.5">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
        </svg>
      </div>
      <p className="text-[#e8eaf0] font-semibold mb-1">{title}</p>
      {description && <p className="text-sm text-[#6b7494] mb-4 max-w-xs">{description}</p>}
      {action}
    </div>
  )
}

// ─── Modal ────────────────────────────────────────────────────────────────────
interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  width?: number
}

export function Modal({ open, onClose, title, children, width = 480 }: ModalProps) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative bg-[#141929] border border-[#2a3350] rounded-2xl shadow-2xl animate-fade-in w-full"
        style={{ maxWidth: width }}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2a3350]">
          <h2 className="text-base font-semibold text-[#e8eaf0]">{title}</h2>
          <button onClick={onClose} className="text-[#6b7494] hover:text-[#e8eaf0] transition-colors">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  )
}

// ─── Table ────────────────────────────────────────────────────────────────────
export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={clsx('w-full border-collapse', className)}>{children}</table>
    </div>
  )
}

export function Th({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={clsx('text-left px-4 py-3 text-xs font-semibold text-[#6b7494] uppercase tracking-wider bg-[#0f1320] border-b border-[#2a3350]', className)}>
      {children}
    </th>
  )
}

export function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={clsx('px-4 py-3.5 text-sm text-[#9aa3c0] border-b border-[#2a3350]', className)}>
      {children}
    </td>
  )
}

export function Tr({ children, onClick, className }: { children: React.ReactNode; onClick?: () => void; className?: string }) {
  return (
    <tr
      className={clsx('hover:bg-[#0f1320] transition-colors', onClick && 'cursor-pointer', className)}
      onClick={onClick}
    >
      {children}
    </tr>
  )
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
interface TabsProps {
  tabs: string[]
  active: string
  onChange: (tab: string) => void
  className?: string
}

export function Tabs({ tabs, active, onChange, className }: TabsProps) {
  return (
    <div className={clsx('flex gap-1 bg-[#151b2e] border border-[#2a3350] rounded-lg p-1 flex-wrap', className)}>
      {tabs.map((tab) => (
        <button
          key={tab}
          onClick={() => onChange(tab)}
          className={clsx(
            'px-3 py-1.5 rounded-md text-xs font-semibold transition-all capitalize',
            active === tab
              ? 'bg-[#141929] text-[#e8eaf0] shadow-sm'
              : 'text-[#6b7494] hover:text-[#9aa3c0]'
          )}
        >
          {tab}
        </button>
      ))}
    </div>
  )
}

// ─── Avatar ───────────────────────────────────────────────────────────────────
export function Avatar({ name, size = 36, src }: { name: string; size?: number; src?: string }) {
  const initials = name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold text-white flex-shrink-0"
      style={{
        width: size, height: size, fontSize: size * 0.35,
        background: src ? 'transparent' : 'linear-gradient(135deg, #4f7cff, #a78bfa)',
      }}
    >
      {src ? <img src={src} alt={name} className="w-full h-full object-cover rounded-full" /> : initials}
    </div>
  )
}

// ─── Toggle / Switch ──────────────────────────────────────────────────────────
interface ToggleProps {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
  disabled?: boolean
}

export function Toggle({ checked, onChange, label, disabled }: ToggleProps) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <div
        onClick={() => !disabled && onChange(!checked)}
        className={clsx(
          'relative w-9 h-5 rounded-full transition-colors duration-200',
          checked ? 'bg-blue-600' : 'bg-[#2a3350]',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        <div className={clsx(
          'absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200',
          checked ? 'translate-x-4' : 'translate-x-0.5'
        )} />
      </div>
      {label && <span className="text-sm text-[#9aa3c0]">{label}</span>}
    </label>
  )
}
