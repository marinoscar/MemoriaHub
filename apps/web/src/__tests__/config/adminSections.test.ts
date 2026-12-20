/**
 * Unit tests for `config/adminSections.tsx` (issue #389, epic #388).
 *
 * This module is the single declaration consumed by three surfaces
 * (SettingsHubPage, Sidebar Console mode, AppBar's admin-title resolver), so
 * its two pure functions — `visibleAdminSections` and `adminPageTitle` — are
 * the load-bearing logic the whole "Console invents no new admin IA" claim
 * (spec §3.2) rests on. Covered directly here rather than only indirectly
 * through the three consumers.
 */
import { describe, it, expect } from 'vitest';
import {
  ADMIN_SECTIONS,
  ADMIN_HUB_PATH,
  ADMIN_HUB_TITLE,
  visibleAdminSections,
  adminPageTitle,
} from '../../config/adminSections';

/** Flatten every card across every section, for whole-catalog assertions. */
function allCards() {
  return ADMIN_SECTIONS.flatMap((section) => section.cards);
}

function allowAll() {
  return () => true;
}

function allowNone() {
  return () => false;
}

function allowOnly(...allowed: string[]) {
  return (permission: string) => allowed.includes(permission);
}

describe('adminSections', () => {
  describe('module shape sanity', () => {
    it('exposes the hub path and title constants', () => {
      expect(ADMIN_HUB_PATH).toBe('/admin/settings');
      expect(ADMIN_HUB_TITLE).toBe('Settings');
    });

    it('every card carries a component (not an element) as its Icon', () => {
      allCards().forEach((card) => {
        // A component reference is a function (or, for some MUI icon
        // exports, an object wrapping one via forwardRef) — either way it is
        // NOT a rendered element, which would be a plain object with a
        // `$$typeof` symbol and `props`.
        expect(typeof card.Icon === 'function' || typeof card.Icon === 'object').toBe(true);
        expect(card.Icon).not.toBeNull();
      });
    });

    it('every card with a path has a permission or is explicitly alwaysShow', () => {
      // Not a hard requirement of the type, but every card actually declared
      // today is permission-gated — this pins that fact so a future card
      // added with neither is caught, since it would be visible to everyone
      // with no way to hide it.
      allCards().forEach((card) => {
        if (!card.path) return;
        expect(Boolean(card.permission) || Boolean(card.alwaysShow)).toBe(true);
      });
    });
  });

  describe('notification cards (epic #481, issue #487)', () => {
    it('declares Web Push and Notifications in General, after Email, with the exact API permissions', () => {
      const general = ADMIN_SECTIONS.find((section) => section.label === 'General')!;
      const titles = general.cards.map((card) => card.title);
      const email = titles.indexOf('Email');

      expect(titles.slice(email + 1, email + 3)).toEqual(['Web Push', 'Notifications']);
      const push = general.cards.find((card) => card.title === 'Web Push')!;
      const policy = general.cards.find((card) => card.title === 'Notifications')!;
      expect(push).toMatchObject({ path: '/admin/settings/push', permission: 'push:read' });
      expect(policy).toMatchObject({
        path: '/admin/settings/notifications',
        permission: 'system_settings:read',
      });
    });

    it('shows Web Push to a push:read holder without system_settings:read', () => {
      const titles = visibleAdminSections(allowOnly('push:read')).flatMap((s) =>
        s.cards.map((c) => c.title),
      );
      expect(titles).toEqual(['Web Push']);
    });

    it('appends Broadcasts to Operations, gated on broadcasts:read (issue #488)', () => {
      const operations = ADMIN_SECTIONS.find((section) => section.label === 'Operations')!;
      const broadcasts = operations.cards.find((card) => card.title === 'Broadcasts');
      // RETRO-B1 (#597) appends Maintenance and About after it, RETRO-T2 (#625) the three telemetry
      // cards, RETRO-H5 (#609) the Alerts card, RETRO-H4 (#603) the Webhooks card, RETRO-H2 (#596)
      // the organization data export card, #741 the Software update card.
      expect(operations.cards.slice(-9).map((card) => card.title)).toEqual([
        'Maintenance',
        'About',
        'Telemetry',
        'Telemetry Explorer',
        'Telemetry Dashboard',
        'Alerts',
        'Webhooks',
        'Organization data export',
        'Software update',
      ]);
      expect(broadcasts).toMatchObject({
        title: 'Broadcasts',
        path: '/admin/settings/broadcasts',
        permission: 'broadcasts:read',
      });
      expect(adminPageTitle('/admin/settings/broadcasts')).toBe('Broadcasts');
    });

    it('resolves both routes to their page titles', () => {
      expect(adminPageTitle('/admin/settings/push')).toBe('Web Push');
      expect(adminPageTitle('/admin/settings/notifications')).toBe('Notifications');
    });
  });

  describe('Setup guide card (RETRO-H3, #599)', () => {
    it('is the onboarding slice\'s card, appended to General after Android app', () => {
      const general = ADMIN_SECTIONS.find((section) => section.label === 'General')!;
      const titles = general.cards.map((card) => card.title);
      expect(titles.indexOf('Setup guide')).toBe(titles.indexOf('Android app') + 1);
      expect(general.cards[general.cards.length - 1]).toMatchObject({
        title: 'Setup guide',
        path: '/admin/settings/setup',
        // The onboarding slice's adminPermission: the admin block and the metrics.
        permission: 'system_settings:read',
      });
    });
  });

  describe('Webhooks card (RETRO-H4, #603)', () => {
    it('appends the packaged system card to Operations (before the data export card), gated on system_webhooks:read', () => {
      const operations = ADMIN_SECTIONS.find((section) => section.label === 'Operations')!;
      // Followed only by the organization data export card (RETRO-H2, #596) and the Software
      // update card (#741).
      expect(operations.cards.at(-3)).toMatchObject({
        path: '/admin/settings/webhooks',
        permission: 'system_webhooks:read',
      });
      // The organization card (feature `orgs`) is not spread in single-organization mode.
      expect(ADMIN_SECTIONS.flatMap((s) => s.cards).map((c) => c.path)).not.toContain(
        '/admin/settings/organization-webhooks',
      );
    });
  });

  describe('Android app card (epic #498, issue #516)', () => {
    it('is appended to General after Notifications, gated on the exact API permission', () => {
      const general = ADMIN_SECTIONS.find((section) => section.label === 'General')!;
      const titles = general.cards.map((card) => card.title);
      const android = general.cards[titles.indexOf('Android app')];

      expect(titles.indexOf('Android app')).toBe(titles.indexOf('Notifications') + 1);
      expect(android).toMatchObject({
        title: 'Android app',
        path: '/admin/settings/android',
        // `GET /api/admin/android-app` and the release list enforce this string.
        permission: 'system_settings:read',
      });
    });

    it('is visible to a system_settings:read holder and resolves its AppBar title', () => {
      const titles = visibleAdminSections(allowOnly('system_settings:read')).flatMap((s) =>
        s.cards.map((c) => c.title),
      );
      expect(titles).toContain('Android app');
      expect(adminPageTitle('/admin/settings/android')).toBe('Android app');
    });

    it('stays hidden without system_settings:read', () => {
      const titles = visibleAdminSections(allowOnly('push:read')).flatMap((s) => s.cards.map((c) => c.title));
      expect(titles).not.toContain('Android app');
    });
  });

  describe('visibleAdminSections', () => {
    it('drops individual cards the permission gate rejects', () => {
      const sections = visibleAdminSections(allowOnly('jobs:read', 'nodes:read'));
      const titles = sections.flatMap((s) => s.cards.map((c) => c.title));

      expect(titles).toContain('Jobs');
      expect(titles).toContain('Job Insights');
      // The Worker Nodes card is the nodes slice's and needs nodes:read (RETRO-C2), not jobs:read.
      expect(titles).toContain('Worker Nodes');
      expect(visibleAdminSections(allowOnly('jobs:read')).flatMap((s) => s.cards.map((c) => c.title))).not.toContain('Worker Nodes');
      expect(titles).not.toContain('System');
      expect(titles).not.toContain('AI');
      expect(titles).not.toContain('Database Backup');
    });

    it('drops a whole section when every one of its cards is rejected', () => {
      // Only db_backup:read passes — the only card that unlocks is
      // "Database Backup" (Operations). Every other section becomes empty
      // and must not appear at all, not appear with an empty cards array.
      const sections = visibleAdminSections(allowOnly('db_backup:read'));

      expect(sections).toHaveLength(1);
      expect(sections[0].label).toBe('Operations');
      expect(sections[0].cards.map((c) => c.title)).toEqual(['Database Backup']);
    });

    it('returns every section/card when every permission is granted and every feature is on', () => {
      const sections = visibleAdminSections(allowAll(), '', { telemetry: true, ai: true });

      expect(sections).toHaveLength(ADMIN_SECTIONS.length);
      const totalCards = sections.reduce((sum, s) => sum + s.cards.length, 0);
      expect(totalCards).toBe(allCards().length);
    });

    it('returns nothing when no permission is granted', () => {
      const sections = visibleAdminSections(allowNone());
      expect(sections).toEqual([]);
    });

    describe('query filtering', () => {
      it('filters cards by title, case-insensitively', () => {
        const sections = visibleAdminSections(allowAll(), 'job');
        const titles = sections.flatMap((s) => s.cards.map((c) => c.title));

        expect(titles.sort()).toEqual(['Job Insights', 'Jobs']);
      });

      it('matches regardless of the query\'s casing', () => {
        const lower = visibleAdminSections(allowAll(), 'job insights');
        const upper = visibleAdminSections(allowAll(), 'JOB INSIGHTS');
        const mixed = visibleAdminSections(allowAll(), 'Job Insights');

        const titlesOf = (sections: ReturnType<typeof visibleAdminSections>) =>
          sections.flatMap((s) => s.cards.map((c) => c.title)).sort();

        expect(titlesOf(lower)).toEqual(titlesOf(upper));
        expect(titlesOf(lower)).toEqual(titlesOf(mixed));
      });

      it('does not match on description text, only the title', () => {
        // "what has been taken" appears only in the (packaged) Database Backup
        // card's description, never in any card title.
        const sections = visibleAdminSections(allowAll(), 'what has been taken');
        expect(sections).toEqual([]);
      });

      it('returns [] for a query that matches nothing', () => {
        const sections = visibleAdminSections(allowAll(), 'zzz-not-a-real-setting');
        expect(sections).toEqual([]);
      });

      it('an empty/whitespace-only query behaves like no query at all', () => {
        const noQuery = visibleAdminSections(allowAll());
        const emptyQuery = visibleAdminSections(allowAll(), '');
        const whitespaceQuery = visibleAdminSections(allowAll(), '   ');

        expect(emptyQuery).toEqual(noQuery);
        expect(whitespaceQuery).toEqual(noQuery);
      });

      it('a permission-gated card stays hidden regardless of a matching search text', () => {
        // "Jobs" matches the query text, but the caller cannot see it —
        // the classic filter-bypasses-authz bug this function must not have.
        const sections = visibleAdminSections(allowNone(), 'job');
        expect(sections).toEqual([]);
      });

      it('a permission-gated card stays hidden even with an ALLOWED but wrong permission', () => {
        // Caller can see "Database Backup" cards but is searching for "job" —
        // the only cards matching "job" require jobs:read, which is absent.
        const sections = visibleAdminSections(allowOnly('db_backup:read'), 'job');
        expect(sections).toEqual([]);
      });
    });
  });

  describe('telemetry cards (RETRO-T2, #625)', () => {
    const telemetryCards = () =>
      ADMIN_SECTIONS.flatMap((section) => section.cards).filter((card) => card.path.startsWith('/admin/settings/telemetry'));

    it('registers the three packaged cards with the exact permissions the controllers enforce', () => {
      expect(telemetryCards().map((card) => [card.path, card.permission, card.feature])).toEqual([
        ['/admin/settings/telemetry', 'telemetry:read', undefined],
        ['/admin/settings/telemetry/explorer', 'telemetry:query', 'telemetry'],
        ['/admin/settings/telemetry/dashboard', 'telemetry:query', 'telemetry'],
      ]);
    });

    it('shows the Explorer and the Dashboard only while telemetry is on; the settings card always', () => {
      const titles = (features: { telemetry?: boolean }) =>
        visibleAdminSections(allowAll(), 'telemetry', features).flatMap((section) => section.cards.map((card) => card.title));

      expect(titles({})).toEqual(['Telemetry']);
      expect(titles({ telemetry: true })).toEqual(['Telemetry', 'Telemetry Explorer', 'Telemetry Dashboard']);
    });

    it('titles the nested pages by the longest prefix', () => {
      expect(adminPageTitle('/admin/settings/telemetry')).toBe('Telemetry');
      expect(adminPageTitle('/admin/settings/telemetry/explorer', { telemetry: true })).toBe('Telemetry Explorer');
      expect(adminPageTitle('/admin/settings/telemetry/dashboard', { telemetry: true })).toBe('Telemetry Dashboard');
    });
  });

  describe('organization data export card (RETRO-H2, #596)', () => {
    it('is appended to Operations, after Webhooks, on org_members:read, with no feature gate', () => {
      const operations = ADMIN_SECTIONS.find((section) => section.label === 'Operations')!;
      const index = operations.cards.findIndex((card) => card.path === '/admin/settings/data-export');
      expect(operations.cards[index - 1]?.path).toBe('/admin/settings/webhooks');
      const card = operations.cards[index]!;
      expect([card.permission, card.feature]).toEqual(['org_members:read', undefined]);
    });

    it('is visible to an org_members:read holder and hidden otherwise', () => {
      const titles = (sections: ReturnType<typeof visibleAdminSections>) =>
        sections.flatMap((section) => section.cards.map((card) => card.title));
      expect(titles(visibleAdminSections(allowOnly('org_members:read')))).toContain('Organization data export');
      expect(titles(visibleAdminSections(allowOnly('alerts:read')))).not.toContain('Organization data export');
    });
  });

  describe('software update card (#741)', () => {
    it('is appended last to Operations, after Organization data export, on software_update:read, with no feature gate', () => {
      const operations = ADMIN_SECTIONS.find((section) => section.label === 'Operations')!;
      const index = operations.cards.findIndex((card) => card.path === '/admin/settings/software-update');
      expect(index).toBe(operations.cards.length - 1);
      expect(operations.cards[index - 1]?.path).toBe('/admin/settings/data-export');
      const card = operations.cards[index]!;
      expect([card.permission, card.feature]).toEqual(['software_update:read', undefined]);
    });

    it('is visible to a software_update:read holder and hidden otherwise', () => {
      const titles = (sections: ReturnType<typeof visibleAdminSections>) =>
        sections.flatMap((section) => section.cards.map((card) => card.title));
      const card = ADMIN_SECTIONS.flatMap((section) => section.cards).find(
        (c) => c.path === '/admin/settings/software-update',
      )!;
      expect(titles(visibleAdminSections(allowOnly('software_update:read')))).toContain(card.title);
      expect(titles(visibleAdminSections(allowOnly('db_backup:read')))).not.toContain(card.title);
    });
  });

  describe('alerts card (RETRO-H5, #609)', () => {
    it('appends the packaged card in Operations, on alerts:read, with no feature gate', () => {
      const operations = ADMIN_SECTIONS.find((section) => section.label === 'Operations')!;
      // Appended after the telemetry cards; Webhooks (RETRO-H4) then the organization data
      // export card (RETRO-H2) follow it.
      const index = operations.cards.findIndex((card) => card.path === '/admin/settings/alerts');
      expect(operations.cards[index - 1]?.path).toBe('/admin/settings/telemetry/dashboard');
      expect(operations.cards[index + 1]?.path).toBe('/admin/settings/webhooks');
      const last = operations.cards[index];
      expect([last.title, last.path, last.permission, last.feature]).toEqual([
        'Alerts',
        '/admin/settings/alerts',
        'alerts:read',
        undefined,
      ]);
    });

    it('is visible to an alerts:read holder and hidden otherwise', () => {
      const titles = (sections: ReturnType<typeof visibleAdminSections>) =>
        sections.flatMap((section) => section.cards.map((card) => card.title));
      expect(titles(visibleAdminSections(allowOnly('alerts:read')))).toEqual(['Alerts']);
      expect(titles(visibleAdminSections(allowOnly('telemetry:read')))).not.toContain('Alerts');
    });
  });

  describe('adminPageTitle', () => {
    it('returns null for a path outside /admin', () => {
      expect(adminPageTitle('/')).toBeNull();
      expect(adminPageTitle('/settings')).toBeNull();
      expect(adminPageTitle('/administrator')).toBeNull(); // not a segment match
    });

    it('returns the hub title for the hub path itself', () => {
      expect(adminPageTitle('/admin/settings')).toBe('Settings');
    });

    it('returns the hub title for bare /admin', () => {
      expect(adminPageTitle('/admin')).toBe('Settings');
    });

    it('resolves an exact card path to that card\'s title', () => {
      expect(adminPageTitle('/admin/settings/jobs')).toBe('Jobs');
    });

    it('longest-prefix-wins: a nested detail route resolves to the more specific card', () => {
      // /admin/settings/jobs/insights is a prefix-match for BOTH the "Job
      // Queue" card (/admin/settings/jobs) and an exact match for "Jobs
      // Insights" (/admin/settings/jobs/insights) — the longer path must win.
      expect(adminPageTitle('/admin/settings/jobs/insights')).toBe('Job Insights');
    });

    it('a path nested one level under "Jobs" (not "Insights") resolves to "Jobs"', () => {
      expect(adminPageTitle('/admin/settings/jobs/some-detail')).toBe('Jobs');
    });

    it('resolves a deeply-nested detail route to its parent card (Worker Nodes)', () => {
      expect(adminPageTitle('/admin/settings/workers/abc/backup')).toBe('Worker Nodes');
    });

    it('falls back to the hub title for an unknown /admin/* path', () => {
      expect(adminPageTitle('/admin/settings/nonexistent-page')).toBe('Settings');
    });
  });
});
