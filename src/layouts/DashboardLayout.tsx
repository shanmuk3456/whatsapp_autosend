import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../contexts/AppContext';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const { health } = useApp();
  const location = useLocation();
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const navItems = [
    { label: 'Dashboard', icon: 'dashboard', href: '/' },
    { label: 'Campaigns', icon: 'campaign', href: '/campaigns' },
    { label: 'Google Sheet', icon: 'table_chart', href: '/sheet' },
    { label: 'Excel Contacts', icon: 'contact_page', href: '/excel' },
    { label: 'Voice Broadcast', icon: 'mic', href: '/voice' },
    { label: 'Queue', icon: 'schedule', href: '/queue' },
    { label: 'Logs', icon: 'list_alt', href: '/logs' },
    { label: 'Settings', icon: 'settings', href: '/settings' },
  ];

  const getPageTitle = () => {
    switch (location.pathname) {
      case '/': return 'Dashboard Overview';
      case '/campaigns': return 'Campaigns Management';
      case '/sheet': return 'Google Sheet Integration';
      case '/excel': return 'Excel Contacts';
      case '/voice': return 'Voice Broadcast';
      case '/queue': return 'Queue Management';
      case '/logs': return 'System Logs & Activity';
      case '/settings': return 'System Settings';
      default: return 'WhatsApp Reminder';
    }
  };

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  const toggleMobileMenu = () => {
    setIsMobileOpen(!isMobileOpen);
  };

  const NavigationMenu = ({ isMobile = false }) => (
    <nav className={`flex-1 px-sm space-y-xs overflow-y-auto ${isMobile ? 'py-4' : ''}`}>
      {navItems.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            to={item.href}
            onClick={() => isMobile && setIsMobileOpen(false)}
            className={`flex items-center gap-md px-md py-sm rounded-lg transition-all font-label-lg text-label-lg group ${
              active
                ? 'bg-primary-fixed-dim/20 text-primary-fixed font-bold border-r-4 border-primary-fixed opacity-90'
                : 'text-on-secondary/70 hover:text-on-secondary hover:bg-white/10'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[20px] group-hover:scale-110 transition-transform ${
                active ? 'fill-icon' : ''
              }`}
            >
              {item.icon}
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="bg-background text-on-surface font-body-md min-h-screen flex antialiased overflow-hidden h-screen w-screen">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex w-sidebar-width h-screen bg-secondary dark:bg-on-secondary-fixed flex-col py-lg shadow-sm shrink-0">
        <div className="px-lg mb-xl">
          <div className="flex items-center gap-sm mb-xs">
            <span className="material-symbols-outlined text-primary-fixed text-3xl font-black">app_shortcut</span>
            <span className="font-headline-sm text-headline-sm font-bold text-primary-fixed truncate">WhatsApp Reminder</span>
          </div>
          <div className="text-on-secondary/70 font-label-md text-label-md pl-[40px]">Control Center</div>
        </div>
        
        <NavigationMenu />

        {/* Sidebar Footer / Admin Info */}
        <div className="px-lg mt-auto pt-6 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <img
              className="w-8 h-8 rounded-full object-cover"
              alt="Admin Profile"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuBvGNwtkIqmzQnU9mNfD0HwScQPOunmdMnSrFWckPmGtxF3kfrew6jUFbtSuB4xgwDuE6GaF-V4evUQNCvNhhdpjRBz1cR-iJ_zjdwSJztCnTYqTXs_-b5ok_PDI6Way3qBgxtQIn5grVo4uaViC4SzIC28xcp4w9VIi7pExsbzH9VEQJSyLEORfy2kS1rbnFWWWVkVajnokS6u5e7VzPc_vjc8RqVGYsyYrjly0Z5sqwAbUfcxwHXv"
            />
            <div className="flex flex-col min-w-0">
              <span className="text-on-secondary text-sm font-medium truncate">Admin User</span>
              <span className="text-on-secondary/60 text-xs truncate">admin@company.com</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer (Sidebar) */}
      {isMobileOpen && (
        <>
          <div
            className="fixed inset-0 bg-on-background/50 z-50 md:hidden"
            onClick={toggleMobileMenu}
          ></div>
          <aside className="fixed left-0 top-0 w-sidebar-width h-screen bg-secondary dark:bg-on-secondary-fixed flex flex-col py-lg shadow-xl z-55 md:hidden animate-in slide-in-from-left duration-250">
            <div className="px-lg mb-xl flex items-center justify-between">
              <div className="flex items-center gap-sm">
                <span className="material-symbols-outlined text-primary-fixed text-2xl font-black">app_shortcut</span>
                <span className="font-headline-sm text-headline-sm font-bold text-primary-fixed truncate">WhatsApp Reminder</span>
              </div>
              <button onClick={toggleMobileMenu} className="text-primary-fixed">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            
            <NavigationMenu isMobile />

            <div className="px-lg mt-auto pt-6 border-t border-white/10">
              <div className="flex items-center gap-3">
                <img
                  className="w-8 h-8 rounded-full object-cover"
                  alt="Admin Profile"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuBvGNwtkIqmzQnU9mNfD0HwScQPOunmdMnSrFWckPmGtxF3kfrew6jUFbtSuB4xgwDuE6GaF-V4evUQNCvNhhdpjRBz1cR-iJ_zjdwSJztCnTYqTXs_-b5ok_PDI6Way3qBgxtQIn5grVo4uaViC4SzIC28xcp4w9VIi7pExsbzH9VEQJSyLEORfy2kS1rbnFWWWVkVajnokS6u5e7VzPc_vjc8RqVGYsyYrjly0Z5sqwAbUfcxwHXv"
                />
                <div className="flex flex-col min-w-0">
                  <span className="text-on-secondary text-sm font-medium truncate">Admin User</span>
                  <span className="text-on-secondary/60 text-xs truncate">admin@company.com</span>
                </div>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* TopAppBar */}
        <header className="flex justify-between items-center px-lg w-full sticky top-0 z-40 bg-surface-container-lowest dark:bg-surface-dim h-16 border-b border-outline-variant/30 shadow-sm shrink-0">
          <div className="flex items-center gap-md">
            <button
              onClick={toggleMobileMenu}
              className="md:hidden p-2 text-on-surface-variant hover:text-primary transition-colors cursor-pointer rounded-full hover:bg-surface-container"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <h1 className="font-title-lg text-title-lg font-black text-on-surface truncate max-w-[200px] sm:max-w-none">
              {getPageTitle()}
            </h1>
            
            {/* Header Status Badges (Contextual links) */}
            <nav className="hidden lg:flex items-center gap-md pl-lg border-l border-outline-variant/30">
              <span className="text-on-surface-variant font-medium font-body-md text-body-md hover:text-primary transition-colors flex items-center gap-xs">
                <span className={`w-1.5 h-1.5 rounded-full ${health.backendStatus === 'online' ? 'bg-primary' : 'bg-error'}`}></span>
                Backend: {health.backendStatus === 'online' ? 'Online' : 'Offline'}
              </span>
              <span className="text-on-surface-variant font-medium font-body-md text-body-md hover:text-primary transition-colors flex items-center gap-xs">
                <span className={`w-1.5 h-1.5 rounded-full bg-primary`}></span>
                Worker: {health.connectedDeviceName}
              </span>
              <span className="text-on-surface-variant font-medium font-body-md text-body-md hover:text-primary transition-colors flex items-center gap-xs">
                <span className="material-symbols-outlined text-[16px]">schedule</span>
                {health.currentTime}
              </span>
            </nav>
          </div>

          {/* Right Top Actions */}
          <div className="flex items-center gap-sm">
            <button className="p-2 rounded-full text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer active:scale-95 shrink-0">
              <span className="material-symbols-outlined">notifications</span>
            </button>
            <button className="p-2 rounded-full text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors cursor-pointer active:scale-95 shrink-0">
              <span className="material-symbols-outlined">help</span>
            </button>
            
            <img
              alt="User Headshot"
              className="w-8 h-8 rounded-full border border-outline-variant/30 object-cover cursor-pointer hover:scale-95 duration-100 hidden sm:block shrink-0"
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuDEk97VV9rWMIFMXihiocXO0BQceobSrTiWkrj0iedMelaODSt5wC31ZfER3RCwvnozcuqk1BrMFVaOy-aPtkj2tGSwys_KC1IEVrGmA1vO9Ej9eOvuuK0bGPHDqjoqFbzylcIfpwWWMKOYPxJ9HLzsZl3u2CZuyf5KyzZJK-maeTqlAq3-fmQfvDjreiRIkPWW-y4W9Jlx-ilIz8eFegD60167GfOHQ6McD7QkpIEuc2mg3WQB-2BU"
            />
          </div>
        </header>

        {/* Dynamic Inner Page Content */}
        <main className="flex-grow p-margin-mobile md:p-gutter overflow-y-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
};
