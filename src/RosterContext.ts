import { createContext, useContext } from "react";
import { SAMPLE, type Roster } from "./roster";

/** The roster every screen uses: the sample caddies plus new caddies added from the database. */
export const RosterContext = createContext<Roster>(SAMPLE);

export function useRoster(): Roster {
  return useContext(RosterContext);
}
