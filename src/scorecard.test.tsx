// The scorecard: a member and their group, one tap per score, and nothing lost to a closed app or a dead zone
// (Leo, 2026-11-23).
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { createLocalAccountService } from "./accounts";
import App from "./App";
import { BUTTERFIELD_NINES } from "./course";
import { createBrowserRatingStore } from "./ratingStore";
import { createLocalRoundStore, type RoundStore } from "./roundStore";
import {
  holesFor,
  holesMissingScores,
  saveRoundInProgress,
  setScore,
  startRound,
  totalOf,
  type Round,
} from "./scorecard";
import { openMemberSection, testAccount } from "./testAccounts";

const member = testAccount("member", { uid: "pat", name: "Pat Golfer" });

function openScorecard(rounds: RoundStore) {
  const result = render(
    <App store={createBrowserRatingStore()} accounts={createLocalAccountService(member)} rounds={rounds} />,
  );
  return result;
}

async function goToScorecard() {
  await openMemberSection("Course");
  await userEvent.click(screen.getByRole("button", { name: "Scorecard" }));
}

async function startA9HoleRound(partner?: string) {
  await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
  if (partner) {
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), partner);
  }
  await userEvent.click(screen.getByRole("button", { name: "Start round" }));
}

const scoreFor = (name: string, score: number) =>
  within(screen.getByRole("group", { name: `${name}'s score` })).getByRole("button", {
    name: `${name}: ${score === 10 ? "10 or more" : score}`,
  });

describe("scorecard", () => {
  it("plays a round with a partner, one tap each per hole, and saves it (finish line)", async () => {
    const rounds = createLocalRoundStore();
    openScorecard(rounds);
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "White");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));

    expect(screen.getByRole("heading", { name: "Hole 1 of 18" })).toBeInTheDocument();
    // The hole, from the paper card: Blue 1, par 4, 369 yards from the White tees (the default), handicap 3.
    expect(screen.getByRole("group", { name: "This hole" })).toHaveTextContent("Blue1Par4Yards369Hcp3");
    await userEvent.click(scoreFor("Pat Golfer", 4));
    // The hole stays until everyone has a score, then the card moves on by itself.
    expect(screen.getByRole("heading", { name: "Hole 1 of 18" })).toBeInTheDocument();
    await userEvent.click(scoreFor("Sam Friend", 5));
    expect(screen.getByRole("heading", { name: "Hole 2 of 18" })).toBeInTheDocument();

    for (let hole = 2; hole <= 18; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
      await userEvent.click(scoreFor("Sam Friend", 5));
    }
    // White 9, played as the second nine, so it takes the card's second handicap number (3/4 → 4).
    expect(screen.getByRole("group", { name: "This hole" })).toHaveTextContent("White9Par4Yards427Hcp4");
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));

    const totals = screen.getByRole("table", { name: "Totals" });
    expect(within(totals).getByRole("row", { name: "Pat Golfer 36 36 72" })).toBeInTheDocument();
    expect(within(totals).getByRole("row", { name: "Sam Friend 45 45 90" })).toBeInTheDocument();
    expect(screen.getByText("Saved to your account.")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Past rounds" })).getByText("72")).toBeInTheDocument();

    // Then on to rating the caddie.
    await userEvent.click(screen.getByRole("button", { name: "Rate your caddie" }));
    expect(screen.getByRole("button", { name: "Deposit card" })).toBeVisible();
  });

  it("keeps every score when the app is closed and reopened mid-round", async () => {
    const rounds = createLocalRoundStore();
    const { unmount } = openScorecard(rounds);
    await goToScorecard();
    await startA9HoleRound();
    await userEvent.click(scoreFor("Pat Golfer", 3));
    await userEvent.click(scoreFor("Pat Golfer", 6));
    unmount();

    openScorecard(rounds);
    await goToScorecard();
    // Back on the next hole to score, with the first two kept.
    expect(screen.getByRole("heading", { name: "Hole 3 of 9" })).toBeInTheDocument();
    expect(screen.getByText("Total 9")).toBeInTheDocument();
  });

  it("keeps a round finished in a dead zone on the phone, and uploads it once there's signal", async () => {
    const rounds = createLocalRoundStore();
    rounds.setOnline(false);
    openScorecard(rounds);
    await goToScorecard();
    await startA9HoleRound();
    for (let hole = 1; hole <= 9; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 5));
    }
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    expect(
      await screen.findByText("Saved on this phone. It will go to your account as soon as you have signal."),
    ).toBeInTheDocument();
    const past = () => screen.getByRole("region", { name: "Past rounds" });
    expect(within(past()).getByText("Waiting for signal to upload")).toBeInTheDocument();

    rounds.setOnline(true);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(await screen.findByText("Saved to your account.")).toBeInTheDocument();
    expect(within(past()).queryByText("Waiting for signal to upload")).toBeNull();
    expect(within(past()).getByText("45", { selector: "summary strong" })).toBeInTheDocument();
  });

  it("asks before finishing with missing scores, and before starting over", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startA9HoleRound("Sam Friend");
    await userEvent.click(scoreFor("Pat Golfer", 4));
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    expect(screen.getByRole("alert")).toHaveTextContent("9 holes have a missing score. Finish anyway?");
    expect(screen.getByRole("button", { name: "Finish anyway" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Start over" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, start over" }));
    expect(screen.getByRole("heading", { name: "Start a round" })).toBeInTheDocument();
  });

  it("won't start without a first nine, or with the same nine twice", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pick the nine you're starting on.");
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Red");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "Red");
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pick a different second nine");
  });

  it("lets a tapped score be changed or cleared", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startA9HoleRound("Sam Friend");
    await userEvent.click(scoreFor("Pat Golfer", 4));
    await userEvent.click(scoreFor("Pat Golfer", 5));
    expect(scoreFor("Pat Golfer", 5)).toHaveAttribute("aria-pressed", "true");
    expect(scoreFor("Pat Golfer", 4)).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(scoreFor("Pat Golfer", 5));
    expect(scoreFor("Pat Golfer", 5)).toHaveAttribute("aria-pressed", "false");
  });
});

