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

test('reveal moves only a decorative sheet, without input capture or artificial delay', () => {
  const motion = read('components/layout/WorkspaceMotion.jsx');
  const css = read('styles/workspace-motion.css');
  assert.match(motion, /if \(shownPath.current === pathname\) return/);
  assert.match(motion, /window.matchMedia\(reducedMotionQuery\).matches/);
  assert.match(motion, /navigation !== 'PUSH' \|\| Boolean\(state\)/);
  assert.match(motion, /sheet.animate\([\s\S]*?translate3d\(calc\(100% \+ 88px\),0,0\)[\s\S]*?duration: 320/);
  assert.match(motion, /aria-hidden="true" hidden/);
  assert.match(motion, /motion\?\.cancel\(\)/);
  assert.match(css, /\.vm-workspace-reveal\s*\{[^}]*pointer-events: none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*display: none/);
  assert.doesNotMatch(motion, /setTimeout|node\.animate/);
});
