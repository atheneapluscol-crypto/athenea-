import { Body, Controller, Delete, Get, Header, HttpCode, Module, Param, Post, Put, Query } from '@nestjs/common';
import { RouteConfig } from '@nestjs/platform-fastify';
import { CourseInput, LessonInput, LiveSessionCreate, LiveSessionRemove, LiveSessionUpdate, ReorderInput, SurveyAnswer, VisitInput } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, JSON_TYPE, PUBLIC_CACHE, slugParam, uuid, zod } from '../../platform/http.js';
import { MediaModule } from '../media/index.js';
import { LiveService } from './live.service.js';
import { ProgressService } from './progress.service.js';
import { TrainingService } from './training.service.js';

/** Varias personas pueden salir por la misma dirección: alcanza para una sala entera, no para inflar las cifras. */
const CROWD = { rateLimit: { max: 120, timeWindow: '1 minute' } };

@Controller('training')
class TrainingController {
  constructor(private readonly training: TrainingService, private readonly progress: ProgressService) {}
  @Get('courses') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  courses() { return this.training.coursesJson(); }
  @Get('courses/:slug') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  course(@Param('slug', slugParam) slug: string) { return this.training.courseJson(slug); }
  @Get('lessons/:id') @Access('public') @Header('cache-control', 'private, no-store') lesson(@Param('id', uuid) id: string) { return this.training.lesson(id); }
  @Post('lessons/:id/visit') @Access('public') @RouteConfig(CROWD) @HttpCode(204)
  visit(@Param('id', uuid) id: string, @Body(zod(VisitInput)) body: z.output<typeof VisitInput>) { return this.progress.visit(id, body); }
  @Post('courses/:id/survey') @Access('public') @RouteConfig(CROWD) @HttpCode(204)
  answer(@Param('id', uuid) id: string, @Body(zod(SurveyAnswer)) body: z.output<typeof SurveyAnswer>) { return this.progress.answer(id, body); }
}

@Controller('admin/training') @Access('admin')
class AdminTrainingController {
  constructor(private readonly training: TrainingService, private readonly progress: ProgressService) {}
  @Get('stats') stats() { return this.progress.stats(); }
  @Get('courses/:id/survey') survey(@Param('id', uuid) id: string) { return this.progress.results(id); }
  @Get('courses') list() { return this.training.adminList(); }
  @Post('courses') create(@Body(zod(CourseInput)) body: z.output<typeof CourseInput>) { return this.training.createCourse(body); }
  @Put('courses/order') @HttpCode(204) order(@Body(zod(ReorderInput)) body: z.output<typeof ReorderInput>) { return this.training.reorderCourses(body.ids); }
  @Put('courses/:id') update(@Param('id', uuid) id: string, @Body(zod(CourseInput)) body: z.output<typeof CourseInput>) { return this.training.updateCourse(id, body); }
  @Delete('courses/:id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.training.removeCourse(id); }
  @Post('courses/:id/lessons') addLesson(@Param('id', uuid) id: string, @Body(zod(LessonInput)) body: z.output<typeof LessonInput>) { return this.training.addLesson(id, body); }
  @Put('courses/:id/lessons/order') @HttpCode(204) reorder(@Param('id', uuid) id: string, @Body(zod(ReorderInput)) body: z.output<typeof ReorderInput>) { return this.training.reorderLessons(id, body.ids); }
  @Put('lessons/:id') updateLesson(@Param('id', uuid) id: string, @Body(zod(LessonInput)) body: z.output<typeof LessonInput>) { return this.training.updateLesson(id, body); }
  @Delete('lessons/:id') @HttpCode(204) removeLesson(@Param('id', uuid) id: string) { return this.training.removeLesson(id); }
}

@Controller('training/live') @Access('public')
class LiveController {
  constructor(private readonly live: LiveService) {}
  @Get() @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE) list() { return this.live.listJson(); }
}

@Controller('admin/training/live') @Access('admin')
class AdminLiveController {
  constructor(private readonly live: LiveService) {}
  @Get() list() { return this.live.adminList(); }
  @Post() create(@Body(zod(LiveSessionCreate)) body: z.output<typeof LiveSessionCreate>) { return this.live.create(body); }
  @Put(':id') update(@Param('id', uuid) id: string, @Body(zod(LiveSessionUpdate)) body: z.output<typeof LiveSessionUpdate>) { return this.live.update(id, body); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', uuid) id: string, @Query(zod(LiveSessionRemove)) query: z.output<typeof LiveSessionRemove>) { return this.live.remove(id, query.following); }
}

@Module({ imports: [MediaModule], controllers: [TrainingController, AdminTrainingController, LiveController, AdminLiveController], providers: [TrainingService, ProgressService, LiveService], exports: [TrainingService, ProgressService] })
export class TrainingModule {}
export { TrainingService, ProgressService };
