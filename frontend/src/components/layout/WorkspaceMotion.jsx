import React, { useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import '../../styles/workspace-motion.css';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

export function WorkspacePending({ standalone = false }) {
  return (
    <div className={`vm-workspace-pending${standalone ? ' vm-workspace-pending--standalone' : ''}`} role="status">
      <span className="vm-workspace-pending-dot" aria-hidden="true" />
      Завантаження…
    </div>
  );
}

function getRevealOrigin(outlet, visibleTop) {
  const shell = outlet.closest('.vm-main-layout');
  const candidates = [
    shell?.querySelector('aside nav a[aria-current="page"]'),
    shell?.querySelector('.vm-mobile-action-dock button[aria-current="page"]'),
  ];
  for (const target of candidates) {
    const rect = target?.getBoundingClientRect();
    if (rect?.width && rect.right > 1 && rect.bottom > visibleTop && rect.top < window.innerHeight) {
      return Math.min(window.innerHeight - 32, Math.max(16, rect.top + rect.height / 2 - visibleTop));
    }
  }
  return Math.max(16, Math.min(92, (window.innerHeight - visibleTop) * .2));
}

export function WorkspaceOutlet({ shownPath }) {
  const { pathname, state } = useLocation();
  const navigation = useNavigationType();
  const surface = useRef(null);
  const backdrop = useRef(null);
  const wave = useRef(null);
  const skipReveal = navigation !== 'PUSH' || Boolean(state);

  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    const node = surface.current;
    const layer = backdrop.current;
    const sheet = wave.current;
    if (!node || !layer || !sheet) return;
    let motion;
    let observer;
    const clearWave = () => { layer.hidden = true; };
    const enter = () => {
      if (node.querySelector('.vm-workspace-pending')) return false;
      shownPath.current = pathname;
      observer?.disconnect();
      // Skip direct loads, history restores, and navigation that opens a form
      // via route state. Only move the decorative sheet, never the real page.
      if (skipReveal || !sheet.animate || window.matchMedia(reducedMotionQuery).matches) return true;
      const bounds = node.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return true;
      const visibleTop = Math.max(0, bounds.top);
      layer.style.setProperty('--vm-reveal-offset', `${visibleTop - bounds.top}px`);
      layer.style.setProperty('--vm-reveal-origin', `${getRevealOrigin(node, visibleTop)}px`);
      layer.hidden = false;
      motion = sheet.animate([
        { transform: 'translate3d(0,0,0)' },
        { transform: 'translate3d(calc(100% + 88px),0,0)' },
      ], { duration: 320, easing: 'cubic-bezier(.23,.64,.35,1)' });
      motion.addEventListener('finish', clearWave, { once: true });
      return true;
    };
    if (!enter()) {
      observer = new MutationObserver(enter);
      observer.observe(node, { childList: true, subtree: true });
    }
    return () => {
      observer?.disconnect();
      motion?.cancel();
      clearWave();
    };
  }, [pathname, shownPath, skipReveal]);

  return (
    <div ref={surface} className="vm-workspace-outlet">
      <Outlet />
      <div ref={backdrop} className="vm-workspace-reveal" aria-hidden="true" hidden>
        <div ref={wave} className="vm-workspace-reveal-sheet" />
      </div>
    </div>
  );
}
