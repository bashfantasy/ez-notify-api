import { Global, Module } from '@nestjs/common';
import { EncryptionService } from '../common/crypto/encryption.service.js';
import { SettingsService } from './settings.service.js';
import { SettingsController } from './settings.controller.js';
import { PublicBootstrapController } from './public-bootstrap.controller.js';

@Global()
@Module({
  controllers: [SettingsController, PublicBootstrapController],
  providers: [EncryptionService, SettingsService],
  exports: [EncryptionService, SettingsService],
})
export class SettingsModule {}
