// Runs the real firestore.rules in the emulator: the halfway house menu and orders.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-caddie-ratings-halfway",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });
});

afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users/pat"), {
      name: "Pat Golfer",
      email: "p@example.com",
      role: "member",
    });
    await setDoc(doc(db, "users/sam"), {
      name: "Sam Other",
      email: "s@example.com",
      role: "member",
    });
    await setDoc(doc(db, "users/hal"), {
      name: "Hal Staff",
      email: "h@example.com",
      role: "halfway",
    });
    // The item being ordered is on the menu, at the price the order says.
    await setDoc(doc(db, "halfwayMenu/dog"), {
      name: "Hot Dog",
      price: 450,
      available: true,
    });
    await setDoc(doc(db, "halfwayMenu/beer"), {
      name: "Beer",
      price: 600,
      available: true,
      category: "alcohol",
    });
    await setDoc(doc(db, "caddies/B-38"), { name: "Ella Hilton" });
    await setDoc(doc(db, "caddies/B-60"), { name: "Leo Perez" });
    await setDoc(doc(db, "users/leo"), {
      name: "Leo Perez",
      email: "l@example.com",
      role: "caddie",
      caddieNumber: "B-60",
    });
    await setDoc(doc(db, "users/ella"), {
      name: "Ella Hilton",
      email: "e@example.com",
      role: "caddie",
      caddieNumber: "B-38",
    });
  });
});

const db = (uid: string) => env.authenticatedContext(uid).firestore();
const item = { name: "Hot Dog", price: 450, available: true };
const order = (changes: Record<string, unknown> = {}) => ({
  memberUid: "pat",
  memberName: "Pat Golfer",
  date: "2099-06-01",
  lines: [{ itemId: "dog", name: "Hot Dog", price: 450, quantity: 2 }],
  turnAfter: "Blue",
  note: "",
  status: "placed",
  readySeen: false,
  createdAt: serverTimestamp(),
  ...changes,
});

async function seedOrder(changes: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "halfwayOrders/o1"), {
      ...order(changes),
      createdAt: new Date(),
    });
  });
}

describe("halfway house menu", () => {
  it("lets only staff change the menu, and members read it", async () => {
    await assertSucceeds(setDoc(doc(db("hal"), "halfwayMenu/dog"), item));
    await assertFails(setDoc(doc(db("pat"), "halfwayMenu/lem"), item));
    await assertFails(setDoc(doc(db("ella"), "halfwayMenu/lem"), item));
    await assertFails(setDoc(doc(db("hal"), "halfwayMenu/bad"), { ...item, price: -1 }));
    await assertSucceeds(getDocs(collection(db("pat"), "halfwayMenu")));
  });
});

describe("halfway house orders", () => {
  it("lets a member order under their own name, starting as placed", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/a"), order()));
    await assertFails(setDoc(doc(db("sam"), "halfwayOrders/b"), order()));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/c"), order({ status: "ready" })));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/d"), order({ lines: [] })));
  });

  it("lets staff mark an order ready, then picked up, and nobody else", async () => {
    await seedOrder();
    await assertFails(updateDoc(doc(db("pat"), "halfwayOrders/o1"), { status: "ready" }));
    await assertFails(updateDoc(doc(db("hal"), "halfwayOrders/o1"), { status: "pickedUp" }));
    await assertSucceeds(
      updateDoc(doc(db("hal"), "halfwayOrders/o1"), {
        status: "ready",
        readySeen: false,
      }),
    );
    await assertSucceeds(updateDoc(doc(db("hal"), "halfwayOrders/o1"), { status: "pickedUp" }));
  });

  it("lets the member cancel only before it's ready, and mark that they've seen it's ready", async () => {
    await seedOrder();
    await assertFails(updateDoc(doc(db("sam"), "halfwayOrders/o1"), { status: "cancelled" }));
    await assertSucceeds(updateDoc(doc(db("pat"), "halfwayOrders/o1"), { status: "cancelled" }));
    await seedOrder({ status: "ready" });
    await assertFails(updateDoc(doc(db("pat"), "halfwayOrders/o1"), { status: "cancelled" }));
    await assertSucceeds(updateDoc(doc(db("pat"), "halfwayOrders/o1"), { readySeen: true }));
  });

  it("shows members only their own orders, and staff all of today's", async () => {
    await seedOrder();
    await assertSucceeds(getDocs(query(collection(db("pat"), "halfwayOrders"), where("memberUid", "==", "pat"))));
    await assertFails(getDocs(query(collection(db("sam"), "halfwayOrders"), where("memberUid", "==", "pat"))));
    await assertSucceeds(getDocs(query(collection(db("hal"), "halfwayOrders"), where("date", "==", "2099-06-01"))));
    await assertFails(getDocs(collection(db("ella"), "halfwayOrders")));
  });
});