describe("round scoring", () => {
  const round = startRound({
    id: "r1",
    memberUid: "pat",
    memberName: "Pat Golfer",
    partners: ["  Sam Friend ", "", "Lee", "Too Many", "Way Too Many"],
    nines: ["Red", "Blue"],
    course: BUTTERFIELD_NINES,
    now: new Date(),
    date: "2099-06-01",
  });

  it("plays the nines in the order picked, and keeps at most four players, trimming blank names", () => {
    expect(
      holesFor(round.nines, BUTTERFIELD_NINES)
        .map((hole) => `${hole.nine} ${hole.number}`)
        .slice(8, 10),
    ).toEqual(["Red 9", "Blue 1"]);
    expect(round.players.map((player) => player.name)).toEqual(["Pat Golfer", "Sam Friend", "Lee", "Too Many"]);
    expect(round.players[0].scores).toHaveLength(18);
  });

  it("adds up front and back nines, and counts holes still missing a score", () => {
    let scored = round;
    for (let hole = 0; hole < 18; hole++) {
      scored = setScore(scored, 0, hole, hole < 9 ? 4 : 5);
    }
    expect(totalOf(scored.players[0].scores, 0, 9)).toBe(36);
    expect(totalOf(scored.players[0].scores, 9, 18)).toBe(45);
    expect(holesMissingScores(scored)).toBe(18); // the partners haven't scored yet
  });
});

