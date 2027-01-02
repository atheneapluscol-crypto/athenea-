import { Module } from '@nestjs/common';
import { ApplicantsModule } from './modules/applicants/index.js';
import { AssistantModule } from './modules/assistant/index.js';
import { BackofficeModule } from './modules/backoffice/index.js';
import { CatalogModule } from './modules/catalog/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { ImagesModule, ImagesWatcher } from './modules/images/index.js';
import { ImportsModule, ImportsProcessor } from './modules/imports/index.js';
import { LiveModule } from './modules/live/index.js';
import { MediaModule } from './modules/media/index.js';
import { DaysCounter, OrdersModule } from './modules/orders/index.js';
import { ReferralsModule } from './modules/referrals/index.js';
import { SiteModule } from './modules/site/index.js';
import { SupportModule } from './modules/support/index.js';
import { TasksModule } from './modules/tasks/index.js';
import { TrainingModule } from './modules/training/index.js';
import { CleanupService } from './platform/cleanup.service.js';
import { ConfigModule, PlatformModule } from './platform/platform.module.js';
import { WarmerService } from './platform/warmer.service.js';

const CORE = [ConfigModule, PlatformModule];

@Module({ imports: [...CORE, IdentityModule, LiveModule, SiteModule, CatalogModule, ImportsModule, TrainingModule, TasksModule, OrdersModule, SupportModule, ApplicantsModule, ReferralsModule, MediaModule, AssistantModule, BackofficeModule] })
export class AppModule {}

/** Proceso aparte: una carga de miles de productos no le quita CPU a la web. */
@Module({ imports: [...CORE, ImportsModule, ImagesModule], providers: [ImportsProcessor, ImagesWatcher, DaysCounter, CleanupService, WarmerService] })
export class WorkerModule {}
