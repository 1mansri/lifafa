// A family's register from two earlier weddings, so the "what did they give
// us last time?" lookup has something to find on first launch.
//
// Two different Sharma families (Kanpur and Lucknow) are included on purpose:
// saying just "Sharma ji" must make the desk ask which one.

import { makeFamily } from "./ledger";
import type { Family, Gift, GiverRef, Ledger, Mode } from "./types";

const at = (iso: string) => new Date(iso).getTime();

export function seedLedger(today = new Date()): Ledger {
  const events = [
    { id: "ev_neha", title: "Neha ki shaadi", titleHi: "नेहा की शादी", date: "2023-02-14", current: false },
    { id: "ev_rohit", title: "Rohit ki shaadi", titleHi: "रोहित की शादी", date: "2024-11-25", current: false },
    {
      id: "ev_today",
      title: "Rahul weds Priya",
      titleHi: "राहुल और प्रिया की शादी",
      date: today.toISOString().slice(0, 10),
      current: true,
    },
  ];

  const families: Family[] = [];
  const gifts: Gift[] = [];
  let n = 0;

  function fam(g: GiverRef, history: [string, number, Mode?, string?][]) {
    const f = makeFamily(g);
    f.id = `fam_seed_${++n}`;
    families.push(f);
    history.forEach(([eventId, amount, mode = "cash", item], k) => {
      const date = events.find((e) => e.id === eventId)!.date;
      gifts.push({
        id: `gift_seed_${n}_${k}`,
        familyId: f.id,
        eventId,
        amount,
        mode,
        item,
        heard: "",
        at: at(`${date}T19:${String(10 + n).padStart(2, "0")}:00`),
      });
    });
  }

  fam({ name: "Sharma", place: "Kanpur" }, [["ev_neha", 1100], ["ev_rohit", 2100]]);
  fam({ name: "Sharma", place: "Lucknow" }, [["ev_neha", 501], ["ev_rohit", 1100]]);
  fam({ relation: "bade mama", place: "Lucknow" }, [["ev_neha", 5100], ["ev_rohit", 11000, "cash", "chandi ka sikka"]]);
  fam({ name: "Verma", place: "Aliganj" }, [["ev_rohit", 2100, "upi"]]);
  fam({ name: "Ramesh Gupta", place: "Gomti Nagar" }, [["ev_neha", 1100]]);
  fam({ name: "Mishra", group: "Office" }, [["ev_rohit", 501]]);
  fam({ name: "Sunita", relation: "bua" }, [["ev_neha", 2100], ["ev_rohit", 3100]]);
  fam({ name: "Das", place: "Kolkata" }, [["ev_rohit", 1100]]);
  fam({ name: "Pandey", place: "Kanpur" }, [["ev_neha", 1100]]);
  fam({ name: "Srivastava", place: "Hazratganj" }, [["ev_rohit", 2100], ["ev_neha", 0, "item", "dinner set"]]);

  return { version: 1, events, families, gifts };
}