describe("a phone that refuses to save (2026-11-30 review)", () => {
  it("still uploads a finished round", async () => {
    const rounds = createLocalRoundStore();
    openScorecard(rounds);
    await goToScorecard();
    await startA9HoleRound();
    for (let hole = 1; hole <= 9; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
    }
    // From here the phone refuses to save the list of rounds waiting to upload.
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key.includes("rounds-waiting")) {
        throw new Error("Storage full");
      }
      return original.call(this, key, value);
    };
    try {
      await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
      expect(await screen.findByText("Saved to your account.")).toBeInTheDocument();
      // It really reached the account: the total shows in Past rounds (which comes from the account, not the phone).
      expect(
        within(screen.getByRole("region", { name: "Past rounds" })).getByText("36", { selector: "summary strong" }),
      ).toBeInTheDocument();
    } finally {
      Storage.prototype.setItem = original;
    }
  });
});

// Matching the club's paper card (Leo, 2026-11-30): each player's tees and men's or ladies' card, the hole's par,
// yards, and handicap, and the paper card one tap away.
describe("the scorecard, like the paper card", () => {
  const strip = () => screen.getByRole("group", { name: "This hole" });

  it("plays each player's own tees and card, and remembers the member's tees for next time (finish line)", async () => {
    const rounds = createLocalRoundStore();
    const app = openScorecard(rounds);
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Red");
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "Blue");
    await userEvent.selectOptions(screen.getByLabelText("Tees for Pat Golfer (you)"), "Blue/White");
    // A partner's tees appear once they have a name, starting on the member's.
    expect(screen.queryByLabelText("Tees for Sam Friend")).toBeNull();
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    expect(screen.getByLabelText("Tees for Sam Friend")).toHaveValue("Blue/White");
    await userEvent.selectOptions(screen.getByLabelText("Tees for Sam Friend"), "Gold");
    await userEvent.selectOptions(screen.getByLabelText("Card for Sam Friend"), "ladies");
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));

    // Red 1 from Blue/White is ▲ on the card: the Blue tee, 368 yards. Men's par 4, handicap 9 (Red played first).
    expect(strip()).toHaveTextContent("Red1Par4Yards368Hcp9");
    // Sam plays the Gold tees on the ladies' card: 316 yards, par 4, handicap 5.
    expect(
      within(screen.getByRole("group", { name: "Sam Friend's score" })).getByText(/Gold · 316 yds · par 4 · hcp 5/),
    ).toBeInTheDocument();
    // Red 2 for Sam: ladies' par 5, where the men's card says 4.
    await userEvent.click(screen.getByRole("button", { name: "Next hole ›" }));
    expect(strip()).toHaveTextContent("Red2Par4Yards401Hcp1");
    expect(within(screen.getByRole("group", { name: "Sam Friend's score" })).getByText(/par 5/)).toBeInTheDocument();

    // Next round starts on the member's last tees.
    await userEvent.click(screen.getByRole("button", { name: "Start over" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, start over" }));
    app.unmount();
    openScorecard(rounds);
    await goToScorecard();
    expect(screen.getByLabelText("Tees for Pat Golfer (you)")).toHaveValue("Blue/White");
  });

  it("shows the paper card with the scores so far, and jumps to a hole tapped on it", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startA9HoleRound();
    await userEvent.click(scoreFor("Pat Golfer", 5));
    await userEvent.click(screen.getByRole("button", { name: "See card" }));
    const card = screen.getByRole("table", { name: "Blue nine scorecard" });
    // Every set of tees, as printed: the Blue tees' row ends with the nine's 3453 yards.
    expect(within(card).getByRole("row", { name: /^Blue 390 363/ })).toHaveTextContent(/3453$/);
    expect(within(card).getByRole("row", { name: /^BLACK\/BLUE/ })).toHaveTextContent(/3504$/);
    expect(within(card).getByRole("row", { name: /^Pat 5/ })).toBeInTheDocument();
    await userEvent.click(within(card).getByRole("button", { name: "Go to Blue hole 7" }));
    expect(screen.queryByRole("table", { name: "Blue nine scorecard" })).toBeNull();
    expect(strip()).toHaveTextContent("Blue7Par5Yards484Hcp17");
  });

  it("shows a finished round on the paper card", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startA9HoleRound();
    for (let hole = 1; hole <= 9; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
    }
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    const card = screen.getAllByRole("table", { name: "Blue nine scorecard" })[0];
    expect(within(card).getByRole("row", { name: /^Pat/ })).toHaveTextContent(/^Pat(4){9}36$/);
  });
});

