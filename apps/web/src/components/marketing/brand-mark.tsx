/** Three Kanban columns of different heights. Inherits its color from the surrounding `.mk-logo` or auth tile. */
export function BrandMark() {
  return (
    <span aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
        <rect x="3" y="4" width="5" height="16" rx="1.5" />
        <rect x="9.5" y="4" width="5" height="11" rx="1.5" />
        <rect x="16" y="4" width="5" height="14" rx="1.5" />
      </svg>
    </span>
  );
}
