import type * as C from '@athenea/contracts';
import type * as W from '../../../web/src/lib/types.js';
import type { ApplicantsService } from '../../src/modules/applicants/applicants.service.js';
import type { CatalogWriteService } from '../../src/modules/catalog/index.js';
import type { ImportsService } from '../../src/modules/imports/index.js';
import type { OrdersService } from '../../src/modules/orders/index.js';
import type { ReferralsService } from '../../src/modules/referrals/referrals.service.js';
import type { TasksService } from '../../src/modules/tasks/index.js';
import type { LiveService } from '../../src/modules/training/live.service.js';
import type { ProgressService } from '../../src/modules/training/progress.service.js';
import type { TrainingService } from '../../src/modules/training/training.service.js';

/**
 * Lo que devuelve cada servicio, ya convertido a JSON, tiene que ser lo que la web dice recibir. No se ejecuta: lo revisa
 * `npm run typecheck`. Quitar un campo en la API que la web usa, o cambiarle el tipo, deja de compilar aquí.
 */
type Json<T> = T extends Date ? string : T extends bigint ? never : T extends (infer I)[] ? Json<I>[] : T extends object ? { [K in keyof T]: Json<T[K]> } : T;
type Sent<F> = F extends (...args: never[]) => infer R ? Json<Awaited<R>> : never;
/** Las columnas JSON vienen sin tipo de la base; quien las escribe ya las validó con el contrato. */
type Untyped<T, K extends string> = T extends (infer I)[] ? Untyped<I, K>[] : T extends object ? { [P in keyof T]: P extends K ? never : T[P] extends object[] ? Untyped<T[P], K> : T[P] } : T;
type Fits<Received, Given extends Received> = Given;

export type Checked = [
  Fits<W.Counted<W.ProductRow, W.PStatus>, Sent<CatalogWriteService['list']>>,
  Fits<W.ProductFull, Sent<CatalogWriteService['get']>>,
  Fits<W.Category[], Sent<CatalogWriteService['listCategories']>>,
  Fits<{ updated: number }, Sent<CatalogWriteService['patchMany']>>,
  Fits<W.Counted<W.Order, W.Period | 'ALL'>, Sent<OrdersService['list']>>,
  Fits<C.Top[], Sent<OrdersService['top']>>,
  Fits<C.Trend, Sent<OrdersService['trend']>>,
  Fits<C.OrderReceipt, Sent<OrdersService['create']>>,
  Fits<W.Counted<W.Applicant, W.RStatus>, Untyped<Sent<ApplicantsService['list']>, 'answers'>>,
  Fits<W.Counted<W.Referral, W.RStatus>, Sent<ReferralsService['list']>>,
  Fits<C.ReferralReceipt, Sent<ReferralsService['create']>>,
  Fits<W.Course[], Untyped<Sent<TrainingService['adminList']>, 'survey' | 'resources'>>,
  Fits<C.LessonContent, Sent<TrainingService['lesson']>>,
  Fits<C.AdminLiveSession[], Sent<LiveService['adminList']>>,
  Fits<C.TrainingStats, Sent<ProgressService['stats']>>,
  Fits<C.SurveyResults, Sent<ProgressService['results']>>,
  Fits<C.Task[], Sent<TasksService['list']>>,
  Fits<W.ImportJob, Untyped<Sent<ImportsService['get']>, 'summary' | 'errors'>>,
  Fits<W.ImportJob[], Untyped<Sent<ImportsService['list']>, 'summary'>>,
];
