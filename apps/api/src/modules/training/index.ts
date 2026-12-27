import { Body, Controller, Delete, Get, Header, HttpCode, Module, Param, Post, Put } from '@nestjs/common';
import { CourseInput, LessonInput, LiveSessionCreate, LiveSessionInput, ReorderInput } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, JSON_TYPE, PUBLIC_CACHE, slugParam, uuid, zod } from '../../platform/http.js';
import { MediaModule } from '../media/index.js';
import { LiveService } from './live.service.js';
import { TrainingService } from './training.service.js';

@Controller('training')
class TrainingController {
  constructor(private readonly training: TrainingService) {}
  @Get('courses') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  courses() { return this.training.coursesJson(); }
  @Get('courses/:slug') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  course(@Param('slug', slugParam) slug: string) { return this.training.courseJson(slug); }
  @Get('lessons/:id') @Access('public') @Header('cache-control', 'private, no-store') lesson(@Param('id', uuid) id: string) { return this.training.lesson(id); }
}

@Controller('admin/training') @Access('admin')
class AdminTrainingController {
  constructor(private readonly training: TrainingService) {}
  @Get('courses') list() { return this.training.adminList(); }
  @Post('courses') create(@Body(zod(CourseInput)) body: z.output<typeof CourseInput>) { return this.training.createCourse(body); }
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
  @Put(':id') update(@Param('id', uuid) id: string, @Body(zod(LiveSessionInput)) body: z.output<typeof LiveSessionInput>) { return this.live.update(id, body); }
  @Delete(':id') @HttpCode(204) remove(@Param('id', uuid) id: string) { return this.live.remove(id); }
}

@Module({ imports: [MediaModule], controllers: [TrainingController, AdminTrainingController, LiveController, AdminLiveController], providers: [TrainingService, LiveService], exports: [TrainingService] })
export class TrainingModule {}
export { TrainingService };
