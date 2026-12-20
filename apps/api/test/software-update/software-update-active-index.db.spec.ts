/**
 * Real-Postgres tier (#741): the database is the single-active-update arbiter.
 *
 * `software_update_runs_active_uniq_idx` is a PARTIAL UNIQUE index on the constant
 * expression `(true)`, restricted to the active statuses. It exists only in the SQL of
 * the platform migration `0044_add_software_update_runs` (installed here as
 * `20261220134629_add_software_update_runs`), so nothing in the Prisma schema proves it
 * is applied. Also proves the two foreign keys are SetNull: deleting the requesting
 * user keeps the run (deployment history, `user-data.manifest.ts`).
 *
 * Needs a migrated database (`npm run prisma:migrate`); skips when none is reachable.
 */
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { buildDatabaseUrl } from '../../src/config/database-url.util';
import { isDatabaseReachable } from '../helpers/db-probe.helper';

const describeMaybeDb = isDatabaseReachable() ? describe : describe.skip;

const INDEX_NAME = 'software_update_runs_active_uniq_idx';

describeMaybeDb('software_update_runs single-active index (DB_GATED: real PostgreSQL)', () => {
  let a: PrismaClient;
  let b: PrismaClient;

  /** Every row this suite creates carries the marker in `credentialKind`. */
  const MARKER = `test.software-update-index.${process.pid}`;
  const row = (status: string) => ({ status, credentialKind: MARKER });

  const newClient = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: buildDatabaseUrl() }) });

  const cleanup = async (): Promise<void> => {
    await a?.softwareUpdateRun.deleteMany({ where: { credentialKind: MARKER } });
  };

  beforeAll(async () => {
    a = newClient();
    b = newClient();
    await Promise.all([a.$connect(), b.$connect()]);
  });

  afterEach(cleanup);

  afterAll(async () => {
    await cleanup();
    await Promise.all([a?.$disconnect(), b?.$disconnect()]);
  });

  it('is applied as a UNIQUE partial expression index over the active statuses', async () => {
    const rows = await a.$queryRaw<Array<{ indexdef: string }>>`
      SELECT indexdef FROM pg_indexes
      WHERE tablename = 'software_update_runs' AND indexname = ${INDEX_NAME}
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0].indexdef).toContain('UNIQUE INDEX');
    for (const status of ['queued', 'backing_up', 'handed_off', 'running']) {
      expect(rows[0].indexdef).toContain(status);
    }
  });

  it.each([
    ['queued', 'running'],
    ['backing_up', 'queued'],
    ['handed_off', 'handed_off'],
    ['running', 'backing_up'],
  ])('refuses a %s run while a %s run is active', async (first, second) => {
    await a.softwareUpdateRun.create({ data: row(first) });
    await expect(b.softwareUpdateRun.create({ data: row(second) })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('does not let finished runs block a new active one', async () => {
    await a.softwareUpdateRun.create({ data: row('succeeded') });
    await a.softwareUpdateRun.create({ data: row('failed') });
    await expect(b.softwareUpdateRun.create({ data: row('queued') })).resolves.toMatchObject({ status: 'queued' });
  });

  it('keeps the run when the requesting user is deleted (SetNull)', async () => {
    const user = await a.user.create({ data: { email: `software-update-${process.pid}@example.test` } });
    const run = await a.softwareUpdateRun.create({ data: { ...row('succeeded'), requestedById: user.id } });
    await a.user.delete({ where: { id: user.id } });
    await expect(a.softwareUpdateRun.findUnique({ where: { id: run.id } })).resolves.toMatchObject({
      requestedById: null,
    });
  });
});
