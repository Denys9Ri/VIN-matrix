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
  assert.match(visits, /<WorkspacePending board(?: compact)? \/>/);
  assert.match(visits, /data-vm-enter="card" data-tone=\{variant\}/);
  assert.match(motion, /data-vm-entry-pending role="status"/);
  assert.match(motion, /if \(node.querySelector\(pendingSelector\)\) return false/);
});


test('CRM, warehouse, parts search and finance use bounded explicit glass surfaces', () => {
  const motion = read('components/layout/WorkspaceMotion.jsx');
  const marked = motion.slice(motion.indexOf('function playMarkedEntrance'), motion.indexOf('function playEntrance'));
  assert.match(marked, /motions.length === 6/);
  assert.match(marked, /opacity: .30, translate: '0 7px'/);
  assert.doesNotMatch(marked, /getBoundingClientRect|getComputedStyle|offsetWidth|offsetHeight|setTimeout/);
  assert.match(motion, /if \(markedPanels.length\) return playMarkedEntrance\(markedPanels\)/);
  for (const file of ['pages/ClientsCRMStage5.jsx', 'pages/InventoryStage6.jsx', 'components/inventory/InventoryControlPanel.jsx', 'pages/UniversalSearch.jsx', 'pages/Finance.jsx']) {
    assert.match(read(file), /data-vm-motion-panel="lift"/, file);
  }
  assert.match(read('pages/InventoryStage6.jsx'), /data-vm-entry-pending=/);
  assert.match(read('pages/Finance.jsx'), /loading && !data[\s\S]*?data-vm-entry-pending/);
});

test('compact workspace skeleton preserves the board status without repeating its heading and toolbar', () => {
  const motion = read('components/layout/WorkspaceMotion.jsx');
  assert.match(motion, /compact = false/);
  assert.match(motion, /!compact && <>[\s\S]*?vm-glass-skeleton-title[\s\S]*?vm-glass-skeleton-toolbar/);
  assert.match(motion, /\[0, 1, 2, 3\].map/);
  assert.match(read('styles/workspace-motion.css'), /\.vm-workspace-pending-board--compact[^}]*padding: 0/);
});
