import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AccountsPage } from "./AccountsPage";
import {
  APP_NAME,
  CLUB,
  CLUB_DIRECTORY,
  loadPickedClub,
  loadYourClubs,
  rememberClubs,
  savePickedClub,
  takeClubsFromLink,
} from "./club";
import { ClubPicker } from "./ClubPicker";
import { BUTTERFIELD_NINES } from "./course";
import { CoursePage } from "./CoursePage";
import { createLocalHoleNoteStore, withHoleNotes, type HoleNote, type HoleNoteStore } from "./holeNotes";
import { OfficialEditor } from "./OfficialEditor";
import {
  describeLines,
  describeOrder,
  HALFWAY_STARTING_MENU,
  isReadyAndUnseen,
  isReadyForCaddie,
  linesByWindow,
  type HalfwayOrder,
  type MenuItem,
} from "./halfway";
import { HalfwayHousePage } from "./HalfwayHousePage";
import { HalfwayMenuPage, HalfwayOrdersPage } from "./HalfwayStaffPages";
import { createLocalHalfwayStore, type HalfwayStore } from "./halfwayStore";
import { createLocalRoundStore, type RoundStore } from "./roundStore";
import { ScorecardPage } from "./ScorecardPage";
import { PayCardPage } from "./PayCardPage";
import { LoopBoardPage } from "./LoopBoardPage";
import { createLocalLoopStore, type LoopStore } from "./loopStore";
import type { LoopGroup, RollCallEntry } from "./loops";
import { DiningPage } from "./DiningPage";
import { TeeSheetPage, TeeSheetSettingsPage } from "./TeeSheetPages";
import { TeeTimesPage } from "./TeeTimesPage";
import { createLocalTeeTimeStore, type TeeTimeStore } from "./teeTimeStore";
import { DiningReservationsPage, DiningSettingsPage } from "./DiningStaffPages";
import { createLocalDiningStore, type DiningStore } from "./diningStore";
import { formatNight, formatParty, formatSeating, type DiningSettings, type Reservation } from "./dining";
import { PayCardsAdminPage } from "./PayCardsAdminPage";
import { createLocalPayCardStore, type PayCardStore } from "./payCardStore";
import { FIRST_SEASON, followFavorites, isThisSeason, type SeasonInfo } from "./season";
import { createLocalOfficialStore, formatOfficial, type Official, type OfficialStore } from "./officials";
import { ClubCrest } from "./ClubCrest";
import { DemoBanner } from "./DemoBanner";
import {
  accountFlagChanges,
  dutiesOf,
  hasDuty,
  ROLE_LABELS,
  type Account,
  type AccountService,
  type Duty,
  type Role,
} from "./accounts";
import { FavoritesPage } from "./FavoritesPage";
import { MemberHome, type Section } from "./MemberHome";
import { Leaderboard } from "./Leaderboard";
import { NotificationBell } from "./NotificationBell";
import { PromotionsPage } from "./PromotionsPage";
import { RatingForm } from "./RatingForm";
import { RequestsPage } from "./RequestsPage";
import { createLocalRequestStore, type RequestStore } from "./requestStore";
import {
  dateKey,
  describeForAccount,
  formatRequestTime,
  isActive,
  notificationsFor,
  partyFor,
  type CaddieRequest,
  type NewCaddieRequest,
  type RequestAnswer,
} from "./requests";
import { describeShopNews } from "./proShop";
import { CLUBHOUSE_MENU, POOL_HOUSE, PRO_SHOP } from "./storefronts";
import { useStorefront } from "./useStorefront";
import { ProShopPage } from "./ProShopPage";
import { ProShopCategoriesPage, ProShopItemsPage, ProShopOrdersPage } from "./ProShopStaffPages";
import { createLocalStorefrontStore, type StorefrontStore } from "./storefrontStore";
import { ReviewsPage } from "./ReviewsPage";
import { RosterPage } from "./RosterPage";
import { SignInScreen } from "./SignInScreen";
import { NoAccess, WaitingForApproval } from "./WaitingForApproval";
import { buildLeaderboard, type RatingCard, type RatingChange } from "./ratings";
import { createRoster, ratKey, type Caddie, type Rat } from "./roster";
import { RosterContext, useRoster } from "./RosterContext";
import { useNewAlerts } from "./useNewAlerts";
import type { Editor, NewRatingCard, RatingStore } from "./ratingStore";

type Page =
  | "home"
  | "clubhouse"
  | "proShop"
  | "clubhouseMenu"
  | "poolHouse"
  | "clubMenuItems"
  | "clubMenuSections"
  | "poolOrders"
  | "poolMenu"
  | "poolSections"
  | "scorecard"
  | "halfwayHouse"
  | "teeTimes"
  | "teeSheet"
  | "teeSheetSettings"
  | "payCard"
  | "loops"
  | "payCardsAdmin"
  | "diningReservations"
  | "diningSettings"
  | "halfwayOrders"
  | "halfwayMenu"
  | "proShopOrders"
  | "proShopItems"
  | "proShopCategories"
  | "memberAccounts"
  | "staffAccounts"
  | "rate"
  | "requests"
  | "course"
  | "favorites"
  | "reviews"
  | "leaderboard"
  | "roster"
  | "promotions"
  | "accounts";

const PAGE_LABELS: Record<Page, string> = {
  home: "Home",
  clubhouse: "Clubhouse",
  proShop: "Pro Shop",
  clubhouseMenu: "Menu",
  poolHouse: "Pool House",
  clubMenuItems: "Menu",
  clubMenuSections: "Sections",
  poolOrders: "Orders",
  poolMenu: "Menu",
  poolSections: "Sections",
  scorecard: "Scorecard",
  halfwayHouse: "Halfway House",
  teeTimes: "Tee Times",
  teeSheet: "Tee sheet",
  teeSheetSettings: "Tee sheet settings",
  payCard: "Pay card",
  loops: "Today",
  payCardsAdmin: "Pay cards",
  diningReservations: "Reservations",
  diningSettings: "Settings",
  halfwayOrders: "Orders",
  halfwayMenu: "Menu",
  proShopOrders: "Orders",
  proShopItems: "Items",
  proShopCategories: "Categories",
  rate: "Rate a caddie",
  requests: "Requests",
  course: "Course",
  favorites: "Favorites",
  reviews: "Reviews",
  leaderboard: "Leaderboard",
  roster: "Roster",
  promotions: "Promotions",
  accounts: "Accounts",
  memberAccounts: "Members",
  staffAccounts: "Staff",
};

