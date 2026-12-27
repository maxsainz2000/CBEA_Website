'use client';

export interface TabItem {
  id: string;
  label: string;
}

interface PivotTabsProps {
  tabs: (string | TabItem)[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  ariaLabel?: string;
  mode?: 'navigation' | 'selection';
}

export default function PivotTabs({
  tabs,
  activeTab,
  onTabChange,
  ariaLabel = 'Semester navigation',
  mode = 'navigation',
}: PivotTabsProps) {
  // Normalize tabs to TabItem interface
  const normalizedTabs: TabItem[] = tabs.map((tab) => {
    if (typeof tab === 'string') {
      return { id: tab, label: tab };
    }
    return tab;
  });

  const shouldRenderDropdown = normalizedTabs.length > 7;

  if (shouldRenderDropdown) {
    return (
      <nav
        className="w-full"
        aria-label={ariaLabel}
        data-testid="pivot-tabs-container"
      >
        <select
          className="input-underline cursor-pointer py-xs"
          value={activeTab}
          onChange={(e) => onTabChange(e.target.value)}
          aria-label={ariaLabel}
          data-testid="pivot-select"
        >
          {normalizedTabs.map((tab) => (
            <option key={tab.id} value={tab.id}>
              {tab.label}
            </option>
          ))}
        </select>
      </nav>
    );
  }

  return (
    <nav
      className="flex items-center gap-md border-b border-outline overflow-x-auto w-full"
      aria-label={ariaLabel}
      data-testid="pivot-tabs-container"
    >
      {normalizedTabs.map((tab) => {
        const isActive = tab.id === activeTab;
        const activeAriaProps =
          mode === 'selection'
            ? { 'aria-pressed': isActive }
            : { 'aria-current': isActive ? ('page' as const) : undefined };

        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`pivot-tab${isActive ? ' pivot-tab-active' : ''}`}
            type="button"
            data-testid={`pivot-tab-${tab.id}`}
            {...activeAriaProps}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
