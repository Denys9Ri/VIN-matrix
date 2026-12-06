import React, { useLayoutEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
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

export function WorkspaceOutlet({ shownPath }) {
  const { pathname } = useLocation();
  const surface = useRef(null);

  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    const node = surface.current;
    if (!node) return;
    let motion;
    let observer;
    const enter = () => {
      if (node.querySelector('.vm-workspace-pending')) return false;
      shownPath.current = pathname;
      observer?.disconnect();
      if (!node.animate || window.matchMedia(reducedMotionQuery).matches) return true;
      // Opacity only: transforming an outlet ancestor would move fixed modals
      // and slide-overs out of their viewport containing block.
      motion = node.animate([{ opacity: 0.86 }, { opacity: 1 }], {
        duration: 140,
        easing: 'cubic-bezier(.2,.65,.35,1)',
      });
      return true;
    };
    if (!enter()) {
      // A branch can still be loading its workspace mode after its route chunk
      // commits. Animate the finished view, not the pending message.
      observer = new MutationObserver(enter);
      observer.observe(node, { childList: true, subtree: true });
    }
    return () => {
      observer?.disconnect();
      motion?.cancel();
    };
  }, [pathname, shownPath]);

  return <div ref={surface} className="vm-workspace-outlet"><Outlet /></div>;
}
