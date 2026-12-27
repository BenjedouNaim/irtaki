import { Module } from '@nestjs/common';
import { GroupsModule } from '../groups/groups.module';
import { IdentityModule } from '../identity/identity.module';
import { ProgressModule } from '../progress/progress.module';
import { GetDashboardUseCase } from './application/get-dashboard/get-dashboard.use-case';
import { DashboardController } from './presentation/dashboard.controller';

@Module({
  imports: [GroupsModule, IdentityModule, ProgressModule],
  controllers: [DashboardController],
  providers: [GetDashboardUseCase],
})
export class DashboardModule {}