describe("problems found in the 2026-11-30 review", () => {
  it("refuses an order whose prices or names don't match the menu, or with a bad quantity", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "halfwayMenu/dog"), {
        name: "Hot Dog",
        price: 450,
        available: true,
      });
    });
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/ok"), order()));
    await assertFails(
      setDoc(
        doc(db("pat"), "halfwayOrders/cheap"),
        order({
          lines: [{ itemId: "dog", name: "Hot Dog", price: 1, quantity: 2 }],
        }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db("pat"), "halfwayOrders/neg"),
        order({
          lines: [{ itemId: "dog", name: "Hot Dog", price: 450, quantity: -3 }],
        }),
      ),
    );
    await assertFails(
      setDoc(
        doc(db("pat"), "halfwayOrders/fake"),
        order({
          lines: [{ itemId: "nope", name: "Steak", price: 100, quantity: 1 }],
        }),
      ),
    );
  });
});

// Members order for their caddie, handed out at the caddie window (Leo, 2026-12-05).
describe("categories and orders for the caddie", () => {
  const forEla = (lines: unknown[]) => order({ caddieKey: "B-38", caddieName: "Ella Hilton", lines });
  const dogFor = (forCaddie: boolean) => ({
    itemId: "dog",
    name: "Hot Dog",
    price: 450,
    quantity: 1,
    forCaddie,
  });

  it("lets staff put an item in a known category only", async () => {
    await assertSucceeds(
      setDoc(doc(db("hal"), "halfwayMenu/gat"), {
        ...item,
        name: "Gatorade",
        category: "drinks",
      }),
    );
    await assertFails(setDoc(doc(db("hal"), "halfwayMenu/x"), { ...item, category: "weapons" }));
  });

  it("lets a member order for a caddie on the roster, by name", async () => {
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/a"), forEla([dogFor(false), dogFor(true)])));
    // A caddie line needs a caddie on the order.
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/b"), order({ lines: [dogFor(true)] })));
    // The caddie must be on the roster, and named.
    await assertFails(
      setDoc(
        doc(db("pat"), "halfwayOrders/c"),
        order({
          caddieKey: "B-99",
          caddieName: "Nobody",
          lines: [dogFor(true)],
        }),
      ),
    );
    await assertFails(
      setDoc(doc(db("pat"), "halfwayOrders/d"), order({ caddieKey: "B-38", caddieName: "", lines: [dogFor(true)] })),
    );
  });

  it("accepts the largest order, 6 lines with a caddie, within Firestore's limits per check, and refuses 7", async () => {
    const ids = ["i1", "i2", "i3", "i4", "i5", "i6"];
    await env.withSecurityRulesDisabled(async (context) => {
      for (const id of ids) {
        await setDoc(doc(context.firestore(), `halfwayMenu/${id}`), {
          name: id,
          price: 100,
          available: true,
        });
      }
    });
    const lines = ids.map((id) => ({
      itemId: id,
      name: id,
      price: 100,
      quantity: 1,
      forCaddie: id === "i6",
      choices: ["Cheddar", "Bacon", "Lettuce", "Tomato"],
    }));
    const plain = ids.map((id) => ({ itemId: id, name: id, price: 100, quantity: 1 }));
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/plain"), order({ lines: plain })));
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/big"), forEla(lines)));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/tooBig"), forEla([...lines, lines[0]])));
  });

  it("refuses alcohol for the caddie, but not for the member", async () => {
    const beer = (forCaddie: boolean) => ({
      itemId: "beer",
      name: "Beer",
      price: 600,
      quantity: 1,
      forCaddie,
    });
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/a"), forEla([beer(false)])));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/b"), forEla([beer(true)])));
  });

  it("lets the caddie read today's orders for them, and no other caddie", async () => {
    await seedOrder({
      caddieKey: "B-38",
      caddieName: "Ella Hilton",
      lines: [dogFor(true)],
    });
    const forCaddie = (uid: string, key: string) =>
      getDocs(
        query(collection(db(uid), "halfwayOrders"), where("caddieKey", "==", key), where("date", "==", "2099-06-01")),
      );
    await assertSucceeds(forCaddie("ella", "B-38"));
    await assertFails(forCaddie("leo", "B-38"));
    // A caddie can't move the order along.
    await assertFails(updateDoc(doc(db("ella"), "halfwayOrders/o1"), { status: "pickedUp" }));
  });
});

