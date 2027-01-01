import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
} from "react";
import {
  LATEST_SCHEMA_VERSION,
  ROLE_LABEL,
  can,
  roleFor,
  type MemberRole,
  type ProductInput,
} from "@refiner/contract";

import { AuthScreen } from "./components/AuthScreen";
import { CodeGateScreen } from "./components/CodeGateScreen";
import { LockScreen } from "./components/LockScreen";
import { RecoveryScreen } from "./components/RecoveryScreen";
import { CountSheet } from "./components/CountSheet";
import { HelperChat } from "./components/HelperChat";
import { LessonCard } from "./components/LessonCard";
import { MarkdownSheet } from "./components/MarkdownSheet";
import { NameSetup } from "./components/NameSetup";
import { OfflineStrip } from "./components/OfflineStrip";
import { PlanogramPanel } from "./components/PlanogramPanel";
import { MilestonesPanel } from "./components/MilestonesPanel";
import { ShelfTags } from "./components/ShelfTags";
import { WriteOffSheet } from "./components/WriteOffSheet";
import {
  AddIcon,
  PlanogramIcon,
  ProgressIcon,
  ReportIcon,
  SettingsIcon,
  StockIcon,
  TeamIcon,
  TodayIcon,
} from "./components/icons";
import { ProductForm } from "./components/ProductForm";
import { ReportPanel } from "./components/ReportPanel";
import { SavedCard } from "./components/SavedCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { ShiftPanel } from "./components/ShiftPanel";
import { StockTable } from "./components/StockTable";
import { StoreSetup } from "./components/StoreSetup";
import { TeamPanel } from "./components/TeamPanel";
import { TipCard } from "./components/TipCard";
import { TourCard } from "./components/TourCard";
import { TodayPanel } from "./components/TodayPanel";
import { UndoBar } from "./components/UndoBar";
import { registerOfflineFlush } from "./lib/offlineFlush";
import { loadDismissed,
  loadSeen,
  pickTip,
  saveDismissed,
  saveSeen,
  tipCandidates,
  type Tip,
} from "./content/tips";
import type { LessonTarget } from "./content/lessons";
import { createCloudRepository } from "./data/cloud";
import {
  watchProductEvents,
  type ProductEvent,
} from "./data/productEvents";
import { createFirestoreRepository } from "./data/firestore";
import { createLocalRepository } from "./data/local";
import type {
  MarkdownRecord,
  LoginHistoryEntry,
  Member,
  Product,
  ShopRepository,
  Store,
  WasteRecord,
} from "./data/types";
import { mergeInput } from "./lib/duplicates";
import { createErrorLanes } from "./lib/errorLanes";
import { formatMoney } from "./lib/format";
import { assertMemberEditable, teamMemberName } from "./lib/team";
import { buildJumpEntries, searchJump, type JumpEntry } from "./lib/jump";
import { usageFor } from "./lib/order";
import {
  loadPersonName,
  personParts,
  savePersonName,
} from "./lib/person";
import {
  loadCountSaves,
  recordCountSave,
  type CountSave,
} from "./lib/saves";
import { savedThisWeek } from "./lib/rules";
import { TAB_LABEL, type Tab } from "./lib/tabs";
import { markTourSeen, tourSeen } from "./lib/tour";
import { buildWasteRecord } from "./money/waste";
import type { Planogram } from "./planogram/plan";
import { checkPassword, endAuth } from "./lib/auth";
import {
  DEFAULT_LOCK_MINUTES,
  isLockDue,
  loadLockMinutes,
  saveLockMinutes,
  type LockMinutes,
} from "./lib/lock";
import { needsPhoneCode } from "./lib/mfa";
import { clearRecoveryUrl, isRecoveryLink } from "./lib/recovery";
import type { Session } from "./lib/session";
import { getSupabase, supabaseConfigured } from "./lib/supabase";
import {
  APP_NAME,
  applyShopPolicy,
  withAdded,
  withMissing,
} from "./settings/settings";
import { useSettings } from "./settings/useSettings";
import {
  buildTodayTasks,
  loadDone,
  saveDone,
  todayKey,
  type TodayTask,
} from "./today/tasks";
import {
  appendShiftLog,
  buildShiftJobs,
  loadShiftTicks,
  saveShiftTicks,
  type ShiftJobId,
  type ShiftTicks,
} from "./today/shift";

export type { Session };

const TABS: {
  id: Tab;
  label: string;
  Icon: (props: { size?: number }) => ReactElement;
}[] = [
  { id: "today", label: TAB_LABEL.today, Icon: TodayIcon },
  { id: "stock", label: TAB_LABEL.stock, Icon: StockIcon },
  { id: "planogram", label: TAB_LABEL.planogram, Icon: PlanogramIcon },
  { id: "add", label: TAB_LABEL.add, Icon: AddIcon },
  { id: "report", label: TAB_LABEL.report, Icon: ReportIcon },
  { id: "progress", label: TAB_LABEL.progress, Icon: ProgressIcon },
  { id: "team", label: TAB_LABEL.team, Icon: TeamIcon },
  { id: "settings", label: TAB_LABEL.settings, Icon: SettingsIcon },
];

type StockFilter = "all" | "expired" | "urgent" | "soon" | "low";

type PendingUndo = {
  message: string;
  run: () => Promise<void>;
  /** The person who made the change, so the bar can name them. */
  by: string;
  login: string;
};

/** Which small sheet is open, and on which line. */
type OpenSheet = { kind: "writeoff" | "markdown" | "count"; product: Product };

/** Back to the plain input the contract's builders expect. */
function inputOf(product: Product): ProductInput {
  return {
    barcode: product.barcode,
    name: product.name,
    size: product.size,
    category: product.category,
    qty: product.qty,
    buy: product.buy,
    sell: product.sell,
    expiry: product.expiry,
    note: product.note,
  };
}

