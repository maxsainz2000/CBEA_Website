import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, describe, vi } from 'vitest';
import PivotTabs from './PivotTabs';
import '@testing-library/jest-dom';

describe('PivotTabs Component', () => {
  const fiveTabs = [
    { id: '1', label: 'Tab 1' },
    { id: '2', label: 'Tab 2' },
    { id: '3', label: 'Tab 3' },
    { id: '4', label: 'Tab 4' },
    { id: '5', label: 'Tab 5' },
  ];

  const eightTabs = [
    { id: '1', label: 'Tab 1' },
    { id: '2', label: 'Tab 2' },
    { id: '3', label: 'Tab 3' },
    { id: '4', label: 'Tab 4' },
    { id: '5', label: 'Tab 5' },
    { id: '6', label: 'Tab 6' },
    { id: '7', label: 'Tab 7' },
    { id: '8', label: 'Tab 8' },
  ];

  test('renders a semantic nav landmark with native buttons and no tab roles when <= 7 items are provided', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={fiveTabs} activeTab="1" onTabChange={handleTabChange} />);

    const nav = screen.getByRole('navigation', { name: 'Semester navigation' });
    expect(nav).toBeInTheDocument();
    expect(nav.tagName).toBe('NAV');
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(5);
    buttons.forEach((button) => {
      expect(button).toHaveAttribute('type', 'button');
      expect(button).not.toHaveAttribute('role');
      expect(button).not.toHaveAttribute('aria-selected');
      expect(button).not.toHaveAttribute('tabindex');
      expect(button.className).not.toContain('focus:outline-none');
    });
    expect(screen.queryByTestId('pivot-select')).toBeNull();
  });

  test('supports a custom ariaLabel prop on the nav landmark', () => {
    const handleTabChange = vi.fn();
    render(
      <PivotTabs
        tabs={fiveTabs}
        activeTab="1"
        onTabChange={handleTabChange}
        ariaLabel="Academic term navigation"
      />
    );

    expect(
      screen.getByRole('navigation', { name: 'Academic term navigation' })
    ).toBeInTheDocument();
  });

  test('renders select dropdown inside a nav landmark when > 7 items are provided', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={eightTabs} activeTab="1" onTabChange={handleTabChange} />);

    const nav = screen.getByRole('navigation', { name: 'Semester navigation' });
    expect(nav).toBeInTheDocument();

    const select = screen.getByTestId('pivot-select');
    expect(nav).toContainElement(select);
    expect(select).toHaveAccessibleName('Semester navigation');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryAllByRole('tab')).toHaveLength(0);

    fireEvent.change(select, { target: { value: '4' } });
    expect(handleTabChange).toHaveBeenCalledWith('4');
  });

  test('applies .pivot-tab-active and aria-current="page" only to the active button', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={fiveTabs} activeTab="3" onTabChange={handleTabChange} />);

    const buttons = screen.getAllByRole('button');

    // Tab 3 is index 2
    const activeButton = buttons[2];
    expect(activeButton).toHaveClass('pivot-tab-active');
    expect(activeButton).toHaveAttribute('aria-current', 'page');
    expect(activeButton).not.toHaveAttribute('aria-selected');

    // Other buttons should not be active and must omit aria-current
    const inactiveButton = buttons[0];
    expect(inactiveButton).not.toHaveClass('pivot-tab-active');
    expect(inactiveButton).not.toHaveAttribute('aria-current');
    expect(inactiveButton).not.toHaveAttribute('aria-selected');
  });

  test('supports optional selection mode using aria-pressed instead of aria-current', () => {
    const handleTabChange = vi.fn();
    render(
      <PivotTabs
        tabs={fiveTabs}
        activeTab="2"
        onTabChange={handleTabChange}
        mode="selection"
      />
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons[1]).toHaveAttribute('aria-pressed', 'true');
    expect(buttons[1]).not.toHaveAttribute('aria-current');
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'false');
    expect(buttons[0]).not.toHaveAttribute('aria-current');
  });

  test('calls onTabChange when a semester button is clicked', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={fiveTabs} activeTab="1" onTabChange={handleTabChange} />);

    const tab3 = screen.getByTestId('pivot-tab-3');
    fireEvent.click(tab3);

    expect(handleTabChange).toHaveBeenCalledTimes(1);
    expect(handleTabChange).toHaveBeenCalledWith('3');
  });

  test('keeps all buttons in natural Tab order and allows focusing any button', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={fiveTabs} activeTab="1" onTabChange={handleTabChange} />);

    const buttons = screen.getAllByRole('button');
    for (const button of buttons) {
      expect(button.tabIndex).toBe(0);
      button.focus();
      expect(button).toHaveFocus();
    }
  });

  test('does not intercept ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Home, or End keys', () => {
    const handleTabChange = vi.fn();
    render(<PivotTabs tabs={fiveTabs} activeTab="3" onTabChange={handleTabChange} />);

    const tab3 = screen.getByTestId('pivot-tab-3');
    tab3.focus();

    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      const notPrevented = tab3.dispatchEvent(event);
      expect(notPrevented).toBe(true);
      expect(event.defaultPrevented).toBe(false);
    }

    expect(handleTabChange).not.toHaveBeenCalled();
    expect(tab3).toHaveFocus();
  });
});