// Pictures and choices, like the burger's cheese and toppings (Leo, 2026-12-05).
describe("pictures and choices", () => {
  const burger = {
    name: "Burger",
    price: 1100,
    available: true,
    category: "food",
    picture: "burger",
    options: [{ name: "Toppings", pickOne: false, choices: [{ name: "Bacon", extra: 150 }] }],
    maxExtra: 150,
  };
  const burgerLine = (price: number, choices = ["Bacon"]) => ({
    itemId: "burger",
    name: "Burger",
    price,
    quantity: 1,
    forCaddie: false,
    choices,
  });

  it("lets staff save an item with a picture and choices", async () => {
    await assertSucceeds(setDoc(doc(db("hal"), "halfwayMenu/burger"), burger));
    await assertFails(setDoc(doc(db("hal"), "halfwayMenu/bad"), { ...burger, maxExtra: -5 }));
  });

  it("lets staff change an item's choices, or remove them", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "halfwayMenu/burger"), burger);
    });
    const options = [{ name: "Toppings", pickOne: false, choices: [{ name: "Bacon", extra: 200 }] }];
    await assertSucceeds(updateDoc(doc(db("hal"), "halfwayMenu/burger"), { options, maxExtra: 200 }));
    await assertSucceeds(
      updateDoc(doc(db("hal"), "halfwayMenu/burger"), { options: deleteField(), maxExtra: deleteField() }),
    );
    await assertFails(updateDoc(doc(db("pat"), "halfwayMenu/burger"), { maxExtra: 9999 }));
  });

  it("lets a member order with choices, priced from the menu price up to the most the choices add", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "halfwayMenu/burger"), burger);
    });
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/a"), order({ lines: [burgerLine(1250)] })));
    await assertSucceeds(setDoc(doc(db("pat"), "halfwayOrders/b"), order({ lines: [burgerLine(1100, [])] })));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/c"), order({ lines: [burgerLine(1300)] })));
    await assertFails(setDoc(doc(db("pat"), "halfwayOrders/d"), order({ lines: [burgerLine(900)] })));
  });
});

// Leo, 2026-12-06: the menu comes preloaded. The record that it was loaded can be made once, by staff, and never changed.
describe("the starting menu loads once", () => {
  const record = () => ({ startingMenuLoaded: true, loadedAt: serverTimestamp() });

  it("lets staff record it once, and refuses a second load, or anyone else", async () => {
    await assertFails(setDoc(doc(db("pat"), "halfwaySettings/menu"), record()));
    const hal = db("hal");
    const firstLoad = writeBatch(hal);
    firstLoad.set(doc(hal, "halfwaySettings/menu"), record());
    firstLoad.set(doc(hal, "halfwayMenu/new1"), item);
    await assertSucceeds(firstLoad.commit());
    // A second staff phone trying at the same time: the whole save is refused, so no item is added twice.
    const secondLoad = writeBatch(hal);
    secondLoad.set(doc(hal, "halfwaySettings/menu"), record());
    secondLoad.set(doc(hal, "halfwayMenu/new2"), item);
    await assertFails(secondLoad.commit());
    await assertSucceeds(getDoc(doc(hal, "halfwaySettings/menu")));
    await assertFails(getDoc(doc(db("pat"), "halfwaySettings/menu")));
  });
});
