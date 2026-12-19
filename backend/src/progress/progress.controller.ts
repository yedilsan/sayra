import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Lang } from '@prisma/client';
import { ApiBearerAuth } from '@nestjs/swagger';
import type { JwtPayload } from '../auth/types/jwt-payload.type';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { DailyLessonDto } from './dto/daily-lesson.dto';
import { SoundCheckDto } from './dto/sound-check.dto';
import { SoundLadderRunDto } from './dto/sound-ladder-run.dto';
import { ProgressService } from './progress.service';

@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('progress')
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Get(':childId')
  getSummary(
    @Param('childId') childId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.getSummary(user.userId, childId);
  }

  @Get(':childId/sessions')
  getSessions(
    @Param('childId') childId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.getSessions(user.userId, childId);
  }

  @Get(':childId/sound-ladder')
  getSoundLadders(
    @Param('childId') childId: string,
    @Query('language', new ParseEnumPipe(Lang)) language: Lang,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.getSoundLadders(user.userId, childId, language);
  }

  @Post(':childId/sound-ladder')
  recordSoundLadderRun(
    @Param('childId') childId: string,
    @Body() run: SoundLadderRunDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.recordSoundLadderRun(user.userId, childId, run);
  }

  @Get(':childId/sound-checks')
  getSoundChecks(
    @Param('childId') childId: string,
    @Query('language', new ParseEnumPipe(Lang)) language: Lang,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.getSoundChecks(user.userId, childId, language);
  }

  @Post(':childId/sound-checks')
  recordSoundCheck(
    @Param('childId') childId: string,
    @Body() check: SoundCheckDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.recordSoundCheck(user.userId, childId, check);
  }

  @Get(':childId/daily-lessons')
  getDailyLessons(
    @Param('childId') childId: string,
    @Query('language', new ParseEnumPipe(Lang)) language: Lang,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.getDailyLessons(user.userId, childId, language);
  }

  @Post(':childId/daily-lessons')
  recordDailyLesson(
    @Param('childId') childId: string,
    @Body() lesson: DailyLessonDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.progressService.recordDailyLesson(user.userId, childId, lesson);
  }
}
