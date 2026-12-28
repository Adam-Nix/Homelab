import type { Report } from '~/api/contract/account';
import { visiblePerson } from '../access';
import { notFound, taken } from '~/rules/problems';
import { token } from '~/rules/random';
import { HOUR, attempt } from '../rate-limit';
import type { PersonRecord, ReportRecord } from '../records';
import { on } from '../router';
import { touch } from '../rack-edits';
import { screen } from '~/rules/screen';
import { store } from '../store';
import { paginate } from '~/rules/paging';
import { personRef } from '../views';

/** The reported app, in the rack or taken out of it since. Out of it, it can have a second note. */
function reportedItem({ rack }: PersonRecord, itemId: string | null | undefined) {
  const item = rack.items.find((one) => one.id === itemId);
  const stopped = rack.stopped.find((one) => one.was.item.id === itemId);
  if (!item && !stopped) return null;
  return {
    app: (item ?? stopped?.was.item)?.app,
    note: item ? item.note : [stopped?.note, stopped?.was.item.note].filter(Boolean).join('\n\n'),
    clear() {
      if (item) item.note = '';
      if (stopped) stopped.note = stopped.was.item.note = '';
    },
  };
}

/** The text of a rack its owner has since closed is nobody else's to read. */
function reportedText(person: PersonRecord, itemId: string | null) {
  if (person.rack.visibility === 'private') return null;
  return itemId === null ? person.bio : (reportedItem(person, itemId)?.note ?? null);
}

function reportView(report: ReportRecord): Report | null {
  const person = store().people.get(report.aboutHandle);
  if (!person) return null;
  const { id, appName, reason, detail, reportedAt, status } = report;
  return {
    id,
    about: personRef(person),
    appName,
    text: reportedText(person, report.itemId),
    reason,
    detail,
    reportedAt,
    status,
  };
}

const moderator = { access: 'moderator' } as const;

export const moderationRoutes = [
  on('createReport', { access: 'member' }, ({ me, body }) => {
    const about = visiblePerson(me, body.handle, body.key);
    const item = reportedItem(about, body.itemId);
    if (body.itemId && !item) throw notFound();
    // The contract gives no way to accept a warning here, and a report may well
    // quote the address it is about, so only likely secrets are refused.
    screen([['detail', body.detail]], true);
    attempt(`report ${me.handle}`, 5, HOUR);
    store().reports.push({
      id: `rep_${token(12)}`,
      aboutHandle: about.handle,
      itemId: body.itemId ?? null,
      appName: item?.app?.name ?? null,
      reason: body.reason,
      detail: body.detail ?? '',
      reportedAt: new Date().toISOString(),
      status: 'open',
    });
    return null;
  }),

  on('listReports', moderator, ({ query }) => {
    // Open ones first, then newest first.
    const all = [...store().reports]
      .sort(
        (a, b) =>
          Number(b.status === 'open') - Number(a.status === 'open') ||
          b.reportedAt.localeCompare(a.reportedAt),
      )
      .flatMap((report) => reportView(report) ?? []);
    return paginate(all, query);
  }),

  on('decideReport', moderator, ({ params, body }) => {
    const report = store().reports.find((one) => one.id === params.id);
    const person = report && store().people.get(report.aboutHandle);
    if (!report || !person) throw notFound();
    if (report.status !== 'open') throw taken('Someone has already decided this one.');
    if (body.action === 'clear-note') {
      const item = reportedItem(person, report.itemId);
      if (item) item.clear();
      else if (report.itemId === null) person.bio = '';
      else throw taken('The app has left the homelab, and its note went with it.');
      touch(person);
    }
    if (body.action === 'hide-rack') {
      person.rack.hiddenByModerator = true;
      // The owner's answer has changed, so its version must, or a saved copy would stand.
      // Not the date: they changed nothing.
      person.rack.version += 1;
    }
    report.status = body.action === 'dismiss' ? 'dismissed' : 'actioned';
    const view = reportView(report);
    if (!view) throw notFound();
    return view;
  }),
];