// Which tabs each role sees. Members (golfers) don't care about points, so they never see the leaderboard.
const PAGES_BY_ROLE: Record<Role, Page[]> = {
  pending: [],
  declined: [],
  // Members start on a home screen and get around by section (see MEMBER_SECTIONS).
  member: [
    "home",
    "course",
    "scorecard",
    "halfwayHouse",
    "teeTimes",
    "rate",
    "payCard",
    "requests",
    "favorites",
    "clubhouse",
    "clubhouseMenu",
    "poolHouse",
    "proShop",
  ],
  caddie: ["reviews", "requests", "loops", "leaderboard", "roster"],
  // Rats (college caddies) get no ratings, so there are no reviews to show them.
  rat: ["leaderboard", "requests", "loops", "roster"],
  // The shack screen shows the leaderboard and today's loops, so caddies can see who's up next.
  shack: ["leaderboard", "loops"],
  // The golf pro sets each day's official (which nines are played) on the Course tab, and runs the tee sheet.
  pro: ["course", "teeSheet", "teeSheetSettings"],
  // Club staff get the pages of each duty they have (see STAFF_SECTIONS and pagesFor); older one-job roles too.
  staff: [],
  halfway: [],
  dining: [],
  proshop: [],
  // The Club manager approves club staff, golf pros, and caddie masters, and sets each staff member's duties.
  manager: ["staffAccounts"],
  master: [
    "rate",
    "loops",
    "requests",
    "course",
    "reviews",
    "payCardsAdmin",
    "leaderboard",
    "roster",
    "promotions",
    "accounts",
  ],
};

// The member's home screen, in four sections, each with its own tabs.
const MEMBER_SECTIONS: Section<Page>[] = [
  {
    id: "course",
    label: "Course",
    description: "Holes, scorecard, halfway house, and tee times",
    // Holes first: it opens when Course is picked, and it's the tab with something in it so far.
    pages: ["course", "scorecard", "halfwayHouse", "teeTimes"],
  },
  {
    id: "caddieShack",
    label: "Caddie Shack",
    description: "Rate and pay your caddie, request one, and your favorites",
    pages: ["rate", "payCard", "requests", "favorites"],
  },
  {
    id: "clubhouse",
    label: "Clubhouse",
    description: "Reserve a table for dinner, and read the menu",
    pages: ["clubhouse", "clubhouseMenu"],
  },
  {
    id: "poolHouse",
    label: "Pool House",
    description: "Order ahead from the pool house menu",
    pages: ["poolHouse"],
  },
  {
    id: "proShop",
    label: "Pro Shop",
    description: "Club merchandise, picked up or delivered to your locker",
    pages: ["proShop"],
  },
];

// Each duty a Club staff account can have, as a section with its own tabs. Someone with several duties starts on a
// home screen with one card per duty, like members do (Leo, 2026-12-06).
const STAFF_SECTIONS: Record<Duty, Section<Page>> = {
  halfway: {
    id: "halfway",
    label: "Halfway House",
    description: "Orders as they come in, and the menu",
    pages: ["halfwayOrders", "halfwayMenu"],
  },
  dining: {
    id: "dining",
    label: "Clubhouse",
    description: "Dinner reservations, the dining room's hours, and the menu",
    pages: ["diningReservations", "diningSettings", "clubMenuItems", "clubMenuSections"],
  },
  pool: {
    id: "pool",
    label: "Pool House",
    description: "Orders as they come in, and the menu",
    pages: ["poolOrders", "poolMenu", "poolSections"],
  },
  proshop: {
    id: "proshop",
    label: "Pro Shop",
    description: "Orders, items, and categories",
    pages: ["proShopOrders", "proShopItems", "proShopCategories"],
  },
  membership: {
    id: "membership",
    label: "Membership office",
    description: "Approve new members",
    pages: ["memberAccounts"],
  },
};

/** The pages an account can open: by role, or for club staff, by duty. */
function pagesFor(account: Account): Page[] {
  const duties = dutiesOf(account);
  if (duties.length === 0) {
    return PAGES_BY_ROLE[account.role];
  }
  const dutyPages = duties.flatMap((duty) => STAFF_SECTIONS[duty].pages);
  return duties.length > 1 ? ["home", ...dutyPages] : dutyPages;
}

// Roles that can read every rating (members only ever write their own).
const READS_ALL_RATINGS: Role[] = ["caddie", "rat", "shack", "master"];

interface AppProps {
  store: RatingStore;
  accounts: AccountService;
  /** Where caddie requests are kept. Without one (in tests), requests are kept in memory. */
  requests?: RequestStore;
  /** Where each day's official is kept. Without one (in tests), officials are kept in memory. */
  officials?: OfficialStore;
  /** Where the pro's hole descriptions are kept. Without one (in tests), they're kept in memory. */
  holeNotes?: HoleNoteStore;
  /** Where members' finished rounds are kept. Without one (in tests), rounds are kept in memory. */
  rounds?: RoundStore;
  /** Where the halfway house menu and orders are kept. Without one (in tests), they're kept in memory. */
  halfway?: HalfwayStore;
  /** Where members' pay cards are kept. Without one (in tests), they're kept in memory. */
  payCards?: PayCardStore;
  /** Where the pro shop's categories, items, and orders are kept. Without one (in tests), they're kept in memory. */
  proShop?: StorefrontStore;
  /** Where the clubhouse's dinner menu is kept. Without one (in tests), it's kept in memory. */
  clubhouseMenu?: StorefrontStore;
  /** Where the pool house's menu and orders are kept. Without one (in tests), they're kept in memory. */
  poolHouse?: StorefrontStore;
  /** Where dinner reservations are kept. Without one (in tests), they're kept in memory. */
  dining?: DiningStore;
  /** Where the tee sheet is kept. Without one (in tests), it's kept in memory. */
  teeTimes?: TeeTimeStore;
  /** Where the day's roll call and loops are kept. Without one (in tests), they're kept in memory. */
  loops?: LoopStore;
}

