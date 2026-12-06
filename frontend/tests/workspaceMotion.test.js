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

test('section entrances do not move fixed overlays, delay rendering, or ignore reduced motion', () => {
  const motion = read('components/layout/WorkspaceMotion.jsx');
  assert.match(motion, /if \(shownPath.current === pathname\) return/);
  assert.match(motion, /window.matchMedia\(reducedMotionQuery\).matches/);
  assert.match(motion, /const reducedMotionQuery = '\(prefers-reduced-motion: reduce\)'/);
  assert.match(motion, /node.animate\(\[\{ opacity: 0\.86 \}, \{ opacity: 1 \}\], \{\s*duration: 140/);
  assert.doesNotMatch(motion, /setTimeout|transform:/);
});