// The pace tracker (Leo, 2026-11-30): one quiet line under the hole, with no extra taps.
describe("pace on the scorecard", () => {
  /** A 9-hole Blue round for Pat, started some minutes ago. */
  function roundStartedAgo(minutes: number): Round {
    return startRound({
      id: "paced",
      memberUid: member.uid,
      memberName: member.name,
      partners: [],
      nines: ["Blue"],
      course: BUTTERFIELD_NINES,
      now: new Date(Date.now() - minutes * 60_000),
      date: "2026-07-16",
    });
  }

  it("shows how the group is doing once a hole's scores are in (finish line)", async () => {
    saveRoundInProgress(member.uid, roundStartedAgo(20));
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    expect(screen.queryByText(/4-hour round/)).toBeNull(); // nothing to say before the first hole is done
    await userEvent.click(scoreFor("Pat Golfer", 4));
    // Blue 1 is a par 4: about 13 of the 2 hours for 9 holes. Done 20 minutes in: 7 behind.
    expect(screen.getByText(/4-hour round/).parentElement).toHaveTextContent("Pace 7 min behind · 4-hour round");
  });

  it("keeps the hole times on the phone, out of the round saved to the account", async () => {
    saveRoundInProgress(member.uid, roundStartedAgo(5));
    const rounds = createLocalRoundStore();
    const saved: Round[] = [];
    rounds.subscribe(
      member.uid,
      (all) => saved.splice(0, saved.length, ...all),
      () => {},
    );
    openScorecard(rounds);
    await goToScorecard();
    for (let hole = 1; hole <= 9; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
    }
    expect(screen.getByText(/4-hour round/).parentElement).toHaveTextContent(/min ahead/);
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    expect(screen.getByText(/played in 5 min/)).toBeInTheDocument();
    expect(saved).toHaveLength(1);
    expect(saved[0]).not.toHaveProperty("holeFinishedAt");
  });
});

