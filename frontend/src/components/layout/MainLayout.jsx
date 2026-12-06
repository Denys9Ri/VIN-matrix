import React, { Suspense, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import MobileActionDock from './MobileActionDock';
import MobileTablePolish from './MobileTablePolish';
import SettingsProfileModalPolish from './SettingsProfileModalPolish';
import SettingsSectionNav from './SettingsSectionNav';
import { WorkspaceOutlet, WorkspacePending } from './WorkspaceMotion';
import '../../styles/settings-profile-modal.css';
import { useSiteTheme } from '../../components/theme/SiteTheme.jsx';

const SIDEBAR_STORAGE_KEY = 'vin-matrix:sidebar-collapsed';

const DesktopLayoutCompatibility = () => (
  <style>{`
    @media (min-width: 768px) {
      .vm-main-layout [class~="md:pl-72"] { padding-left: 2rem; }
      .vm-main-layout [class~="max-w-[1680px]"] .sticky.top-2.z-20 { top: 5rem; }
    }

    @media (min-width: 1280px) {
      .vm-main-layout [class~="xl:sticky"][class~="xl:top-6"] { top: 5rem; }
    }

    @media (min-width: 1280px) and (max-width: 1535px) {
      .vm-main-layout [class~="max-w-[1600px]"] > [class~="grid-cols-1"][class~="gap-4"][class~="xl:grid-cols-4"],
      .vm-main-layout [class~="max-w-[1600px]"] > [class~="grid-cols-1"][class~="gap-4"][class~="xl:grid-cols-5"] {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

      .vm-main-layout [class~="2xl:grid-cols-[320px_minmax(0,1fr)]"] {
        grid-template-columns: 280px minmax(0, 1fr);
      }
    }

    @media (min-width: 1536px) {
      .vm-main-layout [class~="max-w-[1600px]"] > [class~="grid-cols-1"][class~="gap-4"][class~="xl:grid-cols-5"] {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }

    @media (min-width: 1800px) {
      .vm-main-layout [class~="max-w-[1600px]"] > [class~="grid-cols-1"][class~="gap-4"][class~="xl:grid-cols-5"] {
        grid-template-columns: repeat(5, minmax(0, 1fr));
      }
    }
  `}</style>
);

const MainLayout = () => {
  const { pathname } = useLocation();
  const shownPath = useRef(pathname);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useSiteTheme();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {}
      return next;
    });
  };

  return (
    <div data-vm-theme={theme} className="vm-main-layout min-h-screen bg-slate-50 overflow-x-hidden">
      <DesktopLayoutCompatibility />
      <SettingsProfileModalPolish />
      <Sidebar
        isOpen={isMobileMenuOpen}
        closeMenu={() => setIsMobileMenuOpen(false)}
        desktopCollapsed={isSidebarCollapsed}
        onDesktopCollapse={toggleSidebar}
      />
      <div className={`min-h-screen w-full flex flex-col transition-[padding] duration-300 ${isSidebarCollapsed ? 'md:pl-0' : 'md:pl-64'}`}>
        <Header sidebarCollapsed={isSidebarCollapsed} onToggleSidebar={toggleSidebar} theme={theme} onToggleTheme={toggleTheme} />
        <main className="flex-1 w-full min-w-0 relative pb-[76px] md:pb-0">
          <SettingsSectionNav />
          <Suspense fallback={<WorkspacePending />}>
            <WorkspaceOutlet shownPath={shownPath} />
          </Suspense>
        </main>
      </div>
      <MobileTablePolish />
      <MobileActionDock onOpenMenu={() => setIsMobileMenuOpen(true)} />
    </div>
  );
};

export default MainLayout;