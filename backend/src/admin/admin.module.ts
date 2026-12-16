import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  controllers: [AdminController, UploadsController],
  providers: [
    AdminService,
    {
      provide: UploadsService,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => new UploadsService(config),
    },
  ],
})
export class AdminModule implements OnModuleInit {
  constructor(private readonly uploadsService: UploadsService) {}

  onModuleInit() {
    this.uploadsService.warnIfDisabled();
  }
}
