"use client";

import { PROJECT_STATUS, initials, timeAgo } from "../lib/format";

export function Logo({ compact = false }) {
  return (
    <span className="logo">
      <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--accent)" />
        <rect x="7" y="8" width="5" height="16" rx="2" fill="#fff" />
        <rect x="14" y="8" width="5" height="10" rx="2" fill="#fff" opacity="0.85" />
        <rect x="21" y="8" width="5" height="13" rx="2" fill="#fff" opacity="0.65" />
      </svg>
      {!compact && <span className="logo-text">CollabBoard</span>}
      {compact && <span className="logo-text">CollabBoard</span>}
    </span>
  );
}

export function Avatar({ user, size = 28 }) {
  if (!user) return null;
  return (
    <span
      className="avatar"
      title={user.name}
      style={{ background: user.avatarColor || "#c45c26", width: size, height: size, fontSize: size * 0.4, ...(user.avatarUrl ? { backgroundImage: `url(${user.avatarUrl})`, backgroundSize: "cover", color: "transparent" } : {}) }}
    >
      {initials(user.name)}
    </span>
  );
}

export function AvatarStack({ users = [], max = 3 }) {
  const shown = users.slice(0, max);
  const extra = users.length - shown.length;
  return (
    <span className="avatar-stack">
      {shown.map((u) => (
        <Avatar key={u._id} user={u} size={24} />
      ))}
      {extra > 0 && <span className="avatar more">+{extra}</span>}
    </span>
  );
}

export function StatusBadge({ status }) {
  const meta = PROJECT_STATUS[status] || PROJECT_STATUS.active;
  return <span className={`status-badge ${meta.tone}`}>{meta.label}</span>;
}

export function ProgressBar({ percent = 0, label }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label || "Progress"}>
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function StatCard({ label, value, tone = "", hint, variant = "" }) {
  return (
    <div className={`stat-card ${tone} ${variant ? `stat-card--${variant}` : ""}`.trim()}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {hint && <div className="muted">{hint}</div>}
    </div>
  );
}

export function ActivityFeed({ items }) {
  if (!items.length) return <div className="empty">No activity yet. Things your team does will show up here.</div>;
  return (
    <ul className="activity">
      {items.map((a) => (
        <li key={a._id}>
          <Avatar user={a.actor} size={24} />
          <div>
            <span>
              <strong>{a.actor?.name}</strong> {a.summary}
            </span>
            <div className="muted">{timeAgo(a.createdAt)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}


export function PageHeader({ title, description, actions }) {
  return (
    <header className="cb-page-header">
      <div>
        <h1 className="cb-page-title">{title}</h1>
        {description && <p className="cb-page-description">{description}</p>}
      </div>
      {actions && <div className="cb-page-actions">{actions}</div>}
    </header>
  );
}

export function SectionCard({ title, subtitle, actions, children, className = "", variant = "" }) {
  return (
    <section className={`cb-section-card ${variant ? `cb-section-card--${variant}` : ""} ${className}`.trim()}>
      {(title || actions) && (
        <div className="cb-section-card-header">
          <div>
            {title && <h2 className="cb-section-card-title">{title}</h2>}
            {subtitle && <p className="cb-section-card-subtitle">{subtitle}</p>}
          </div>
          {actions && <div className="cb-page-actions">{actions}</div>}
        </div>
      )}
      <div className="cb-section-card-body">{children}</div>
    </section>
  );
}

export function GradientMetricCard({ label, value, icon, meta, gradient = "blue-lavender" }) {
  const gradClass = gradient ? `grad-${gradient}` : "";
  return (
    <div className={`cb-metric-card ${gradClass}`.trim()}>
      <div className="cb-metric-top">
        <span className="cb-metric-label">{label}</span>
        {icon && <span className="cb-metric-icon" aria-hidden="true">{icon}</span>}
      </div>
      <div className="cb-metric-value">{value}</div>
      {meta && <div className="cb-metric-meta">{meta}</div>}
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", description, action, variant = "" }) {
  return (
    <div className={`cb-empty-state ${variant ? `cb-empty-state--${variant}` : ""}`.trim()}>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", description, onRetry }) {
  return (
    <div className="cb-error-state" role="alert">
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {onRetry && (
        <button type="button" className="btn btn-secondary" onClick={onRetry} style={{ marginTop: 6 }}>
          Try again
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ width = "100%", height = 16, style = {} }) {
  return <span className="cb-skeleton" style={{ width, height, ...style }} aria-hidden="true" />;
}