/** Signs people in, then shows the screens their role allows. */
export default function App({
  store,
  accounts,
  requests,
  officials,
  holeNotes,
  rounds,
  halfway,
  payCards,
  proShop,
  clubhouseMenu,
  poolHouse,
  dining,
  teeTimes,
  loops,
}: AppProps) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined); // undefined while loading
  const [accountError, setAccountError] = useState<string | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [pickedClub, setPickedClub] = useState<string | null>(loadPickedClub);
  // The person's clubs, including any handed along by Switch club from another club's copy (Leo, 2026-12-06).
  const [yourClubs, setYourClubs] = useState<string[]>(() => {
    takeClubsFromLink();
    return loadYourClubs();
  });
  const [switchingClub, setSwitchingClub] = useState(false);
  // Anyone who has signed in here uses this club.
  const signedIn = account !== null && account !== undefined;
  useEffect(() => {
    if (signedIn) {
      setYourClubs(rememberClubs([CLUB.name]));
    }
  }, [signedIn]);
  const requestStore = useMemo(() => requests ?? createLocalRequestStore(), [requests]);
  const officialStore = useMemo(() => officials ?? createLocalOfficialStore(), [officials]);
  const holeNoteStore = useMemo(() => holeNotes ?? createLocalHoleNoteStore(), [holeNotes]);
  const roundStore = useMemo(() => rounds ?? createLocalRoundStore(), [rounds]);
  const halfwayStore = useMemo(() => halfway ?? createLocalHalfwayStore(), [halfway]);
  const payCardStore = useMemo(() => payCards ?? createLocalPayCardStore(), [payCards]);
  const proShopStore = useMemo(() => proShop ?? createLocalStorefrontStore(), [proShop]);
  const clubhouseMenuStore = useMemo(
    () => clubhouseMenu ?? createLocalStorefrontStore([], [], { duty: CLUBHOUSE_MENU.duty }),
    [clubhouseMenu],
  );
  const poolHouseStore = useMemo(
    () => poolHouse ?? createLocalStorefrontStore([], [], { duty: POOL_HOUSE.duty }),
    [poolHouse],
  );
  const diningStore = useMemo(() => dining ?? createLocalDiningStore(), [dining]);
  const teeTimeStore = useMemo(() => teeTimes ?? createLocalTeeTimeStore(), [teeTimes]);
  const loopStore = useMemo(() => loops ?? createLocalLoopStore(), [loops]);

  useEffect(
    () =>
      accounts.subscribe((current) => {
        setAccount(current);
        setAccountError(null);
      }, setAccountError),
    [accounts],
  );

  async function signIn() {
    setSignInError(null);
    try {
      await accounts.signIn();
    } catch (error) {
      setSignInError(error instanceof Error ? error.message : "Sign-in didn't work. Try again.");
    }
  }

  if (accountError) {
    return (
      <Shell>
        <p className="card load-error" role="alert">
          {accountError}
        </p>
      </Shell>
    );
  }
  if (account === undefined) {
    return (
      <Shell>
        <p className="card" role="status">
          Loading…
        </p>
      </Shell>
    );
  }
  if (account === null) {
    // The Club in One first page comes before a club's sign-in, until this phone has picked this club.
    if (pickedClub !== CLUB.name) {
      return (
        <ClubPicker
          directory={CLUB_DIRECTORY}
          yourClubs={yourClubs}
          onPick={(listing) => {
            savePickedClub(listing.club.name);
            setPickedClub(listing.club.name);
          }}
        />
      );
    }
    return (
      <SignInScreen
        club={CLUB}
        onSignIn={signIn}
        error={signInError}
        onChangeClub={() => {
          savePickedClub(null);
          setPickedClub(null);
        }}
      />
    );
  }
  if (switchingClub) {
    // Switch club: the club list, with this club among "Your clubs"; picking it goes back in.
    return <ClubPicker directory={CLUB_DIRECTORY} yourClubs={yourClubs} onPick={() => setSwitchingClub(false)} />;
  }
  const switchClub = () => setSwitchingClub(true);
  return (
    <SwitchClubContext.Provider value={switchClub}>
      {account.role === "pending" ? (
        <Shell account={account} onSignOut={() => accounts.signOut()}>
          <WaitingForApproval account={account} accounts={accounts} />
        </Shell>
      ) : account.role === "declined" ? (
        <Shell account={account} onSignOut={() => accounts.signOut()}>
          <NoAccess accounts={accounts} />
        </Shell>
      ) : (
        <SignedInApp
          // A new role starts fresh on its own first tab, so a role changed while someone is signed in never leaves
          // them on a tab their new role doesn't have (which showed a blank screen).
          key={`${account.uid}:${account.role}`}
          account={account}
          store={store}
          accounts={accounts}
          requests={requestStore}
          officials={officialStore}
          holeNotes={holeNoteStore}
          rounds={roundStore}
          halfway={halfwayStore}
          payCards={payCardStore}
          proShop={proShopStore}
          clubhouseMenu={clubhouseMenuStore}
          poolHouse={poolHouseStore}
          dining={diningStore}
          teeTimes={teeTimeStore}
          loops={loopStore}
        />
      )}
    </SwitchClubContext.Provider>
  );
}

/** Opens the club list from the header, for someone who uses more than one club (Leo, 2026-12-06). */
const SwitchClubContext = createContext<(() => void) | null>(null);

interface ShellProps {
  account?: Account;
  onSignOut?: () => void;
  wide?: boolean;
  nav?: React.ReactNode;
  bell?: React.ReactNode;
  /** A line under who's signed in, like today's official. */
  todayLine?: React.ReactNode;
  children: React.ReactNode;
}

/** The page frame: title, who's signed in, the tabs, and the content. */
function Shell({ account, onSignOut, wide, nav, bell, todayLine, children }: ShellProps) {
  const roster = useRoster();
  const onSwitchClub = useContext(SwitchClubContext);
  const caddie = account?.caddieNumber ? roster.find(account.caddieNumber) : undefined;
  return (
    <div className={wide ? "app wide" : "app"}>
      <DemoBanner />
      <header>
        <div className="club-title">
          <ClubCrest club={CLUB} className="header-crest" />
          <h1 className="club-name">{CLUB.name}</h1>
        </div>
        <p className="club-subtitle">{APP_NAME}</p>
        {bell}
        {account && (
          <p className="signed-in hint">
            Signed in as {account.name} · {ROLE_LABELS[account.role]}
            {caddie && ` ${caddie.number}`}
            {onSwitchClub && (
              <button type="button" className="link-button" onClick={onSwitchClub}>
                Switch club
              </button>
            )}
            {onSignOut && (
              <button type="button" className="link-button" onClick={onSignOut}>
                Sign out
              </button>
            )}
          </p>
        )}
        {todayLine}
        {nav}
      </header>
      <main>{children}</main>
    </div>
  );
}