const UNDO_MS = 5000;

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  /** The phone lock: true means the password screen covers the app. */
  const [locked, setLocked] = useState(false);
  /**
   * The second lock: true when the person must type a phone code before the
   * shop opens. Null means the app is still asking the sign-in service.
   */
  const [codeGate, setCodeGate] = useState<boolean | null>(false);
  const [lockMinutes, setLockMinutes] = useState<LockMinutes>(
    DEFAULT_LOCK_MINUTES,
  );
  /** The last tap, key or scroll by the person, for the quiet spell. */
  const lastActive = useRef(Date.now());
  /** One plain line for the sign-in screen, e.g. after too many tries. */
  const [authNote, setAuthNote] = useState<string | null>(null);
  /** True while a reset mail's link is in the address. */
  const [recovery, setRecovery] = useState(
    () => supabaseConfigured && isRecoveryLink(window.location.href),
  );
  const [stores, setStores] = useState<Store[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [waste, setWaste] = useState<WasteRecord[]>([]);
  const [markdowns, setMarkdowns] = useState<MarkdownRecord[]>([]);
  const [plan, setPlan] = useState<Planogram | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  /** "Open a lesson" on the helper's failure line lands on the list. */
  const [learnOpen, setLearnOpen] = useState(false);
  /** "all" or one product id; null means the print view is closed. */
  const [tagsFor, setTagsFor] = useState<"all" | string | null>(null);
  // True once the shelf has answered once, so an empty first render is not
  // mistaken for an empty shop (the tip rules read the shelf).
  const [productsLoaded, setProductsLoaded] = useState(false);

  const [tab, setTab] = useState<Tab>("today");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState("");
  const [jumpActive, setJumpActive] = useState(0);
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null);
  const jumpInputRef = useRef<HTMLInputElement>(null);
  const jumpPanelRef = useRef<HTMLDivElement>(null);
  const jumpWasOpen = useRef(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Background reads that are failing right now, shown in the quiet strip. */
  const [readProblems, setReadProblems] = useState<Record<string, boolean>>({});
  const lanes = useMemo(
    () =>
      createErrorLanes({
        banner: (line) => setError(line),
        quiet: (label, failing) =>
          setReadProblems((current) => {
            if (Boolean(current[label]) === failing) return current;
            const next = { ...current };
            if (failing) next[label] = true;
            else delete next[label];
            return next;
          }),
      }),
    [],
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [now, setNow] = useState(() => new Date());

  /** The person's name on this phone. Empty when it was skipped. */
  const [personName, setPersonName] = useState(() => loadPersonName());
  /** The one small name question after a shop is created. */
  const [nameStep, setNameStep] = useState(false);
  /** The five-step tour: its step number, or null when it is closed. */
  const [tourStep, setTourStep] = useState<number | null>(null);

  /** The count saves this device has seen, for the money card and Settings. */
  const [countSaves, setCountSaves] = useState<CountSave[]>([]);

  /** Today's shift ticks, job id to the time it was ticked. */
  const [shiftTicks, setShiftTicks] = useState<ShiftTicks>({});

  /** The shop's own log, newest first. Empty for the demo. */
  const [events, setEvents] = useState<ProductEvent[]>([]);
  const [eventsNote, setEventsNote] = useState<string | null>(null);

  const [undo, setUndo] = useState<PendingUndo | null>(null);
  const [doneTasks, setDoneTasks] = useState<string[]>([]);
  const [stockPreset, setStockPreset] = useState<{
    filter: StockFilter;
    at: number;
  } | null>(null);
  const [firstRun, setFirstRun] = useState(false);

  useEffect(() => {
    if (!session || !storeId) {
      setCountSaves([]);
      return;
    }
    setCountSaves(loadCountSaves(session.uid, storeId));
  }, [session, storeId]);

  const savedFigure = useMemo(
    () => savedThisWeek({ products, markdowns, saves: countSaves, now }),
    [products, markdowns, countSaves, now],
  );

  const shiftJobs = useMemo(
    () => buildShiftJobs({ products, plan, now }),
    [products, plan, now],
  );

  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );
  // The events are the truth, not navigator.onLine: a browser can keep
  // onLine true while the network is cut, and then writes would not be counted.
  const offlineRef = useRef(offline);
  const [pendingChanges, setPendingChanges] = useState(0);

  const [tip, setTip] = useState<Tip | null>(null);
  const tipChosen = useRef(false);
  const [pendingInvites, setPendingInvites] = useState<Array<{ email: string; role: MemberRole; id: string }>>([]);

  // The look and the shop numbers work before sign-in, from the device copy.
  const { settings, update } = useSettings(session?.uid ?? null);
  const shopName = settings.shop.name.trim() || store?.name || "Your shop";
  const currency = settings.shop.currency.trim() || store?.currency || "ZAR";
  const markLetter = (shopName.trim()[0] ?? "M").toUpperCase();
  const person = personParts(personName, session?.label ?? "");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const repository = useMemo<ShopRepository | null>(() => {
    if (!session) return null;
    // A real account keeps the shelf in the shop's cloud. The demo stays on
    // this phone, exactly as it was.
    if (session.signedIn) {
      return createCloudRepository(
        session.uid,
        session.label,
        session.name,
        (line) => setNotice(line),
      );
    }
    return session.mode === "firestore"
      ? createFirestoreRepository()
      : createLocalRepository();
  }, [session]);

  /* ------------------------------------------------------------ stores */

  useEffect(() => {
    if (!repository || !session) return;

    let cancelled = false;
    setStores(null);

    repository
      .listStores(session.uid)
      .then((list) => {
        if (cancelled) return;
        lanes.backgroundOk("stores");
        setStores(list);
        setStoreId((current) =>
          current && list.some((entry) => entry.id === current)
            ? current
            : (list[0]?.id ?? null),
        );
      })
      .catch((caught) => {
        if (cancelled) return;
        setStores([]);
        lanes.background("stores")(caught);
      });

    return () => {
      cancelled = true;
    };
  }, [repository, session, lanes]);

  // Load login history for owner/manager on the Team tab.
  useEffect(() => {
    if (tab !== "team") return;
    if (!repository || !storeId || !session) return;
    const isOwner = session.uid === store?.ownerId;
    const userMember = members.find((m) => m.uid === session.uid);
    const isManager = userMember?.role === "manager";
    if (!isOwner && !isManager) return;
    let active = true;
    const load = async () => {
      try {
        if (!repository.listLoginHistory) return;
        const rows = await repository.listLoginHistory(storeId, 20);
        if (active) setLoginHistory(rows);
      } catch (caught) {
        console.warn("[refiner] login history read failed", caught);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [tab, repository, storeId, session, members, store?.ownerId]);

  // Load pending invites for owner/manager when a store is open.
  useEffect(() => {
    if (!repository || !storeId || !session) return;
    const isOwner = session.uid === store?.ownerId;
    const userMember = members.find((m) => m.uid === session.uid);
    const isManager = userMember?.role === "manager";
    if (!isOwner && !isManager) return;

    void (async () => {
      try {
        if (!repository.listPendingInvites) return;
        const invites = await repository.listPendingInvites(storeId);
        lanes.backgroundOk("invites");
        setPendingInvites(invites);
      } catch (caught) {
        lanes.background("invites")(caught);
      }
    })();
  }, [repository, storeId, session, members, store, lanes]);

  // Heartbeat: touch presence while signed in and tab visible.
  useEffect(() => {
    if (!session?.signedIn || !supabaseConfigured) return;
    let timer: number | null = null;
    let cancelled = false;
    let retried = false;
    const beat = async () => {
      if (cancelled) return;
      try {
        await getSupabase().rpc("touch_presence");
        retried = false;
      } catch (caught) {
        console.warn("[refiner] touch_presence failed", caught);
        if (!retried) {
          retried = true;
          window.setTimeout(() => {
            if (!cancelled) void beat();
          }, 5000);
        }
      }
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };
    const start = () => {
      void beat();
      timer = window.setInterval(() => void beat(), 60_000);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        stop();
        void beat();
        timer = window.setInterval(() => void beat(), 60_000);
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [session?.signedIn]);

  /* ------------------------------------------------- live store data */

  useEffect(() => {
    if (!repository || !storeId) {
      setStore(null);
      setMembers([]);
      setLoginHistory([]);
      setProducts([]);
      setWaste([]);
      setMarkdowns([]);
      setPlan(null);
      setReadProblems({});
      return;
    }

    setEditing(null);
    setProductsLoaded(false);
    setReadProblems({});
    const offStore = repository.watchStore(
      storeId,
      (next) => {
        lanes.backgroundOk("store");
        setStore(next);
      },
      lanes.background("store"),
    );
    const offMembers = repository.watchMembers(
      storeId,
      (list) => {
        lanes.backgroundOk("members");
        setMembers(list);
      },
      lanes.background("members"),
    );
    const offProducts = repository.watchProducts(
      storeId,
      (list) => {
        lanes.backgroundOk("products");
        setProducts(list);
        setProductsLoaded(true);
      },
      lanes.background("products"),
    );

    const offWaste = repository.watchWaste(
      storeId,
      (list) => {
        lanes.backgroundOk("waste");
        setWaste(list);
      },
      lanes.background("waste"),
    );
    const offMarkdowns = repository.watchMarkdowns(
      storeId,
      (list) => {
        lanes.backgroundOk("markdowns");
        setMarkdowns(list);
      },
      lanes.background("markdowns"),
    );
    const offPlan = repository.watchPlanogram(
      storeId,
      (next) => {
        lanes.backgroundOk("planogram");
        setPlan(next);
      },
      lanes.background("planogram"),
    );

    return () => {
      offStore();
      offMembers();
      offProducts();
      offWaste();
      offMarkdowns();
      offPlan();
    };
  }, [repository, storeId, lanes]);

  const role = store && session ? roleFor(store, session.uid, members) : null;

  const visibleTabs = useMemo(
    () =>
      TABS.filter((entry) => {
        if (entry.id === "add") return can(role, "writeStock");
        if (entry.id === "team") return role !== "staff";
        // Only the profile's Staff role hides a tab for now.
        if (entry.id === "settings") return session?.shopRole !== "Staff";
        return true;
      }),
    [role, session?.shopRole],
  );

  const visibleTabIds = useMemo(
    () => visibleTabs.map((entry) => entry.id),
    [visibleTabs],
  );

  const jumpEntries = useMemo(
    () => buildJumpEntries(visibleTabIds),
    [role, visibleTabIds],
  );

  const jumpResults = useMemo(
    () => searchJump(jumpEntries, jumpQuery),
    [jumpEntries, jumpQuery],
  );

  const jumpActiveIndex =
    jumpResults.length === 0 ? -1 : Math.min(jumpActive, jumpResults.length - 1);
  const jumpActiveEntry =
    jumpActiveIndex >= 0 ? jumpResults[jumpActiveIndex] : undefined;

  const shellReady =
    Boolean(session) &&
    !recovery &&
    codeGate === false &&
    stores !== null &&
    stores.length > 0 &&
    !nameStep &&
    role !== null;

  function openJump(): void {
    setJumpOpen(true);
    setJumpQuery("");
    setJumpActive(0);
  }

  function closeJump(): void {
    setJumpOpen(false);
    setJumpQuery("");
    setJumpActive(0);
  }

  function goTo(entry: JumpEntry): void {
    // The role may have changed since the list was built.
    if (!visibleTabIds.includes(entry.tab)) return;
    closeJump();
    if (tab !== entry.tab) {
      setTab(entry.tab);
      setLearnOpen(false);
      if (entry.id !== "add") setEditing(null);
      setError(null);
      setNotice(null);
    }
    setPendingAnchor(entry.anchor ?? null);
  }

  // Ctrl/Cmd+K opens the palette; "/" opens it outside fields; Escape closes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!shellReady) return;
      const key = event.key.toLowerCase();
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        key === "k"
      ) {
        event.preventDefault();
        openJump();
        return;
      }
      if (jumpOpen && event.key === "Escape") {
        event.preventDefault();
        closeJump();
        return;
      }
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }
        event.preventDefault();
        openJump();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shellReady, jumpOpen]);

  // A panel must not stay open over the lock screen, sign-in or setup.
  useEffect(() => {
    if (!shellReady && jumpOpen) closeJump();
  }, [shellReady, jumpOpen]);

  // Lock the page behind the palette while it is open.
  useEffect(() => {
    if (!jumpOpen) return;
    document.body.classList.add("is-sheet");
    return () => {
      window.setTimeout(() => {
        if (!document.querySelector(".sheet")) {
          document.body.classList.remove("is-sheet");
        }
      }, 0);
    };
  }, [jumpOpen]);

  // Focus moves into the search box as soon as the palette opens.
  useEffect(() => {
    if (!jumpOpen) return;
    jumpInputRef.current?.focus();
  }, [jumpOpen]);

  // On close, focus returns to the trigger button that opened the palette.
  useEffect(() => {
    if (jumpOpen) {
      jumpWasOpen.current = true;
      return;
    }
    if (!jumpWasOpen.current) return;
    jumpWasOpen.current = false;
    document.getElementById("jumpto-btn")?.focus();
  }, [jumpOpen]);

  // After Settings renders, scroll to the picked section and focus it.
  useEffect(() => {
    if (!pendingAnchor) return;
    if (tab !== "settings") {
      setPendingAnchor(null);
      return;
    }

    let cancelled = false;
    let tries = 0;
    let frame = 0;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const attempt = () => {
      if (cancelled) return;
      const target = document.getElementById(pendingAnchor);
      if (target) {
        target.scrollIntoView({
          block: "start",
          behavior: reduced ? "auto" : "smooth",
        });
        target.focus({ preventScroll: true });
        setPendingAnchor(null);
        return;
      }
      if (tries >= 10) {
        setPendingAnchor(null);
        return;
      }
      tries += 1;
      frame = window.requestAnimationFrame(attempt);
    };

    attempt();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [tab, pendingAnchor]);

  function onJumpKeyDown(event: ReactKeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeJump();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (jumpResults.length === 0) return;
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next =
        (jumpActiveIndex + step + jumpResults.length) % jumpResults.length;
      setJumpActive(next);
      jumpInputRef.current?.focus();
      return;
    }
    if (event.key === "Enter" && event.target === jumpInputRef.current) {
      event.preventDefault();
      const picked = jumpActiveEntry;
      if (picked) goTo(picked);
      return;
    }
    if (event.key === "Tab") {
      const panel = jumpPanelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !panel.contains(active)) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        event.preventDefault();
        first?.focus();
      }
    }
  }

  // A role change (or a removal) must not leave someone on a screen they can
  // no longer act on. While the role is still unknown (null) the panels are not
  // drawn at all, so a fresh store must not be bounced off Add before its owner
  // role arrives.
  useEffect(() => {
    if (!role) return;
    if (tab === "add" && !can(role, "writeStock")) setTab("today");
    if (tab === "team" && role === "staff") setTab("today");
  }, [role, tab]);

  // Staff have no Settings tab, including if the role arrives after a tap.
  useEffect(() => {
    if (session?.shopRole === "Staff" && tab === "settings") setTab("today");
  }, [session, tab]);

  // The shop's numbers are written into the live policy that every screen reads.
  useEffect(() => {
    applyShopPolicy(settings.shop);
  }, [settings.shop]);

  // A line saved before the lists existed keeps its size and category: the
  // value joins the list once, so nothing on the shelf is lost.
  useEffect(() => {
    if (!productsLoaded) return;
    const sizes = withMissing(
      settings.lists.sizes,
      products.map((product) => product.size),
    );
    const categories = withMissing(
      settings.lists.categories,
      products.map((product) => product.category),
    );
    if (
      sizes === settings.lists.sizes &&
      categories === settings.lists.categories
    ) {
      return;
    }
    update((now) => ({ ...now, lists: { sizes, categories } }));
  }, [products, productsLoaded, settings.lists, update]);

  /** A value typed under "Other" joins its list, ready for the next line. */
  function addListValue(kind: "size" | "category", value: string) {
    update((now) =>
      kind === "size"
        ? {
            ...now,
            lists: { ...now.lists, sizes: withAdded(now.lists.sizes, value) },
          }
        : {
            ...now,
            lists: {
              ...now.lists,
              categories: withAdded(now.lists.categories, value),
            },
          },
    );
  }

  // The tour comes once, after the name step, and not again on this phone.
  useEffect(() => {
    if (!session || !storeId || !role || nameStep) return;
    if (tourSeen(session.uid)) return;
    markTourSeen(session.uid);
    setTourStep(0);
  }, [session, storeId, role, nameStep]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // A reset link signs the person in as it opens; wait for that session so the
  // new password can be saved straight away.
  useEffect(() => {
    if (!recovery) return;
    void getSupabase()
      .auth.getSession()
      .catch(() => null);
  }, [recovery]);

  /* ------------------------------------------------------- the lock */

  // The chosen wait belongs to the person and this phone.
  useEffect(() => {
    setLockMinutes(
      session?.signedIn ? loadLockMinutes(session.uid) : DEFAULT_LOCK_MINUTES,
    );
  }, [session]);

  useEffect(() => {
    if (!session?.signedIn) {
      setLocked(false);
      return;
    }

    // Every tap, key and scroll pushes the quiet spell out.
    const touch = () => {
      lastActive.current = Date.now();
    };
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    window.addEventListener("touchstart", touch);
    window.addEventListener("wheel", touch, { passive: true });

    const timer = window.setInterval(() => {
      if (isLockDue(lastActive.current, Date.now(), lockMinutes)) {
        setLocked(true);
      }
    }, 15_000);

    return () => {
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
      window.removeEventListener("touchstart", touch);
      window.removeEventListener("wheel", touch);
      window.clearInterval(timer);
    };
  }, [session, lockMinutes]);

  useEffect(() => {
    if (!session?.signedIn) {
      setCodeGate(false);
      return;
    }

    // The sign-in service says whether the account has a code set up. Until it
    // answers, the shop stays closed.
    let active = true;
    setCodeGate(null);
    needsPhoneCode()
      .then((needed) => {
        if (active) setCodeGate(needed);
      })
      .catch(() => {
        // A network slip must not lock the shop; the password still stands.
        if (active) setCodeGate(false);
      });

    return () => {
      active = false;
    };
  }, [session]);

  /* ------------------------------------------------------ the shop log */

  useEffect(() => {
    setEvents([]);
    setEventsNote(null);
    if (!session?.signedIn || !storeId) return;

    return watchProductEvents(
      (list) => {
        setEvents(list);
        setEventsNote(null);
      },
      () =>
        setEventsNote(
          "The shop's list could not be read. This phone's list is below.",
        ),
    );
  }, [session, storeId]);

  /* --------------------------------------------------- today's ticks */

  useEffect(() => {
    if (!session) {
      setDoneTasks([]);
      return;
    }
    setDoneTasks(loadDone(session.uid, now));
  }, [session, now]);

  const day = todayKey(now);

  // A tick stays for the day. A new day has its own key, so the list resets.
  useEffect(() => {
    setShiftTicks(session ? loadShiftTicks(session.uid, now) : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, day]);

  useEffect(() => {
    if (!session) return;
    // A new day starts with a clean list.
    setDoneTasks(loadDone(session.uid, now));
    tipChosen.current = false;
    setTip(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, day]);

  /* -------------------------------------------------------- the tip */

  useEffect(() => {
    if (!session || tipChosen.current) return;
    if (!settings.notifications.tips) return;
    if (stores === null || !productsLoaded) return;

    tipChosen.current = true;
    const dismissed = loadDismissed(session.uid);
    const seen = loadSeen(session.uid, day);
    const found = pickTip(tipCandidates(products, now), dismissed, seen);
    if (found) {
      saveSeen(session.uid, day, [...seen, found.id]);
      setTip(found);
    }
  }, [session, settings.notifications.tips, stores, productsLoaded, products, now, day]);

  /* ------------------------------------------------------- offline */

  useEffect(() => {
    const goOffline = () => {
      offlineRef.current = true;
      setOffline(true);
    };
    const goOnline = () => {
      offlineRef.current = false;
      setOffline(false);
      setPendingChanges((count) => {
        if (count > 0) {
          setNotice(
            count === 1
              ? "Back online. Your change is saved."
              : `Back online. Your ${String(count)} changes are saved.`,
          );
        }
        return 0;
      });
    };

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  /* ------------------------------------------- offline save on close */

  useEffect(() => {
    // Products are already in localStorage through the repository; this keeps
    // the offline copy warm on close for the next open's merge.
    return registerOfflineFlush();
  }, []);

  /** Every write goes through here so the strip can count while offline. */
  function noteChange(): void {
    if (offlineRef.current) setPendingChanges((count) => count + 1);
  }

  /* ----------------------------------------------------- undo timer */

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [undo]);

  /** The undo bar always says who made the change. */
  function offerUndo(message: string, run: () => Promise<void>) {
    setUndo({ message, run, by: person.name, login: person.login });
  }

  async function runUndo() {
    if (!undo) return;
    const action = undo;
    setUndo(null);
    try {
      await action.run();
      setNotice("Put back exactly as it was.");
    } catch (caught) {
      lanes.action(caught);
    }
  }

  /* ---------------------------------------------------------- actions */

  async function createStore(name: string, money: string) {
    if (!repository || !session) return;
    setCreating(true);
    setError(null);
    try {
      const created = await repository.createStore(session.uid, name);
      update((current) => ({
        ...current,
        shop: { ...current.shop, name, currency: money },
      }));
      setStores((current) => [...(current ?? []), created]);
      setStoreId(created.id);
      setFirstRun(true);
      // Three taps to the useful screen: shop name, money, this button. Then
      // one small question, unless a name is already saved on this phone.
      setNameStep(personName.trim() === "");
      setTab("add");
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setCreating(false);
    }
  }

  async function saveProduct(input: ProductInput) {
    if (!repository || !session || !storeId) return;

    if (editing) {
      const before = editing;
      await repository.updateProduct(storeId, before, input);
      noteChange();
      setNotice(null);
      offerUndo(`Updated ${input.name.trim()}.`, () =>
        repository.restoreProduct(storeId, before),
      );
    } else {
      await repository.createProduct(storeId, session.uid, input);
      noteChange();
      setFirstRun(false);
      setNotice(`Added ${input.name.trim()}.`);
    }

    setEditing(null);
    setTab("stock");
  }

  /**
   * Same barcode, second delivery: add the quantity to the saved line instead
   * of leaving two rows for one product on the shelf.
   */
  async function mergeProduct(existing: Product, input: ProductInput) {
    if (!repository || !storeId) throw new Error("No store is open.");
    const merged = mergeInput(existing, input);
    await repository.updateProduct(storeId, existing, merged);
    noteChange();
    setNotice(null);
    offerUndo(
      `Merged ${String(merged.qty - existing.qty)} into ${existing.name} (${String(merged.qty)} in stock).`,
      () => repository.restoreProduct(storeId, existing),
    );
    setEditing(null);
    setTab("stock");
  }

  /** Deleting is undoable, so it happens at once; the bar offers the way back. */
  async function removeProduct(product: Product) {
    if (!repository || !storeId) return;
    try {
      await repository.removeProduct(storeId, product);
      noteChange();
      setNotice(null);
      offerUndo(`Deleted ${product.name}.`, () =>
        repository.restoreProduct(storeId, product),
      );
    } catch (caught) {
      lanes.action(caught);
    }
  }

  async function addMember(uid: string, memberRole: MemberRole) {
    if (!repository || !storeId || !session) return;
    await repository.addMember(storeId, uid, memberRole, session.uid);
    noteChange();
    setNotice(`Added ${uid} as ${memberRole}.`);
  }

  async function changeMemberRole(member: Member, memberRole: MemberRole) {
    if (!repository || !storeId || !store) throw new Error("No store is open.");
    assertMemberEditable(store.ownerId, member);
    await repository.setMemberRole(storeId, member, memberRole);
    noteChange();
    const label = teamMemberName({ name: member.name, email: member.email, uid: member.uid });
    setNotice(`${label} is now ${memberRole}.`);
  }

  async function removeMember(member: Member) {
    if (!repository || !storeId || !store) throw new Error("No store is open.");
    assertMemberEditable(store.ownerId, member);
    await repository.removeMember(storeId, member);
    noteChange();
    setNotice(null);
    const label = teamMemberName({ name: member.name, email: member.email, uid: member.uid });
    offerUndo(`Removed ${label}.`, () =>
      repository.restoreMember(storeId, member),
    );
  }

  async function handleInvite(email: string, role: MemberRole) {
    if (!repository || !storeId || !session) return;
    if (!repository.createTeamInvite) {
      throw new Error("Email invites are not available in this mode.");
    }
    const inviteId = await repository.createTeamInvite(storeId, email, role, session.uid);
    setPendingInvites((prev) => [...prev, { email, role, id: inviteId }]);
    setNotice(`Invite sent to ${email}`);
  }

  async function handleCancelInvite(inviteId: string) {
    if (!repository || !storeId) return;
    if (!repository.cancelTeamInvite) {
      throw new Error("Email invites are not available in this mode.");
    }
    await repository.cancelTeamInvite(storeId, inviteId);
    setPendingInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    setNotice("Invite canceled.");
  }

  /** Tick a shift job: the time is kept here and in the phone's log. */
  function tickShift(id: ShiftJobId) {
    if (!session) return;
    const job = shiftJobs.find((entry) => entry.id === id);
    if (!job || job.autoDone) return;
    const at = new Date().toISOString();
    setShiftTicks((current) => {
      const next: ShiftTicks = { ...current };
      if (next[id]) {
        delete next[id];
      } else {
        next[id] = at;
        appendShiftLog(session.uid, id, at);
      }
      saveShiftTicks(session.uid, now, next);
      return next;
    });
  }

  function tickTask(task: TodayTask) {
    if (!session) return;
    setDoneTasks((current) => {
      const next = current.includes(task.id)
        ? current.filter((id) => id !== task.id)
        : [...current, task.id];
      saveDone(session.uid, now, next);
      return next;
    });
  }

  /** The task's one tap does the job: pull opens the write-off, mark down the
   * markdown sheet, add stock the line's form. */
  function actOnTask(task: TodayTask) {
    const product = products.find((entry) => entry.id === task.productId);
    if (!product) return;
    if (task.action === "Pull") {
      setSheet({ kind: "writeoff", product });
      return;
    }
    if (task.action === "Mark down") {
      setSheet({ kind: "markdown", product });
      return;
    }
    setEditing(product);
    setTab("add");
  }

  /** One tap on the plan writes all eight fridges, so it saves the whole plan. */
  async function savePlan(next: Planogram) {
    if (!repository || !storeId) return;
    setPlan(next);
    try {
      await repository.savePlanogram(storeId, next);
      noteChange();
    } catch (caught) {
      lanes.action(caught);
    }
  }

  /* ------------------------------------------------------ the money jobs */

  /**
   * Pull the stock, write the record, then offer the undo bar.
   *
   * A line pulled in full is removed, not left at zero: a zero line would sit on
   * the shelf as "low stock" forever and would have no expiry to act on. The
   * waste record keeps the name and the money, so nothing is lost. A partial
   * pull simply lowers the count.
   */
  async function writeOff(quantity: number, reason: WasteRecord["reason"], note: string) {
    if (!sheet || !repository || !storeId || !session) return;
    const product = sheet.product;
    setSheetBusy(true);
    try {
      const record = buildWasteRecord({
        storeId,
        product,
        quantity,
        reason,
        note,
        user: session.uid,
        now: new Date(),
      });
      const wasteId = await repository.addWaste(storeId, record);
      if (quantity >= product.qty) {
        await repository.removeProduct(storeId, product);
      } else {
        await repository.updateProduct(storeId, product, {
          ...inputOf(product),
          qty: product.qty - quantity,
        });
      }
      noteChange();
      setSheet(null);
      setNotice(null);
      offerUndo(
        `Pulled ${String(quantity)} × ${product.name} · ${formatMoney(record.costValue, currency)}.`,
        async () => {
          await repository.removeWaste(storeId, wasteId);
          await repository.restoreProduct(storeId, product);
        },
      );
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setSheetBusy(false);
    }
  }

  /**
   * Quick count: one number and the date straight onto the shelf, with the way
   * back. The date may be empty, which means it is not known yet.
   */
  async function saveCount(product: Product, qty: number, expiry: string) {
    if (!repository || !storeId || !session) return;
    if (qty === product.qty && expiry === product.expiry) {
      setSheet(null);
      return;
    }
    setSheetBusy(true);
    try {
      await repository.updateProduct(storeId, product, {
        ...inputOf(product),
        qty,
        expiry,
      });
      noteChange();
      recordCountSave(session.uid, storeId, {
        at: new Date().toISOString(),
        productId: product.id,
        name: product.name,
        by: person.name,
        login: person.login,
        before: product.qty,
        after: qty,
        buy: product.buy,
        expiry,
      });
      setCountSaves(loadCountSaves(session.uid, storeId));
      setSheet(null);
      setNotice(null);
      offerUndo(`${product.name}: ${String(qty)} units.`, () =>
        repository.restoreProduct(storeId, product),
      );
    } finally {
      setSheetBusy(false);
    }
  }

  /** Save a new sell price and the record that remembers the old one. */
  async function saveMarkdown(product: Product, newSell: number, andPrint: boolean) {
    if (!repository || !storeId || !session) return;
    setSheetBusy(true);
    try {
      await repository.setMarkdown(storeId, {
        id: product.id,
        productId: product.id,
        oldSell: product.sell,
        newSell,
        at: new Date().toISOString(),
        createdBy: session.uid,
      });
      await repository.updateProduct(storeId, product, {
        ...inputOf(product),
        sell: newSell,
      });
      noteChange();
      setSheet(null);
      setNotice(null);
      offerUndo(
        `Marked ${product.name} down to ${formatMoney(newSell, currency)}.`,
        async () => {
          await repository.removeMarkdown(storeId, product.id);
          await repository.restoreProduct(storeId, product);
        },
      );
      if (andPrint) setTagsFor(product.id);
    } catch (caught) {
      lanes.action(caught);
    } finally {
      setSheetBusy(false);
    }
  }

  /** Marked-down lines, ready for the tag sheet. */
  const tagList = useMemo(
    () =>
      markdowns
        .map((markdown) => {
          const product = products.find((entry) => entry.id === markdown.productId);
          return product ? { product, markdown } : null;
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null),
    [markdowns, products],
  );

  const shownTags =
    tagsFor === null || tagsFor === "all"
      ? tagList
      : tagList.filter((entry) => entry.product.id === tagsFor);

  function openWhere(where: LessonTarget) {
    if (where === "stock") setStockPreset({ filter: "soon", at: Date.now() });
    setTab(where);
    if (where !== "add") setEditing(null);
  }

  async function endSession(note: string | null = null) {
    if (session?.signedIn) await endAuth();
    setLocked(false);
    setCodeGate(false);
    setAuthNote(note);
    setSession(null);
    setStores(null);
    setStoreId(null);
    setStore(null);
    setMembers([]);
    setProducts([]);
    setWaste([]);
    setMarkdowns([]);
    setPlan(null);
    setSheet(null);
    setTagsFor(null);
      setProductsLoaded(false);
      setEditing(null);
      setNameStep(false);
      setTab("today");
    setNotice(null);
    setError(null);
    setReadProblems({});
    setUndo(null);
    setDoneTasks([]);
    setTip(null);
  }

  /* ----------------------------------------------------------- render */

  if (recovery) {
    return (
      <RecoveryScreen
        onClose={() => {
          clearRecoveryUrl();
          setRecovery(false);
        }}
      />
    );
  }

  if (!session) {
    return (
      <AuthScreen
        notice={authNote}
        onSession={(next) => {
          setSession(next);
          setTab("today");
          setAuthNote(null);
          // The shop's profile name stands where the phone's name did.
          if (next.name) {
            setPersonName(savePersonName(next.name));
            setNameStep(false);
          }
        }}
      />
    );
  }

  // The phone code comes first: no shop data and no tabs behind it.
  if (session.signedIn && codeGate !== false) {
    return (
      <CodeGateScreen
        email={session.label}
        checking={codeGate === null}
        onOpen={() => {
          // The person just proved who they are; the quiet spell starts now.
          lastActive.current = Date.now();
          setCodeGate(false);
        }}
        onSignOut={() => void endSession()}
      />
    );
  }

  // The lock covers everything: no shop data and no tabs behind it.
  if (session.signedIn && locked) {
    return (
      <LockScreen
        email={session.label}
        check={(password) => checkPassword(session.label, password)}
        onOpen={() => {
          lastActive.current = Date.now();
          setLocked(false);
        }}
        onSignOut={() => void endSession()}
        onTooMany={() => void endSession("Too many tries. Please sign in again.")}
      />
    );
  }

  const noStoresYet = stores !== null && stores.length === 0;
  const tasks = buildTodayTasks(products, now);

  return (
    <div
      className={
        tab === "today" && settings.helper.enabled ? "shell shell--helper" : "shell"
      }
    >
      <header className="topbar">
        <div className="brand brand--small">
          <span className="brand__mark" aria-hidden="true">
            {markLetter}
          </span>
          <div>
            <span className="appname">{APP_NAME}</span>
            <h1>{shopName}</h1>
            <p>
              {store
                ? `${ROLE_LABEL[role ?? "staff"]} · ${products.length} lines`
                : "Stock and use by dates"}
            </p>
          </div>
        </div>

        <div className="topbar__side">
          {stores && stores.length > 1 ? (
            <select
              className="store-switch"
              value={storeId ?? ""}
              aria-label="Switch store"
              onChange={(event) => setStoreId(event.target.value)}
            >
              {stores.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </select>
          ) : null}
          {role ? (
            <span className={role === "owner" ? "tag tag--owner" : "tag tag--local"}>
              {ROLE_LABEL[role]}
            </span>
          ) : null}
          <span className={session.signedIn ? "tag tag--live" : "tag tag--local"}>
            {session.signedIn ? "Signed in" : "Demo, no sign-in"}
          </span>
          <button
            className="btn btn--small btn--ghost"
            onClick={() => void endSession()}
          >
            Sign out
          </button>
        </div>
      </header>

      <OfflineStrip
        offline={offline}
        pending={pendingChanges}
        mode={session.mode}
        readTrouble={Object.keys(readProblems).length > 0}
      />

      {!noStoresYet && !nameStep ? (
        <div className="jumpto-row">
          <button
            type="button"
            id="jumpto-btn"
            className="jumpto"
            aria-haspopup="dialog"
            aria-expanded={jumpOpen}
            aria-controls="jump-panel"
            onClick={openJump}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m16.5 16.5 4 4" />
            </svg>
            <span className="jumpto__label">Jump to a section</span>
            <kbd className="jumpto__kbd" aria-hidden="true">
              /
            </kbd>
          </button>
        </div>
      ) : null}

      {!noStoresYet && !nameStep ? (
        <nav className="nav" aria-label="Sections">
          {visibleTabs.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={tab === entry.id ? "nav__item is-active" : "nav__item"}
              aria-current={tab === entry.id ? "page" : undefined}
              onClick={(event) => {
                setTab(entry.id);
                setPendingAnchor(null);
                setLearnOpen(false);
                if (entry.id !== "add") setEditing(null);
                // A message about the screen you left is noise on the next one.
                setError(null);
                setNotice(null);
                // Eight tabs fit a phone; keep the chosen one in view.
                event.currentTarget.scrollIntoView({
                  inline: "center",
                  block: "nearest",
                });
              }}
            >
              <entry.Icon />
              {entry.label}
            </button>
          ))}
        </nav>
      ) : null}

      <main className="main">
        {error ? (
          <div className="alert alert--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}
        {notice ? <p className="alert alert--ok">{notice}</p> : null}

        {tourStep !== null ? (
          <TourCard
            step={tourStep}
            onNext={() =>
              setTourStep((current) => {
                if (current === null) return null;
                return current >= 4 ? null : current + 1;
              })
            }
            onSkip={() => setTourStep(null)}
          />
        ) : null}

        {stores === null ? <p className="empty">Loading your stores…</p> : null}

        {noStoresYet ? (
          <StoreSetup label={session.label} onCreate={createStore} busy={creating} />
        ) : null}

        {nameStep ? (
          <NameSetup
            label={session.label}
            onSave={(name) => {
              setPersonName(savePersonName(name));
              setNameStep(false);
              setTab("add");
            }}
            onSkip={() => {
              setNameStep(false);
              setTab("add");
            }}
          />
        ) : null}

        {store && role === null ? (
          <p className="alert alert--error">
            You no longer have access to this store. Switch to another one, or
            ask the owner to add you back.
          </p>
        ) : null}

        {store && role !== null && !nameStep ? (
          tagsFor !== null ? (
            <ShelfTags
              tags={shownTags}
              shopName={shopName}
              currency={currency}
              onBack={() => setTagsFor(null)}
            />
          ) : (
          <>
            {tab === "today" ? (
              <TodayPanel
                products={products}
                now={now}
                tasks={tasks}
                doneIds={doneTasks}
                showStrip={settings.appearance.freshnessStrip}
                canEdit={can(role, "writeStock")}
                currency={currency}
                markdowns={markdowns}
                onCount={(product) => setSheet({ kind: "count", product })}
                shift={
                  <ShiftPanel
                    jobs={shiftJobs}
                    ticks={shiftTicks}
                    onTick={tickShift}
                    events={events}
                    eventsNote={eventsNote}
                  />
                }
                saved={
                  <SavedCard figure={savedFigure} currency={currency} />
                }
                onTick={tickTask}
                onAct={actOnTask}
                onSeeAll={() => {
                  setStockPreset({ filter: "soon", at: Date.now() });
                  setTab("stock");
                }}
                lesson={
                  settings.learn.enabled ? (
                    <LessonCard now={now} onOpen={openWhere} />
                  ) : null
                }
                tip={
                  settings.notifications.tips && tip ? (
                    <TipCard
                      tip={tip}
                      onAction={(chosen) => {
                        if (chosen.filter) {
                          setStockPreset({
                            filter: chosen.filter,
                            at: Date.now(),
                          });
                        }
                        setTab(chosen.action);
                      }}
                      onDismiss={(chosen) => {
                        if (session) {
                          const dismissed = loadDismissed(session.uid);
                          saveDismissed(session.uid, [...dismissed, chosen.id]);
                        }
                        setTip(null);
                      }}
                    />
                  ) : null
                }
              />
            ) : null}

            {tab === "stock" ? (
              <StockTable
                products={products}
                now={now}
                currency={currency}
                canEdit={can(role, "writeStock")}
                canDelete={can(role, "deleteStock")}
                preset={stockPreset}
                markdowns={markdowns}
                saves={countSaves}
                onEdit={(product) => {
                  setEditing(product);
                  setTab("add");
                }}
                onDelete={removeProduct}
                onPull={(product) => setSheet({ kind: "writeoff", product })}
                onMarkdown={(product) => setSheet({ kind: "markdown", product })}
                onCount={(product) => setSheet({ kind: "count", product })}
                onTags={() => setTagsFor("all")}
              />
            ) : null}

            {tab === "planogram" ? (
              <PlanogramPanel
                plan={plan}
                products={products}
                canEdit={can(role, "writeStock")}
                storeId={store.id}
                userName={personName}
                userLogin={session.label}
                onSave={savePlan}
              />
            ) : null}

            {tab === "add" ? (
              <ProductForm
                editing={editing}
                priceLocked={session.shopRole === "Staff"}
                products={products}
                currency={currency}
                sizes={settings.lists.sizes}
                categories={settings.lists.categories}
                onAddValue={addListValue}
                firstRun={firstRun || products.length === 0}
                onSubmit={saveProduct}
                onMerge={mergeProduct}
                onCancel={() => {
                  setEditing(null);
                  setTab("stock");
                }}
              />
            ) : null}

            {tab === "report" ? (
              <ReportPanel
                products={products}
                now={now}
                storeName={shopName}
                currency={currency}
                address={settings.shop.address}
                waste={waste}
                markdowns={markdowns}
                saves={countSaves}
              />
            ) : null}

            {tab === "progress" ? <MilestonesPanel /> : null}

            {tab === "team" ? (
              <TeamPanel
                ownerId={store.ownerId}
                ownerName={store.ownerName ?? ""}
                ownerLastSeenAt={store.ownerLastSeenAt ?? null}
                ownerLastLoginAt={store.ownerLastLoginAt ?? null}
                me={session.uid}
                logins={loginHistory}
                members={members}
                error={null}
                onAdd={addMember}
                onRole={changeMemberRole}
                onRemove={removeMember}
                pendingInvites={pendingInvites}
                onInvite={handleInvite}
                onCancelInvite={handleCancelInvite}
              />
            ) : null}

            {tab === "settings" ? (
              <SettingsPanel
                settings={settings}
                update={update}
                uid={session.uid}
                mode={session.mode}
                cloud={session.signedIn}
                store={store}
                countsThisWeek={savedFigure.counts}
                personName={personName}
                login={session.label}
                onSaveName={(name) => setPersonName(savePersonName(name))}
                onTour={() => setTourStep(0)}
                learnOpen={learnOpen}
                signedIn={session.signedIn}
                lockMinutes={lockMinutes}
                canChangeLock={
                  session.signedIn &&
                  (session.shopRole === "Owner" || session.shopRole === "Manager")
                }
                onLockMinutes={(minutes) => {
                  setLockMinutes(minutes);
                  saveLockMinutes(session.uid, minutes);
                }}
                onSignOut={endSession}
              />
            ) : null}
          </>
          )
        ) : null}
      </main>

      {jumpOpen ? (
        <div className="sheet">
          <button
            type="button"
            className="sheet__backdrop"
            aria-label="Close search"
            onClick={closeJump}
          />
          <div
            ref={jumpPanelRef}
            className="sheet__panel"
            id="jump-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="jump-title"
            onKeyDown={onJumpKeyDown}
          >
            <header className="sheet__head">
              <h2 id="jump-title">Jump to a section</h2>
              <button type="button" className="icon-btn" onClick={closeJump}>
                Close
              </button>
            </header>
            <div className="sheet__body">
              <input
                ref={jumpInputRef}
                className="palette__input"
                type="search"
                autoFocus
                value={jumpQuery}
                placeholder="Search sections or tasks"
                aria-label="Search sections"
                aria-controls="jump-list"
                aria-activedescendant={
                  jumpActiveEntry
                    ? `jump-option-${jumpActiveEntry.id}`
                    : undefined
                }
                onChange={(event) => {
                  setJumpQuery(event.target.value);
                  setJumpActive(0);
                }}
              />
              {jumpResults.length > 0 ? (
                <ul
                  id="jump-list"
                  role="listbox"
                  aria-label="Sections"
                  className="palette__list"
                >
                  {jumpResults.map((entry, index) => {
                    const active = index === jumpActiveIndex;
                    return (
                      <li
                        key={entry.id}
                        id={`jump-option-${entry.id}`}
                        role="option"
                        aria-selected={active}
                      >
                        <button
                          type="button"
                          className={
                            active
                              ? "palette__option is-active"
                              : "palette__option"
                          }
                          onClick={() => goTo(entry)}
                          onMouseEnter={() => setJumpActive(index)}
                        >
                          <span className="palette__label">
                            {entry.label}
                          </span>
                          <span className="palette__group">
                            {entry.group}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="palette__empty" role="status">
                  No section matches &quot;{jumpQuery}&quot;.
                </p>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {sheet ? (
        sheet.kind === "writeoff" ? (
          <WriteOffSheet
            product={sheet.product}
            currency={currency}
            busy={sheetBusy}
            onConfirm={(quantity, reason, note) => void writeOff(quantity, reason, note)}
            onClose={() => setSheet(null)}
          />
        ) : sheet.kind === "count" ? (
          <CountSheet
            product={sheet.product}
            now={now}
            currency={currency}
            markdown={
              markdowns.find(
                (entry) => entry.productId === sheet.product.id,
              ) ?? null
            }
            usage={usageFor(countSaves, sheet.product.id, now)}
            busy={sheetBusy}
            onSave={(count, expiry) => saveCount(sheet.product, count, expiry)}
            onPrintTag={() => {
              setSheet(null);
              setTagsFor(sheet.product.id);
            }}
            onClose={() => setSheet(null)}
          />
        ) : (
          <MarkdownSheet
            product={sheet.product}
            currency={currency}
            priceLocked={session.shopRole === "Staff"}
            busy={sheetBusy}
            onSave={(newSell) => void saveMarkdown(sheet.product, newSell, false)}
            onPrint={(newSell) => void saveMarkdown(sheet.product, newSell, true)}
            onClose={() => setSheet(null)}
          />
        )
      ) : null}

      {tab === "today" && settings.helper.enabled && store && role ? (
        <button
          type="button"
          className="helper-ask"
          onClick={() => setHelperOpen(true)}
        >
          Ask
        </button>
      ) : null}

      {helperOpen ? (
        <HelperChat
          onClose={() => setHelperOpen(false)}
          onOpenLearn={() => {
            setHelperOpen(false);
            setLearnOpen(true);
            setTab("settings");
          }}
        />
      ) : null}

      {undo ? (
        <UndoBar
          message={undo.message}
          by={undo.by}
          login={undo.login}
          onUndo={() => void runUndo()}
          onClose={() => setUndo(null)}
        />
      ) : null}

      <footer className="foot">
        <span>
          Data version <b>{LATEST_SCHEMA_VERSION}</b> · checked on read
        </span>
        <span>
          {session.signedIn
            ? "Saved to the shop's cloud"
            : "Demo: data stays in this browser"}
        </span>
      </footer>
    </div>
  );
}
