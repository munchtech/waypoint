import { useMemo } from 'react';
import type { Session } from '../lib/campaign';
import { sessionEncounters } from '../lib/combat';
import type { Playbook } from '../lib/playbook';
import { planParts, ruleUses, withFightLinks, withFightRoster } from '../lib/session-notes';

// The session's guide as it is read at the table: each rule says which scenes use it, each fight can be started from its
// notes, and the night's stat blocks are named above them.
export function usePlanGuide(session: Session, pb: Playbook | undefined) {
  return useMemo(() => {
    const fights = sessionEncounters(pb, session.id),
      names = [
        ...new Set(
          fights.flatMap((e) =>
            e.creatures.map(
              (c) => pb?.statblocks.find((b) => b.id === c.statblock)?.name || c.base || c.name,
            ),
          ),
        ),
      ];
    return withFightRoster(withFightLinks(ruleUses(planParts(session.plan).guide), fights), names);
  }, [session.plan, session.id, pb]);
}