interface SignedInAppProps {
  account: Account;
  store: RatingStore;
  accounts: AccountService;
  requests: RequestStore;
  officials: OfficialStore;
  holeNotes: HoleNoteStore;
  rounds: RoundStore;
  halfway: HalfwayStore;
  payCards: PayCardStore;
  proShop: StorefrontStore;
  clubhouseMenu: StorefrontStore;
  poolHouse: StorefrontStore;
  dining: DiningStore;
  teeTimes: TeeTimeStore;
  loops: LoopStore;
}

// Roles that send or answer caddie requests.
const USES_REQUESTS: Role[] = ["member", "caddie", "rat", "master"];

function SignedInApp({
  account,
  store,
  accounts,
  requests: requestStore,
  officials,
  holeNotes,
  rounds,
  halfway,
  payCards,
  proShop,
  clubhouseMenu,
  poolHouse,
  dining,
  teeTimes,
  loops,
}: SignedInAppProps) {
  // Today's official (which nines are played), shown to everyone and kept up to date.
  const [official, setOfficial] = useState<Official | null>(null);
  const today = dateKey(new Date());
  useEffect(
    // If it can't load, the line just says it isn't set; nothing else depends on it.
    () => officials.subscribe(today, setOfficial, () => setOfficial(null)),
    [officials, today],
  );
  const pages = pagesFor(account);
  const [chosenPage, setPage] = useState<Page>(pages[0]);
  // A tee time just booked with "Request a caddie" opens the request form for that day and time.
  const [requestFor, setRequestFor] = useState<{ date: string; time: string } | null>(null);
  function openPage(next: Page) {
    setPage(next);
    setRequestFor(null);
  }
  // Each member puts their own name on the list partners pick from when booking a tee time. If it fails, it's tried
  // again next time the app opens.
  useEffect(() => {
    if (account.role === "member") {
      teeTimes.joinDirectory({ uid: account.uid, name: account.name }).catch(() => {});
    }
  }, [teeTimes, account.role, account.uid, account.name]);
  // If the page they were on goes away (the Club manager took that duty away), they land on their first page.
  const page = pages.includes(chosenPage) ? chosenPage : pages[0];
  // The pro's hole descriptions, read only once someone opens the Course tab.
  const [notes, setNotes] = useState<Map<string, HoleNote>>(new Map());
  const [notesError, setNotesError] = useState<string | null>(null);
  const onCourse = page === "course";
  useEffect(() => (onCourse ? holeNotes.subscribe(setNotes, setNotesError) : undefined), [holeNotes, onCourse]);
  const courseWithNotes = useMemo(() => withHoleNotes(BUTTERFIELD_NINES, notes), [notes]);
  const [cards, setCards] = useState<RatingCard[] | null>(null); // null while the first load is in progress
  const [loadError, setLoadError] = useState<string | null>(null);
  // Saved on the account, so each member sees only their own favorites, on any phone.
  const [favorites, setFavorites] = useState<string[]>(account.favorites ?? []);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);
  // The current season: points count only ratings since it began, so nobody inherits a number's old points.
  const [season, setSeason] = useState<SeasonInfo | null>(null);
  useEffect(
    () =>
      accounts.subscribeSeason(setSeason, () => {
        // Without the season, everything since the app started counts, as before any season was ended.
        setSeason(FIRST_SEASON);
      }),
    [accounts],
  );
  // When a season ends, a member's favorites follow their caddies to their new numbers.
  useEffect(() => {
    const favoritesSeason = account.favoritesSeason ?? 0;
    if (account.role !== "member" || !season || season.number <= favoritesSeason) {
      return;
    }
    let stale = false;
    accounts
      .loadRenumberings(favoritesSeason, season.number)
      .then((renumberings) => {
        if (stale) {
          return;
        }
        const followed = followFavorites(account.favorites ?? [], renumberings);
        setFavorites(followed);
        return accounts.saveFavorites(followed, season.number);
      })
      // If this fails, it's tried again next time the app opens.
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [accounts, account, season]);
  const readsAllRatings = READS_ALL_RATINGS.includes(account.role);
  const isMaster = account.role === "master";
  // Every change the caddie master makes is recorded under their name.
  const editor: Editor | undefined = isMaster ? { uid: account.uid, name: account.name } : undefined;
  const [changes, setChanges] = useState<RatingChange[] | null>(null);
  const [changesError, setChangesError] = useState<string | null>(null);

  useEffect(() => {
    if (!isMaster) {
      return;
    }
    return store.subscribeToChanges((loaded) => {
      setChanges(loaded);
      setChangesError(null);
    }, setChangesError);
  }, [store, isMaster]);
  const [rosterCaddies, setRosterCaddies] = useState<Caddie[] | null>(null); // null while the roster loads
  const [rosterError, setRosterError] = useState<string | null>(null);
  // The roster from the database, shared by every screen.
  const roster = useMemo(() => createRoster(rosterCaddies ?? []), [rosterCaddies]);

  useEffect(
    () =>
      accounts.subscribeToRoster((caddies) => {
        setRosterCaddies(caddies);
        setRosterError(null);
      }, setRosterError),
    [accounts],
  );

  const usesRequests = USES_REQUESTS.includes(account.role);
  const [requests, setRequests] = useState<CaddieRequest[] | null>(null); // null while loading
  const [requestsError, setRequestsError] = useState<string | null>(null);

  useEffect(() => {
    if (!usesRequests) {
      return;
    }
    return requestStore.subscribe(
      account,
      (loaded) => {
        setRequests(loaded);
        setRequestsError(null);
      },
      setRequestsError,
    );
  }, [requestStore, account, usesRequests]);

  // Members can request Rats too, so they need the list of Rats. (The caddie master needs it for the sync below.)
  const [rats, setRats] = useState<Rat[] | null>(null);
  useEffect(() => {
    if (account.role !== "member" && !isMaster) {
      return;
    }
    // If the Rats can't load, members can still request numbered caddies.
    return accounts.subscribeToRats(setRats, () => setRats([]));
  }, [accounts, account.role, isMaster]);

  // The caddie master's app keeps each roster entry's "has an account" flag in step with the accounts, so members'
  // requests go to caddies who can answer, and straight to the caddie master for those who can't.
  const [allAccounts, setAllAccounts] = useState<Account[] | null>(null);
  useEffect(() => {
    if (!isMaster) {
      return;
    }
    // If accounts can't load, the flags just wait until next time; the Accounts tab shows the error.
    return accounts.subscribeToAllAccounts(setAllAccounts, () => {});
  }, [accounts, isMaster]);
  useEffect(() => {
    if (!allAccounts || !rosterCaddies || !rats) {
      return;
    }
    const changes = accountFlagChanges(allAccounts, rosterCaddies, rats);
    if (changes.caddies.length > 0 || changes.rats.length > 0) {
      accounts.saveAccountFlags(changes).catch(() => {});
    }
  }, [accounts, allAccounts, rosterCaddies, rats]);

  const markSeen = useCallback(
    (request: CaddieRequest) => {
      const party = partyFor(account, request);
      if (party) {
        // If this fails, the request just stays on the bell until next time.
        requestStore.markSeen(request, party).catch(() => {});
      }
    },
    [requestStore, account],
  );

  // The halfway house: members order from the menu; staff see today's orders and keep the menu up to date; caddies and
  // Rats hear when something a member ordered for them is ready at the caddie window.
  const isHalfwayStaff = hasDuty(account, "halfway");
  const usesHalfway = ["member", "caddie", "rat"].includes(account.role) || isHalfwayStaff;
  const usesHalfwayMenu = account.role === "member" || isHalfwayStaff;
  const [menu, setMenu] = useState<MenuItem[] | null>(null);
  const [orders, setOrders] = useState<HalfwayOrder[] | null>(null);
  const [halfwayError, setHalfwayError] = useState<string | null>(null);
  useEffect(() => {
    if (!usesHalfway) {
      return;
    }
    const stopMenu = usesHalfwayMenu ? halfway.subscribeMenu(setMenu, setHalfwayError) : () => {};
    const stopOrders = halfway.subscribeOrders(account, today, setOrders, setHalfwayError);
    return () => {
      stopMenu();
      stopOrders();
    };
  }, [halfway, account, today, usesHalfway, usesHalfwayMenu]);
  // The first time a halfway house staff account finds the menu never set up, it loads the starting menu by itself
  // (Leo, 2026-12-06: "can this menu come preloaded, then a staff member can make any necessary changes?"). The store
  // records that it did, so it never comes back after staff remove items.
  const menuIsEmpty = menu !== null && menu.length === 0;
  useEffect(() => {
    if (isHalfwayStaff && menuIsEmpty) {
      void halfway.loadStartingMenuOnce(HALFWAY_STARTING_MENU);
    }
  }, [halfway, isHalfwayStaff, menuIsEmpty]);

  // The club's storefronts (see storefronts.ts): the pro shop, the clubhouse's dinner menu, and the pool house. Members
  // browse and order; each one's staff see the last week's orders and keep its sections and items up to date.
  const weekAgo = dateKey(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000));
  const shop = useStorefront(proShop, PRO_SHOP, account, weekAgo);
  const clubMenu = useStorefront(clubhouseMenu, CLUBHOUSE_MENU, account, weekAgo);
  const pool = useStorefront(poolHouse, POOL_HOUSE, account, weekAgo);
  const markReadySeen = useCallback(
    // If this fails, the order just stays on the bell until next time.
    (order: HalfwayOrder) => void halfway.markReadySeen(order).catch(() => {}),
    [halfway],
  );

  // Dinner reservations: members book and see their own; clubhouse staff see every upcoming one.
  const isDiningStaff = hasDuty(account, "dining");
  const usesDining = account.role === "member" || isDiningStaff;
  const [diningSettings, setDiningSettings] = useState<DiningSettings | null>(null);
  const [reservations, setReservations] = useState<Reservation[] | null>(null);
  const [diningError, setDiningError] = useState<string | null>(null);
  useEffect(() => {
    if (!usesDining) {
      return;
    }
    const stopSettings = dining.subscribeSettings(setDiningSettings, setDiningError);
    const stopReservations = dining.subscribeReservations(account, today, setReservations, setDiningError);
    return () => {
      stopSettings();
      stopReservations();
    };
  }, [dining, account, today, usesDining]);
  // Today's loops: the caddie master runs the board; caddies, Rats, and the shack screen watch it.
  const usesLoops = ["master", "caddie", "rat", "shack"].includes(account.role);
  const ownLoopKey =
    account.role === "caddie" ? account.caddieNumber : account.role === "rat" ? ratKey(account.uid) : undefined;
  const [rollCall, setRollCall] = useState<RollCallEntry[] | null>(null);
  const [loopGroups, setLoopGroups] = useState<LoopGroup[] | null>(null);
  const [loopsError, setLoopsError] = useState<string | null>(null);
  useEffect(() => {
    if (!usesLoops) {
      return;
    }
    return loops.subscribeDay(today, setRollCall, setLoopGroups, setLoopsError);
  }, [loops, today, usesLoops]);

  const markReservationSeen = useCallback(
    // If this fails, the cancellation just stays on the bell until next time.
    (reservation: Reservation) => void dining.markSeen(reservation).catch(() => {}),
    [dining],
  );

  /**
   * The member's favorites under this season's numbers. If a season ended and they haven't followed yet, they do now,
   * so a star never gets saved next to numbers from an older season.
   */
  async function currentFavorites(): Promise<string[]> {
    const favoritesSeason = account.favoritesSeason ?? 0;
    if (!season || season.number <= favoritesSeason) {
      return favorites;
    }
    return followFavorites(account.favorites ?? [], await accounts.loadRenumberings(favoritesSeason, season.number));
  }

  async function toggleFavorite(caddieNumber: string) {
    const previous = favorites;
    setFavoritesError(null);
    try {
      const current = await currentFavorites();
      const updated = current.includes(caddieNumber)
        ? current.filter((number) => number !== caddieNumber)
        : [...current, caddieNumber];
      // The star changes right away; if saving fails, it goes back and says why.
      setFavorites(updated);
      await accounts.saveFavorites(updated, season?.number);
    } catch {
      setFavorites(previous);
      setFavoritesError("Couldn't save your favorites. Check your internet connection and try again.");
    }
  }

  useEffect(() => {
    if (!readsAllRatings) {
      return;
    }
    return store.subscribe((loadedCards) => {
      setCards(loadedCards);
      setLoadError(null);
    }, setLoadError);
  }, [store, readsAllRatings]);

  /** Returns an error message for the golfer, or null if the rating was saved. */
  async function addCard(card: NewRatingCard): Promise<string | null> {
    // A card the caddie master enters is a paper card, so it goes in the change history.
    return saveOrExplain(() => store.add({ ...card, golferUid: account.uid }, editor));
  }

  /** Runs a save and returns its error message, or null if it worked. */
  async function saveOrExplain(save: () => Promise<void>): Promise<string | null> {
    try {
      await save();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "That couldn't be saved. Try again.";
    }
  }

  const now = new Date();
  // What the bell counts, and what the banner announces when something new arrives: caddie requests, plus a member's
  // order being ready, or a new order for halfway house staff. Nothing is announced until everything has loaded.
  const alerts = useMemo(() => {
    // Wait until each feature has loaded, or failed to: one that can't load mustn't silence the others.
    if (
      (usesRequests && !requests && !requestsError) ||
      (usesHalfway && !orders && !halfwayError) ||
      shop.ordersPending ||
      pool.ordersPending ||
      (usesDining && !reservations && !diningError) ||
      (usesLoops && (!rollCall || !loopGroups) && !loopsError)
    ) {
      return null;
    }
    const requestAlerts = (requests ? notificationsFor(account, requests, new Date()) : []).map((request) => ({
      key: `${request.id}:${request.status}`,
      message: describeForAccount(account, request),
      page: "requests" as Page,
    }));
    // Caddies and Rats hear while food ordered for them waits at the caddie window, until staff mark it picked up.
    const orderAlerts = (orders ?? [])
      .filter((order) =>
        isHalfwayStaff
          ? order.status === "placed"
          : ownLoopKey
            ? isReadyForCaddie(order, ownLoopKey)
            : isReadyAndUnseen(order),
      )
      .map((order) => ({
        key: `order:${order.id}:${order.status}`,
        message: isHalfwayStaff
          ? `New order from ${order.memberName}: ${describeOrder(order)}.`
          : ownLoopKey
            ? `${order.memberName} got you food at the halfway house. It's ready at the caddie window: ${describeLines(linesByWindow(order.lines).caddie)}.`
            : `Your halfway house order is ready: ${describeOrder(order)}.`,
        page: (isHalfwayStaff ? "halfwayOrders" : ownLoopKey ? "loops" : "halfwayHouse") as Page,
      }));
    // Members hear when a pro shop order is ready or in their locker; pro shop staff hear about each new order.
    // Members hear when a pro shop or pool house order is ready (or in their locker); staff hear about each new one.
    const storefrontAlerts = (
      [
        [shop, PRO_SHOP, "proShopOrders", "proShop"],
        [pool, POOL_HOUSE, "poolOrders", "poolHouse"],
      ] as const
    ).flatMap(([front, storefront, staffPage, memberPage]) =>
      front.news.map((order) => ({
        key: `${storefront.id}:${order.id}:${order.status}`,
        message: front.isStaff
          ? `New ${storefront.name.toLowerCase()} order from ${order.memberName}: ${describeLines(order.lines)}${
              order.delivery === "locker" ? ` (locker ${order.locker})` : ""
            }.`
          : describeShopNews(order, describeLines(order.lines), storefront),
        page: (front.isStaff ? staffPage : memberPage) as Page,
      })),
    );
    // Members hear when the clubhouse cancels their table; clubhouse staff hear about each new reservation.
    const diningAlerts = (reservations ?? [])
      .filter((reservation) => (isDiningStaff ? reservation.status === "booked" : reservation.memberUnseen))
      .map((reservation) => ({
        key: `dining:${reservation.id}:${reservation.status}`,
        message: isDiningStaff
          ? `New reservation: ${reservation.memberName}, ${formatParty(reservation.partySize).toLowerCase()}, ${formatNight(reservation.date, new Date())} at ${formatSeating(reservation.time)}.`
          : `The clubhouse cancelled your table for ${formatNight(reservation.date, new Date())} at ${formatSeating(reservation.time)}.`,
        page: (isDiningStaff ? "diningReservations" : "clubhouse") as Page,
      }));
    // A caddie or Rat hears when they're sent out on a loop, and it stays on their bell while they're out.
    const ownEntry = ownLoopKey ? rollCall?.find((entry) => entry.caddieKey === ownLoopKey) : undefined;
    const loopAlerts =
      ownEntry?.status === "out"
        ? (loopGroups ?? [])
            .filter((group) => group.assignments.some((assignment) => assignment.caddieKey === ownLoopKey))
            .slice(-1)
            .map((group) => ({
              key: `loop:${group.id}:${ownEntry.loops}`,
              message: `You're out with ${group.memberName}, around ${formatRequestTime(group.time)}.`,
              page: "loops" as Page,
            }))
        : [];
    // The bell counts what needs this person's attention; for clubhouse staff, new tables only get a banner.
    return [...loopAlerts, ...orderAlerts, ...storefrontAlerts, ...diningAlerts, ...requestAlerts];
  }, [
    requests,
    orders,
    shop,
    pool,
    reservations,
    account,
    usesRequests,
    usesHalfway,
    usesDining,
    isHalfwayStaff,
    isDiningStaff,
    requestsError,
    halfwayError,
    diningError,
    usesLoops,
    ownLoopKey,
    rollCall,
    loopGroups,
    loopsError,
  ]);
  // The bell and the banner's View go to whatever is newest: a ready order first, then requests.
  const alertPage: Page = alerts?.[0]?.page ?? (usesRequests ? "requests" : pages[0]);
  const { banner, dismiss } = useNewAlerts(alerts);
  const rosterNumbers = new Set(roster.caddies.map((caddie) => caddie.number));
  // Removed caddies drop off the leaderboard, even if they have ratings.
  // Only this season's ratings count toward points, the leaderboard, reviews, and promotions.
  const seasonCards = cards && season ? cards.filter((card) => isThisSeason(card.submittedAt, season)) : null;
  const leaderboard = buildLeaderboard(seasonCards ?? [], now, [...rosterNumbers]).filter((row) =>
    rosterNumbers.has(row.caddieNumber),
  );
  const needsRatings = page === "leaderboard" || page === "promotions" || page === "reviews";
  // A caddie's reviews tab is about them, so it says so.
  const pageLabel = (pageName: Page) => {
    if (pageName === "reviews" && account.role === "caddie") {
      return "My reviews";
    }
    if (account.role === "member" && pageName === "course") {
      return "Holes"; // inside the Course section
    }
    if (account.role === "member" && pageName === "clubhouse") {
      return "Reserve a table"; // next to the Menu tab inside the Clubhouse section
    }
    return pageName === "requests" && account.role === "member" ? "Request a caddie" : PAGE_LABELS[pageName];
  };

  const tabButton = (pageName: Page) => (
    <button key={pageName} className={page === pageName ? "active" : ""} onClick={() => openPage(pageName)}>
      {pageLabel(pageName)}
    </button>
  );
  // Members, and staff with more than one duty, get around by section: a home screen, or one section's tabs with a
  // way back home.
  const staffSections = dutiesOf(account).map((duty) => STAFF_SECTIONS[duty]);
  const sections = account.role === "member" ? MEMBER_SECTIONS : staffSections.length > 1 ? staffSections : null;
  const memberSection = sections?.find((section) => section.pages.includes(page));
  let nav: React.ReactNode = null;
  if (sections && memberSection) {
    nav = (
      <nav aria-label={memberSection.label}>
        <button className="home-button" onClick={() => openPage("home")}>
          ‹ Home
        </button>
        {memberSection.pages.length > 1 && <div className="section-tabs">{memberSection.pages.map(tabButton)}</div>}
      </nav>
    );
  } else if (!sections && pages.length > 1) {
    nav = <nav>{pages.map(tabButton)}</nav>;
  }

  // Every screen needs the roster, so nothing else shows until it's loaded.
  if (rosterCaddies === null || rosterError) {
    return (
      <Shell account={account} onSignOut={() => accounts.signOut()} nav={nav}>
        {rosterError ? (
          <p className="card load-error" role="alert">
            {rosterError}
          </p>
        ) : (
          <p className="card" role="status">
            Loading the roster…
          </p>
        )}
      </Shell>
    );
  }

  return (
    <RosterContext.Provider value={roster}>
      <Shell
        account={account}
        onSignOut={() => accounts.signOut()}
        wide={page === "leaderboard" || page === "loops"}
        nav={nav}
        todayLine={
          <p className="signed-in hint header-official">
            Today's official: {official ? formatOfficial(official) : "not set yet"}
          </p>
        }
        bell={
          (usesRequests || usesHalfway || shop.uses || pool.uses) && (
            <NotificationBell count={alerts?.length ?? 0} onOpen={() => openPage(alertPage)} />
          )
        }
      >
        {banner && (
          <div className="alert-banner" role="status">
            <span>{banner}</span>
            {page !== alertPage && (
              <button type="button" className="link-button" onClick={() => openPage(alertPage)}>
                View
              </button>
            )}
            <button type="button" className="link-button" onClick={dismiss} aria-label="Dismiss alert">
              ✕
            </button>
          </div>
        )}
        {pages.includes("rate") && (
          // The form stays mounted while hidden, so a half-filled card survives a look at another page.
          <div hidden={page !== "rate"}>
            <RatingForm
              onSubmit={addCard}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              // Members rate as themselves. The caddie master types the golfer's name when entering a paper card.
              golferName={account.role === "member" ? account.name : undefined}
            />
          </div>
        )}
        {page === "requests" && (
          <RequestsPage
            key={requestFor ? `${requestFor.date}_${requestFor.time}` : "requests"}
            account={account}
            startWith={requestFor ?? undefined}
            requests={requests}
            loadError={requestsError}
            favorites={favorites}
            rats={rats ?? []}
            now={now}
            onAdd={(request: NewCaddieRequest) => saveOrExplain(() => requestStore.add(request))}
            onAnswer={(request: CaddieRequest, answer: RequestAnswer) =>
              saveOrExplain(() => requestStore.answer(request, answer))
            }
            onSeen={markSeen}
          />
        )}
        {page === "home" && sections && (
          <MemberHome name={account.name} sections={sections} onOpen={(section) => openPage(section.pages[0])} />
        )}
        {page === "scorecard" && (
          <ScorecardPage
            member={{ uid: account.uid, name: account.name }}
            course={BUTTERFIELD_NINES}
            store={rounds}
            today={today}
            onRateCaddie={() => openPage("rate")}
          />
        )}
        {page === "halfwayHouse" && (
          <HalfwayHousePage
            member={{ uid: account.uid, name: account.name }}
            course={BUTTERFIELD_NINES}
            today={today}
            menu={menu}
            rats={rats ?? []}
            orders={orders}
            loadError={halfwayError}
            onPlace={(order) => saveOrExplain(() => halfway.placeOrder(order))}
            onCancel={(order) => saveOrExplain(() => halfway.setStatus(order, "cancelled"))}
            onReadySeen={markReadySeen}
          />
        )}
        {page === "loops" && (
          <LoopBoardPage
            canEdit={isMaster}
            ownKey={ownLoopKey}
            today={today}
            rollCall={rollCall}
            groups={loopGroups}
            loadError={loopsError}
            lastWeekPoints={new Map(leaderboard.map((row) => [row.caddieNumber, row.lastWeekPoints]))}
            store={loops}
            rats={rats ?? []}
            confirmedRequests={(requests ?? []).filter(
              (request) => request.date === today && request.status === "confirmed",
            )}
          />
        )}
        {page === "payCard" && (
          <PayCardPage
            member={{ uid: account.uid, name: account.name }}
            rats={rats ?? []}
            today={today}
            store={payCards}
          />
        )}
        {page === "payCardsAdmin" && (
          <PayCardsAdminPage store={payCards} editorName={account.name} editorUid={account.uid} />
        )}
        {page === "halfwayOrders" && <HalfwayOrdersPage orders={orders} loadError={halfwayError} store={halfway} />}
        {page === "halfwayMenu" && <HalfwayMenuPage menu={menu} loadError={halfwayError} store={halfway} />}
        {page === "teeTimes" && (
          <TeeTimesPage
            member={{ uid: account.uid, name: account.name }}
            store={teeTimes}
            now={now}
            onRequestCaddie={(date, time) => {
              setRequestFor({ date, time });
              setPage("requests");
            }}
          />
        )}
        {page === "teeSheet" && <TeeSheetPage store={teeTimes} now={now} />}
        {page === "teeSheetSettings" && <TeeSheetSettingsPage store={teeTimes} />}
        {page === "clubhouse" && (
          <DiningPage
            member={{ uid: account.uid, name: account.name }}
            settings={diningSettings}
            reservations={reservations}
            loadError={diningError}
            store={dining}
            onSeen={markReservationSeen}
          />
        )}
        {page === "diningReservations" && (
          <DiningReservationsPage
            settings={diningSettings}
            reservations={reservations}
            loadError={diningError}
            store={dining}
          />
        )}
        {page === "diningSettings" && <DiningSettingsPage settings={diningSettings} store={dining} />}
        {(
          [
            [shop, proShop, PRO_SHOP, "proShop", "proShopOrders", "proShopItems", "proShopCategories"],
            [clubMenu, clubhouseMenu, CLUBHOUSE_MENU, "clubhouseMenu", null, "clubMenuItems", "clubMenuSections"],
            [pool, poolHouse, POOL_HOUSE, "poolHouse", "poolOrders", "poolMenu", "poolSections"],
          ] as const
        ).map(([front, store, storefront, memberPage, ordersPage, itemsPage, sectionsPage]) => (
          <Fragment key={storefront.id}>
            {page === memberPage && (
              <ProShopPage
                storefront={storefront}
                member={{ uid: account.uid, name: account.name, lockerNumber: account.lockerNumber }}
                today={today}
                categories={front.categories}
                items={front.items}
                orders={front.orders}
                loadError={front.error}
                onPlace={(order) => saveOrExplain(() => store.placeOrder(order))}
                onCancel={(order) => saveOrExplain(() => store.setStatus(order, "cancelled"))}
                onSeen={front.markSeen}
                onSaveLocker={(locker) => saveOrExplain(() => accounts.saveLockerNumber(locker))}
              />
            )}
            {page === ordersPage && (
              <ProShopOrdersPage storefront={storefront} orders={front.orders} loadError={front.error} store={store} />
            )}
            {page === itemsPage && (
              <ProShopItemsPage
                storefront={storefront}
                categories={front.categories}
                items={front.items}
                loadError={front.error}
                store={store}
              />
            )}
            {page === sectionsPage && (
              <ProShopCategoriesPage
                storefront={storefront}
                categories={front.categories}
                items={front.items}
                loadError={front.error}
                store={store}
              />
            )}
          </Fragment>
        ))}
        {favoritesError && (
          <p className="card load-error" role="alert">
            {favoritesError}
          </p>
        )}
        {page === "course" && account.role === "pro" && (
          <OfficialEditor nines={BUTTERFIELD_NINES} store={officials} by={{ uid: account.uid, name: account.name }} />
        )}
        {/* Reopens on the new first nine when the official changes. */}
        {page === "course" && notesError && (
          <p className="card load-error" role="alert">
            {notesError}
          </p>
        )}
        {page === "course" && (
          <CoursePage
            key={official?.first ?? ""}
            nines={courseWithNotes}
            official={official}
            onSaveDescription={
              account.role === "pro"
                ? (nineName, holeNumber, description) =>
                    holeNotes.save(nineName, holeNumber, description, {
                      uid: account.uid,
                      name: account.name,
                    })
                : undefined
            }
          />
        )}
        {page === "favorites" && <FavoritesPage favorites={favorites} onToggleFavorite={toggleFavorite} />}
        {page === "accounts" && <AccountsPage accounts={accounts} currentUid={account.uid} office="caddies" />}
        {page === "memberAccounts" && <AccountsPage accounts={accounts} currentUid={account.uid} office="members" />}
        {page === "staffAccounts" && <AccountsPage accounts={accounts} currentUid={account.uid} office="staff" />}
        {pages.length === 0 && (
          <p className="card">
            Your account is approved, but you haven't been given anything to do in the app yet. Ask the Club manager.
          </p>
        )}
        {needsRatings && loadError && (
          <p className="card load-error" role="alert">
            {loadError}
          </p>
        )}
        {needsRatings && !loadError && seasonCards === null && (
          <p className="card" role="status">
            Loading ratings…
          </p>
        )}
        {seasonCards !== null && page === "reviews" && (
          <ReviewsPage
            cards={seasonCards}
            leaderboard={leaderboard}
            ownCaddieNumber={account.role === "caddie" ? (account.caddieNumber ?? "") : undefined}
            editing={
              editor && {
                onEdit: (card, after, reason) => saveOrExplain(() => store.edit(card, after, reason, editor)),
                onDelete: (card, reason) => saveOrExplain(() => store.remove(card, reason, editor)),
                changes,
                changesError,
              }
            }
          />
        )}
        {seasonCards !== null && page === "leaderboard" && (
          <Leaderboard rows={leaderboard} now={now} highlightCaddieNumber={account.caddieNumber} />
        )}
        {page === "roster" && <RosterPage accounts={accounts} canEdit={isMaster} />}
        {seasonCards !== null && page === "promotions" && (
          <PromotionsPage
            leaderboard={leaderboard}
            endSeason={
              isMaster && allAccounts
                ? {
                    accounts: allAccounts,
                    seasonNumber: season?.number ?? 0,
                    // Requests are filed under caddie numbers, so open ones would end up with whoever gets the number.
                    openRequests: (requests ?? []).filter(
                      (request) => request.date >= today && isActive(request.status),
                    ).length,
                    onEnd: (plan) => saveOrExplain(() => accounts.endSeason(plan, roster.allCaddies)),
                  }
                : undefined
            }
          />
        )}
        {store.kind === "browser" && (
          <p className="hint storage-note">No shared database is set up, so ratings are saved in this browser only.</p>
        )}
      </Shell>
    </RosterContext.Provider>
  );
}
