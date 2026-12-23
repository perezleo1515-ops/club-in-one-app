import { initializeApp } from "firebase/app";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createLocalAccountService } from "./accounts";
import App from "./App.tsx";
import { applyClubTheme, CLUB } from "./club";
import { createFirebaseAccountService } from "./firebaseAccountService";
import { readFirebaseConfig, connectLocalTestServicesIfAsked } from "./firebaseConfig";
import { createFirestoreRatingStore } from "./firestoreRatingStore";
import { createFirestoreHoleNoteStore } from "./firestoreHoleNoteStore";
import { createFirestoreOfficialStore } from "./firestoreOfficialStore";
import { createFirestoreHalfwayStore } from "./firestoreHalfwayStore";
import { createFirestoreStorefrontStore } from "./firestoreStorefrontStore";
import { createFirestoreRequestStore } from "./firestoreRequestStore";
import { createFirestoreRoundStore } from "./firestoreRoundStore";
// The club website's fonts (Libre Baskerville and Lato), bundled with the app so they work on weak signal and don't call out to another site.
import "@fontsource/libre-baskerville/400.css";
import "@fontsource/libre-baskerville/700.css";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "./index.css";
import { createBrowserRatingStore } from "./ratingStore";
import { createLocalHoleNoteStore } from "./holeNotes";
import { createLocalOfficialStore } from "./officials";
import { createFirestoreDiningStore, createLocalDiningStore } from "./diningStore";
import { createFirestoreTeeTimeStore, createLocalTeeTimeStore } from "./teeTimeStore";
import { createLocalHalfwayStore } from "./halfwayStore";
import { CLUBHOUSE_MENU, POOL_HOUSE, PRO_SHOP, type Storefront } from "./storefronts";
import { createLocalStorefrontStore } from "./storefrontStore";
import { createFirestoreLoopStore, createLocalLoopStore } from "./loopStore";
import { createFirestorePayCardStore, createLocalPayCardStore } from "./payCardStore";
import { createLocalRequestStore } from "./requestStore";
import { createLocalRoundStore } from "./roundStore";

applyClubTheme(CLUB);

const firebaseConfig = readFirebaseConfig();
const firebaseApp = firebaseConfig ? initializeApp(firebaseConfig) : null;
if (firebaseApp) {
  connectLocalTestServicesIfAsked(firebaseApp);
}
const ratingStore = firebaseApp ? createFirestoreRatingStore(firebaseApp) : createBrowserRatingStore();
const requestStore = firebaseApp ? createFirestoreRequestStore(firebaseApp) : createLocalRequestStore();
const officialStore = firebaseApp ? createFirestoreOfficialStore(firebaseApp) : createLocalOfficialStore();
const holeNoteStore = firebaseApp ? createFirestoreHoleNoteStore(firebaseApp) : createLocalHoleNoteStore();
const roundStore = firebaseApp ? createFirestoreRoundStore(firebaseApp) : createLocalRoundStore();
const halfwayStore = firebaseApp ? createFirestoreHalfwayStore(firebaseApp) : createLocalHalfwayStore();
const storefrontStore = (storefront: Storefront) =>
  firebaseApp
    ? createFirestoreStorefrontStore(firebaseApp, storefront)
    : createLocalStorefrontStore([], [], { duty: storefront.duty });
const payCardStore = firebaseApp ? createFirestorePayCardStore(firebaseApp) : createLocalPayCardStore();
const diningStore = firebaseApp ? createFirestoreDiningStore(firebaseApp) : createLocalDiningStore();
const teeTimeStore = firebaseApp ? createFirestoreTeeTimeStore(firebaseApp) : createLocalTeeTimeStore();
const loopStore = firebaseApp ? createFirestoreLoopStore(firebaseApp) : createLocalLoopStore();
// Without Firebase there's no sign-in, so a local copy acts as the caddie master and can see every screen.
const accountService = firebaseApp
  ? createFirebaseAccountService(firebaseApp)
  : createLocalAccountService({ uid: "local", name: "Local tester", email: "", role: "master" });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App
      store={ratingStore}
      accounts={accountService}
      requests={requestStore}
      officials={officialStore}
      holeNotes={holeNoteStore}
      rounds={roundStore}
      halfway={halfwayStore}
      payCards={payCardStore}
      proShop={storefrontStore(PRO_SHOP)}
      clubhouseMenu={storefrontStore(CLUBHOUSE_MENU)}
      poolHouse={storefrontStore(POOL_HOUSE)}
      dining={diningStore}
      teeTimes={teeTimeStore}
      loops={loopStore}
    />
  </StrictMode>,
);
