import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Inbox,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Loader2,
  Mail,
  MessageSquare,
  Monitor,
  Pencil,
  BookOpen,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Star,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { dataProvider } from '../services/dataProvider';
import { isMissingGameCover } from '../utils/gameCover';
import { isSafeAdminCoverUrl } from '../utils/adminCoverUpload';
import { getAdminCatalogCounts } from '../utils/adminCatalogDisplay';
import { canViewGameSubmissions, DEFAULT_MODERATOR_PERMISSIONS } from '../utils/adminAccess';
import type {
  AdminCatalogGame,
  AdminAccess,
  AdminPermissions,
  AdminScopeKey,
  AdminScopes,
  AdminUser,
  ManagedGame,
  SiteSetting,
  SupportTicket,
  SupportTicketStatus,
  SupportTicketType,
  OfficialStoreLink,
  OfficialStorePlatform,
  PcSystemRequirements,
} from '../types';
import { normalizeOfficialStoreLinks, OFFICIAL_STORE_PLATFORMS } from '../utils/pcGameCatalog';
import { detectAdminStorePlatform, sortAdminStoreLinks } from '../utils/pcStorefronts';
import { MobileGamesAdminPanel } from '../components/MobileGamesAdminPanel';
import { AdminCoverImageField } from '../components/AdminCoverImageField';
import { GameCoverImage } from '../components/GameCoverImage';
import { AdminCatalogIdentity } from '../components/admin/AdminCatalogIdentity';
import { ResponsivePagination } from '../components/ResponsivePagination';
import { AdminActivityLogPanel } from '../components/admin/AdminActivityLogPanel';
import { AdminHelpGuidePanel } from '../components/admin/AdminHelpGuidePanel';
import { GameSubmissionsAdminPanel } from '../components/admin/GameSubmissionsAdminPanel';
import { DeveloperGamesAdminPanel } from '../components/admin/DeveloperGamesAdminPanel';
import { DeveloperEmailAdminPanel } from '../components/admin/DeveloperEmailAdminPanel';
import { FeaturedDeveloperGamesAdminPanel } from '../components/admin/FeaturedDeveloperGamesAdminPanel';
import { DeveloperRightsDecisionModal, type DeveloperRightsDecisionInput } from '../components/admin/DeveloperRightsDecisionModal';
import { SupportTicketReplyComposer } from '../components/admin/SupportTicketReplyComposer';
import { PendingPromotionRequestsBadge, PendingSubmissionsBadge } from '../components/admin/GameSubmissionStatus';
import { PasteImageZone, ImagePasteTargetSwitcher } from '../components/PasteImageZone';
import { countPendingGameSubmissions } from '../services/gameSubmissionService';
import { countNewFeaturedPromotionRequestsForAdmin, FEATURED_PROMOTION_REQUESTS_CHANGED } from '../services/featuredPromotionRequestService';
import { supabase } from '../services/supabaseClient';
import { isAdminAuditOwner, logAdminActivity } from '../services/adminAuditService';
import { sendDeveloperRightsDecisionEmail, type DeveloperRightsDecision } from '../services/developerRightsAdminService';
import { beginAdminTabStripDrag, consumeAdminTabClickSuppression, createAdminTabStripDragState, getAdminTabLogicalAction, getAdminTabScrollDelta, stripUnauthorizedAuditTab, type AdminTabStripSide } from '../utils/adminTabStrip';
import { appendScreenshotUrls, formatCompressionStats, MAX_GAME_SCREENSHOTS } from '../utils/clipboardImage';
import { useFormImagePaste } from '../hooks/useFormImagePaste';
import { OptionalGameDetailsFields } from '../components/admin/OptionalGameDetailsFields';
import { HeroPlacementControls } from '../components/admin/HeroPlacementControls';
import { HeroPlacementBadges } from '../components/admin/HeroPlacementBadges';
import { HeroPlacementsAdminPanel } from '../components/admin/HeroPlacementsAdminPanel';
import { emptyOptionalGameDetails, optionalDetailsToMetadata, readOptionalGameDetails, type OptionalGameDetails } from '../utils/gameDetails';
import { isSafeDeveloperRightsGamePageUrl, parseDeveloperRightsTicket } from '../utils/developerRightsTicket';
import { useGameHeroPlacements } from '../hooks/useGameHeroPlacements';
import { getGameHeroPlacement, type HeroCatalogGame } from '../utils/gameHeroPlacements';
import { setGameHeroPlacement } from '../services/gameHeroPlacementService';
import { triggerSeoRebuild } from '../services/seoRebuildService';
import { normalizeUnifiedCategory, preserveLegacyGenreAsTag } from '../utils/unifiedCategories';
import { UnifiedCategorySelect } from '../components/UnifiedCategorySelect';

type AdminTab = 'games' | 'pc-games' | 'mobile-games' | 'submissions' | 'developer-games' | 'featured-games' | 'hero-placements' | 'developer-email' | 'settings' | 'ownership' | 'tickets' | 'audit' | 'guide';
const ADMIN_TAB_IDS: AdminTab[] = ['games', 'pc-games', 'mobile-games', 'submissions', 'developer-games', 'featured-games', 'hero-placements', 'developer-email', 'settings', 'ownership', 'tickets', 'audit', 'guide'];

function isAdminTab(value: string | null): value is AdminTab {
  return value !== null && ADMIN_TAB_IDS.includes(value as AdminTab);
}
type GameStatusFilter = 'all' | 'featured' | 'hidden' | 'custom-db';
type CoverFilter = 'all' | 'missing';
type CompressionStats = { originalSize: number; compressedSize: number; savingsPercent: number };

const EMPTY_PERMISSIONS: AdminPermissions = {
  can_add_games: false,
  can_edit_games: false,
  can_delete_games: false,
  can_manage_settings: false,
  can_manage_tickets: false,
};

const EMPTY_SCOPES: AdminScopes = {
  manage_web_games: false,
  manage_pc_games: false,
  manage_mobile_games: false,
  manage_game_submissions: false,
  manage_featured_games: false,
  manage_hero_placements: false,
  send_developer_emails: false,
  manage_complaints: false,
  manage_announcements: false,
  manage_settings: false,
};

const DEFAULT_MODERATOR_SCOPES: AdminScopes = {
  ...EMPTY_SCOPES,
  manage_web_games: true,
  manage_pc_games: true,
  manage_mobile_games: true,
};

const SCOPE_LABELS: Array<[AdminScopeKey, string, string]> = [
  ['manage_web_games', 'ألعاب المتصفح (Web)', 'Web Arcade'],
  ['manage_pc_games', 'ألعاب PC الرسمية', 'Official PC Games'],
  ['manage_mobile_games', 'ألعاب الهاتف (Mobile)', 'Mobile Games'],
  ['manage_game_submissions', 'عرض جميع طلبات إضافة الألعاب', 'View all game submissions'],
  ['manage_featured_games', 'إدارة أفضل ألعاب المطورين', 'Manage Featured Developer Games'],
  ['manage_hero_placements', 'تخصيص مواضع Hero', 'Customize Hero placements'],
  ['send_developer_emails', 'مراسلة المطورين (إرسال بريد)', 'Developer Email (Send Outbox)'],
  ['manage_complaints', 'إدارة الشكاوى', 'Complaints'],
  ['manage_announcements', 'نشر الإعلانات', 'Announcements'],
  ['manage_settings', 'إعدادات الموقع', 'Site Settings'],
];

type AdminScopePreset = 'web' | 'pc' | 'mobile' | 'featured' | 'hero' | 'complaints' | 'all' | 'custom';
const ADMIN_SCOPE_PRESETS: Record<Exclude<AdminScopePreset, 'custom'>, AdminScopes> = {
  web: { ...EMPTY_SCOPES, manage_web_games: true },
  pc: { ...EMPTY_SCOPES, manage_pc_games: true },
  mobile: { ...EMPTY_SCOPES, manage_mobile_games: true },
  featured: { ...EMPTY_SCOPES, manage_featured_games: true },
  hero: { ...EMPTY_SCOPES, manage_hero_placements: true },
  complaints: { ...EMPTY_SCOPES, manage_complaints: true },
  all: Object.fromEntries(Object.keys(EMPTY_SCOPES).map((key) => [key, true])) as AdminScopes,
};

function permissionsForScopes(scopes: AdminScopes): AdminPermissions {
  const canManageGames = scopes.manage_web_games || scopes.manage_pc_games || scopes.manage_mobile_games;
  const canDeleteGames = scopes.manage_web_games && scopes.manage_pc_games && scopes.manage_mobile_games;
  return {
    can_add_games: canManageGames,
    can_edit_games: canManageGames,
    can_delete_games: canDeleteGames,
    can_manage_settings: scopes.manage_settings || scopes.manage_announcements,
    can_manage_tickets: scopes.manage_complaints,
  };
}


const REQUIREMENT_FIELDS: Array<[keyof PcSystemRequirements, string, string]> = [
  ['os', 'نظام التشغيل', 'Operating system'],
  ['cpu', 'المعالج', 'CPU'],
  ['ram', 'الذاكرة', 'RAM'],
  ['gpu', 'بطاقة الرسومات', 'GPU'],
  ['storage', 'المساحة التخزينية', 'Storage'],
];
const ADMIN_GAMES_PAGE_SIZE = 24;

function emptyGame(catalog: ManagedGame['catalog'] = 'web_arcade'): ManagedGame {
  return {
    catalog,
    slug: '',
    title_en: '',
    title_ar: '',
    summary_en: '',
    summary_ar: '',
    genre: 'arcade_casual',
    tags: [],
    screenshots: [],
    rating: 4.5,
    play_url: '',
    cover_url: '',
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
    payload: {},
  };
}

