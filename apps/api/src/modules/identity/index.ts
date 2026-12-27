import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './identity.controller.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AccessGuard }],
})
export class IdentityModule {}
export { accessLink } from './access-link.js';
export { hashPassword } from './password.js';
