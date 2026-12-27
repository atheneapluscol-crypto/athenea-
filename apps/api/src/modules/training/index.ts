import { Body, Controller, Delete, Get, Header, HttpCode, Module, Param, Post, Put } from '@nestjs/common';
import { CourseInput, LessonInput, ReorderInput, type SessionUser } from '@athenea/contracts';
import type { z } from 'zod';
import { Access, CurrentUser, JSON_TYPE, PUBLIC_CACHE, slugParam, uuid, zod } from '../../platform/http.js';
import { MediaModule } from '../media/index.js';
import { TrainingService } from './training.service.js';

@Controller('training')
class TrainingController {
  constructor(private readonly training: TrainingService) {}
  @Get('courses') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  courses() { return this.training.coursesJson(); }
  @Get('courses/:slug') @Access('public') @Header('content-type', JSON_TYPE) @Header('cache-control', PUBLIC_CACHE)
  course(@Param('slug', slugParam) slug: string) { return this.training.courseJson(slug); }
  @Get('progress') progress(@CurrentUser() user: SessionUser) { return this.training.progress(user.id); }
  @Get('lessons/:id') lesson(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string) { return this.training.lesson(user.id, id); }
  @Put('lessons/:id/completed') @HttpCode(204) complete(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string) { return this.training.setCompleted(user.id, id, true); }
  @Delete('lessons/:id/completed') @HttpCode(204) undo(@CurrentUser() user: SessionUser, @Param('id', uuid) id: string) { return this.training.setCompleted(user.id, id, false); }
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

@Module({ imports: [MediaModule], controllers: [TrainingController, AdminTrainingController], providers: [TrainingService] })
export class TrainingModule {}
