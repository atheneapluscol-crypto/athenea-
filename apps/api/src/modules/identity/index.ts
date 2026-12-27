import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { SiteModule } from '../site/index.js';
import { AccessGuard } from './access.guard.js';
import { AuthService } from './auth.service.js';
import { AdminUsersController, AuthController } from './identity.controller.js';

@Module({
  imports: [SiteModule],
  controllers: [AuthController, AdminUsersController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AccessGuard }],
})
export class IdentityModule {}
export { hashPassword } from './password.js';
