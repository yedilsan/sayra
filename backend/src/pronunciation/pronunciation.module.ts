import { Module } from '@nestjs/common';
import { ChildrenModule } from '../children/children.module';
import { PronunciationController } from './pronunciation.controller';
import { PhoneServiceClient } from './phone-service.client';
import { PronunciationService } from './pronunciation.service';

@Module({
  imports: [ChildrenModule],
  controllers: [PronunciationController],
  providers: [PronunciationService, PhoneServiceClient],
})
export class PronunciationModule {}
