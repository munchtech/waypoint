// The renderer's local requests (window.waypoint.request) arrive here and go to the module that owns the path.
import type { LocalRequest, LocalResponse } from '../runtime';
import { aiRoute } from './ai';
import { appearanceRoute } from './appearance';
import { campaignsRoute } from './campaigns';
import { foundryRoute } from './foundry';
import { packsRoute } from './packs';
import { playersRoute } from './players';
import { rulesRoute } from './rules';
import { updateRoute } from '../updater';

const routes = [
  playersRoute,
  aiRoute,
  rulesRoute,
  campaignsRoute,
  packsRoute,
  appearanceRoute,
  foundryRoute,
  updateRoute,
];
// The campaign save carries every map picture, so the cap leaves room for a campaign's full set of maps (48 at up to
// 6 MB each) and the rest of its data. A string much larger than this nears what V8 can hold at all.
const BODY_LIMIT = 400_000_000;

export async function route(req: LocalRequest): Promise<LocalResponse> {
  if (
    !req ||
    typeof req.path !== 'string' ||
    !['GET', 'POST'].includes(req.method) ||
    (req.body && req.body.length > BODY_LIMIT)
  )
    return { status: 400, body: { error: 'Invalid local request.' } };
  for (const answer of routes) {
    const res = await answer(req);
    if (res) return res;
  }
  return { status: 404, body: { error: 'Unknown local action.' } };
}
