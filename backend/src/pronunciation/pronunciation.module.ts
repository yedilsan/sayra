import { Module } from '@nestjs/common';
import { ChildrenModule } from '../children/children.module';
import { PronunciationController } from './pronunciation.controller';
import { PhoneServiceClient } from './phone-service.client';
import { PronunciationWordsService } from './pronunciation-words.service';
import { PronunciationService } from './pronunciation.service';

@Module({
  imports: [ChildrenModule],
  controllers: [PronunciationController],
  providers: [
    PronunciationService,
    PronunciationWordsService,
    PhoneServiceClient,
  ],
})
export class PronunciationModule {}
