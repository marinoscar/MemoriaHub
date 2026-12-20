// =============================================================================
// Host port of the software-update slice (issue #741)
// =============================================================================
//
// One optional port: the backup taken before an update ("Back up first").
// It is bound to the db-backup slice's ready binding, which starts a manual
// backup through the same runner `POST /api/admin/db-backup/runs` uses.
// `dbBackupModule` (RETRO-D4) is imported for `DatabaseBackupRunnerService`,
// which it exports; the settings and `PLATFORM_PRISMA` it also needs are global.
// =============================================================================

import { Module } from '@nestjs/common';
import { DbBackupSoftwareUpdateBackup } from '@marinoscar/platform-api/db-backup';
import { SOFTWARE_UPDATE_BACKUP } from '@marinoscar/platform-api/software-update';

import { dbBackupModule } from '../db-backup/db-backup.config';

const BACKUP_BINDING = { provide: SOFTWARE_UPDATE_BACKUP, useExisting: DbBackupSoftwareUpdateBackup };

/** Binds `SOFTWARE_UPDATE_BACKUP` to the database backup slice. */
@Module({
  imports: [dbBackupModule],
  providers: [DbBackupSoftwareUpdateBackup, BACKUP_BINDING],
  exports: [SOFTWARE_UPDATE_BACKUP],
})
export class SoftwareUpdateHostModule {}
