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
  Sun,
  User,
  X,
} from 'lucide-react';
import { getPlatformLabel } from '../config/platforms';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { SEED_COMMUNITY_GAMES, SEED_DEMO_PROFILES } from '../data/seedCommunityGames';
import { SEED_EXTERNAL_GAMES } from '../data/seedExternalGames';
import { SEED_PC_VAULT_GAMES } from '../data/seedPcVaultGames';
import { dataProvider } from '../services/dataProvider';
import type { CommunityGame, ExternalGame, PcVaultGame } from '../types';
import { searchAllGames } from '../utils/searchGames';
import { GameCoverImage } from './GameCoverImage';

const QUICK_GENRES = [
  'Magic & Fantasy',
  '3D & RPG',
  'Action',
  'Puzzle',
  'Strategy',
  'Arcade',
  'Platformer',
  'Sci-Fi',
] as const;

type PaletteSelectableItem =
  | { type: 'genre'; genre: string; path: string }
  | { type: 'external'; game: ExternalGame; path: string }
  | { type: 'community'; game: CommunityGame; path: string }
  | { type: 'pc-vault'; game: PcVaultGame; path: string }
  | { type: 'viewAll'; path: string };

export const Navbar: React.FC = () => {
  const { lang, t, toggleLanguage } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { user, openAuthModal, signOut } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [extResults, setExtResults] = useState<ExternalGame[]>(SEED_EXTERNAL_GAMES);
  const [commResults, setCommResults] = useState<CommunityGame[]>(SEED_COMMUNITY_GAMES);
  const [vaultResults, setVaultResults] = useState<PcVaultGame[]>(SEED_PC_VAULT_GAMES);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setDropdownOpen(false);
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

    const hydratedSeedComm = SEED_COMMUNITY_GAMES.map((g) => ({
      ...g,
      creator: g.creator ?? SEED_DEMO_PROFILES.find((p) => p.id === g.creator_id),
    }));

    Promise.allSettled([
      dataProvider.listExternalGames(),
      dataProvider.listCommunityGames(),
      dataProvider.listPcVaultGames(),
    ])
      .then(([extRes, commRes, vaultRes]) => {
        if (!active) return;
        setExtResults(
          extRes.status === 'fulfilled' && extRes.value.length ? extRes.value : SEED_EXTERNAL_GAMES
        );
        setCommResults(
          commRes.status === 'fulfilled' && commRes.value.length
            ? commRes.value
            : hydratedSeedComm
        );
        setVaultResults(
          vaultRes.status === 'fulfilled' && vaultRes.value.length
            ? vaultRes.value
            : SEED_PC_VAULT_GAMES
        );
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
    () => searchAllGames(searchQuery, extResults, commResults, vaultResults),
    [searchQuery, extResults, commResults, vaultResults]
  );

  const visibleMatches = useMemo(() => {
    if (!trimmedQuery) {
      const popularComm = [...commResults]
        .sort((a, b) => b.plays_count - a.plays_count)
        .slice(0, 2);
      const popularExt = extResults.slice(0, 4);
      const popularVault = vaultResults.slice(0, 2);
      return {
        community: popularComm,
        external: popularExt,
        pcVault: popularVault,
      };
    }
    return {
      community: matched.community.slice(0, 4),
      external: matched.external.slice(0, 5),
      pcVault: matched.pcVault.slice(0, 4),
    };
  }, [trimmedQuery, matched, commResults, extResults, vaultResults]);

  const selectableItems = useMemo<PaletteSelectableItem[]>(() => {
    const list: PaletteSelectableItem[] = [];
    if (!trimmedQuery) {
      for (const g of QUICK_GENRES) {
        list.push({ type: 'genre', genre: g, path: `/web-arcade?genre=${encodeURIComponent(g)}` });
      }
      for (const cg of visibleMatches.community) {
        list.push({ type: 'community', game: cg, path: `/play/${cg.slug}` });
      }
      for (const eg of visibleMatches.external) {
        list.push({ type: 'external', game: eg, path: `/game/${eg.slug}` });
      }
      for (const vg of visibleMatches.pcVault) {
        list.push({ type: 'pc-vault', game: vg, path: `/game/${vg.slug}` });
      }
    } else {
      for (const item of matched.all.slice(0, 12)) {
        if (item.kind === 'community') {
          list.push({ type: 'community', game: item.game, path: `/play/${item.game.slug}` });
        } else if (item.kind === 'pc-vault') {
          list.push({ type: 'pc-vault', game: item.game, path: `/game/${item.game.slug}` });
        } else {
          list.push({ type: 'external', game: item.game, path: `/game/${item.game.slug}` });
        }
      }
      list.push({ type: 'viewAll', path: `/web-arcade?q=${encodeURIComponent(trimmedQuery)}` });
    }
    return list;
  }, [trimmedQuery, visibleMatches, matched.all]);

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
      if (item.type === 'external' || item.type === 'community' || item.type === 'pc-vault') {
        return item.game.id === idOrGenre;
      }
      return item.type === 'viewAll';
    });

  const navItems: Array<{ to: string; label: string; matchPaths: string[] }> = [
    { to: '/', label: t.nav.home, matchPaths: ['/'] },
    { to: '/web-arcade', label: t.nav.explore, matchPaths: ['/web-arcade', '/explore'] },
    { to: '/pc-vault', label: t.nav.pcVault, matchPaths: ['/pc-vault'] },
    { to: '/community', label: t.nav.community, matchPaths: ['/community', '/play'] },
    { to: '/create', label: t.nav.create, matchPaths: ['/create', '/studio', '/edit'] },
  ];

  const isNavItemActive = (paths: string[]) => {
    if (paths.includes('/')) return location.pathname === '/';
    return paths.some((p) => location.pathname.startsWith(p));
  };

  return (
    <>
      <header className="theme-surface sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--surface-glass)] backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 md:px-8">
          {/* Zone 1: Geometric Emblem + Brand Wordmark */}
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-1 py-0.5 text-start"
          >
            <svg
              className="h-5 w-5 shrink-0 text-[var(--text-primary)]"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path d="M4 6H20L17 12H7L4 6Z" fill="currentColor" />
              <path
                d="M8 14H16L14.5 19H9.5L8 14Z"
                style={{ fill: 'var(--accent)', transition: 'fill 450ms ease' }}
              />
            </svg>
            <span className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {t.brand.name}
            </span>
          </Link>

          {/* Zone 2: Clean Single-Line Typography Navigation */}
          <nav aria-label="Primary Navigation" className="hidden items-center gap-6 lg:flex">
            {navItems.map((item) => {
              const isActive = isNavItemActive(item.matchPaths);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative shrink-0 whitespace-nowrap rounded-sm py-1.5 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-[15px] h-[2px] transition-all duration-300 ${
                      isActive ? 'bg-[var(--accent)] opacity-100' : 'bg-transparent opacity-0'
                    }`}
                  />
                </NavLink>
              );
            })}
          </nav>

          {/* Zone 3: Search, Theme, Language & Account Controls */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop Ctrl+K Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.nav.searchPlaceholder}
              className="hidden h-10 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] xl:inline-flex"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="max-w-[130px] truncate">{t.nav.searchPlaceholder}</span>
              <kbd className="font-mono-tabular ms-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-tertiary)]">
                {t.nav.searchShortcut}
              </kbd>
            </button>

            {/* Icon Search Button (Compact Viewports) */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.nav.searchPlaceholder}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] xl:hidden"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t.nav.lightMode : t.nav.darkMode}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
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
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] sm:w-auto sm:px-3"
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
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-primary)] lg:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileOpen && (
          <nav
            aria-label="Mobile Navigation"
            className="border-t border-[var(--border-hairline)] bg-[var(--surface-container)] px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const isActive = isNavItemActive(item.matchPaths);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              <div className="mt-2 border-t border-[var(--border-hairline)] pt-2">
                {user ? (
                  <div className="flex flex-col gap-1">
                    <Link
                      to="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-container-high)]"
                    >
                      <User className="h-4 w-4 text-[var(--accent)]" />
                      <span>{t.nav.myProfile}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-start text-sm font-medium text-rose-500 hover:bg-rose-500/10"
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
                    className="w-full rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
                  >
                    {t.nav.signIn}
                  </button>
                )}
              </div>
            </div>
          </nav>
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
                            <span>{t.genres[g] ?? g}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Popular Games Across Web Arcade, Community & PC Vault */}
                  <div>
                    <p className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
                      <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
                      <span>{t.nav.searchTrendingPicks}</span>
                    </p>
                    <div className="space-y-1">
                      {visibleMatches.community.map((g) => {
                        const idx = getSelectableIndex('community', g.id);
                        const isActive = idx === activeIndex;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => navigatePaletteItem(`/play/${g.slug}`)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${
                              isActive
                                ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                                : 'hover:bg-[var(--surface-container-high)]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md">
                                <GameCoverImage
                                  src={g.cover_image}
                                  title={g.title}
                                  genre={g.genre}
                                  description={g.description}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                  {g.title}
                                </p>
                                <p className="truncate text-xs text-[var(--text-secondary)]">
                                  {t.genres[g.genre] ?? g.genre}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                              {t.nav.searchCommunityBadge}
                            </span>
                          </button>
                        );
                      })}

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
                                  {t.genres[g.genre] ?? g.genre}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                              {getPlatformLabel(g.platform, lang)}
                            </span>
                          </button>
                        );
                      })}

                      {visibleMatches.pcVault.map((g) => {
                        const idx = getSelectableIndex('pc-vault', g.id);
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
                                  src={g.heroUrl || g.posterUrl}
                                  fallbackSrc={g.fallbackPosterUrl}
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
                                  {t.pcVault.genres[g.genre] ?? g.genre}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                              {t.nav.searchPcVaultBadge}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : matched.all.length === 0 ? (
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
                  {matched.all.slice(0, 12).map((item) => {
                    if (item.kind === 'community') {
                      const g = item.game;
                      const idx = getSelectableIndex('community', g.id);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={`comm-${g.id}`}
                          type="button"
                          onClick={() => navigatePaletteItem(`/play/${g.slug}`)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start transition-colors ${
                            isActive
                              ? 'bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]'
                              : 'hover:bg-[var(--surface-container-high)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md">
                              <GameCoverImage
                                src={g.cover_image}
                                title={g.title}
                                genre={g.genre}
                                description={g.description}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {g.title}
                              </p>
                              <p className="truncate text-xs text-[var(--text-secondary)]">
                                {t.genres[g.genre] ?? g.genre} · @{g.creator?.username ?? 'creator'}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                            {t.nav.searchCommunityBadge}
                          </span>
                        </button>
                      );
                    }

                    if (item.kind === 'pc-vault') {
                      const g = item.game;
                      const idx = getSelectableIndex('pc-vault', g.id);
                      const isActive = idx === activeIndex;
                      const title = g.title_en;
                      return (
                        <button
                          key={`vault-${g.id}`}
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
                                src={g.heroUrl || g.posterUrl}
                                fallbackSrc={g.fallbackPosterUrl}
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
                                {t.pcVault.genres[g.genre] ?? g.genre} ·{' '}
                                {g.sizePreinstalled ?? g.sizeRepack}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                            {t.nav.searchPcVaultBadge}
                          </span>
                        </button>
                      );
                    }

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
                              {t.genres[g.genre] ?? g.genre}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                          {getPlatformLabel(g.platform, lang)}
                        </span>
                      </button>
                    );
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
