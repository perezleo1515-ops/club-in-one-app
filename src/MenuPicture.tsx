import type { ReactElement } from "react";
import type { PictureName } from "./pictures";

// Simple drawn pictures for halfway house items, made for this app so any club can use them (Leo chose drawn icons
// over photos from the web, 2026-12-05). Each is drawn on a 48 × 48 grid and sits on the same cream tile.

const BUN = "#d9a45b";
const BUN_DARK = "#b9813a";
const MEAT = "#7a3b22";
const LETTUCE = "#6fa64a";
const TOMATO = "#d9472b";
const CHEESE = "#f2c230";
const BREAD = "#f0d9a8";
const CRUST = "#c99a55";
const OUTLINE = "#3b3226";
const GLASS = "#dcecf2";
const GREEN = "#4e5d32";
const WHITE = "#ffffff";

const drawings: Record<PictureName, ReactElement> = {
  salad: (
    <>
      <path d="M6 24h36a18 14 0 0 1-36 0z" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      <path d="M10 24c0-6 5-9 9-7 2-5 9-5 11 0 4-2 9 1 9 7z" fill={LETTUCE} />
      <circle cx="18" cy="21" r="2.4" fill={TOMATO} />
      <circle cx="29" cy="20" r="2.4" fill={TOMATO} />
      <path d="M22 19l3 3M33 22l3-1" stroke="#f3e1b5" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  soup: (
    <>
      <path d="M6 22h36a18 16 0 0 1-36 0z" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      <ellipse cx="24" cy="22" rx="17" ry="3.5" fill="#e0a040" />
      <circle cx="18" cy="22" r="1.4" fill={LETTUCE} />
      <circle cx="27" cy="21.5" r="1.4" fill={TOMATO} />
      <path d="M17 9c-2 2 2 3 0 6M24 8c-2 2 2 3 0 6M31 9c-2 2 2 3 0 6" stroke="#9a8f80" strokeWidth="1.4" fill="none" />
    </>
  ),
  steak: (
    <>
      <ellipse cx="24" cy="30" rx="19" ry="9" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      <path d="M13 26c0-6 8-10 16-8 6 1 9 5 7 9-2 5-10 6-16 5-5-1-7-3-7-6z" fill={MEAT} />
      <path d="M17 25l4 4M22 23l5 5M27 22l4 4" stroke="#4e2414" strokeWidth="1.3" />
      <path d="M34 21c2 2 2 5 0 7" stroke={WHITE} strokeWidth="1.5" fill="none" />
    </>
  ),
  fish: (
    <>
      <ellipse cx="24" cy="30" rx="19" ry="9" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      <path d="M10 28c6-8 18-8 24 0-6 8-18 8-24 0zM34 28l6-5v10z" fill="#d9a07a" stroke="#a8704a" strokeWidth="1" />
      <circle cx="15" cy="27" r="1" fill={OUTLINE} />
      <path d="M33 20a3 3 0 0 1 4 4" fill="#f3d75b" stroke="#e0b92a" />
    </>
  ),
  fries: (
    <>
      {[14, 18, 22, 26, 30, 34].map((x, index) => (
        <rect
          key={x}
          x={x - 1.5}
          y={8 + (index % 3) * 3}
          width="3"
          height="18"
          rx="1"
          fill="#f2c230"
          transform={`rotate(${(index - 2.5) * 4} ${x} 26)`}
        />
      ))}
      <path d="M12 22h24l-3 20H15z" fill="#c22b2b" />
      <path d="M12 22c4 3 20 3 24 0" stroke={WHITE} strokeWidth="1.5" fill="none" />
    </>
  ),
  wine: (
    <>
      <path d="M16 8h16c0 9-2 15-8 15s-8-6-8-15z" fill={GLASS} stroke="#9cc3dd" strokeWidth="1.2" />
      <path d="M16.5 14h15c-1 6-3 9-7.5 9s-6.5-3-7.5-9z" fill="#7a1f2e" />
      <path d="M24 23v14" stroke="#9cc3dd" strokeWidth="2" />
      <path d="M17 39h14" stroke="#9cc3dd" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  dessert: (
    <>
      <ellipse cx="24" cy="36" rx="17" ry="5" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      <path d="M10 34l4-16h20l4 16z" fill="#f3e1b5" stroke={BUN_DARK} strokeWidth="1" />
      <path d="M12 26h24" stroke="#7a3b22" strokeWidth="3" />
      <path d="M13 18c3 3 6-2 9 1s6-2 9 1 3-1 3-1" stroke="#7a3b22" strokeWidth="3" fill="none" />
      <circle cx="24" cy="14" r="3" fill={TOMATO} />
    </>
  ),
  shirt: (
    <>
      <path
        d="M17 9l-9 5 3 9 5-2v18h16V21l5 2 3-9-9-5c-1 3-4 5-7 5s-6-2-7-5z"
        fill={GREEN}
        stroke={OUTLINE}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M21 10l3 6 3-6" fill={WHITE} stroke={OUTLINE} strokeWidth="1" />
      <path d="M24 16v6" stroke={WHITE} strokeWidth="1.2" />
      <circle cx="24" cy="18" r="0.8" fill={WHITE} />
      <circle cx="24" cy="21" r="0.8" fill={WHITE} />
    </>
  ),
  pants: (
    <>
      <path
        d="M14 8h20l2 32h-8l-4-22-4 22h-8z"
        fill="#c9b48a"
        stroke={OUTLINE}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M14 12h20" stroke={OUTLINE} strokeWidth="1" />
      <path d="M24 12v6" stroke={OUTLINE} strokeWidth="1" />
    </>
  ),
  hat: (
    <>
      <path d="M10 30a14 14 0 0 1 28 0z" fill={GREEN} stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M24 16v14" stroke="#3a4724" strokeWidth="1" />
      <circle cx="24" cy="16" r="1.5" fill="#3a4724" />
      <path d="M8 30h26c6 0 8 2 8 4H8z" fill="#3a4724" />
      <circle cx="18" cy="25" r="2.5" fill="#b8995a" />
    </>
  ),
  shoe: (
    <>
      <path
        d="M6 30c0-6 2-12 6-12 3 0 5 4 10 5s14 1 18 4c3 2 3 6 2 7H8c-2 0-2-2-2-4z"
        fill={WHITE}
        stroke={OUTLINE}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M6 34h36v3H6z" fill="#3a3a3a" />
      <path d="M16 22l3 4M20 22l3 4M24 23l2 3" stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M12 18c0 4 2 8 4 10" stroke={GREEN} strokeWidth="2" fill="none" />
    </>
  ),
  golfBag: (
    <>
      <path d="M18 6l-2 10M24 5v11M30 6l2 10" stroke="#7a7a7a" strokeWidth="2" />
      <rect x="16" y="5" width="4" height="4" rx="1" fill="#3a3a3a" transform="rotate(-10 18 7)" />
      <rect x="22" y="3" width="5" height="4" rx="1" fill={GREEN} />
      <rect x="29" y="5" width="4" height="4" rx="1" fill="#3a3a3a" transform="rotate(10 31 7)" />
      <rect x="14" y="14" width="20" height="28" rx="5" fill={GREEN} stroke={OUTLINE} strokeWidth="1.2" />
      <rect x="18" y="24" width="12" height="10" rx="2" fill="#3a4724" />
      <path d="M14 18h20" stroke="#b8995a" strokeWidth="2" />
    </>
  ),
  headcover: (
    <>
      <path d="M14 26c0-10 6-16 14-16s10 6 10 12-4 10-10 10h-6v8h-8z" fill={GREEN} stroke={OUTLINE} strokeWidth="1.2" />
      <path d="M14 34h8" stroke="#b8995a" strokeWidth="2" />
      <circle cx="26" cy="20" r="3" fill="#b8995a" />
      <circle cx="28" cy="9" r="3" fill="#b8995a" />
    </>
  ),
  umbrella: (
    <>
      <path d="M6 24a18 16 0 0 1 36 0c-3-2-6-2-9 0-3-2-6-2-9 0-3-2-6-2-9 0-3-2-6-2-9 0z" fill={GREEN} />
      <path d="M15 24a9 16 0 0 1 9-16 9 16 0 0 1 9 16" fill="none" stroke={WHITE} strokeWidth="1.3" />
      <path d="M24 8v28a3 3 0 0 1-6 0" fill="none" stroke={OUTLINE} strokeWidth="1.8" />
    </>
  ),
  towel: (
    <>
      <path d="M22 6h4v6h-4z" fill="#b8995a" />
      <path d="M14 12h20l-2 28H16z" fill={WHITE} stroke={OUTLINE} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M15 33h18" stroke={GREEN} strokeWidth="3" />
      <path d="M18 14v16M22 14v16M26 14v16M30 14v16" stroke="#e6dcc3" strokeWidth="1" />
    </>
  ),
  golfClub: (
    <>
      <path d="M33 6L19 36" stroke="#8a8a8a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M31 6l4 1-2 8-4-1z" fill="#3a3a3a" />
      <path d="M19 34c-2 4-6 6-10 5 0-2 2-4 5-5l5-2z" fill="#b5b5b5" stroke={OUTLINE} strokeWidth="1" />
      <circle cx="37" cy="38" r="3.5" fill={WHITE} stroke="#c9c2b2" />
    </>
  ),
  mug: (
    <>
      <rect x="11" y="12" width="20" height="26" rx="3" fill={GREEN} />
      <path d="M31 17h4a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4h-4" fill="none" stroke={GREEN} strokeWidth="3" />
      <circle cx="21" cy="25" r="4.5" fill="#b8995a" />
      <path d="M17 6c-2 2 2 3 0 5M24 6c-2 2 2 3 0 5" stroke="#9a8f80" strokeWidth="1.4" fill="none" />
    </>
  ),
  giftCard: (
    <>
      <rect x="6" y="13" width="36" height="23" rx="3" fill={GREEN} />
      <path d="M26 13v23" stroke="#b8995a" strokeWidth="3" />
      <path d="M26 20c-4-6-10-4-8-1s8 1 8 1 6 2 8-1-4-5-8 1z" fill="none" stroke="#b8995a" strokeWidth="1.6" />
      <rect x="10" y="29" width="10" height="2" rx="1" fill="#cfd6be" />
    </>
  ),

  plate: (
    <>
      <ellipse cx="24" cy="27" rx="17" ry="9" fill={WHITE} stroke={OUTLINE} strokeWidth="1.5" />
      <ellipse cx="24" cy="26" rx="10" ry="5" fill="#eee6d4" />
      <path d="M8 14v8M6 14v5a2 2 0 0 0 4 0v-5M40 13c-2 3-2 7 0 9v8" stroke={OUTLINE} strokeWidth="1.5" fill="none" />
    </>
  ),
  hotDog: (
    <>
      <rect x="6" y="20" width="36" height="12" rx="6" fill={BUN} />
      <rect x="4" y="18" width="40" height="8" rx="4" fill="#b5452a" />
      <path d="M8 22c3-3 5 3 8 0s5 3 8 0 5 3 8 0 5 3 8 0" stroke={CHEESE} strokeWidth="2" fill="none" />
      <path d="M6 28h36" stroke={BUN_DARK} strokeWidth="1.5" />
    </>
  ),
  burger: (
    <>
      <path d="M8 22a16 11 0 0 1 32 0z" fill={BUN} />
      <circle cx="18" cy="16" r="1" fill={BREAD} />
      <circle cx="26" cy="14" r="1" fill={BREAD} />
      <circle cx="31" cy="18" r="1" fill={BREAD} />
      <path d="M7 23h34l-3 3-4-2-4 2-4-2-4 2-4-2-4 2-4-2z" fill={LETTUCE} />
      <rect x="9" y="25" width="30" height="2" rx="1" fill={TOMATO} />
      <path d="M9 26h30l-2 4H11z" fill={CHEESE} />
      <rect x="8" y="28" width="32" height="5" rx="2.5" fill={MEAT} />
      <path d="M9 34h30a3 3 0 0 1-3 4H12a3 3 0 0 1-3-4z" fill={BUN_DARK} />
    </>
  ),
  sandwich: (
    <>
      <path d="M24 6v8" stroke="#c9a227" strokeWidth="1.5" />
      <circle cx="24" cy="6" r="2" fill={TOMATO} />
      <rect x="8" y="14" width="32" height="7" rx="3" fill={BREAD} stroke={CRUST} strokeWidth="1.5" />
      <path d="M8 22c2 2 4-1 6 1s4-1 6 1 4-1 6 1 4-1 6 1 4-1 6 1" stroke={LETTUCE} strokeWidth="2.5" fill="none" />
      <rect x="9" y="24" width="30" height="4" rx="1" fill="#e8a4a0" />
      <rect x="9" y="28" width="30" height="2.5" fill={CHEESE} />
      <rect x="8" y="31" width="32" height="7" rx="3" fill={BREAD} stroke={CRUST} strokeWidth="1.5" />
    </>
  ),
  wrap: (
    <>
      <path d="M10 36L30 10l9 7-21 25z" fill={BREAD} stroke={CRUST} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M30 10l9 7" stroke={CRUST} strokeWidth="1.5" />
      <ellipse cx="34.5" cy="13.5" rx="5" ry="3" transform="rotate(38 34.5 13.5)" fill={LETTUCE} />
      <circle cx="33" cy="13" r="1.6" fill={TOMATO} />
      <circle cx="36" cy="15" r="1.4" fill="#f3e1b5" />
      <path d="M14 34l8-9M18 37l9-10" stroke={CRUST} strokeWidth="1" />
    </>
  ),
  pizza: (
    <>
      <path
        d="M24 42L8 12a32 32 0 0 1 32 0z"
        fill={CHEESE}
        stroke={BUN_DARK}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M8 12a32 32 0 0 1 32 0l-2 4a28 28 0 0 0-28 0z" fill={BUN} />
      <circle cx="20" cy="21" r="3" fill={TOMATO} />
      <circle cx="28" cy="22" r="3" fill={TOMATO} />
      <circle cx="24" cy="30" r="2.6" fill={TOMATO} />
    </>
  ),
  banana: (
    <>
      <path d="M10 20c4 14 20 20 30 12-12 2-22-4-26-14z" fill="#f2d33a" stroke="#c9a227" strokeWidth="1.3" />
      <path d="M10 20l-1-4 3 1z" fill="#6b5320" />
      <path d="M40 32l2 1" stroke="#6b5320" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  apple: (
    <>
      <path d="M24 16c-6-4-14 0-14 9 0 9 7 16 11 15 2 0 2-1 3-1s1 1 3 1c4 1 11-6 11-15 0-9-8-13-14-9z" fill={TOMATO} />
      <path d="M24 16c0-4 1-7 3-9" stroke="#6b5320" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M25 12c3-3 7-2 8 0-3 2-6 2-8 0z" fill={LETTUCE} />
      <ellipse cx="17" cy="23" rx="2" ry="3.5" fill="#f08a7a" />
    </>
  ),
  nuts: (
    <>
      <path d="M8 26h32a16 12 0 0 1-32 0z" fill={WHITE} stroke={OUTLINE} strokeWidth="1.3" />
      {[
        [15, 23],
        [21, 21],
        [27, 22],
        [33, 23],
        [18, 25],
        [24, 25],
        [30, 25],
      ].map(([x, y]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="3.2" ry="2.3" fill="#c98f45" stroke="#9a5a28" strokeWidth="0.8" />
      ))}
    </>
  ),
  cookie: (
    <>
      <circle cx="24" cy="24" r="15" fill="#d9a45b" stroke={BUN_DARK} strokeWidth="1.3" />
      {[
        [18, 18],
        [28, 17],
        [22, 26],
        [31, 27],
        [17, 30],
        [26, 33],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#4e2a15" />
      ))}
    </>
  ),
  breakfastSandwich: (
    <>
      <path d="M9 21a15 9 0 0 1 30 0z" fill={BUN} />
      <rect x="8" y="22" width="32" height="5" rx="2" fill={WHITE} stroke="#e6dcc3" />
      <circle cx="24" cy="24.5" r="3.5" fill={CHEESE} />
      <rect x="9" y="27" width="30" height="4" rx="2" fill={MEAT} />
      <path d="M9 31h30a3 3 0 0 1-3 4H12a3 3 0 0 1-3-4z" fill={BUN_DARK} />
    </>
  ),
  coffee: (
    <>
      <path d="M12 16h20l-2 22H14z" fill={WHITE} stroke={OUTLINE} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M13 22h18l-1 9H14z" fill={GREEN} />
      <rect x="10" y="13" width="24" height="4" rx="1.5" fill={OUTLINE} />
      <path d="M19 6c-2 2 2 3 0 5M25 6c-2 2 2 3 0 5" stroke="#9a8f80" strokeWidth="1.5" fill="none" />
    </>
  ),
  chips: (
    <>
      <path
        d="M13 8h22l-2 4 2 4-1 16 1 6-2 3H15l-2-3 1-6-1-16 2-4z"
        fill="#e5b422"
        stroke={OUTLINE}
        strokeWidth="1.2"
      />
      <path d="M13 12h22M13 37h22" stroke={OUTLINE} strokeWidth="1" />
      <ellipse cx="24" cy="25" rx="6" ry="5" fill="#f6d778" />
      <path d="M20 26c2-2 6-2 8 0" stroke={BUN_DARK} strokeWidth="1" fill="none" />
    </>
  ),
  pretzels: (
    <>
      <path
        d="M24 30c-7 6-15 2-14-6s9-10 14-2c5-8 15-6 14 2s-7 12-14 6zM16 34l16-12M32 34L16 22"
        fill="none"
        stroke="#9a5a28"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="17" cy="24" r="0.9" fill={WHITE} />
      <circle cx="31" cy="25" r="0.9" fill={WHITE} />
      <circle cx="24" cy="31" r="0.9" fill={WHITE} />
    </>
  ),
  beefStick: (
    <>
      <rect x="6" y="20" width="36" height="8" rx="4" transform="rotate(-25 24 24)" fill="#8a3a22" />
      <path d="M12 30l24-11" stroke="#a8553a" strokeWidth="1.5" strokeDasharray="2 3" />
      <rect x="30" y="11" width="9" height="12" rx="1" transform="rotate(-25 34 17)" fill="#d8cdb5" />
    </>
  ),
  granolaBar: (
    <>
      <rect x="6" y="17" width="36" height="14" rx="3" fill="#c98f45" transform="rotate(-10 24 24)" />
      <circle cx="14" cy="24" r="1.6" fill="#7a4a1e" />
      <circle cx="21" cy="21" r="1.4" fill="#f3e1b5" />
      <circle cx="27" cy="25" r="1.6" fill="#7a4a1e" />
      <circle cx="33" cy="21" r="1.4" fill="#f3e1b5" />
      <circle cx="36" cy="26" r="1.2" fill="#7a4a1e" />
      <circle cx="18" cy="28" r="1.2" fill="#f3e1b5" />
    </>
  ),
  grapes: (
    <>
      <path d="M24 8v6M24 10c3-3 7-3 9-1-3 2-6 2-9 1" stroke={GREEN} strokeWidth="1.5" fill={LETTUCE} />
      {[
        [18, 17],
        [24, 16],
        [30, 17],
        [21, 22],
        [27, 22],
        [33, 22],
        [15, 22],
        [18, 27],
        [24, 27],
        [30, 27],
        [21, 32],
        [27, 32],
        [24, 37],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill="#8bb85a" stroke="#cfe3c0" strokeWidth="1" />
      ))}
    </>
  ),
  candyBar: (
    <>
      <path d="M6 18l4 3-4 3 4 3-4 3h36l-4-3 4-3-4-3 4-3z" fill="#b23a2e" />
      <rect x="11" y="17" width="26" height="14" fill="#c8483a" />
      <rect x="14" y="20" width="20" height="8" rx="2" fill="#6b3a1f" />
      <path d="M20 20v8M27 20v8" stroke="#4e2a15" strokeWidth="1.2" />
    </>
  ),
  iceCream: (
    <>
      <rect x="10" y="14" width="28" height="20" rx="3" fill="#5b3a26" />
      <rect x="10" y="20" width="28" height="8" fill="#fbf4e6" />
      {[14, 19, 24, 29, 34].map((x) => (
        <circle key={x} cx={x} cy="17" r="0.9" fill="#3d2618" />
      ))}
    </>
  ),
  sportsDrink: (
    <>
      <rect x="19" y="6" width="10" height="5" rx="1" fill={OUTLINE} />
      <path d="M17 11h14l2 5v24a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V16z" fill="#f08a24" />
      <rect x="15" y="21" width="18" height="11" fill={WHITE} />
      <path d="M20 26l3-3 2 4 3-3" stroke="#f08a24" strokeWidth="2" fill="none" />
    </>
  ),
  water: (
    <>
      <rect x="20" y="5" width="8" height="5" rx="1" fill="#3a7bd5" />
      <path d="M18 10h12l2 6v24a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3V16z" fill={GLASS} stroke="#9cc3dd" strokeWidth="1.2" />
      <rect x="16" y="22" width="16" height="8" fill="#3a7bd5" />
      <path d="M17 35h14" stroke="#9cc3dd" strokeWidth="1" />
    </>
  ),
  soda: (
    <>
      <path d="M15 10h18l1 3v24l-1 3H15l-1-3V13z" fill="#c22b2b" />
      <ellipse cx="24" cy="10" rx="9" ry="2" fill="#c9c9c9" />
      <path d="M14 22c5 3 15-3 20 0v6c-5-3-15 3-20 0z" fill={WHITE} />
    </>
  ),
  lemonade: (
    <>
      <path d="M13 12h22l-3 28H16z" fill={GLASS} stroke="#9cc3dd" strokeWidth="1.2" />
      <path d="M14 18h20l-2.4 21H16.4z" fill="#d9a04a" />
      <path d="M14 18h20l-1.2 10H15.2z" fill="#f3d75b" />
      <circle cx="33" cy="13" r="5" fill="#f3d75b" stroke="#e0b92a" />
      <path d="M33 8v10M28 13h10" stroke="#e0b92a" strokeWidth="0.8" />
      <path d="M22 6l3 30" stroke={WHITE} strokeWidth="1.5" />
    </>
  ),
  beer: (
    <>
      <path d="M15 9h18l1 3v26l-1 3H15l-1-3V12z" fill="#c7d6e0" />
      <ellipse cx="24" cy="9" rx="9" ry="2" fill="#a9b8c2" />
      <rect x="14" y="18" width="20" height="14" fill="#2f6fa6" />
      <path d="M18 25h12" stroke={WHITE} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  cocktail: (
    <>
      <path d="M12 12h24l-3 28H15z" fill={GLASS} stroke="#9cc3dd" strokeWidth="1.2" />
      <path d="M13 19h22l-2.3 20H15.3z" fill="#f6e7a1" />
      <rect x="17" y="22" width="6" height="6" rx="1" fill={WHITE} opacity="0.8" />
      <rect x="25" y="27" width="6" height="6" rx="1" fill={WHITE} opacity="0.8" />
      <path d="M30 8a5 5 0 0 1 0 10" fill="#f3d75b" stroke="#e0b92a" />
      <path d="M21 5l4 32" stroke="#d9472b" strokeWidth="1.5" />
    </>
  ),
  cigar: (
    <>
      <rect x="6" y="20" width="34" height="8" rx="4" fill="#7a4a24" />
      <rect x="27" y="20" width="5" height="8" fill="#c9a227" />
      <rect x="38" y="20.5" width="4" height="7" rx="2" fill="#9a9a9a" />
      <path d="M42 18c2-3-2-4 0-7" stroke="#b0aaa0" strokeWidth="1.2" fill="none" />
    </>
  ),
  golfBalls: (
    <>
      {[16, 32].map((x) => (
        <g key={x}>
          <circle cx={x} cy="26" r="8" fill={WHITE} stroke="#c9c2b2" strokeWidth="1.2" />
          {[
            [-3, -3],
            [1, -4],
            [4, 0],
            [-1, 1],
            [2, 4],
            [-4, 3],
          ].map(([dx, dy]) => (
            <circle key={`${dx}${dy}`} cx={x + dx} cy={26 + dy} r="0.9" fill="#d8d2c4" />
          ))}
        </g>
      ))}
    </>
  ),
  tees: (
    <>
      {[
        [15, "#d9472b"],
        [24, WHITE],
        [33, "#f2c230"],
      ].map(([x, color]) => (
        <path
          key={x}
          d={`M${Number(x) - 4} 10h8l-2 4v20l-2 4-2-4V14z`}
          fill={String(color)}
          stroke={OUTLINE}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
    </>
  ),
  sunscreen: (
    <>
      <rect x="18" y="6" width="12" height="6" rx="1.5" fill={OUTLINE} />
      <path d="M16 12h16l2 4v22a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16z" fill="#f2c230" />
      <circle cx="24" cy="25" r="5" fill="#f08a24" />
      <path
        d="M24 17v2M24 31v2M16 25h2M30 25h2M18.5 19.5l1.5 1.5M28 29l1.5 1.5M18.5 30.5L20 29M28 21l1.5-1.5"
        stroke="#f08a24"
        strokeWidth="1.3"
      />
    </>
  ),
  glove: (
    <>
      <path
        d="M14 40V22l-3-5c-1-2 2-4 3-2l3 4V9a2 2 0 0 1 4 0v10V7a2 2 0 0 1 4 0v12V9a2 2 0 0 1 4 0v11-7a2 2 0 0 1 4 0v17c0 6-3 10-8 10z"
        fill={WHITE}
        stroke={OUTLINE}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <rect x="14" y="34" width="19" height="6" fill={GREEN} />
    </>
  ),
};

/** An item's picture, on a cream tile. Decorative: the item's name sits beside it. */
export function MenuPicture({ name, size = 56 }: { name: PictureName; size?: number }) {
  return (
    <svg className="menu-picture" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="10" fill="#f4ecd8" />
      {drawings[name]}
    </svg>
  );
}
