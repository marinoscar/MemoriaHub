// =============================================================================
// The software update slice's composition (issue #741)
// =============================================================================
//
// `/api/admin/software-update` (`software_update:read|write`), the
// `software_update.prepare` and `software_update.reconcile` job types and the
// minute reconcile task, from `@marinoscar/platform-api/software-update`. The
// API only records a signed request in the spool and verifies the result; the
// host runner (`memoriahub deploy runner`, installed by `memoriahub deploy
// install|update`) does the work on the host. The spool directory and the
// shared secret come from `UPDATE_SPOOL_DIR` and `UPDATE_RUNNER_SECRET`
// (compose wiring written by the CLI); without them the page reports the runner
// as not installed. The queue is global (`jobsModule`), so it is not imported.
// =============================================================================

import { CLI_NAME } from '@app/shared';
import { SoftwareUpdateModule } from '@marinoscar/platform-api/software-update';

import { SoftwareUpdateHostModule } from './software-update-host.module';

export const softwareUpdateModule = SoftwareUpdateModule.forRoot({
  cliName: CLI_NAME,
  imports: [SoftwareUpdateHostModule],
});
