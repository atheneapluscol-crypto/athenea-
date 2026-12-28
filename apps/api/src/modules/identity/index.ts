import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard.js';
import { AuthService } from './auth.service.js';
import { AuthController } from './identity.controller.js';
import { PeopleController } from './people.controller.js';

@Module({
  controllers: [AuthController, PeopleController],
  providers: [AuthService, { provide: APP_GUARD, useClass: AccessGuard }],
  exports: [AuthService],
})
export class IdentityModule {}
export { addPerson, giveCode, hashCode } from './access-code.js';
export { SESSION_COOKIE } from './access.guard.js';
export { AuthService } from './auth.service.js';
