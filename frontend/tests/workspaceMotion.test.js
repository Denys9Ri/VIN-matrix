import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8');

test('workspace keeps its shell mounted while lazy page content loads', () => {
  const layout = read('components/layout/MainLayout.jsx');
  assert.match(layout, /<Sidebar[\s\S]*<Header[\s\S]*<Suspense fallback=\{<WorkspacePending \/>\}>\s*<WorkspaceOutlet shownPath=\{shownPath\} \/>\s*<\/Suspense>/);
  const motion = read('components/layout/WorkspaceMotion.jsx');
  assert.match(motion, /role="status"/);
  assert.match(motion, /<Outlet \/>/);
  assert.doesNotMatch(motion, /<Outlet key=/);
});

test('entrance staggers panels and bars without moving the workspace or slowing actions', () => {
  const motion = read('components/layout/WorkspaceMotion.jsx');
  assert.match(motion, /if \(shownPath.current === pathname\) return/);
  assert.match(motion, /navigation !== 'PUSH' \|\| Boolean\(state\)/);
  assert.match(motion, /const reducedMotionQuery = '\(prefers-reduced-motion: reduce\)'/);
  assert.match(motion, /!preference.matches/);
  assert.match(motion, /play\(element, \[start, end\], 270, Math\.min\(index \* 24 \+ 22, 118\)\)/);
  assert.match(motion, /scaleY\(\.08\)/);
  assert.match(motion, /addEventListener\('pointerdown', finish, true\)/);
  assert.doesNotMatch(motion, /setTimeout|node\.animate\(/);
});
test('visits wait for real data with accessible skeletons and independent columns', () => {
  const visits = read('pages/Visits.jsx');
  const motion = read('components/layout/WorkspaceMotion.jsx');
  assert.match(visits, /if \(loading\) return <WorkspacePending board \/>/);
  assert.match(visits, /data-vm-enter="card" data-tone=\{variant\}/);
  assert.match(motion, /data-vm-entry-pending role="status"/);
  assert.match(motion, /if \(node.querySelector\(pendingSelector\)\) return false/);
});
