import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Flame,
  Languages,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Search,
  Send,
  Sun,
  User,
  X,
} from 'lucide-react';
import { getPlatformLabel } from '../config/platforms';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import type { ExternalGame } from '../types';
import { searchAllGames } from '../utils/searchGames';
import { getUnifiedCategoryLabel, UNIFIED_CATEGORIES } from '../utils/unifiedCategories';
import { listDeveloperPublishedGames } from '../services/gameSubmissionService';
import type { DeveloperPublishedGame } from '../types';
import { isSafeDeveloperGameRoute } from '../utils/developerGameDestination';
import { normalizeSearchText } from '../utils/searchGames';
import { GameCoverImage } from './GameCoverImage';
import { MobileGameMedia } from './MobileGameMedia';

const QUICK_GENRES = UNIFIED_CATEGORIES.map(({ key }) => key);

type PaletteSelectableItem =
  | { type: 'genre'; genre: string; path: string }
  | { type: 'external'; game: ExternalGame; path: string }
  | { type: 'developer'; game: DeveloperPublishedGame; path: string }
  | { type: 'viewAll'; path: string };

export const Navbar: React.FC = () => {
  const { lang, t, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { user, openAuthModal, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [extResults, setExtResults] = useState<ExternalGame[]>([]);
  const [developerResults, setDeveloperResults] = useState<DeveloperPublishedGame[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIsAdmin(false);
      return () => { active = false; };
    }
    import('../services/dataProvider')
      .then(({ dataProvider }) => dataProvider.isAdmin())
      .then((authorized) => { if (active) setIsAdmin(authorized); })
      .catch(() => { if (active) setIsAdmin(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [mobileOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setDropdownOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!searchOpen) {
      setActiveIndex(-1);
      return;
    }
    let active = true;
    setSearchLoading(true);

    Promise.allSettled([
      import('../services/dataProvider').then(({ dataProvider }) => dataProvider.listExternalGames()),
      listDeveloperPublishedGames(),
    ])
      .then(([gamesResult, developersResult]) => {
        if (!active) return;
        setExtResults(gamesResult.status === 'fulfilled' ? gamesResult.value : []);
        setDeveloperResults(developersResult.status === 'fulfilled' ? developersResult.value : []);
      })
      .finally(() => {
        if (active) setSearchLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchOpen]);

  const handleSignOut = async () => {
    await signOut();
    setDropdownOpen(false);
    setMobileOpen(false);
    showToast(t.auth.signedOutToast, 'info');
  };

  const trimmedQuery = searchQuery.trim();

  const matched = useMemo(
    () => searchAllGames(searchQuery, extResults),
    [searchQuery, extResults]
  );

  const visibleMatches = useMemo(() => {
    if (!trimmedQuery) {
      const popularExt = extResults.slice(0, 4);
      return {
        external: popularExt,
      };
    }
    return {
      external: matched.external.slice(0, 5),
    };
  }, [trimmedQuery, matched, extResults]);

  const visibleAllMatches = matched.all.filter((item) => item.kind === 'external');
  const visibleDeveloperMatches = useMemo(() => {
    const query = normalizeSearchText(searchQuery);
    const matches = developerResults.filter((game) => {
      if (!isSafeDeveloperGameRoute(game.published_route, game.platform)) return false;
      if (!query) return true;
      return [game.title, game.platform_meta.title_ar, game.developer_name, game.profile_username, game.genre,
        getUnifiedCategoryLabel(game.genre, 'ar'), getUnifiedCategoryLabel(game.genre, 'en'), game.description, ...game.tags]
        .some((value) => normalizeSearchText(typeof value === 'string' ? value : '').includes(query));
    });
    return matches.slice(0, 5);
  }, [searchQuery, developerResults]);

  const selectableItems = useMemo<PaletteSelectableItem[]>(() => {
    const list: PaletteSelectableItem[] = [];
    if (!trimmedQuery) {
      for (const g of QUICK_GENRES) {
        list.push({ type: 'genre', genre: g, path: `/web-arcade?genre=${encodeURIComponent(g)}` });
      }
      for (const eg of visibleMatches.external) {
        list.push({ type: 'external', game: eg, path: `/game/${eg.slug}` });
      }
      for (const game of visibleDeveloperMatches.slice(0, 4)) {
        list.push({ type: 'developer', game, path: game.published_route! });
      }
    } else {
      for (const item of visibleAllMatches.slice(0, 12)) {
        list.push({ type: 'external', game: item.game, path: `/game/${item.game.slug}` });
      }
      for (const game of visibleDeveloperMatches) {
        list.push({ type: 'developer', game, path: game.published_route! });
      }
      list.push({ type: 'viewAll', path: `/web-arcade?q=${encodeURIComponent(trimmedQuery)}` });
    }
    return list;
  }, [trimmedQuery, visibleMatches, visibleAllMatches, visibleDeveloperMatches]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [searchQuery]);

  const navigatePaletteItem = (path: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    setActiveIndex(-1);
    navigate(path);
  };

  const handlePaletteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (selectableItems.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % selectableItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (selectableItems.length === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? selectableItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && selectableItems[activeIndex]) {
        navigatePaletteItem(selectableItems[activeIndex].path);
      } else if (trimmedQuery) {
        navigatePaletteItem(`/web-arcade?q=${encodeURIComponent(trimmedQuery)}`);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setSearchOpen(false);
    }
  };

  const getSelectableIndex = (kind: PaletteSelectableItem['type'], idOrGenre: string) =>
    selectableItems.findIndex((item) => {
      if (item.type !== kind) return false;
      if (item.type === 'genre') return item.genre === idOrGenre;
      if (item.type === 'external') {
        return item.game.id === idOrGenre;
      }
      if (item.type === 'developer') return item.game.id === idOrGenre;
      return item.type === 'viewAll';
    });

  const navItems: Array<{
    to: string;
    label: string;
    matchPaths: string[];
    live?: boolean;
    submenu?: Array<{ to: string; label: string }>;
  }> = [
    { to: '/', label: t.nav.home, matchPaths: ['/'] },
    {
      to: '/web-arcade', label: t.nav.explore, matchPaths: ['/web-arcade', '/explore'],
      submenu: [{ to: '/pc-games', label: t.nav.pcGames }],
    },
    { to: '/free-games', label: t.nav.freeGames, matchPaths: ['/free-games'], live: true },
    { to: '/mobile-games', label: t.nav.mobileGames, matchPaths: ['/mobile-games'] },
    { to: '/daily-trivia', label: t.nav.dailyTriviaLink, matchPaths: ['/daily-trivia'] },
    { to: '/developer-games', label: t.nav.developerGames, matchPaths: ['/developer-games'], submenu: [{ to: '/submit-game', label: t.nav.submitGame }] },
  ];

  const isNavItemActive = (paths: string[]) => {
    if (paths.includes('/')) return location.pathname === '/';
    return paths.some((p) => location.pathname.startsWith(p));
  };

  return (
    <>
      <header className="theme-surface sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--surface-glass)] pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-2 py-2 sm:gap-6 sm:px-4 sm:py-3.5 md:px-6 xl:gap-4 xl:px-5 2xl:max-w-[1680px] 2xl:gap-6">
          {/* Zone 1: Custom PlayForge logo + brand wordmark */}
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-0.5 py-0.5 text-start sm:gap-2.5 sm:px-1"
          >
            <img
              src="/logo.png?v=20261210"
              alt=""
              aria-hidden="true"
              className="h-8 w-8 shrink-0 rounded-lg object-contain sm:h-10 sm:w-10"
            />
            <span className="max-[400px]:hidden font-display text-sm font-semibold tracking-tight text-[var(--text-primary)] sm:text-base">
              {t.brand.name}
            </span>
          </Link>

          {/* Zone 2: Clean Single-Line Typography Navigation */}
          <nav aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'} className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:gap-1.5 2xl:gap-3 xl:flex">
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.matchPaths);
              if (item.submenu) {
                return (
                  <div key={item.to} className="group relative shrink-0">
                    <NavLink
                      to={item.to}
                      aria-current={isActive ? 'page' : undefined}
                      className={`relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-1.5 py-2 text-[13px] font-medium transition-colors duration-150 hover:bg-white/5 2xl:px-2.5 2xl:text-sm ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}
                    >
                      {item.label}<ChevronDown className="h-3 w-3" aria-hidden="true" />
                      <span aria-hidden="true" className={`absolute inset-x-2 -bottom-[15px] h-[2px] transition-all duration-300 ${isActive ? 'bg-[var(--accent)] opacity-100' : 'bg-transparent opacity-0'}`} />
                    </NavLink>
                    <div className="absolute start-0 top-full z-50 hidden w-max min-w-[160px] flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-1.5 shadow-xl group-hover:flex group-focus-within:flex">
                      {item.submenu.map((subItem) => (
                        <NavLink
                          key={subItem.to}
                          to={subItem.to}
                          className={({ isActive: subActive }) => `whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold transition ${subActive ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}
                        >
                          {subItem.label}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                );
              }
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative shrink-0 whitespace-nowrap rounded-lg px-1.5 py-2 text-[13px] font-medium transition-colors duration-150 hover:bg-white/5 2xl:px-2.5 2xl:text-sm ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {item.label}
                    {item.live && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent-soft)]" />}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-2 -bottom-[15px] h-[2px] transition-all duration-300 ${
                      isActive ? 'bg-[var(--accent)] opacity-100' : 'bg-transparent opacity-0'
                    }`}
                  />
                </NavLink>
              );
            })}
          </nav>

          {/* Zone 3: Search, Theme, Language & Account Controls */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-2 xl:gap-1.5 2xl:gap-2">
            {/* Responsive Ctrl+K Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.nav.searchPlaceholder}
              title={t.nav.searchPlaceholder}
              className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:h-10 sm:min-h-10 sm:w-10 sm:min-w-10 2xl:h-10 2xl:w-auto 2xl:gap-2 2xl:justify-start 2xl:px-3 2xl:text-xs 2xl:font-medium"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden max-w-[130px] truncate 2xl:inline">{t.nav.searchPlaceholder}</span>
              <kbd className="font-mono-tabular hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-tertiary)] 2xl:inline">
                {t.nav.searchShortcut}
              </kbd>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:h-10 sm:min-h-10 sm:w-10 sm:min-w-10"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] sm:h-10 sm:min-h-10 sm:w-auto sm:min-w-0 sm:px-3"
            >
              <Languages className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
              <span className="hidden sm:inline">{t.nav.language}</span>
            </button>

            {/* Auth / Google User Avatar Dropdown */}
            {user ? (
              <div className="relative hidden sm:block" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((o) => !o)}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-md bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
                    {user.avatar_url ? (
                      <img
                        src={user.avatar_url}
                        alt={user.display_name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      user.display_name.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="max-w-[90px] truncate">{user.display_name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                </button>

                {dropdownOpen && (
                  <div className="absolute end-0 mt-2 w-48 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-hairline)] bg-[var(--surface-container)] py-1.5 shadow-2xl">
                    <Link
                      to="/profile"
                      onClick={() => setDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-container-high)]"
                    >
                      <User className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>{t.nav.myProfile}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2.5 px-4 py-2 text-start text-xs font-medium text-rose-500 transition-colors hover:bg-rose-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t.nav.signOut}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('default')}
                className="hidden h-10 shrink-0 items-center whitespace-nowrap rounded-lg bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] sm:inline-flex"
              >
                {t.nav.signIn}
              </button>
            )}

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation-drawer"
              className="inline-flex h-11 min-h-11 w-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-primary)] xl:hidden sm:h-10 sm:min-h-10 sm:w-10 sm:min-w-10"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <>
          <button type="button" aria-label={t.nav.closeMenu} onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-slate-950/55 xl:hidden" />
          <nav
            id="mobile-navigation-drawer"
            aria-label={lang === 'ar' ? 'قائمة التنقل' : 'Mobile navigation'}
            className="absolute inset-x-0 top-full z-40 max-h-[calc(100dvh_-_4.5rem_-_env(safe-area-inset-top))] overflow-y-auto overscroll-contain border-t border-[var(--border-hairline)] bg-[var(--surface-container)] px-4 py-3 pb-[calc(1rem_+_env(safe-area-inset-bottom))] shadow-2xl xl:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = isNavItemActive(item.matchPaths);
                return (
                  <React.Fragment key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {item.label}
                        {item.live && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent)] shadow-[0_0_8px_var(--accent-soft)]" />}
                      </span>
                    </NavLink>
                    {item.submenu?.map((subItem) => (
                      <NavLink
                        key={subItem.to}
                        to={subItem.to}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive: subActive }) => `ms-4 flex min-h-11 items-center rounded-lg border-s border-[var(--border-hairline)] px-3 py-2 text-sm font-semibold transition ${subActive ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'}`}
                      >
                        {subItem.label}
                      </NavLink>
                    ))}
                  </React.Fragment>
                );
              })}

              {isAdmin && <Link to="/forge-admin" onClick={() => setMobileOpen(false)} className="flex min-h-11 items-center rounded-lg px-3 py-2.5 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]">{lang === 'ar' ? 'لوحة الإدارة' : 'Admin dashboard'}</Link>}
              <a href="https://t.me/PlayForgeHub" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]">
                <Send className="h-4 w-4" aria-hidden="true" />{lang === 'ar' ? 'قناة تيليجرام الرسمية' : 'Official Telegram channel'}
              </a>

              <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
                {user ? (
                  <div className="flex flex-col gap-1">
                    <Link
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-container-high)]"
                    >
                      <User className="h-4 w-4 text-[var(--accent)]" />
                      <span>{t.nav.myProfile}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-rose-500 hover:bg-rose-500/10"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>{t.nav.signOut}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      openAuthModal('default');
                    }}
                    className="min-h-11 w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    {t.nav.signIn}
                  </button>
                )}
              </div>
            </div>
          </nav>
          </>
        )}
      </header>

      {/* Command Palette Live Search Modal (Ctrl+K) */}
      {searchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.nav.searchPlaceholder}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#090B0E]/75 p-4 pt-16 backdrop-blur-sm sm:pt-20"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-container)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Input Row */}
            <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
              {searchLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              ) : (
                <Search className="h-4 w-4 text-[var(--text-secondary)]" />
              )}
              <input
                ref={searchInputRef}
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handlePaletteKeyDown}
                placeholder={t.nav.searchPlaceholder}
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label={t.explore.clearFilters}
                  className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label={t.common.close}
                className="font-mono-tabular rounded-md border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)]"
              >
                Esc
              </button>
            </div>

            {/* Body */}
            <div className="max-h-[430px] space-y-5 overflow-y-auto p-4">
              {!trimmedQuery ? (
                <>
                  {/* Quick Category Shortcuts */}
                  <div>
                    <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                      {t.nav.searchQuickCategories}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_GENRES.map((g) => {
                        const idx = getSelectableIndex('genre', g);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() =>
                              navigatePaletteItem(`/web-arcade?genre=${encodeURIComponent(g)}`)
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <span>{getUnifiedCategoryLabel(g, lang)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Popular Web Arcade games */}
                  <div>
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                      <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>{t.nav.searchTrendingPicks}</span>
                    </p>
                    <div className="space-y-1">
                      {visibleMatches.external.map((g) => {
                        const idx = getSelectableIndex('external', g.id);
                        const isActive = idx === activeIndex;
                        const title = g.title_en;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => navigatePaletteItem(`/game/${g.slug}`)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${
                              isActive
                                ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                                : 'hover:bg-[var(--surface-container-high)]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md">
                                <GameCoverImage
                                  src={g.cover_url}
                                  title={g.title_en}
                                  genre={g.genre}
                                  description={g.summary_en}
                                  tags={g.tags}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                  {title}
                                </p>
                                <p className="truncate text-xs text-[var(--text-secondary)]">
                                  {getUnifiedCategoryLabel(g.genre, lang)}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                              {getPlatformLabel(g.platform, lang)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {visibleDeveloperMatches.length > 0 && <div>
                    <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">{lang === 'ar' ? 'ألعاب المطورين' : 'Developer Games'}</p>
                    <div className="space-y-1">{visibleDeveloperMatches.slice(0, 4).map((game) => {
                      const idx = getSelectableIndex('developer', game.id);
                      const isActive = idx === activeIndex;
                      const title = lang === 'ar' && typeof game.platform_meta.title_ar === 'string' ? game.platform_meta.title_ar : game.title;
                      return <button key={`developer-${game.id}`} type="button" onClick={() => navigatePaletteItem(game.published_route!)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${isActive ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]' : 'hover:bg-[var(--surface-container-high)]'}`}>
                        <div className="flex min-w-0 items-center gap-3">
                          {game.platform === 'mobile' ? <MobileGameMedia src={game.cover_image_url} title={title} alt="" frameClassName="relative h-10 w-16 shrink-0 overflow-hidden rounded-md" /> : <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md"><GameCoverImage src={game.cover_image_url} title={game.title} genre={game.genre} description={game.description} tags={game.tags} alt="" className="h-full w-full object-cover" /></div>}
                          <div className="min-w-0"><p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`truncate text-sm font-semibold text-[var(--text-primary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{title}</p><p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`truncate text-xs text-[var(--text-secondary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{getUnifiedCategoryLabel(game.genre, lang)} · {lang === 'ar' ? 'ألعاب المطورين' : 'Developer Games'}</p></div>
                        </div>
                        <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">{getPlatformLabel(game.platform, lang)}</span>
                      </button>;
                    })}</div>
                  </div>}
                </>
              ) : visibleAllMatches.length === 0 && visibleDeveloperMatches.length === 0 ? (
                <div className="py-10 text-center">
                  <Search className="mx-auto mb-3 h-7 w-7 text-[var(--text-tertiary)]" />
                  <p className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {t.nav.searchNoResults.replace('{query}', searchQuery)}
                  </p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {t.nav.searchTryHint}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  {visibleAllMatches.slice(0, 12).map((item) => {
                    const g = item.game;
                    const idx = getSelectableIndex('external', g.id);
                    const isActive = idx === activeIndex;
                    const title = g.title_en;
                    return (
                      <button
                        key={`ext-${g.id}`}
                        type="button"
                        onClick={() => navigatePaletteItem(`/game/${g.slug}`)}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                            : 'hover:bg-[var(--surface-container-high)]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md">
                            <GameCoverImage
                              src={g.cover_url}
                              title={g.title_en}
                              genre={g.genre}
                              description={g.summary_en}
                              tags={g.tags}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                              {title}
                            </p>
                            <p className="truncate text-xs text-[var(--text-secondary)]">
                              {getUnifiedCategoryLabel(g.genre, lang)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          {getPlatformLabel(g.platform, lang)}
                        </span>
                      </button>
                    );
                  })}

                  {visibleDeveloperMatches.map((game) => {
                    const idx = getSelectableIndex('developer', game.id);
                    const isActive = idx === activeIndex;
                    const title = lang === 'ar' && typeof game.platform_meta.title_ar === 'string' ? game.platform_meta.title_ar : game.title;
                    return <button key={`developer-${game.id}`} type="button" onClick={() => navigatePaletteItem(game.published_route!)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${isActive ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]' : 'hover:bg-[var(--surface-container-high)]'}`}>
                      <div className="flex min-w-0 items-center gap-3">
                        {game.platform === 'mobile' ? <MobileGameMedia src={game.cover_image_url} title={title} alt="" frameClassName="relative h-10 w-16 shrink-0 overflow-hidden rounded-md" /> : <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md"><GameCoverImage src={game.cover_image_url} title={game.title} genre={game.genre} description={game.description} tags={game.tags} alt="" className="h-full w-full object-cover" /></div>}
                        <div className="min-w-0"><p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`truncate text-sm font-semibold text-[var(--text-primary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{title}</p><p dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`truncate text-xs text-[var(--text-secondary)] ${lang === 'ar' ? 'text-right' : 'text-left'}`}>{getUnifiedCategoryLabel(game.genre, lang)} · {lang === 'ar' ? 'ألعاب المطورين' : 'Developer Games'}</p></div>
                      </div>
                      <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">{getPlatformLabel(game.platform, lang)}</span>
                    </button>;
                  })}

                  <button
                    type="button"
                    onClick={() =>
                      navigatePaletteItem(`/web-arcade?q=${encodeURIComponent(trimmedQuery)}`)
                    }
                    className={`mt-2 flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                      getSelectableIndex('viewAll', 'all') === activeIndex
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <span>{t.nav.searchViewAllResults.replace('{query}', searchQuery)}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                  </button>
                </div>
              )}
            </div>

            {/* Keyboard Footer */}
            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-4 py-2 text-[11px] font-medium text-[var(--text-secondary)]">
              <span>{t.nav.searchKeyboardHint}</span>
              <span className="font-mono-tabular">Ctrl + K</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
