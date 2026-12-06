import React, { useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import '../../styles/workspace-motion.css';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
const pendingSelector = '.vm-workspace-pending, [data-vm-entry-pending]';
const panelSelector = [
  '[data-vm-enter]', '.vm-analytics-metric', '.vm-analytics-panel',
  '.vm-crm-hero', '.vm-parts-search-form',
  ':is(section,article,div).border[class*="rounded-3xl"]',
  ':is(section,article,div).border[class*="rounded-["]',
].join(',');
const easing = 'cubic-bezier(.2,.7,.25,1)';

export function WorkspacePending({ standalone = false, board = false, compact = false }) {
  if (board) {
    return (
      <div className={`vm-workspace-pending-board${compact ? ' vm-workspace-pending-board--compact' : ''}`} data-vm-entry-pending role="status">
        <span className="sr-only">Завантаження дошки…</span>
        <div aria-hidden="true">
          {!compact && <>
            <span className="vm-glass-skeleton vm-glass-skeleton-title" />
            <span className="vm-glass-skeleton vm-glass-skeleton-toolbar" />
          </>}
          <div className="vm-glass-skeleton-grid">
            {[0, 1, 2, 3].map((index) => <span key={index} className="vm-glass-skeleton vm-glass-skeleton-card" />)}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`vm-workspace-pending${standalone ? ' vm-workspace-pending--standalone' : ''}`} role="status">
      <span className="vm-workspace-pending-dot" aria-hidden="true" />
      Завантаження…
    </div>
  );
}

function playMarkedEntrance(panels) {
  const motions = [];
  // Bounded, opt-in surfaces in document order. No geometry, style reads, or
  // traversal of list rows/dialog subtrees on these four workspace routes.
  for (const panel of panels) {
    if (motions.length === 6) break;
    const lift = panel.dataset.vmMotionPanel === 'lift';
    motions.push(panel.animate(
      lift ? [{ opacity: .30, translate: '0 7px' }, { opacity: 1, translate: '0 0' }]
        : [{ opacity: .42 }, { opacity: 1 }],
      { duration: 250, delay: motions.length * 12, easing, fill: 'backwards' },
    ));
  }
  return motions;
}

function playEntrance(outlet) {
  const markedPanels = outlet.querySelectorAll('[data-vm-motion-panel]');
  if (markedPanels.length) return playMarkedEntrance(markedPanels);
  const eligible = (element, minWidth, minHeight) => {
    if (element.closest('.fixed, [role="dialog"], [aria-hidden="true"]')) return null;
    const rect = element.getBoundingClientRect();
    if (rect.width < minWidth || rect.height < minHeight || rect.bottom <= 0 ||
        rect.top >= window.innerHeight || rect.right <= 0 || rect.left >= window.innerWidth) return null;
    return rect;
  };
  const panels = [];
  const title = outlet.querySelector('h1');
  for (const element of outlet.querySelectorAll(panelSelector)) {
    if (panels.length >= 12) break;
    if (panels.some(({ element: parent }) => parent.contains(element))) continue;
    const rect = eligible(element, 92, 42);
    if (rect) panels.push({ element, rect });
  }
  // Row-first order follows the dashboard layout, including resized/mobile grids.
  panels.sort((a, b) => Math.abs(a.rect.top - b.rect.top) < 24
    ? a.rect.left - b.rect.left : a.rect.top - b.rect.top);
  const motions = [];
  const play = (element, frames, duration, delay = 0) => {
    motions.push(element.animate(frames, { duration, delay, easing, fill: 'backwards' }));
  };
  if (title && eligible(title, 60, 14) && !panels.some(({ element }) => element.contains(title))) {
    play(title, [{ opacity: .3, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], 220);
  }
  panels.forEach(({ element }, index) => {
    // Generic panels only fade: they can contain sticky controls or dialogs.
    // Marked leaf cards can lift a few pixels without moving the whole workspace.
    const moves = element.dataset.vmEnter === 'card';
    const start = moves ? { opacity: .28, translate: '0 7px' } : { opacity: .38 };
    const end = moves ? { opacity: 1, translate: '0 0' } : { opacity: 1 };
    play(element, [start, end], 270, Math.min(index * 24 + 22, 118));
  });
  Array.from(outlet.querySelectorAll('.vm-analytics-bar-revenue, .vm-analytics-bar-profit'))
    .filter((bar) => eligible(bar, 2, 2)).slice(0, 24).forEach((bar, index) => {
      play(bar, [{ transform: 'scaleY(.08)' }, { transform: 'scaleY(1)' }], 280, Math.min(75 + index * 6, 135));
    });
  return motions;
}

export function WorkspaceOutlet({ shownPath }) {
  const { pathname, state } = useLocation();
  const navigation = useNavigationType();
  const surface = useRef(null);
  const skip = navigation !== 'PUSH' || Boolean(state);

  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    const node = surface.current;
    if (!node) return;
    let motions = [];
    let observer;
    const preference = window.matchMedia(reducedMotionQuery);
    const finish = () => {
      motions.forEach((motion) => motion.cancel());
      motions = [];
    };
    const enter = () => {
      if (node.querySelector(pendingSelector)) return false;
      observer?.disconnect();
      shownPath.current = pathname;
      if (!skip && typeof node.animate === 'function' && !preference.matches) motions = playEntrance(node);
      return true;
    };
    if (!enter()) {
      observer = new MutationObserver(enter);
      observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-vm-entry-pending'] });
    }
    // An action never has to wait for the visual entrance to finish.
    node.addEventListener('pointerdown', finish, true);
    node.addEventListener('focusin', finish, true);
    preference.addEventListener?.('change', finish);
    return () => {
      observer?.disconnect();
      node.removeEventListener('pointerdown', finish, true);
      node.removeEventListener('focusin', finish, true);
      preference.removeEventListener?.('change', finish);
      finish();
    };
  }, [pathname, shownPath, skip]);

  return <div ref={surface} className="vm-workspace-outlet"><Outlet /></div>;
}