export const AdminDashboard: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { updateSettings: updateGlobalSettings } = useSiteSettings();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => (isArabic ? ar : en);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<AdminTab>(() => {
    const requested = new URLSearchParams(location.search).get('tab');
    return isAdminTab(requested) ? requested : 'games';
  });
  const [games, setGames] = useState<AdminCatalogGame[]>([]);
  const [pcGames, setPcGames] = useState<AdminCatalogGame[]>([]);
  const [submissionPendingCount, setSubmissionPendingCount] = useState<number | null>(null);
  const [submissionPendingCountError, setSubmissionPendingCountError] = useState(false);
  const [promotionRequestPendingCount, setPromotionRequestPendingCount] = useState<number | null>(null);
  const [promotionRequestPendingCountError, setPromotionRequestPendingCountError] = useState(false);
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [gameSearch, setGameSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<GameStatusFilter>('all');
  const [coverFilter, setCoverFilter] = useState<CoverFilter>('all');
  const [gamePage, setGamePage] = useState(1);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [currentEmail, setCurrentEmail] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [moderatorPermissions, setModeratorPermissions] = useState<AdminPermissions>(DEFAULT_MODERATOR_PERMISSIONS);
  const [moderatorScopes, setModeratorScopes] = useState<AdminScopes>(DEFAULT_MODERATOR_SCOPES);
  const [scopePreset, setScopePreset] = useState<AdminScopePreset>('custom');
  const [editingAdminEmail, setEditingAdminEmail] = useState<string | null>(null);
  const [buyerEmail, setBuyerEmail] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [transferComplete, setTransferComplete] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [ticketCountError, setTicketCountError] = useState(false);
  const [ticketActionId, setTicketActionId] = useState<string | null>(null);
  const [replyTicketId, setReplyTicketId] = useState<string | null>(null);
  const [decisionModal, setDecisionModal] = useState<{ ticket: SupportTicket; decision: DeveloperRightsDecision } | null>(null);
  const [settings, setSettings] = useState({
    hero_announcement: '',
    maintenance_banner: '',
    hero_autoplay_ms: '4000',
    support_email: '',
  });
  const [form, setForm] = useState<ManagedGame>(emptyGame());
  const [homepageHeroEnabled, setHomepageHeroEnabled] = useState(false);
  const [sectionHeroEnabled, setSectionHeroEnabled] = useState(false);
  const { placements: heroPlacements } = useGameHeroPlacements();
  const [gameDetails, setGameDetails] = useState<OptionalGameDetails>(emptyOptionalGameDetails);
  const [editingEntry, setEditingEntry] = useState<AdminCatalogGame | null>(null);
  const [saving, setSaving] = useState(false);
  const [seoRebuildBusy, setSeoRebuildBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingScreenshots, setUploadingScreenshots] = useState(false);
  const [compression, setCompression] = useState<CompressionStats | null>(null);
  const [screenshotCompression, setScreenshotCompression] = useState<CompressionStats | null>(null);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [officialStoreLinks, setOfficialStoreLinks] = useState<OfficialStoreLink[]>([
    { platform: 'Steam', url: '' },
  ]);
  const [recommendedRequirements, setRecommendedRequirements] = useState<PcSystemRequirements>({});
  const [performanceWeight, setPerformanceWeight] = useState<'light' | 'medium' | 'heavy' | 'ultra'>('medium');
  const editorRef = useRef<HTMLFormElement>(null);
  const tabStripRef = useRef<HTMLElement>(null);
  const tabStripDragStateRef = useRef(createAdminTabStripDragState());
  const tabStripDragCleanupRef = useRef<(() => void) | null>(null);
  const [tabStripOverflow, setTabStripOverflow] = useState({ left: false, right: false });
  const [tabStripDragging, setTabStripDragging] = useState(false);

  const updateTabStripOverflow = useCallback(() => {
    const element = tabStripRef.current;
    if (!element) {
      setTabStripOverflow({ left: false, right: false });
      return;
    }
    const container = element.getBoundingClientRect();
    const childRects = Array.from(element.children).map((child) => child.getBoundingClientRect());
    if (childRects.length === 0) {
      setTabStripOverflow({ left: false, right: false });
      return;
    }
    setTabStripOverflow({
      left: Math.min(...childRects.map((rect) => rect.left)) < container.left - 1,
      right: Math.max(...childRects.map((rect) => rect.right)) > container.right + 1,
    });
  }, []);

  useEffect(() => {
    const element = tabStripRef.current;
    if (!element) return;
    updateTabStripOverflow();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateTabStripOverflow);
    observer?.observe(element);
    Array.from(element.children).forEach((child) => observer?.observe(child));
    element.addEventListener('scroll', updateTabStripOverflow, { passive: true });
    window.addEventListener('resize', updateTabStripOverflow, { passive: true });
    return () => {
      observer?.disconnect();
      element.removeEventListener('scroll', updateTabStripOverflow);
      window.removeEventListener('resize', updateTabStripOverflow);
    };
  }, [access, authorized, updateTabStripOverflow]);

  useEffect(() => () => {
    tabStripDragCleanupRef.current?.();
    tabStripDragCleanupRef.current = null;
  }, []);

  useEffect(() => {
    const activeTab = tabStripRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    activeTab?.scrollIntoView?.({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
    updateTabStripOverflow();
  }, [tab, access, updateTabStripOverflow]);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setChecking(true);
    if (!user) {
      setAuthorized(false);
      setAccess(null);
      setTickets([]);
      setAdmins([]);
      setGames([]);
      setPcGames([]);
      setChecking(false);
      return;
    }
    dataProvider
      .getAdminAccess()
      .then((result) => {
        if (!active) return;
        setAccess(result);
        setAuthorized(result.authorized);
        const requestedTab = new URLSearchParams(location.search).get('tab');
        const safeSearch = stripUnauthorizedAuditTab(location.search, result.isOwner);
        if (safeSearch !== location.search) navigate({ pathname: location.pathname, search: safeSearch }, { replace: true });
        const requestedAllowed = result.isOwner || (requestedTab === 'games' && result.scopes.manage_web_games)
          || (requestedTab === 'pc-games' && result.scopes.manage_pc_games)
          || (requestedTab === 'mobile-games' && result.scopes.manage_mobile_games)
          || (requestedTab === 'submissions' && canViewGameSubmissions(result))
          || (requestedTab === 'developer-games' && (result.scopes.manage_web_games || result.scopes.manage_pc_games || result.scopes.manage_mobile_games))
          || (requestedTab === 'featured-games' && result.scopes.manage_featured_games)
          || (requestedTab === 'hero-placements' && (result.scopes.manage_hero_placements || result.scopes.manage_featured_games || result.scopes.manage_web_games || result.scopes.manage_pc_games || result.scopes.manage_mobile_games))
          || (requestedTab === 'developer-email' && result.scopes.send_developer_emails)
          || (requestedTab === 'settings' && (result.scopes.manage_settings || result.scopes.manage_announcements))
          || (requestedTab === 'tickets' && (result.scopes.manage_complaints || result.isSupportInbox))
          || requestedTab === 'guide';
        if (isAdminTab(requestedTab) && requestedAllowed) setTab(requestedTab);
        else if (!result.isOwner) {
          const firstTab: AdminTab = result.scopes.manage_web_games ? 'games'
            : result.scopes.manage_pc_games ? 'pc-games'
              : result.scopes.manage_mobile_games ? 'mobile-games'
                : result.scopes.manage_featured_games ? 'featured-games'
                  : (result.scopes.manage_hero_placements || result.scopes.manage_web_games || result.scopes.manage_pc_games || result.scopes.manage_mobile_games) ? 'hero-placements'
                    : result.scopes.send_developer_emails ? 'developer-email'
                    : result.scopes.manage_game_submissions ? 'submissions'
                      : result.scopes.manage_complaints || result.isSupportInbox ? 'tickets'
                        : result.scopes.manage_announcements || result.scopes.manage_settings ? 'settings' : 'guide';
          setTab(firstTab);
        }
      })
      .catch(() => {
        if (active) {
          setAuthorized(false);
          setAccess(null);
          setTickets([]);
          setAdmins([]);
          setGames([]);
          setPcGames([]);
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!authorized || !access) return;
    let active = true;
    const canViewWebGames = access.isOwner || access.scopes.manage_web_games;
    const canViewPcGames = access.isOwner || access.scopes.manage_pc_games;
    const canViewSettings = access.isOwner || access.scopes.manage_settings || access.scopes.manage_announcements;
    Promise.all([
      canViewWebGames ? dataProvider.listCatalogGamesForAdmin() : Promise.resolve([]),
      canViewPcGames ? dataProvider.listOfficialPcGamesForAdmin() : Promise.resolve([]),
      access.isOwner ? dataProvider.listAdminUsers() : Promise.resolve([]),
      canViewSettings ? dataProvider.listSiteSettings() : Promise.resolve([]),
      dataProvider.getCurrentAdminEmail(),
    ])
      .then(([managed, pcManaged, adminUsers, rows, email]) => {
        if (!active) return;
        setGames(managed);
        setPcGames(pcManaged);
        setAdmins(adminUsers);
        setCurrentEmail(email ?? '');
        const editableSettings = rows.filter(({ key }) =>
          ['hero_announcement', 'maintenance_banner', 'hero_autoplay_ms', 'support_email'].includes(key)
        );
        setSettings((current) => ({
          ...current,
          ...Object.fromEntries(editableSettings.map((row) => [row.key, row.value])),
        }));
      })
      .catch((error: unknown) => {
        showToast(error instanceof Error ? error.message : 'Could not load admin data.', 'error');
      });
    return () => {
      active = false;
    };
  }, [access, authorized, showToast]);

  const refreshTickets = useCallback(async (showLoading = false) => {
    if (showLoading) setTicketLoading(true);
    try {
      const currentTickets = await dataProvider.listSupportTickets();
      setTickets(currentTickets);
      setTicketCountError(false);
    } catch (error) {
      setTicketCountError(true);
      throw error;
    } finally {
      if (showLoading) setTicketLoading(false);
    }
  }, []);

  useEffect(() => {
    const canViewTicketInbox = Boolean(authorized && access
      && (access.isOwner || access.isSupportInbox || access.scopes.manage_complaints));
    if (!canViewTicketInbox) {
      setTickets([]);
      setTicketCountError(false);
      return;
    }
    let active = true;
    const refresh = () => {
      void refreshTickets(true).catch(() => undefined);
    };
    const refreshQuietly = () => {
      void dataProvider.listSupportTickets().then((currentTickets) => {
        if (!active) return;
        setTickets(currentTickets);
        setTicketCountError(false);
      }).catch(() => {
        if (active) setTicketCountError(true);
      });
    };
    refresh();
    window.addEventListener('focus', refreshQuietly);
    const channel = supabase?.channel(`admin-support-tickets-${user?.id ?? 'session'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_tickets' }, refreshQuietly)
      .subscribe();
    return () => {
      active = false;
      window.removeEventListener('focus', refreshQuietly);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [access, authorized, refreshTickets, user?.id]);

  const pageTitle = useMemo(
    () => txt('لوحة إدارة PlayForge', 'PlayForge Administration'),
    [isArabic]
  );

  const gamesForTab = tab === 'pc-games' ? pcGames : games;
  const filteredGames = useMemo(() => {
    const query = gameSearch.trim().toLocaleLowerCase();
    return gamesForTab.filter(({ game, source, isBuiltin }) => {
      if (statusFilter === 'featured' && !game.featured_hero) return false;
      if (statusFilter === 'hidden' && !game.hidden) return false;
      if (statusFilter === 'custom-db' && (source !== 'db' || isBuiltin)) return false;
      if (coverFilter === 'missing' && !isMissingGameCover(game.cover_url)) return false;
      if (!query) return true;
      return [game.title_en, game.title_ar, game.slug, game.genre]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [coverFilter, gameSearch, gamesForTab, statusFilter]);
  useEffect(() => { setGamePage(1); }, [tab, gameSearch, statusFilter, coverFilter]);
  const gamePageCount = Math.max(1, Math.ceil(filteredGames.length / ADMIN_GAMES_PAGE_SIZE));
  const visibleManagedGames = filteredGames.slice((gamePage - 1) * ADMIN_GAMES_PAGE_SIZE, gamePage * ADMIN_GAMES_PAGE_SIZE);

  const missingCoverCount = useMemo(
    () =>
      gamesForTab.filter(
        ({ game }) => isMissingGameCover(game.cover_url)
      ).length,
    [gamesForTab]
  );
  const catalogCounts = useMemo(() => getAdminCatalogCounts(gamesForTab), [gamesForTab]);
  const hiddenGameCount = catalogCounts.hidden;

  const canLoadSubmissions = canViewGameSubmissions(access);
  useEffect(() => {
    let active = true;
    if (!canLoadSubmissions) {
      setSubmissionPendingCount(null);
      setSubmissionPendingCountError(false);
      return () => { active = false; };
    }
    const refresh = async () => {
      try {
        const count = await countPendingGameSubmissions();
        if (active) {
          setSubmissionPendingCount(count);
          setSubmissionPendingCountError(false);
        }
      } catch {
        if (active) setSubmissionPendingCountError(true);
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    const channel = supabase?.channel(`admin-game-submissions-${user?.id ?? 'session'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_submissions' }, () => { void refresh(); })
      .subscribe();
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [canLoadSubmissions, user?.id]);

  const canLoadPromotionRequestCount = Boolean(authorized && access
    && (access.isOwner || access.scopes.manage_featured_games));
  useEffect(() => {
    let active = true;
    if (!canLoadPromotionRequestCount) {
      setPromotionRequestPendingCount(null);
      setPromotionRequestPendingCountError(false);
      return () => { active = false; };
    }
    const refresh = async () => {
      try {
        const count = await countNewFeaturedPromotionRequestsForAdmin();
        if (active) {
          setPromotionRequestPendingCount(count);
          setPromotionRequestPendingCountError(false);
        }
      } catch {
        if (active) setPromotionRequestPendingCountError(true);
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(FEATURED_PROMOTION_REQUESTS_CHANGED, refresh);
    const timer = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener(FEATURED_PROMOTION_REQUESTS_CHANGED, refresh);
      window.clearInterval(timer);
    };
  }, [canLoadPromotionRequestCount]);

  const isOwner = access?.isOwner ?? false;
  const activeGameScope: AdminScopeKey | null = tab === 'games' ? 'manage_web_games' : tab === 'pc-games' ? 'manage_pc_games' : tab === 'mobile-games' ? 'manage_mobile_games' : null;
  const hasActiveGameScope = isOwner || Boolean(activeGameScope && access?.scopes[activeGameScope]);
  const canAddGames = isOwner || Boolean(activeGameScope && access?.scopes[activeGameScope] && access.permissions.can_add_games);
  const canEditGames = isOwner || Boolean(activeGameScope && access?.scopes[activeGameScope] && access.permissions.can_edit_games);
  const canDeleteGames = isOwner || Boolean(activeGameScope && access?.scopes[activeGameScope] && access.permissions.can_delete_games);
  const canManageSettings = isOwner || Boolean(access?.scopes.manage_settings);
  const canManageAnnouncements = isOwner || Boolean(access?.scopes.manage_announcements);
  const canManageFeaturedGames = isOwner || Boolean(access?.scopes.manage_featured_games);
  const canManageDeveloperGames = isOwner || Boolean(access?.scopes.manage_web_games || access?.scopes.manage_pc_games || access?.scopes.manage_mobile_games);
  const developerPlatformAccess = {
    web: {
      canAdd: isOwner || Boolean(access?.scopes.manage_web_games && access.permissions.can_add_games),
      canEdit: isOwner || Boolean(access?.scopes.manage_web_games && access.permissions.can_edit_games),
    },
    pc: {
      canAdd: isOwner || Boolean(access?.scopes.manage_pc_games && access.permissions.can_add_games),
      canEdit: isOwner || Boolean(access?.scopes.manage_pc_games && access.permissions.can_edit_games),
    },
    mobile: {
      canAdd: isOwner || Boolean(access?.scopes.manage_mobile_games && access.permissions.can_add_games),
      canEdit: isOwner || Boolean(access?.scopes.manage_mobile_games && access.permissions.can_edit_games),
    },
  };
  const canManageHeroPlacements = isOwner || Boolean(access?.scopes.manage_hero_placements || access?.scopes.manage_featured_games || access?.scopes.manage_web_games || access?.scopes.manage_pc_games || access?.scopes.manage_mobile_games);
  const canManageHomepageHero = canManageFeaturedGames || Boolean(access?.scopes.manage_hero_placements);
  const canManageSectionHero = isOwner || Boolean(access?.scopes.manage_hero_placements || access?.scopes[form.catalog === 'web_arcade' ? 'manage_web_games' : 'manage_pc_games']);
  const canSendDeveloperEmails = isOwner || Boolean(access?.scopes.send_developer_emails);
  const canViewAuditLog = isAdminAuditOwner({ isOwner });
  const canViewTickets = isOwner || Boolean(access?.isSupportInbox || access?.scopes.manage_complaints);
  const canResolveDeveloperRights = isOwner || Boolean(access?.isSupportInbox || access?.scopes.manage_complaints);
  const canViewGames = hasActiveGameScope;
  const canReviewSubmissions = canViewGameSubmissions(access);
  const newTicketCount = tickets.filter((ticket) => ticket.status === 'new').length;

  const updateForm = <K extends keyof ManagedGame>(key: K, value: ManagedGame[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateMinimumRequirement = (key: keyof PcSystemRequirements, value: string) =>
    setForm((current) => ({
      ...current,
      minimum_requirements: { ...(current.minimum_requirements ?? {}), [key]: value },
    }));

  const refreshGames = async () => {
    const [webGames, officialPcGames] = await Promise.all([
      dataProvider.listCatalogGamesForAdmin(),
      dataProvider.listOfficialPcGamesForAdmin(),
    ]);
    setGames(webGames);
    setPcGames(officialPcGames);
  };

  const editGame = (entry: AdminCatalogGame) => {
    const payload = entry.game.payload ?? {};
    setGameDetails(readOptionalGameDetails(payload));
    setForm({
      ...entry.game,
      allow_iframe: false,
      genre: normalizeUnifiedCategory(entry.game.genre),
      tags: preserveLegacyGenreAsTag(entry.game.genre, entry.game.tags),
    });
    setHomepageHeroEnabled(Boolean(getGameHeroPlacement(heroPlacements, entry.game.catalog, entry.game.slug, 'homepage')));
    setSectionHeroEnabled(Boolean(getGameHeroPlacement(heroPlacements, entry.game.catalog, entry.game.slug, 'section')));
    setOfficialStoreLinks(normalizeOfficialStoreLinks(payload.officialStoreLinks));
    setRecommendedRequirements(
      typeof payload.recommendedRequirements === 'object' && payload.recommendedRequirements !== null
        ? payload.recommendedRequirements as PcSystemRequirements
        : {}
    );
    setPerformanceWeight(
      payload.performanceWeight === 'light' || payload.performanceWeight === 'medium' ||
        payload.performanceWeight === 'heavy' || payload.performanceWeight === 'ultra'
        ? payload.performanceWeight
        : 'medium'
    );
    setEditingEntry(entry);
    setCompression(null);
    setScreenshotCompression(null);
    setCoverUploadError(null);
    window.setTimeout(
      () => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      0
    );
  };

  const resetForm = (catalog: ManagedGame['catalog'] = tab === 'pc-games' ? 'pc_official' : 'web_arcade') => {
    setForm(emptyGame(catalog));
    setHomepageHeroEnabled(false);
    setSectionHeroEnabled(false);
    setGameDetails(emptyOptionalGameDetails());
    setEditingEntry(null);
    setCompression(null);
    setScreenshotCompression(null);
    setCoverUploadError(null);
    setOfficialStoreLinks([{ platform: 'Steam', url: '' }]);
    setRecommendedRequirements({});
    setPerformanceWeight('medium');
  };

  const saveGame = async (event: React.FormEvent) => {
    event.preventDefault();
    if (uploading || uploadingScreenshots) return;
    if (!isSafeAdminCoverUrl(form.cover_url)) {
      setCoverUploadError(txt('يجب أن يكون رابط الغلاف HTTPS آمناً.', 'Cover image URLs must use safe HTTPS.'));
      return;
    }
    const previousCatalog = editingEntry?.game.catalog ?? form.catalog;
    const previousSlug = editingEntry?.game.slug ?? form.slug;
    const slugChanged = Boolean(editingEntry && (previousSlug !== form.slug || previousCatalog !== form.catalog));
    const previousHomepage = Boolean(editingEntry && getGameHeroPlacement(heroPlacements, previousCatalog, previousSlug, 'homepage'));
    const previousSection = Boolean(editingEntry && getGameHeroPlacement(heroPlacements, previousCatalog, previousSlug, 'section'));
    if (slugChanged && previousHomepage && !canManageHomepageHero) {
      showToast(txt('لا يمكن تغيير الرابط المختصر قبل نقل تعيين هيرو الصفحة الرئيسية بواسطة مسؤول مخوّل.', 'A manager with Homepage Hero access must move this assignment before the slug can change.'), 'error');
      return;
    }
    if (slugChanged && previousSection && !canManageSectionHero) {
      showToast(txt('لا يمكن تغيير الرابط المختصر قبل نقل تعيين هيرو القسم بواسطة مسؤول القسم.', 'A section manager must move this Section Hero assignment before the slug can change.'), 'error');
      return;
    }
    setSaving(true);
    try {
      await dataProvider.saveManagedGame(
        {
          ...form,
          allow_iframe: false,
          payload: {
            ...(form.payload ?? {}),
            ...optionalDetailsToMetadata(gameDetails),
            ...(form.catalog === 'pc_official'
              ? { officialStoreLinks: sortAdminStoreLinks(officialStoreLinks), recommendedRequirements, performanceWeight }
              : {}),
          },
        },
        editingEntry ? 'edit' : 'add'
      );
      if (form.catalog === 'web_arcade') {
        void triggerSeoRebuild({ reason: 'web-game-saved' }).then((result) => {
          if (result.triggered) showToast(txt('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
        });
      }
      const placementsToSync: Array<{ placement: 'homepage' | 'section'; allowed: boolean; previous: boolean; next: boolean }> = [
        { placement: 'homepage', allowed: canManageHomepageHero, previous: previousHomepage, next: homepageHeroEnabled },
        { placement: 'section', allowed: canManageSectionHero, previous: previousSection, next: sectionHeroEnabled },
      ];
      for (const item of placementsToSync) {
        if (!item.allowed || (!slugChanged && item.previous === item.next)) continue;
        if (slugChanged && item.previous) {
          await setGameHeroPlacement({ catalog: previousCatalog, slug: previousSlug, placement: item.placement, enabled: false });
        }
        if (item.next) {
          const previousPlacement = getGameHeroPlacement(heroPlacements, previousCatalog, previousSlug, item.placement);
          await setGameHeroPlacement({ catalog: form.catalog, slug: form.slug, placement: item.placement, enabled: true, displayOrder: previousPlacement?.display_order });
        } else if (item.previous && !slugChanged) {
          await setGameHeroPlacement({ catalog: form.catalog, slug: form.slug, placement: item.placement, enabled: false });
        }
      }
      const auditSection = form.catalog === 'web_arcade' ? 'web_games' : 'pc_games';
      void logAdminActivity({ section: auditSection, action: editingEntry ? 'update' : 'create', targetId: editingEntry?.game.id ?? form.slug, targetTitle: form.title_en, details: { catalog: form.catalog, cover: Boolean(form.cover_url), screenshots: form.screenshots?.length ?? 0 } });
      await refreshGames();
      resetForm();
      showToast(txt('تم حفظ اللعبة.', 'Game saved.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save this game.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const uploadCover = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setCoverUploadError(null);
    try {
      const uploadScope = form.catalog === 'web_arcade' ? 'manage_web_games' : 'manage_pc_games';
      const result = await dataProvider.uploadAdminGameAsset(file, 'cover', uploadScope);
      updateForm('cover_url', result.url);
      setCompression(result.compression);
      void logAdminActivity({ section: uploadScope === 'manage_web_games' ? 'web_games' : 'pc_games', action: 'update', targetId: editingEntry?.game.id ?? form.slug, targetTitle: form.title_en || 'Game cover', details: { cover: true } });
      showToast(txt('تم ضغط الغلاف ورفعه.', 'Cover compressed and uploaded.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Cover upload failed.';
      setCoverUploadError(message);
      showToast(message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const uploadScreenshots = async (files: File[]) => {
    if (!files.length) return;
    const available = Math.max(0, MAX_GAME_SCREENSHOTS - (form.screenshots?.length ?? 0));
    if (available === 0) {
      showToast(txt(`الحد الأقصى ${MAX_GAME_SCREENSHOTS} لقطات شاشة.`, `The limit is ${MAX_GAME_SCREENSHOTS} screenshots.`), 'error');
      return;
    }
    const selectedFiles = files.slice(0, available);
    if (selectedFiles.length < files.length) {
      showToast(txt(`يمكن إضافة ${available} لقطة فقط؛ الحد الأقصى ${MAX_GAME_SCREENSHOTS}.`, `Only ${available} more screenshot${available === 1 ? '' : 's'} can be added (maximum ${MAX_GAME_SCREENSHOTS}).`), 'error');
    }
    setUploadingScreenshots(true);
    try {
      const results = await Promise.allSettled(
        selectedFiles.map((file) => dataProvider.uploadAdminGameAsset(file, 'screenshot', form.catalog === 'web_arcade' ? 'manage_web_games' : 'manage_pc_games'))
      );
      const uploaded: Array<Awaited<ReturnType<typeof dataProvider.uploadAdminGameAsset>>> = [];
      let firstError: string | null = null;
      for (const result of results) {
        if (result.status === 'fulfilled') {
          uploaded.push(result.value);
        } else if (firstError === null) {
          firstError =
            result.reason instanceof Error ? result.reason.message : String(result.reason);
        }
      }

      if (uploaded.length > 0) {
        setForm((current) => ({
          ...current,
          screenshots: appendScreenshotUrls(current.screenshots ?? [], uploaded.map((result) => result.url)).screenshots,
        }));
        setScreenshotCompression(uploaded[0].compression);
        const scope = form.catalog === 'web_arcade' ? 'manage_web_games' : 'manage_pc_games';
        void logAdminActivity({ section: scope === 'manage_web_games' ? 'web_games' : 'pc_games', action: 'update', targetId: editingEntry?.game.id ?? form.slug, targetTitle: form.title_en || 'Game screenshots', details: { screenshots: uploaded.length } });
      }

      const failedCount = results.length - uploaded.length;
      if (failedCount > 0) {
        showToast(
          txt(
            `فشل رفع ${failedCount} من لقطات الشاشة.${firstError ? ` ${firstError}` : ''}`,
            `Failed to upload ${failedCount} screenshot${failedCount === 1 ? '' : 's'}.${firstError ? ` ${firstError}` : ''}`
          ),
          'error'
        );
      } else {
        showToast(txt('تم ضغط الصور ورفعها.', 'Screenshots compressed and uploaded.'), 'success');
      }
    } catch (error) {
      showToast(
        txt(
          `فشل رفع لقطات الشاشة: ${error instanceof Error ? error.message : 'خطأ غير معروف.'}`,
          `Screenshot upload failed: ${error instanceof Error ? error.message : 'Unknown error.'}`
        ),
        'error'
      );
    } finally {
      setUploadingScreenshots(false);
    }
  };

  const formImagePaste = useFormImagePaste({
    coverIsSet: Boolean(form.cover_url),
    screenshotsAvailable: (form.screenshots ?? []).length < MAX_GAME_SCREENSHOTS,
    onCover: (file) => { void uploadCover(file); },
    onScreenshots: uploadScreenshots,
  });

  if (authLoading || checking) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
      </div>
    );
  }
  if (!authorized) return <Navigate to="/" replace />;

  const deleteGame = async (entry: AdminCatalogGame) => {
    const { game, isBuiltin } = entry;
    const message = isBuiltin
      ? game.hidden
        ? txt(`استعادة اللعبة ${game.title_en} إلى الكتالوج؟`, `Restore ${game.title_en} to the catalog?`)
        : txt(`إخفاء اللعبة ${game.title_en} عن الزوار؟`, `Hide ${game.title_en} from visitors?`)
      : txt(`حذف اللعبة ${game.title_en} نهائياً؟`, `Permanently delete ${game.title_en}?`);
    if (!window.confirm(message)) return;
    try {
      if (isBuiltin) {
        await dataProvider.saveManagedGame({ ...game, hidden: !game.hidden }, 'edit');
        if (game.catalog === 'web_arcade') {
          void triggerSeoRebuild({ reason: 'web-game-visibility' }).then((result) => {
            if (result.triggered) showToast(txt('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
          });
        }
        void logAdminActivity({ section: game.catalog === 'web_arcade' ? 'web_games' : 'pc_games', action: game.hidden ? 'unhide' : 'hide', targetId: game.id ?? game.slug, targetTitle: game.title_en });
        await refreshGames();
        showToast(
          game.hidden ? txt('تمت استعادة اللعبة.', 'Game restored.') : txt('تم إخفاء اللعبة.', 'Game hidden.'),
          'success'
        );
      } else {
        const result = await dataProvider.deleteManagedGame(game);
        if (game.catalog === 'web_arcade') {
          void triggerSeoRebuild({ reason: 'web-game-deleted' }).then((rebuild) => {
            if (rebuild.triggered) showToast(txt('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
          });
        }
        void logAdminActivity({ section: game.catalog === 'web_arcade' ? 'web_games' : 'pc_games', action: 'delete', targetId: game.id ?? game.slug, targetTitle: game.title_en });
        await refreshGames();
        if (editingEntry?.game.id === game.id) resetForm();
        showToast(
          result.cleanupError
            ? txt(`حُذفت اللعبة لكن تعذر تنظيف صورة: ${result.cleanupError}`, `Game deleted, but image cleanup failed: ${result.cleanupError}`)
            : txt('تم حذف اللعبة وصورها غير المستخدمة.', 'Game and unused uploaded images deleted.'),
          result.cleanupError ? 'error' : 'success'
        );
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Delete failed.', 'error');
    }
  };

  const toggleGameVisibility = async (entry: AdminCatalogGame) => {
    try {
      await dataProvider.saveManagedGame({ ...entry.game, hidden: !entry.game.hidden }, 'edit');
      if (entry.game.catalog === 'web_arcade') {
        void triggerSeoRebuild({ reason: 'web-game-visibility' }).then((result) => {
          if (result.triggered) showToast(txt('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
        });
      }
      void logAdminActivity({ section: entry.game.catalog === 'web_arcade' ? 'web_games' : 'pc_games', action: entry.game.hidden ? 'unhide' : 'hide', targetId: entry.game.id ?? entry.game.slug, targetTitle: entry.game.title_en });
      await refreshGames();
      showToast(
        entry.game.hidden ? txt('تم إظهار اللعبة.', 'Game is visible.') : txt('تم إخفاء اللعبة.', 'Game hidden.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not change game visibility.', 'error');
    }
  };

  const toggleGameFeatured = async (entry: AdminCatalogGame) => {
    try {
      await dataProvider.saveManagedGame({
        ...entry.game,
        featured_hero: !entry.game.featured_hero,
      }, 'edit');
      void logAdminActivity({ section: entry.game.catalog === 'web_arcade' ? 'web_games' : 'pc_games', action: entry.game.featured_hero ? 'unfeature' : 'feature', targetId: entry.game.id ?? entry.game.slug, targetTitle: entry.game.title_en });
      await refreshGames();
      showToast(
        entry.game.featured_hero
          ? txt('أزيل تمييز Hero.', 'Hero feature removed.')
          : txt('تم تمييز اللعبة في Hero.', 'Game featured in Hero.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update Hero status.', 'error');
    }
  };

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    const supportEmail = settings.support_email.trim().toLowerCase();
    if (canManageSettings && supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
      showToast(txt('أدخل بريدًا إلكترونيًا صالحًا للدعم.', 'Enter a valid support email.'), 'error');
      return;
    }
    const interval = Math.min(15000, Math.max(1000, Number(settings.hero_autoplay_ms) || 4000));
    const allRows: SiteSetting[] = Object.entries({
      ...settings,
      support_email: supportEmail,
      hero_autoplay_ms: String(interval),
    }).map(([key, value]) => ({ key, value }));
    const rows = isOwner ? allRows : allRows.filter(({ key }) =>
      (canManageAnnouncements && ['hero_announcement', 'maintenance_banner'].includes(key))
      || (canManageSettings && ['hero_autoplay_ms', 'support_email'].includes(key)));
    try {
      await dataProvider.saveSiteSettings(rows);
      updateGlobalSettings(rows);
      setSettings((current) => ({ ...current, ...Object.fromEntries(rows.map((row) => [row.key, row.value])) }));
      void logAdminActivity({ section: canManageAnnouncements && !canManageSettings ? 'announcements' : 'settings', action: 'update', targetTitle: 'Site settings', details: { keys: rows.map((row) => row.key) } });
      const currentAccess = await dataProvider.getAdminAccess();
      setAccess(currentAccess);
      if (!currentAccess.isOwner && !currentAccess.isSupportInbox && !currentAccess.scopes.manage_complaints) setTickets([]);
      showToast(txt('تم حفظ إعدادات الموقع.', 'Site settings saved.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save site settings.', 'error');
    }
  };

  const rebuildSeoPagesNow = async () => {
    setSeoRebuildBusy(true);
    const result = await triggerSeoRebuild({ reason: 'manual', force: true });
    if (result.triggered) {
      showToast(txt('تم إرسال طلب التحديث إلى Vercel.', 'Rebuild request sent to Vercel.'), 'success');
    } else if (result.reason === 'DEPLOY_HOOK_NOT_CONFIGURED') {
      const hookSetting = ['VERCEL', 'DEPLOY', 'HOOK', 'URL'].join(String.fromCharCode(95));
      showToast(txt(`متغيّر ${hookSetting} غير مضاف بعد في إعدادات Vercel.`, `${hookSetting} is not configured in Vercel yet.`), 'error');
    } else {
      const detail = result.reason ? ` (${result.reason}${result.httpStatus ? ` · HTTP ${result.httpStatus}` : ''})` : '';
      showToast(`${txt('تعذر إرسال طلب إعادة البناء.', 'Could not request the rebuild.')}${detail}`, 'error');
    }
    setSeoRebuildBusy(false);
  };

  const addAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (editingAdminEmail) {
        await dataProvider.updateAdminPermissions(editingAdminEmail, moderatorPermissions, moderatorScopes);
        void logAdminActivity({ section: 'team', action: 'permissions_update', targetId: editingAdminEmail, targetTitle: editingAdminEmail, details: { scopes: moderatorScopes } });
      } else {
        await dataProvider.addAdminUser(newAdminEmail, moderatorPermissions, moderatorScopes);
        void logAdminActivity({ section: 'team', action: 'create', targetId: newAdminEmail.trim().toLowerCase(), targetTitle: newAdminEmail.trim().toLowerCase(), details: { scopes: moderatorScopes } });
      }
      setAdmins(await dataProvider.listAdminUsers());
      setNewAdminEmail('');
      setModeratorPermissions(DEFAULT_MODERATOR_PERMISSIONS);
      setModeratorScopes(DEFAULT_MODERATOR_SCOPES);
      setScopePreset('custom');
      setEditingAdminEmail(null);
      showToast(
        editingAdminEmail
          ? txt('تم تحديث صلاحيات المشرف.', 'Moderator permissions updated.')
          : txt('تمت إضافة مشرف.', 'Moderator added.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save moderator.', 'error');
    }
  };

  const removeAdmin = async (email: string) => {
    if (!isOwner || email === access?.ownerEmail) return;
    if (!window.confirm(txt(`إزالة صلاحية ${email}؟`, `Remove admin access for ${email}?`))) return;
    try {
      await dataProvider.removeAdminUser(email);
      void logAdminActivity({ section: 'team', action: 'delete', targetId: email, targetTitle: email });
      setAdmins(await dataProvider.listAdminUsers());
      showToast(txt('تم تحديث قائمة المسؤولين.', 'Administrator list updated.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove administrator.', 'error');
    }
  };

  const startEditingAdmin = (admin: AdminUser) => {
    if (!isOwner || admin.role === 'owner' || admin.email === access?.ownerEmail) return;
    setNewAdminEmail(admin.email);
    setModeratorPermissions({ ...admin.permissions });
    setModeratorScopes({ ...admin.scopes });
    setScopePreset('custom');
    setEditingAdminEmail(admin.email);
  };

  const transferOwnership = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOwner || !confirmTransfer) return;
    if (!window.confirm(txt('هل أنت متأكد من نقل ملكية الموقع بالكامل؟ لا يمكن التراجع عن ذلك من هذه الشاشة.', 'Transfer full site ownership? This cannot be undone from this screen.'))) return;
    try {
      const ownerEmail = buyerEmail.trim().toLowerCase();
      await dataProvider.transferOwnership(ownerEmail);
      updateGlobalSettings([{ key: 'owner_email', value: ownerEmail }]);
      setTransferComplete(true);
      setBuyerEmail('');
      setConfirmTransfer(false);
      setAdmins([]);
      setGames([]);
      setTickets([]);
      setAccess(await dataProvider.getAdminAccess());
      showToast(txt('تم نقل الملكية. حدّث VITE_ADMIN_EMAIL في Vercel.', 'Ownership transferred. Update VITE_ADMIN_EMAIL in Vercel.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not transfer ownership.', 'error');
    }
  };

  const toggleTicketStatus = async (ticket: SupportTicket) => {
    try {
      const status: SupportTicketStatus = ticket.status === 'new' ? 'processed' : 'new';
      await dataProvider.updateSupportTicketStatus(ticket.id, status);
      void logAdminActivity({ section: 'complaints', action: status === 'processed' ? 'resolve' : 'update', targetId: ticket.id, targetTitle: `${ticket.type} · ${ticket.id}`, details: { status } });
      await refreshTickets();
      showToast(txt('تم تحديث حالة الرسالة.', 'Ticket status updated.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update ticket.', 'error');
    }
  };

  const completeDeveloperRightsDecision = async (input: DeveloperRightsDecisionInput) => {
    if (!decisionModal) return;
    const { ticket, decision } = decisionModal;
    setTicketActionId(ticket.id);
    try {
      if (decision === 'claim') {
        await dataProvider.approveDeveloperRightsClaim(ticket.id, input.targetUsername, input.note);
      } else if (decision === 'remove') {
        await dataProvider.approveDeveloperRightsRemoval(ticket.id, input.note);
      } else {
        await dataProvider.rejectDeveloperRightsRequest(ticket.id, input.note);
      }

      let proofCleanupFailed = false;
      if (input.deleteProof && ticket.proof_image_path) {
        try {
          await dataProvider.deleteSupportTicketProof(ticket.id);
        } catch {
          proofCleanupFailed = true;
        }
      }

      void logAdminActivity({
        section: 'complaints',
        action: 'update',
        targetId: ticket.id,
        targetTitle: parseDeveloperRightsTicket(ticket.details)?.gameName || ticket.name || ticket.id,
        details: { decision, targetUsername: decision === 'claim' ? input.targetUsername.trim() : null },
      });
      const emailResult = await sendDeveloperRightsDecisionEmail(ticket.id, decision);
      setDecisionModal(null);
      await refreshTickets().catch(() => undefined);

      const emailMessage = emailResult.sent
        ? txt(`تم تنفيذ الإجراء وإرسال البريد الإلكتروني إلى ${ticket.email}.`, `Action completed and email sent to ${ticket.email}.`)
        : txt(`تم تنفيذ الإجراء، لكن تعذر إرسال البريد الإلكتروني إلى ${ticket.email}.`, `Action completed, but the email to ${ticket.email} could not be sent.`);
      const proofMessage = proofCleanupFailed
        ? txt(' تعذر حذف صورة الإثبات؛ يمكنك حذفها يدوياً من البطاقة.', ' The proof screenshot could not be deleted; remove it from the ticket card manually.')
        : '';
      showToast(emailMessage + proofMessage, emailResult.sent && !proofCleanupFailed ? 'success' : 'error');
    } finally {
      setTicketActionId(null);
    }
  };

  const deleteTicketProof = async (ticket: SupportTicket) => {
    if (!ticket.proof_image_path) return;
    setTicketActionId(ticket.id);
    try {
      await dataProvider.deleteSupportTicketProof(ticket.id);
      await refreshTickets();
      showToast(txt('تم حذف صورة الإثبات الخاصة بالطلب.', 'The request proof image was deleted.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete the proof image.', 'error');
    } finally {
      setTicketActionId(null);
    }
  };

  const deleteTicket = async (ticket: SupportTicket) => {
    if (!window.confirm(txt('هل تريد حذف هذه الرسالة وصورة الإثبات المرفقة نهائياً؟', 'Permanently delete this ticket and its attached proof image?'))) return;
    setTicketActionId(ticket.id);
    try {
      await dataProvider.deleteSupportTicket(ticket.id);
      void logAdminActivity({ section: 'complaints', action: 'delete', targetId: ticket.id, targetTitle: `${ticket.type} · ${ticket.id}` });
      await refreshTickets();
      showToast(txt('تم حذف الرسالة وصورة الإثبات إن وُجدت.', 'The ticket and any attached proof image were deleted.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not delete this ticket.', 'error');
    } finally {
      setTicketActionId(null);
    }
  };

  const openHeroGameEditor = (game: HeroCatalogGame) => {
    if (game.catalog === 'mobile_official') {
      setTab('mobile-games');
      window.setTimeout(() => window.dispatchEvent(new CustomEvent('playforge:admin-edit-mobile-game', { detail: { slug: game.slug } })), 50);
      return;
    }
    const targetTab = game.catalog === 'pc_official' ? 'pc-games' : 'games';
    const sourceGames = game.catalog === 'pc_official' ? pcGames : games;
    const entry = sourceGames.find((item) => item.game.slug === game.slug);
    if (!entry) return;
    setTab(targetTab);
    window.setTimeout(() => editGame(entry), 0);
  };

  const canEditHeroCatalog = (catalog: ManagedGame['catalog']) => isOwner || Boolean(
    access?.scopes[catalog === 'web_arcade' ? 'manage_web_games' : catalog === 'pc_official' ? 'manage_pc_games' : 'manage_mobile_games']
      && access.permissions.can_edit_games
  );

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode; count?: number | null; countError?: boolean }> = [
    ...(isOwner || access?.scopes.manage_web_games ? [{ id: 'games' as const, label: txt('صالة المتصفح', 'Web Arcade'), icon: <Gamepad2 className="h-4 w-4" /> }] : []),
    ...(isOwner || access?.scopes.manage_pc_games ? [{ id: 'pc-games' as const, label: txt('ألعاب PC الرسمية', 'Official PC Games'), icon: <Monitor className="h-4 w-4" /> }] : []),
    ...(isOwner || access?.scopes.manage_mobile_games ? [{ id: 'mobile-games' as const, label: txt('ألعاب الهاتف', 'Mobile Games'), icon: <Smartphone className="h-4 w-4" /> }] : []),
    ...(canReviewSubmissions ? [{ id: 'submissions' as const, label: txt('طلبات إضافة الألعاب', 'Game Submissions'), icon: <Inbox className="h-4 w-4" />, count: submissionPendingCount, countError: submissionPendingCountError }] : []),
    ...(canManageDeveloperGames ? [{ id: 'developer-games' as const, label: txt('ألعاب المطورين', 'Developer Games'), icon: <Gamepad2 className="h-4 w-4" /> }] : []),
    ...(canManageFeaturedGames ? [{ id: 'featured-games' as const, label: txt('أفضل ألعاب المطورين', 'Featured Games'), icon: <Star className="h-4 w-4" />, count: promotionRequestPendingCount, countError: promotionRequestPendingCountError }] : []),
    ...(canManageHeroPlacements ? [{ id: 'hero-placements' as const, label: txt('مواضع Hero', 'Hero Placements'), icon: <Star className="h-4 w-4" /> }] : []),
    ...(canSendDeveloperEmails ? [{ id: 'developer-email' as const, label: txt('مراسلة المطورين', 'Developer Email'), icon: <Mail className="h-4 w-4" /> }] : []),
    ...(canManageSettings || canManageAnnouncements ? [{ id: 'settings' as const, label: txt('إعدادات الموقع', 'Site settings'), icon: <Settings className="h-4 w-4" /> }] : []),
    ...(isOwner ? [{ id: 'ownership' as const, label: txt('الملكية والمسؤولون', 'Ownership & moderators'), icon: <Users className="h-4 w-4" /> }] : []),
    ...(canViewTickets ? [{ id: 'tickets' as const, label: txt('الشكاوى والصيانة', 'Complaints & maintenance'), icon: <MessageSquare className="h-4 w-4" />, count: newTicketCount, countError: ticketCountError }] : []),
    ...(canViewAuditLog ? [{ id: 'audit' as const, label: txt('سجل نشاط المشرفين', 'Moderator Activity Log'), icon: <span className="text-amber-500"><ShieldCheck className="h-4 w-4" /></span> }] : []),
    { id: 'guide', label: txt('دليل المشرفين', 'Admin Guide'), icon: <BookOpen className="h-4 w-4" /> },
  ];
  const displayedAdmins =
    access?.ownerEmail && !admins.some((admin) => admin.email === access.ownerEmail)
      ? [
          {
            email: access.ownerEmail,
            created_at: '',
            role: 'owner' as const,
            permissions: EMPTY_PERMISSIONS,
            scopes: EMPTY_SCOPES,
          },
          ...admins,
        ]
      : admins;

  const scrollTabStrip = (side: AdminTabStripSide) => {
    const element = tabStripRef.current;
    if (!element) return;
    element.scrollBy({
      left: getAdminTabScrollDelta(side),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  };

  const handleTabPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    tabStripDragCleanupRef.current?.();
    const strip = tabStripRef.current;
    if (!strip) return;
    tabStripDragCleanupRef.current = beginAdminTabStripDrag(
      strip,
      event.nativeEvent,
      tabStripDragStateRef.current,
      window,
      setTabStripDragging,
      updateTabStripOverflow,
      (callback) => { window.requestAnimationFrame(callback); },
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pt-8 pb-8 sm:px-6 max-sm:max-w-full max-sm:overflow-x-hidden max-sm:pb-24" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="flex min-w-0 items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <Shield className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="break-words font-display text-2xl font-bold">{pageTitle}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span className="break-all">{currentEmail}</span>
            {isOwner && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-500">
                {txt('المالك الرئيسي (Owner)', 'Primary Owner')}
              </span>
            )}
          </div>
        </div>
        <button type="button" onClick={() => setTab('guide')} aria-label={txt('دليل المشرفين', 'Open admin guide')} className="ms-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--accent)]"><BookOpen className="h-4 w-4" /><span className="hidden sm:inline">{txt('؟ مساعدة', '? Guide')}</span></button>
      </header>

      {transferComplete && (
        <p role="status" className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-4 text-sm text-[var(--accent)]">
          {txt(
            'اكتمل نقل الملكية. حدّث قيمة VITE_ADMIN_EMAIL في إعدادات Vercel إلى بريد المالك الجديد ثم أعد النشر.',
            'Ownership transfer is complete. Update VITE_ADMIN_EMAIL in Vercel to the new owner’s email and redeploy.'
          )}
        </p>
      )}

      {tabs.length === 0 && (
        <p className="rounded-xl border border-[var(--border-hairline)] p-4 text-sm text-[var(--text-secondary)]">
          {txt('لا توجد صلاحيات إدارية مفعّلة لهذا الحساب.', 'No administrative permissions are enabled for this account.')}
        </p>
      )}

      <div className="relative min-w-0 max-w-full">
        {tabStripOverflow.left && <><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-[var(--bg-canvas)] to-transparent" /><button type="button" onClick={() => scrollTabStrip('left')} aria-label={getAdminTabLogicalAction('left', isArabic ? 'rtl' : 'ltr') === 'previous' ? txt('التمرير إلى التبويبات السابقة', 'Scroll toward previous tabs') : txt('التمرير إلى التبويبات التالية', 'Scroll toward next tabs')} className="absolute left-0 top-0 z-20 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)]/95 text-[var(--text-secondary)] shadow-sm hover:text-[var(--accent)]"><ChevronLeft className="h-4 w-4" /></button></>}
        {tabStripOverflow.right && <><span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 z-10 w-10 bg-gradient-to-l from-[var(--bg-canvas)] to-transparent" /><button type="button" onClick={() => scrollTabStrip('right')} aria-label={getAdminTabLogicalAction('right', isArabic ? 'rtl' : 'ltr') === 'previous' ? txt('التمرير إلى التبويبات السابقة', 'Scroll toward previous tabs') : txt('التمرير إلى التبويبات التالية', 'Scroll toward next tabs')} className="absolute right-0 top-0 z-20 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container)]/95 text-[var(--text-secondary)] shadow-sm hover:text-[var(--accent)]"><ChevronRight className="h-4 w-4" /></button></>}
      <nav ref={tabStripRef} onPointerDown={handleTabPointerDown} onWheel={(event) => {
        const element = tabStripRef.current;
        if (!element || element.scrollWidth <= element.clientWidth) return;
        const delta = event.shiftKey ? (event.deltaY || event.deltaX) : Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
        if (!delta) return;
        event.preventDefault();
        element.scrollBy({ left: delta, behavior: 'auto' });
      }} onClickCapture={(event) => {
        if (!consumeAdminTabClickSuppression(tabStripDragStateRef.current)) return;
        event.preventDefault();
        event.stopPropagation();
      }} className={`scrollbar-none flex min-w-0 max-w-full snap-x gap-2 overflow-x-auto touch-pan-x border-b border-[var(--border-hairline)] pb-3 ${tabStripOverflow.left || tabStripOverflow.right ? 'px-14' : ''} ${tabStripDragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`} aria-label={pageTitle}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => {
              setTab(item.id);
              if (item.id === 'games' || item.id === 'pc-games') {
                resetForm(item.id === 'pc-games' ? 'pc_official' : 'web_arcade');
              }
            }}
            className={`inline-flex min-h-11 min-w-max shrink-0 snap-start items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === item.id
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}{item.label}{item.id === 'submissions' && <PendingSubmissionsBadge count={item.count ?? null} countError={Boolean(item.countError)} isArabic={isArabic} />}
            {item.id === 'featured-games' && <PendingPromotionRequestsBadge count={item.count ?? null} countError={Boolean(item.countError)} isArabic={isArabic} />}
            {item.id === 'tickets' && ((item.count ?? null) !== 0 || item.countError) && <span
              aria-label={item.countError || item.count === null
                ? txt('تعذر تحميل عدد الرسائل الجديدة', 'New ticket count unavailable')
                : txt(`${item.count} تذاكر جديدة`, `${item.count} ${item.count === 1 ? 'new ticket' : 'new tickets'}`)}
              title={item.countError || item.count === null
                ? txt('تعذر تحميل عدد الرسائل الجديدة', 'New ticket count unavailable')
                : txt(`${item.count} تذاكر جديدة`, `${item.count} ${item.count === 1 ? 'new ticket' : 'new tickets'}`)}
              className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-slate-950"
            >{item.countError || item.count === null ? '!' : (item.count ?? 0) > 99 ? '99+' : item.count}</span>}
          </button>
        ))}
      </nav>
      </div>

      {(tab === 'games' || tab === 'pc-games') && canViewGames && (
        <div className="grid min-h-0 min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
          <section className="min-w-0 space-y-3">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 className="min-w-0 break-words font-display text-lg font-bold">
                {tab === 'pc-games' ? txt('كتالوج ألعاب PC الرسمية', 'Official PC Games catalog') : txt('صالة المتصفح', 'Web Arcade catalog')}
              </h2>
              <span className="shrink-0 whitespace-nowrap text-xs text-[var(--text-secondary)]">{filteredGames.length} / {gamesForTab.length}</span>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {tab === 'games'
                ? txt(
                `الكتالوج الإداري: ${catalogCounts.visible} ظاهرة · ${catalogCounts.hidden} مخفية · الإجمالي: ${catalogCounts.total}.`,
                `Admin catalog: ${catalogCounts.visible} visible · ${catalogCounts.hidden} hidden · total: ${catalogCounts.total}.`,
              )
              : txt(`${hiddenGameCount} لعبة مخفية ضمن الإجمالي الإداري ولا تظهر للعامة.`, `${hiddenGameCount} hidden games are included in the admin total and excluded from public pages.`)}
            </p>
            <label className="relative block min-w-0 max-w-full">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={gameSearch}
                onChange={(event) => setGameSearch(event.target.value)}
                placeholder={txt('ابحث بالاسم أو الرابط أو النوع...', 'Search title, slug, or genre...')}
                aria-label={txt('البحث في جميع الألعاب', 'Search all games')}
                className="min-h-11 w-full min-w-0 max-w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] py-2.5 pe-3 ps-10 text-base sm:text-sm"
              />
            </label>
            <div className="flex flex-wrap gap-2" aria-label={txt('تصفية حسب الحالة', 'Filter by status')}>
              {([
                ['all', txt('الكل', 'All')],
                ['featured', txt('مميزة في ترتيب الكتالوج', 'Featured in catalog order')],
                ['hidden', txt('مخفية', 'Hidden')],
                ['custom-db', txt('ألعاب قاعدة البيانات', 'Custom DB')],
              ] as Array<[GameStatusFilter, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={`min-h-11 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${statusFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className="scrollbar-none flex snap-x gap-2 overflow-x-auto"
              aria-label={txt('تصفية حسب صورة الغلاف', 'Filter by cover image')}
            >
              {([
                ['all', txt('كل الأغلفة', 'All covers')],
                ['missing', `${txt('بدون صورة', 'Missing Cover Image')} (${missingCoverCount})`],
              ] as Array<[CoverFilter, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={coverFilter === value}
                  onClick={() => setCoverFilter(value)}
                  className={`min-h-11 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${coverFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {filteredGames.length === 0 && (
              <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">
                {txt('لا توجد ألعاب تطابق البحث أو عوامل التصفية.', 'No games match this search or filters.')}
              </p>
            )}
            {visibleManagedGames.map((entry) => {
              const { game } = entry;
              return (
                <article key={`${game.catalog}:${game.slug}`} className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
                  <AdminCatalogIdentity game={game} language={lang} />
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1">
                      {game.catalog === 'pc_official' ? txt('PC رسمية', 'Official PC') : 'Web Arcade'}
                    </span>
                    <span className={`rounded-full px-2 py-1 ${entry.source === 'db' ? 'bg-violet-500/15 text-violet-500' : 'bg-slate-500/15 text-[var(--text-secondary)]'}`}>
                      {entry.source === 'db' ? 'DB' : txt('مدمجة', 'Built-in')}
                    </span>
                    {game.featured_hero && <span className="rounded-full bg-amber-500/15 px-2 py-1 text-amber-500">{txt('مميزة في الكتالوج', 'Catalog featured')}</span>}
                    {game.hidden && <span className="rounded-full bg-rose-500/15 px-2 py-1 text-rose-500">{txt('مخفية', 'Hidden')}</span>}
                    {!entry.isBuiltin && <span className="rounded-full bg-sky-500/15 px-2 py-1 text-sky-500">{txt('مخصصة', 'Custom')}</span>}
                  </div>
                  <HeroPlacementBadges isArabic={isArabic} catalog={game.catalog} slug={game.slug} hidden={game.hidden} placements={heroPlacements} />
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {canEditGames && (
                      <>
                        <button type="button" onClick={() => editGame(entry)} className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">{txt('تعديل', 'Edit')}</button>
                        <button type="button" onClick={() => void toggleGameVisibility(entry)} aria-label={`${game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')} ${game.title_en}`} className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">
                          {game.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          {game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')}
                        </button>
                        <button type="button" onClick={() => void toggleGameFeatured(entry)} aria-label={`${game.featured_hero ? txt('إزالة التمييز من ترتيب الكتالوج', 'Remove catalog boost') : txt('تمييز ترتيب الكتالوج', 'Boost catalog order')} ${game.title_en}`} className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold ${game.featured_hero ? 'text-amber-500' : ''}`}>
                          <Star className={`h-3.5 w-3.5 ${game.featured_hero ? 'fill-current' : ''}`} />
                          {game.featured_hero ? txt('إزالة التمييز', 'Unfeature') : txt('تمييز الكتالوج', 'Feature')}
                        </button>
                      </>
                    )}
                    {(entry.isBuiltin ? canEditGames : canDeleteGames) && (
                      <button type="button" onClick={() => void deleteGame(entry)} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10">
                        <Trash2 className="h-3.5 w-3.5" />
                        {entry.isBuiltin
                          ? game.hidden ? txt('استعادة', 'Restore') : txt('إزالة', 'Remove')
                          : txt('حذف', 'Delete')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            {gamePageCount > 1 && <ResponsivePagination page={gamePage} pageCount={gamePageCount} isArabic={isArabic} label={txt('صفحات إدارة الألعاب', 'Game management pages')} onPageChange={setGamePage} />}
          </section>

          {(canAddGames || (editingEntry && canEditGames)) && (
          <form ref={editorRef} onSubmit={saveGame} onPaste={formImagePaste.handleFormPaste} className="min-h-0 min-w-0 max-w-full scroll-mt-[calc(5rem+env(safe-area-inset-top))] self-start space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 lg:sticky lg:top-[calc(5rem+env(safe-area-inset-top))] lg:max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top))] lg:overflow-y-auto lg:overscroll-contain lg:pe-5 lg:pb-6 admin-form-scrollbar">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                {editingEntry ? txt('تعديل اللعبة', 'Edit game') : txt('إضافة لعبة', 'Add a game')}
              </h2>
              {editingEntry && <button type="button" onClick={() => resetForm()} className="text-xs text-[var(--accent)]">{txt('إلغاء التعديل', 'Cancel edit')}</button>}
            </div>
            {editingEntry && (
              <p className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-sm font-semibold">
                {txt('تعديل اللعبة:', 'Editing:')} <bdi dir="ltr">{editingEntry.game.title_en}</bdi>
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">Title (English)<input dir="ltr" className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required value={form.title_en} onChange={(event) => updateForm('title_en', event.target.value)} /></label>
              <label className="block text-xs font-semibold">العنوان بالعربية<input required value={form.title_ar} onChange={(event) => updateForm('title_ar', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">Slug<input dir="ltr" className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required value={form.slug} onChange={(event) => updateForm('slug', event.target.value)} /></label>
              <label className="block text-xs font-semibold">{txt('التصنيف', 'Category')}<UnifiedCategorySelect className="mt-1" value={form.genre} language={lang} ariaLabel={txt('التصنيف', 'Category')} onChange={(value) => { if (value !== 'all') updateForm('genre', value); }} /></label>
            </div>
            <label className="block text-xs font-semibold">Description (English)<textarea dir="ltr" rows={2} value={form.summary_en} onChange={(event) => updateForm('summary_en', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
            <label className="block text-xs font-semibold">الوصف بالعربية<textarea dir="rtl" rows={2} value={form.summary_ar} onChange={(event) => updateForm('summary_ar', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm" /></label>
            {form.catalog === 'web_arcade' ? (
              <label className="block text-xs font-semibold">
                {txt('رابط اللعب', 'Play URL')}
                <input dir="ltr" type="url" value={form.play_url} onChange={(event) => updateForm('play_url', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" />
              </label>
            ) : (
              <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div>
                  <h3 className="text-sm font-bold">{txt('روابط المتاجر الرسمية', 'Official storefront links')}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{txt('تُقبل روابط HTTPS فقط.', 'HTTPS links only.')}</p>
                </div>
                {officialStoreLinks.map((link, index) => (
                  <div key={`${index}-${link.platform}`} className="grid gap-2 sm:grid-cols-[minmax(130px,.7fr)_minmax(0,1.3fr)_auto]">
                    <select
                      aria-label={txt(`المتجر ${index + 1}`, `Store ${index + 1}`)}
                      value={link.platform}
                      onChange={(event) => setOfficialStoreLinks((current) => sortAdminStoreLinks(current.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, platform: event.target.value as OfficialStorePlatform } : item
                      )))}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2 text-sm"
                    >
                      {OFFICIAL_STORE_PLATFORMS.map((platform) => <option key={platform} value={platform}>{platform}</option>)}
                    </select>
                    <input
                      dir="ltr"
                      type="url"
                      required
                      value={link.url}
                      placeholder="https://"
                      aria-label={txt(`رابط ${link.platform}`, `${link.platform} URL`)}
                      onChange={(event) => {
                        const url = event.target.value;
                        const detectedPlatform = detectAdminStorePlatform(url);
                        setOfficialStoreLinks((current) => sortAdminStoreLinks(current.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, url, ...(detectedPlatform ? { platform: detectedPlatform as OfficialStorePlatform } : {}) }
                            : item
                        )));
                      }}
                      className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2 text-left text-base sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setOfficialStoreLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                      aria-label={txt('إزالة رابط المتجر', 'Remove store link')}
                      className="rounded-lg border border-[var(--border-hairline)] px-3 text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setOfficialStoreLinks((current) => {
                    const platform = OFFICIAL_STORE_PLATFORMS.find((candidate) => !current.some((item) => item.platform === candidate)) ?? 'Official Site';
                    return sortAdminStoreLinks([...current, { platform, url: '' }]);
                  })}
                  className="rounded-lg border border-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent)]"
                >
                  {txt('+ إضافة متجر', '+ Add store link')}
                </button>
              </section>
            )}
            {form.catalog === 'pc_official' && (
              <section className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div>
                  <h3 className="text-sm font-bold">{txt('متطلبات النظام', 'System requirements')}</h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{txt('تُستخدم لمقارنة مواصفات جهاز الزائر.', 'Used by the visitor PC estimator.')}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {REQUIREMENT_FIELDS.map(([key, arLabel, enLabel]) => (
                    <label key={`min-${key}`} className="block text-xs font-semibold">
                      {txt(`الحد الأدنى — ${arLabel}`, `Minimum — ${enLabel}`)}
                      <input
                        dir="ltr"
                        value={form.minimum_requirements?.[key] ?? ''}
                        onChange={(event) => updateMinimumRequirement(key, event.target.value)}
                        className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2 text-left text-base sm:text-sm"
                      />
                    </label>
                  ))}
                  {REQUIREMENT_FIELDS.map(([key, arLabel, enLabel]) => (
                    <label key={`recommended-${key}`} className="block text-xs font-semibold">
                      {txt(`الموصى به — ${arLabel}`, `Recommended — ${enLabel}`)}
                      <input
                        dir="ltr"
                        value={recommendedRequirements[key] ?? ''}
                        onChange={(event) => setRecommendedRequirements((current) => ({ ...current, [key]: event.target.value }))}
                        className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2 text-left text-base sm:text-sm"
                      />
                    </label>
                  ))}
                </div>
                <label className="block text-xs font-semibold">
                  {txt('وزن أداء اللعبة', 'Game performance demand')}
                  <select
                    value={performanceWeight}
                    onChange={(event) => setPerformanceWeight(event.target.value as typeof performanceWeight)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2.5 text-sm"
                  >
                    <option value="light">{txt('خفيفة / Light', 'Light')}</option>
                    <option value="medium">{txt('متوسطة / Medium', 'Medium')}</option>
                    <option value="heavy">{txt('قوية / Heavy', 'Heavy')}</option>
                    <option value="ultra">{txt('ثقيلة جداً / Ultra', 'Ultra')}</option>
                  </select>
                </label>
              </section>
            )}
            <OptionalGameDetailsFields value={gameDetails} onChange={setGameDetails} isArabic={isArabic} />
            <label className="block text-xs font-semibold">{txt('الوسوم مفصولة بفواصل', 'Tags, separated by commas')}<input dir="ltr" value={form.tags.join(', ')} onChange={(event) => updateForm('tags', event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean))} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">{txt('التقييم من 5', 'Rating out of 5')}<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(event) => updateForm('rating', Number(event.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
              <AdminCoverImageField
                value={form.cover_url}
                onChange={(value) => { updateForm('cover_url', value); setCoverUploadError(null); setCompression(null); }}
                onUpload={uploadCover}
                isArabic={isArabic}
                uploading={uploading}
                error={coverUploadError}
                compression={compression}
                onFocusTarget={() => formImagePaste.selectTarget('cover')}
              />
            </div>
            <ImagePasteTargetSwitcher target={formImagePaste.target} isArabic={isArabic} onChange={formImagePaste.selectTarget} />
            <PasteImageZone
              purpose="screenshot"
              isArabic={isArabic}
              multiple
              count={(form.screenshots ?? []).length}
              maxFiles={MAX_GAME_SCREENSHOTS}
              uploading={uploadingScreenshots}
              onFiles={uploadScreenshots}
              onFocusTarget={() => formImagePaste.selectTarget('screenshot')}
              onLimitExceeded={(overflow) => showToast(txt(`تجاوزت الحد الأقصى؛ لم تُضف ${overflow} صورة.`, `The screenshot limit was exceeded; ${overflow} image${overflow === 1 ? '' : 's'} were not added.`), 'error')}
            />
            {screenshotCompression && <p className="text-xs font-semibold text-[var(--accent)]">{txt('الحجم بعد الضغط', 'Compressed')}: <bdi dir="ltr" className="inline-block text-left tabular-nums">{formatCompressionStats(screenshotCompression.originalSize, screenshotCompression.compressedSize)}</bdi></p>}
            {uploadingScreenshots && (
              <p className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]" role="status" aria-live="polite">
                <Loader2 className="h-4 w-4 animate-spin" />
                {txt('جارٍ رفع لقطات الشاشة إلى التخزين...', 'Uploading screenshots to storage...')}
              </p>
            )}
            {(form.screenshots ?? []).length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {(form.screenshots ?? []).map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative h-14 w-20 shrink-0">
                    {isSafeAdminCoverUrl(url)
                      ? <GameCoverImage src={url} alt={txt('لقطة شاشة', 'Screenshot')} loading="lazy" imageWidth={160} className="h-full w-full rounded-md object-cover" />
                      : <div className="flex h-full w-full items-center justify-center rounded-md bg-[var(--surface-container-high)]"><Gamepad2 aria-hidden="true" className="h-5 w-5 text-[var(--text-secondary)]" /></div>}
                    <button
                      type="button"
                      aria-label={txt('إزالة لقطة الشاشة', 'Remove screenshot')}
                      title={txt('إزالة لقطة الشاشة', 'Remove screenshot')}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          screenshots: (current.screenshots ?? []).filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                      className="absolute right-1 top-1 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/80 bg-rose-600 text-xl font-bold leading-none text-white shadow-lg ring-2 ring-black/50 transition-colors hover:bg-rose-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <HeroPlacementControls
              isArabic={isArabic}
              catalog={form.catalog}
              homepageEnabled={homepageHeroEnabled}
              sectionEnabled={sectionHeroEnabled}
              canManageHomepage={canManageHomepageHero}
              canManageSection={canManageSectionHero}
              hidden={form.hidden}
              hasBanner={Boolean(form.cover_url)}
              onHomepageChange={setHomepageHeroEnabled}
              onSectionChange={setSectionHeroEnabled}
            />
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.featured_hero} onChange={(event) => updateForm('featured_hero', event.target.checked)} />{txt('تمييز في ترتيب الكتالوج', 'Boost catalog order')}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.hidden} onChange={(event) => updateForm('hidden', event.target.checked)} />{txt('إخفاء من الكتالوج', 'Hide from catalog')}</label>
            </div>
            <button type="submit" disabled={saving || uploading || uploadingScreenshots} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{txt('حفظ اللعبة', 'Save game')}
            </button>
          </form>
          )}
        </div>
      )}

      {tab === 'mobile-games' && canViewGames && (
        <MobileGamesAdminPanel
          isArabic={isArabic}
          canAdd={canAddGames}
          canEdit={canEditGames}
          canDelete={canDeleteGames}
          canManageHomepage={canManageHomepageHero}
          canManageSection={isOwner || Boolean(access?.scopes.manage_hero_placements || access?.scopes.manage_mobile_games)}
          showToast={showToast}
        />
      )}

      {tab === 'submissions' && canReviewSubmissions && access && <GameSubmissionsAdminPanel
        isArabic={isArabic}
        isOwner={isOwner}
        scopes={access.scopes}
        onPendingCountChange={setSubmissionPendingCount}
        showToast={showToast}
      />}

      {tab === 'developer-games' && canManageDeveloperGames && <DeveloperGamesAdminPanel
        isArabic={isArabic}
        platformAccess={developerPlatformAccess}
        showToast={showToast}
      />}

      {tab === 'featured-games' && canManageFeaturedGames && <FeaturedDeveloperGamesAdminPanel userId={user?.id ?? null} />}

      {tab === 'hero-placements' && canManageHeroPlacements && access && <HeroPlacementsAdminPanel
        isArabic={isArabic}
        isOwner={isOwner}
        scopes={access.scopes}
        canEditGame={canEditHeroCatalog}
        onEdit={openHeroGameEditor}
      />}

      {tab === 'developer-email' && canSendDeveloperEmails && <DeveloperEmailAdminPanel isArabic={isArabic} showToast={showToast} />}


      {tab === 'audit' && canViewAuditLog && <AdminActivityLogPanel isArabic={isArabic} />}

      {tab === 'guide' && access && <AdminHelpGuidePanel isArabic={isArabic} isOwner={isOwner} scopes={access.scopes} onNavigate={(target) => {
        const allowed = tabs.some((item) => item.id === target);
        if (allowed) setTab(target as AdminTab);
      }} />}

      {tab === 'settings' && (canManageSettings || canManageAnnouncements) && (
        <form onSubmit={saveSettings} className="max-w-3xl space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <h2 className="font-display text-lg font-bold">{canManageAnnouncements && !canManageSettings ? txt('إعلانات الموقع', 'Site announcements') : txt('إعلانات الموقع وسرعة العرض', 'Announcements and display settings')}</h2>
          {canManageAnnouncements && <label className="block text-sm font-semibold">{txt('إعلان Hero', 'Hero announcement')}<textarea rows={2} value={settings.hero_announcement} onChange={(event) => setSettings({ ...settings, hero_announcement: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>}
          {canManageAnnouncements && <label className="block text-sm font-semibold">{txt('شريط الصيانة', 'Maintenance banner')}<textarea rows={2} value={settings.maintenance_banner} onChange={(event) => setSettings({ ...settings, maintenance_banner: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>}
          {canManageSettings && <label className="block max-w-xs text-sm font-semibold">{txt('سرعة تبديل Hero بالمللي ثانية', 'Hero autoplay interval (ms)')}<input type="number" min="1000" max="15000" step="500" value={settings.hero_autoplay_ms} onChange={(event) => setSettings({ ...settings, hero_autoplay_ms: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>}
          {canManageSettings && <label className="block text-sm font-semibold">
            {txt('البريد الإلكتروني لاستقبال الشكاوى وطلبات الصيانة', 'Email for complaints and maintenance requests')}
            <input
              dir="ltr"
              type="email"
              value={settings.support_email}
              onChange={(event) => setSettings({ ...settings, support_email: event.target.value })}
              className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-left text-base sm:text-sm"
            />
          </label>}
          {(isOwner || canManageSettings) && <button type="button" onClick={() => void rebuildSeoPagesNow()} disabled={seoRebuildBusy} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--accent)] disabled:opacity-60">
            <Settings className={`h-4 w-4 ${seoRebuildBusy ? 'animate-spin' : ''}`} />
            {txt('تحديث صفحات SEO الآن', 'Rebuild SEO Pages Now')}
          </button>}
          <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]"><Save className="h-4 w-4" />{txt('حفظ الإعدادات', 'Save settings')}</button>
        </form>
      )}

      {tab === 'ownership' && isOwner && (
        <section className="max-w-3xl space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <div>
            <h2 className="font-display text-lg font-bold">{txt('نقل الملكية وصلاحيات المسؤولين', 'Ownership transfer & moderator access')}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{txt('المالك الرئيسي وحده يستطيع إضافة المشرفين أو تعديل صلاحياتهم أو إزالتهم.', 'Only the primary owner can add, edit, or remove moderators.')}</p>
          </div>
          <div className="space-y-2">
            {displayedAdmins.map((admin) => {
              const isProtectedOwner = admin.role === 'owner' || admin.email === access?.ownerEmail;
              return (
                <article key={admin.email} className="space-y-3 rounded-lg border border-[var(--border-hairline)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all text-sm font-medium">
                      {admin.email}{admin.email === currentEmail ? ` (${txt('أنت', 'you')})` : ''}
                    </span>
                    {isProtectedOwner ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-500">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {txt('المالك الرئيسي (Owner)', 'Primary Owner')}
                      </span>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => startEditingAdmin(admin)}
                          aria-label={`${txt('تعديل الصلاحيات', 'Edit permissions')} ${admin.email}`}
                          className="rounded-md p-2 text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeAdmin(admin.email)}
                          aria-label={`${txt('إزالة مشرف', 'Remove moderator')} ${admin.email}`}
                          className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  {!isProtectedOwner && (
                    <div className="flex flex-wrap gap-1.5">{SCOPE_LABELS.filter(([key]) => admin.scopes[key]).map(([key, ar, en]) => <span key={key} className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-semibold text-[var(--accent)]">{txt(ar, en)}</span>)}{!SCOPE_LABELS.some(([key]) => admin.scopes[key]) && <span className="text-xs text-[var(--text-secondary)]">{txt('بدون صلاحيات أقسام', 'No section scopes')}</span>}</div>
                  )}
                </article>
              );
            })}
          </div>

          <form onSubmit={addAdmin} className="space-y-4 rounded-xl border border-[var(--border-hairline)] p-4">
            <h3 className="font-semibold">{editingAdminEmail ? txt('تعديل صلاحيات المشرف', 'Edit moderator permissions') : txt('إضافة مشرف', 'Add moderator')}</h3>
            <input
              dir="ltr"
              type="email"
              required
              disabled={Boolean(editingAdminEmail)}
              value={newAdminEmail}
              onChange={(event) => setNewAdminEmail(event.target.value)}
              placeholder={txt('البريد الإلكتروني للمشرف', 'Moderator email')}
              className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left text-base disabled:opacity-60 sm:text-sm"
            />
            <label className="block text-xs font-semibold">{txt('إعداد سريع للصلاحيات', 'Quick role preset')}<select value={scopePreset} onChange={(event) => {
              const nextPreset = event.target.value as AdminScopePreset;
              setScopePreset(nextPreset);
              if (nextPreset !== 'custom') {
                const nextScopes = ADMIN_SCOPE_PRESETS[nextPreset];
                setModeratorScopes(nextScopes);
                setModeratorPermissions(permissionsForScopes(nextScopes));
              }
            }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">
              <option value="custom">{txt('مشرف مخصص (حسب الصلاحيات)', 'Custom scopes')}</option>
              <option value="pc">{txt('مشرف ألعاب PC', 'PC Games Moderator')}</option>
              <option value="mobile">{txt('مشرف ألعاب الهاتف', 'Mobile Games Moderator')}</option>
              <option value="featured">{txt('مشرف أفضل ألعاب المطورين', 'Featured Games Moderator')}</option>
              <option value="hero">{txt('مشرف تخصيص مواضع Hero', 'Hero Placements Moderator')}</option>
              <option value="web">{txt('مشرف ألعاب المتصفح', 'Web Arcade Moderator')}</option>
              <option value="complaints">{txt('مشرف شكاوى', 'Complaints Moderator')}</option>
              <option value="all">{txt('مشرف شامل', 'Full Moderator')}</option>
            </select></label>
            <div className="grid gap-4 md:grid-cols-2">
              {([['manage_web_games', 'manage_pc_games', 'manage_mobile_games', 'manage_game_submissions', 'manage_featured_games', 'manage_hero_placements'], ['manage_complaints', 'manage_announcements', 'manage_settings', 'send_developer_emails']] as AdminScopeKey[][]).map((group, groupIndex) => <fieldset key={groupIndex} className="grid gap-2 rounded-xl border border-[var(--border-hairline)] p-3">
                <legend className="px-2 text-xs font-bold">{groupIndex === 0 ? txt('صلاحيات المحتوى', 'Content scopes') : txt('صلاحيات التشغيل', 'Operations scopes')}</legend>
                {group.map((scope) => {
                  const label = SCOPE_LABELS.find(([key]) => key === scope);
                  if (!label) return null;
                  return <div key={scope}>
                    <label className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-[var(--surface-container-high)]"><input type="checkbox" checked={moderatorScopes[scope]} onChange={(event) => {
                      setScopePreset('custom');
                      const nextScopes = { ...moderatorScopes, [scope]: event.target.checked };
                      setModeratorScopes(nextScopes);
                      setModeratorPermissions({ ...permissionsForScopes(nextScopes), can_delete_games: moderatorPermissions.can_delete_games && (nextScopes.manage_web_games || nextScopes.manage_pc_games || nextScopes.manage_mobile_games) });
                    }} className="h-4 w-4 accent-[var(--accent)]" />{txt(label[1], label[2])}</label>
                    {scope === 'manage_game_submissions' && <p className="px-2 pb-1 text-xs leading-5 text-[var(--text-secondary)]">{txt('يتيح عرض الطلبات من جميع المنصات؛ تبقى إجراءات التعديل والمراجعة والنشر مرتبطة بصلاحية المنصة.', 'Shows submissions from every platform; editing, review, and publishing still require the matching platform scope.')}</p>}
                    {scope === 'manage_hero_placements' && <p className="px-2 pb-1 text-xs leading-5 text-[var(--text-secondary)]">{txt('يتيح تخصيص شرائح الهيرو الأربعة وترتيبها دون منح صلاحية تعديل بيانات الألعاب.', 'Allows managing and ordering all four Hero placements without granting permission to edit game details.')}</p>}
                    {scope === 'send_developer_emails' && <p className="px-2 pb-1 text-xs leading-5 text-[var(--text-secondary)]">{txt('يسمح بالوصول إلى تبويب مراسلة المطورين، إرسال رسائل باسم المنصة، ومشاهدة سجل الصادر فقط (لا يسمح بتعديل الألعاب أو حذف السجل).', 'Allows accessing the Developer Email tab, sending emails from the platform, and viewing the sent log (no edit/delete access to games or logs).')}</p>}
                  </div>;
                })}
              </fieldset>)}
            </div>
            <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><input type="checkbox" checked={moderatorPermissions.can_delete_games} onChange={(event) => setModeratorPermissions((current) => ({ ...current, can_delete_games: event.target.checked }))} disabled={!moderatorScopes.manage_web_games && !moderatorScopes.manage_pc_games && !moderatorScopes.manage_mobile_games} className="h-4 w-4 accent-[var(--accent)]" />{txt('السماح بحذف سجلات الألعاب ضمن الأقسام المعيّنة', 'Allow deleting game records within assigned catalogs')}</label>
            <p className="text-xs text-[var(--text-secondary)]">{txt('تُحفظ الصلاحيات حسب القسم وتُفحص في واجهة الإدارة وسياسات قاعدة البيانات. سجل النشاط خاص بالمالك الرئيسي.', 'Section scopes are enforced in the admin UI and database policies. The activity log is primary-owner only.')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">
                {editingAdminEmail ? txt('حفظ الصلاحيات', 'Save permissions') : txt('إضافة مشرف', 'Add moderator')}
              </button>
              {editingAdminEmail && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAdminEmail(null);
                    setNewAdminEmail('');
                    setModeratorPermissions(DEFAULT_MODERATOR_PERMISSIONS);
                    setModeratorScopes(DEFAULT_MODERATOR_SCOPES);
                    setScopePreset('custom');
                  }}
                  className="rounded-lg border border-[var(--border-hairline)] px-4 py-2.5 text-sm font-semibold"
                >
                  {txt('إلغاء', 'Cancel')}
                </button>
              )}
            </div>
          </form>

          <form onSubmit={transferOwnership} className="space-y-3 rounded-xl border border-rose-500/30 p-4">
            <h3 className="font-semibold text-rose-500">{txt('نقل ملكية الموقع بالكامل', 'Transfer Full Site Ownership')}</h3>
            <p className="text-sm text-[var(--text-secondary)]">{txt('سيصبح البريد الجديد المالك الوحيد، وستُزال صلاحيات حسابك الحالي.', 'The new email becomes the owner; your current account will lose owner permissions.')}</p>
            <input
              dir="ltr"
              type="email"
              required
              value={buyerEmail}
              onChange={(event) => setBuyerEmail(event.target.value)}
              placeholder={txt('البريد الإلكتروني للمشتري', 'Buyer email')}
              className="min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-left text-base sm:text-sm"
            />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={confirmTransfer} onChange={(event) => setConfirmTransfer(event.target.checked)} className="mt-0.5 h-4 w-4 accent-rose-500" />
              {txt('أؤكد نقل الملكية بالكامل إلى البريد المحدد.', 'I confirm the full ownership transfer to this email.')}
            </label>
            <button type="submit" disabled={!confirmTransfer} className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
              {txt('تأكيد نقل الملكية', 'Confirm ownership transfer')}
            </button>
          </form>
        </section>
      )}

      {tab === 'tickets' && canViewTickets && (
        <section className="max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">{txt('الشكاوى والصيانة', 'Complaints & maintenance')}</h2>
            {access?.isSupportInbox && !isOwner && (
              <span className="text-xs text-[var(--text-secondary)]">{txt('وصول صندوق الدعم فقط', 'Support inbox access only')}</span>
            )}
          </div>
          {ticketLoading ? (
            <div className="flex items-center gap-2 text-sm" role="status"><Loader2 className="h-4 w-4 animate-spin" />{txt('جارٍ تحميل الرسائل...', 'Loading tickets...')}</div>
          ) : tickets.length === 0 ? (
            <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{txt('لا توجد شكاوى أو طلبات بعد.', 'No complaints or requests yet.')}</p>
          ) : (
            tickets.map((ticket) => {
              const typeLabel: Record<SupportTicketType, [string, string]> = {
                complaint: ['شكوى', 'Complaint'],
                game_issue: ['مشكلة في لعبة', 'Game issue'],
                maintenance: ['طلب صيانة أو اقتراح', 'Maintenance or suggestion'],
              };
              const developerRights = parseDeveloperRightsTicket(ticket.details);
              const statusLabel = ticket.status === 'new'
                ? txt('جديد', 'New')
                : ticket.status === 'processed'
                  ? txt('تمت المعالجة', 'Processed')
                  : ticket.status === 'resolved'
                    ? txt('تمت الموافقة', 'Resolved')
                    : txt('مرفوض', 'Rejected');
              const statusClass = ticket.status === 'new'
                ? 'bg-amber-500/15 text-amber-500'
                : ticket.status === 'rejected'
                  ? 'bg-rose-500/15 text-rose-400'
                  : ticket.status === 'resolved'
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-[var(--accent-soft)] text-[var(--accent)]';
              const canDecide = Boolean(developerRights && canResolveDeveloperRights
                && (ticket.status === 'new' || ticket.status === 'processed'));
              return (
                <article key={ticket.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{txt(...typeLabel[ticket.type])}{developerRights && <span className="ms-2 inline-flex max-w-full rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent)]">{developerRights.action === 'claim' ? txt('حقوق المطورين · نقل ملكية', 'Developer Rights · Claim') : txt('حقوق المطورين · طلب إزالة', 'Developer Rights · Removal')}</span>}</p>
                      <p className="mt-1 break-words text-xs text-[var(--text-secondary)]">
                        <bdi dir="auto">{ticket.name || txt('بدون اسم', 'No name')}</bdi> · <bdi dir="ltr">{ticket.email}</bdi> · <time dir="ltr" className="inline-block tabular-nums">{new Date(ticket.created_at).toLocaleString(isArabic ? 'ar' : 'en')}</time>
                      </p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass}`}>
                      {statusLabel}
                    </span>
                  </div>
                  {developerRights ? (
                    <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                      <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('نوع الإجراء', 'Action type')}</p>
                        <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${developerRights.action === 'claim' ? 'bg-violet-500/15 text-violet-300' : 'bg-rose-500/15 text-rose-300'}`}>
                          {developerRights.action === 'claim' ? txt('نقل ملكية', 'Claim ownership') : txt('طلب إزالة', 'Removal request')}
                        </span>
                      </div>
                      <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('اسم اللعبة', 'Game name')}</p>
                        <p className="mt-1 break-words text-sm font-semibold">{developerRights.gameName || txt('غير محدد', 'Not provided')}</p>
                        {isSafeDeveloperRightsGamePageUrl(developerRights.gamePageUrl) && <a href={developerRights.gamePageUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-[var(--accent)] hover:underline">{txt('فتح صفحة اللعبة', 'Open Game Page')}</a>}
                      </div>
                      {developerRights.action === 'claim' && developerRights.username && <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('اسم مستخدم PlayForge Hub المستهدف', 'Target PlayForge Hub username')}</p>
                        <bdi dir="ltr" className="mt-1 block break-all text-sm font-semibold">{developerRights.username}</bdi>
                      </div>}
                      <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('البريد الرسمي للتواصل', 'Official contact email')}</p>
                        <a dir="ltr" href={`mailto:${developerRights.contactEmail || ticket.email}`} className="mt-1 block break-all text-left text-sm text-[var(--accent)] hover:underline">{developerRights.contactEmail || ticket.email}</a>
                      </div>
                      {developerRights.submissionId && <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('معرّف الإرسال', 'Submission ID')}</p>
                        <code dir="ltr" className="mt-1 block break-all rounded-md bg-black/20 px-2 py-1 text-xs text-[var(--text-secondary)]">{developerRights.submissionId}</code>
                      </div>}
                      {developerRights.extraLinkNote && <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('رابط أو ملاحظة إضافية', 'Extra link or note')}</p>
                        <p dir={/^https?:\/\//i.test(developerRights.extraLinkNote) ? 'ltr' : undefined} className="mt-1 break-words text-sm">{developerRights.extraLinkNote}</p>
                      </div>}
                      {developerRights.additionalNotes && <div className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-white/[0.02] p-3 sm:col-span-2">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-tertiary)]">{txt('ملاحظات إضافية', 'Additional notes')}</p>
                        <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed">{developerRights.additionalNotes}</p>
                      </div>}
                    </div>
                  ) : <p dir="auto" className="whitespace-pre-line break-words text-start text-sm leading-relaxed">{ticket.details}</p>}
                  {developerRights && (ticket.status === 'resolved' || ticket.status === 'rejected') && <div className="min-w-0 rounded-lg border border-[var(--accent-soft)] bg-[var(--accent-soft)]/30 p-3 text-sm">
                    <p className="font-semibold">{ticket.status === 'rejected' ? txt('تم رفض الطلب', 'Request rejected') : developerRights.action === 'claim' ? txt('تمت الموافقة ونقل الملكية', 'Ownership transfer approved') : txt('تمت الموافقة على إزالة اللعبة', 'Game removal approved')}</p>
                    {ticket.resolution_target_username && <p className="mt-1 text-xs" dir="ltr">@{ticket.resolution_target_username}</p>}
                    {ticket.resolution_note && <p className="mt-1 whitespace-pre-line break-words text-xs text-[var(--text-secondary)]">{ticket.resolution_note}</p>}
                    {ticket.resolution_email_status && ticket.resolution_email_status !== 'sent' && <p className="mt-1 text-xs text-amber-400">{txt('حالة البريد الإلكتروني:', 'Email status:')} {ticket.resolution_email_status}</p>}
                  </div>}
                  {ticket.proof_image_path && <div className="min-w-0 space-y-3 rounded-xl border border-[var(--accent-soft)] bg-white/[0.02] p-3">
                    <p className="text-xs font-bold text-[var(--text-secondary)]">{txt('صورة إثبات الملكية الخاصة', 'Private ownership proof screenshot')}</p>
                    {ticket.proof_image_url ? <>
                      <img src={ticket.proof_image_url} alt={txt('معاينة صورة إثبات الملكية', 'Ownership proof screenshot preview')} className="max-h-56 w-full rounded-lg border border-white/10 bg-black/20 object-contain" />
                      <a href={ticket.proof_image_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold">
                        {txt('فتح بالحجم الكامل', 'Open full-size proof image')}
                      </a>
                    </> : <p role="status" className="text-xs text-[var(--text-tertiary)]">{txt('تعذر إنشاء رابط آمن للصورة.', 'A secure preview link could not be created.')}</p>}
                    <button type="button" disabled={ticketActionId === ticket.id} onClick={() => void deleteTicketProof(ticket)} className="min-h-11 rounded-lg border border-rose-500/30 px-3 text-xs font-semibold text-rose-300 disabled:opacity-50">
                      {ticketActionId === ticket.id ? txt('جارٍ الحذف...', 'Deleting...') : txt('حذف صورة الإثبات', 'Delete proof image')}
                    </button>
                  </div>}
                  <div className="flex flex-wrap gap-2">
                    {canDecide && <>
                      <button type="button" disabled={ticketActionId === ticket.id} onClick={() => setDecisionModal({ ticket, decision: developerRights!.action })} className="inline-flex min-h-11 items-center rounded-md bg-violet-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                        {developerRights?.action === 'claim' ? txt('موافقة ونقل الملكية', 'Approve & Transfer Ownership') : txt('موافقة وحذف اللعبة', 'Approve & Remove Game')}
                      </button>
                      <button type="button" disabled={ticketActionId === ticket.id} onClick={() => setDecisionModal({ ticket, decision: 'reject' })} className="min-h-11 rounded-md border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300 disabled:opacity-50">{txt('رفض الطلب', 'Reject Request')}</button>
                    </>}
                    {!developerRights && <button type="button" disabled={ticketActionId === ticket.id} onClick={() => void toggleTicketStatus(ticket)} className="inline-flex min-h-11 items-center rounded-md border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold disabled:opacity-50">
                      {ticket.status === 'new' ? txt('تمت المعالجة', 'Mark processed') : txt('إعادة فتح', 'Reopen')}
                    </button>}
                    <button type="button" aria-expanded={replyTicketId === ticket.id} aria-controls={`support-ticket-reply-${ticket.id}`} onClick={() => setReplyTicketId((current) => current === ticket.id ? null : ticket.id)} className="inline-flex min-h-11 items-center gap-2 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--on-accent)]">
                      <Mail className="h-3.5 w-3.5" />
                      {txt('رد عبر البريد', 'Reply by email')}
                    </button>
                    <button type="button" disabled={ticketActionId === ticket.id} onClick={() => void deleteTicket(ticket)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-300 disabled:opacity-50">
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      {txt('حذف الرسالة', 'Delete ticket')}
                    </button>
                  </div>
                  {replyTicketId === ticket.id && <SupportTicketReplyComposer
                    key={ticket.id}
                    ticket={ticket}
                    isArabic={isArabic}
                    onCancel={() => setReplyTicketId(null)}
                    onSent={(email) => {
                      setReplyTicketId(null);
                      showToast(txt('تم إرسال الرد عبر البريد إلى {email}.', 'Reply email sent to {email}.').replace('{email}', email), 'success');
                    }}
                  />}
                </article>
              );
            })
          )}
        </section>
      )}
      {decisionModal && <DeveloperRightsDecisionModal
        key={`${decisionModal.ticket.id}:${decisionModal.decision}`}
        ticket={decisionModal.ticket}
        decision={decisionModal.decision}
        isArabic={isArabic}
        onClose={() => setDecisionModal(null)}
        onConfirm={completeDeveloperRightsDecision}
      />}
    </div>
  );
};