// One-on-one match play with handicaps (Leo, 2026-11-30).
describe("match play on the scorecard", () => {
  const matchLine = () => screen.getByText("Match").parentElement!;

  async function startMatch(handicaps: [string, string]) {
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.selectOptions(screen.getByLabelText("Game"), "Me vs. Sam Friend");
    await userEvent.type(screen.getByLabelText("Handicap for Pat Golfer (you)"), handicaps[0]);
    await userEvent.type(screen.getByLabelText("Handicap for Sam Friend"), handicaps[1]);
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
  }

  it("gives strokes on the hardest holes and keeps the match as you go (finish line)", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startMatch(["8", "14"]);
    // 9 holes: half of the 6-stroke difference, so Sam gets 3, on Blue's hardest holes (handicaps 1, 3, 5: holes 9,
    // 1, and 3). Hole 1 is one of them.
    expect(matchLine()).toHaveTextContent("All square with 9 to play · Sam gets a stroke here");
    // Pat 4 every hole, Sam 5: Sam's strokes halve holes 1 and 3; Pat wins the rest.
    await userEvent.click(scoreFor("Pat Golfer", 4));
    await userEvent.click(scoreFor("Sam Friend", 5));
    expect(matchLine()).toHaveTextContent(/^Match All square with 8 to play$/);
    await userEvent.click(scoreFor("Pat Golfer", 4));
    await userEvent.click(scoreFor("Sam Friend", 5));
    expect(matchLine()).toHaveTextContent("Pat 1 up with 7 to play · Sam gets a stroke here");
    for (let hole = 3; hole <= 6; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
      await userEvent.click(scoreFor("Sam Friend", 5));
    }
    // After 6: Pat won 2, 4, 5, 6 and halved 1 and 3: 4 up with 3 to play, so the match is over.
    expect(matchLine()).toHaveTextContent("Pat wins 4 & 3");

    // The paper card marks Sam's strokes with dots.
    await userEvent.click(screen.getByRole("button", { name: "See card" }));
    const card = screen.getByRole("table", { name: "Blue nine scorecard" });
    expect(within(card).getAllByLabelText("gets 1 stroke")).toHaveLength(3);

    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    await userEvent.click(screen.getByRole("button", { name: "Finish anyway" }));
    expect(screen.getByText("Match:").parentElement).toHaveTextContent("Match: Pat wins 4 & 3 (Pat 8, Sam 14)");
  });

  it("plays a plus handicap: a +2 gives a 10 all the strokes (12 over 18, 6 over 9)", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startMatch(["+2", "10"]);
    // 6 strokes on Blue's six hardest holes (handicaps 1, 3, 5, 7, 9, 11): hole 1 (3) is one.
    expect(matchLine()).toHaveTextContent("All square with 9 to play · Sam gets a stroke here");
    await userEvent.click(screen.getByRole("button", { name: "See card" }));
    expect(
      within(screen.getByRole("table", { name: "Blue nine scorecard" })).getAllByLabelText("gets 1 stroke"),
    ).toHaveLength(6);
  });

  it("asks for both handicaps as whole numbers from 0 to 54", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await startMatch(["8", "60"]);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter every handicap for the match");
    expect(screen.getByRole("button", { name: "Start round" })).toBeInTheDocument();
  });

  it("only offers a match once there's a partner (alone, only Stableford)", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    const options = within(screen.getByLabelText("Game")).getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(["No game", "Stableford: just me"]);
  });

  it("plays two-on-two best ball, each team's better net score counting", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.type(screen.getByLabelText("Playing partner 2 (optional)"), "Lee Third");
    await userEvent.type(screen.getByLabelText("Playing partner 3 (optional)"), "Kim Fourth");
    // Partnered with Lee (the second partner). Picked by value: the option's "&" makes its text awkward to match.
    expect(screen.getByRole("option", { name: "Best ball: me & Lee vs. Sam & Kim" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Game"), "with:2");
    for (const [who, handicap] of [
      ["Pat Golfer (you)", "8"],
      ["Sam Friend", "14"],
      ["Lee Third", "2"],
      ["Kim Fourth", "20"],
    ]) {
      await userEvent.type(screen.getByLabelText(`Handicap for ${who}`), handicap);
    }
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    // Everyone plays off Lee's 2, over 9 holes: Pat gets 3 strokes, Sam 6, Kim 9 (one on every hole), Lee none.
    // Blue 1 (handicap 3) is among Pat's and Sam's hardest holes.
    expect(matchLine()).toHaveTextContent(
      "All square with 9 to play · Pat gets a stroke here · Sam gets a stroke here · Kim gets a stroke here",
    );
    const score = async (pat: number, sam: number, lee: number, kim: number) => {
      await userEvent.click(scoreFor("Pat Golfer", pat));
      await userEvent.click(scoreFor("Sam Friend", sam));
      await userEvent.click(scoreFor("Lee Third", lee));
      await userEvent.click(scoreFor("Kim Fourth", kim));
    };
    // Hole 1: Pat 5-1 = 4 and Lee 4: team 4. Sam 5-1 = 4, Kim 5-1 = 4: team 4. Halved.
    await score(5, 5, 4, 5);
    expect(matchLine()).toHaveTextContent(/^Match All square with 8 to play/);
    // Hole 2: Lee 3: team 3. Sam 5, Kim 5-1 = 4: team 4. Pat & Lee win it.
    await score(4, 5, 3, 5);
    expect(matchLine()).toHaveTextContent(/^Match Pat & Lee 1 up with 7 to play/);
  });

  it("fills in the member's handicap from their last match", async () => {
    const rounds = createLocalRoundStore();
    const app = openScorecard(rounds);
    await goToScorecard();
    await startMatch(["+3", "10"]);
    await userEvent.click(screen.getByRole("button", { name: "Start over" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, start over" }));
    app.unmount();
    openScorecard(rounds);
    await goToScorecard();
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.selectOptions(screen.getByLabelText("Game"), "Me vs. Sam Friend");
    expect(screen.getByLabelText("Handicap for Pat Golfer (you)")).toHaveValue("+3");
    expect(screen.getByLabelText("Handicap for Sam Friend")).toHaveValue("");
  });
});

// 5-point Scotch, standard rules (Leo, 2026-11-30).
describe("5-point Scotch on the scorecard", () => {
  const scotchLine = () => screen.getByText("Scotch").parentElement!;
  const closest = (team: string) =>
    within(screen.getByRole("group", { name: "Closest to the pin" })).getByRole("button", { name: team });

  it("scores low ball, low total, and closest to the pin, with presses doubling a hole (finish line)", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.type(screen.getByLabelText("Playing partner 2 (optional)"), "Lee Third");
    await userEvent.type(screen.getByLabelText("Playing partner 3 (optional)"), "Kim Fourth");
    expect(screen.getByRole("option", { name: "5-point Scotch: me & Lee vs. Sam & Kim" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Game"), "scotch:2");
    // Scotch is gross: no handicaps to type.
    expect(screen.queryByLabelText("Handicap for Pat Golfer (you)")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    expect(scotchLine()).toHaveTextContent("All square (0 to 0)");
    // Nobody can press when the score is level.
    expect(screen.queryByRole("button", { name: /press/ })).toBeNull();

    const score = async (pat: number, sam: number, lee: number, kim: number) => {
      await userEvent.click(scoreFor("Pat Golfer", pat));
      await userEvent.click(scoreFor("Sam Friend", sam));
      await userEvent.click(scoreFor("Lee Third", lee));
      await userEvent.click(scoreFor("Kim Fourth", kim));
    };
    // Hole 1: Pat & Lee closest, low ball (Pat 4), and low total (9 to 10): all 5.
    await userEvent.click(closest("Pat & Lee"));
    await score(4, 5, 5, 5);
    expect(scotchLine()).toHaveTextContent("Pat & Lee up 5 (5 to 0)");

    // Hole 2: Sam & Kim are behind, so they can press. They press, then win all 5: doubled to 10.
    await userEvent.click(screen.getByRole("button", { name: "Sam & Kim press: double this hole" }));
    await userEvent.click(closest("Sam & Kim"));
    await score(5, 4, 5, 4);
    expect(scotchLine()).toHaveTextContent("Sam & Kim up 5 (10 to 5)");
    await userEvent.click(screen.getByRole("button", { name: "‹ Previous hole" }));
    expect(screen.getByText(/^This hole:/)).toHaveTextContent("This hole: Pat & Lee 0, Sam & Kim 10 (×2, pressed)");

    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    await userEvent.click(screen.getByRole("button", { name: "Finish anyway" }));
    expect(screen.getByText("Scotch:").parentElement).toHaveTextContent("Scotch: Sam & Kim up 5 (10 to 5)");
  });

  it("only offers Scotch to a foursome", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    expect(screen.queryByRole("option", { name: /Scotch/ })).toBeNull();
  });
});

// Skins, standard rules (Leo, 2026-11-30).
describe("skins on the scorecard", () => {
  const skinsLine = () => screen.getByText("Skins").parentElement!;

  it("carries a tied skin, and the next hole's winner takes them all (finish line)", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.type(screen.getByLabelText("Playing partner 2 (optional)"), "Lee Third");
    await userEvent.selectOptions(screen.getByLabelText("Game"), "Skins: everyone");
    expect(screen.queryByLabelText(/^Handicap for/)).toBeNull(); // gross: no handicaps
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    expect(skinsLine()).toHaveTextContent("No skins won yet");

    // Hole 1: Pat and Sam tie for low with 4s: the skin carries.
    await userEvent.click(scoreFor("Pat Golfer", 4));
    await userEvent.click(scoreFor("Sam Friend", 4));
    await userEvent.click(scoreFor("Lee Third", 5));
    expect(skinsLine()).toHaveTextContent("1 carrying · 2 skins riding");
    // Hole 2: Sam's 3 is low alone: he takes both.
    await userEvent.click(scoreFor("Pat Golfer", 5));
    await userEvent.click(scoreFor("Sam Friend", 3));
    await userEvent.click(scoreFor("Lee Third", 4));
    expect(skinsLine()).toHaveTextContent(/^Skins Sam 2$/);

    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    await userEvent.click(screen.getByRole("button", { name: "Finish anyway" }));
    expect(screen.getByText("Skins:").parentElement).toHaveTextContent("Skins: Sam 2");
  });

  it("offers skins once there's a partner", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    expect(screen.getByRole("option", { name: "Skins: everyone" })).toBeInTheDocument();
  });
});

// Nassau and Stableford, standard rules (Leo, 2026-11-30).
describe("Nassau and Stableford on the scorecard", () => {
  it("plays a Nassau: front 9, back 9, and overall, three matches in one", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.type(screen.getByLabelText("Playing partner 1 (optional)"), "Sam Friend");
    await userEvent.selectOptions(screen.getByLabelText("Game"), "Me vs. Sam Friend");
    // A Nassau needs 18 holes, so it's only offered with a second nine.
    expect(screen.queryByLabelText(/Play it as a Nassau/)).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText("Second nine"), "White");
    await userEvent.click(screen.getByLabelText(/Play it as a Nassau/));
    await userEvent.type(screen.getByLabelText("Handicap for Pat Golfer (you)"), "8");
    await userEvent.type(screen.getByLabelText("Handicap for Sam Friend"), "8");
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    const line = () => screen.getByText("Nassau").parentElement!;
    expect(line()).toHaveTextContent("Front: All square · Back: All square · Overall: All square");
    for (let hole = 1; hole <= 2; hole++) {
      await userEvent.click(scoreFor("Pat Golfer", 4));
      await userEvent.click(scoreFor("Sam Friend", 5));
    }
    expect(line()).toHaveTextContent("Front: Pat 2 up · Back: All square · Overall: Pat 2 up");
  });

  it("scores Stableford points on net scores, even playing alone", async () => {
    openScorecard(createLocalRoundStore());
    await goToScorecard();
    await userEvent.selectOptions(screen.getByLabelText("First nine"), "Blue");
    await userEvent.selectOptions(screen.getByLabelText("Game"), "Stableford: just me");
    await userEvent.type(screen.getByLabelText("Handicap for Pat Golfer (you)"), "18");
    await userEvent.click(screen.getByRole("button", { name: "Start round" }));
    const line = () => screen.getByText("Stableford").parentElement!;
    // An 18 over 9 holes: a stroke on every hole. Blue 1 (par 4): a 5 is a net par, 2 points.
    await userEvent.click(scoreFor("Pat Golfer", 5));
    expect(line()).toHaveTextContent(/^Stableford Pat 2$/);
    // Blue 2 (par 4): a 4 is a net birdie, 3 points.
    await userEvent.click(scoreFor("Pat Golfer", 4));
    expect(line()).toHaveTextContent(/^Stableford Pat 5$/);
    await userEvent.click(screen.getByRole("button", { name: "Finish round" }));
    await userEvent.click(screen.getByRole("button", { name: "Finish anyway" }));
    expect(screen.getByText("Stableford:").parentElement).toHaveTextContent("Stableford: Pat 5");
  });
});
