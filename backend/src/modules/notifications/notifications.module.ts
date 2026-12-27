import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DEVICE_TOKEN_REPOSITORY } from './domain/device-token.repository.interface';
import { DEVICE_TOKEN_SCOPE } from './domain/device-token-scope.interface';
import { NOTIFICATION_PREFERENCE_REPOSITORY } from './domain/notification-preference.repository.interface';
import { DeviceTokenTypeOrmEntity } from './infrastructure/device-token.typeorm-entity';
import { DeviceTokenRepository } from './infrastructure/device-token.repository';
import { DeviceTokenScope } from './infrastructure/device-token-scope';
import { NotificationPreferenceRepository } from './infrastructure/notification-preference.repository';
import { RegisterDeviceUseCase } from './application/register-device/register-device.use-case';
import { UnregisterDeviceUseCase } from './application/unregister-device/unregister-device.use-case';
import { GetNotificationPreferencesUseCase } from './application/get-notification-preferences/get-notification-preferences.use-case';
import { SetNotificationPreferenceUseCase } from './application/set-notification-preference/set-notification-preference.use-case';
import { OwnDeviceScopeGuard } from './presentation/guards/own-device-scope.guard';
import { NotificationsController } from './presentation/notifications.controller';
import { NOTIFICATION_LOG_REPOSITORY } from './domain/notification-log.repository.interface';
import { NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY } from './domain/notification-dispatch-context.repository.interface';
import { PUSH_SENDER } from './domain/push-sender.interface';
import { NotificationLogRepository } from './infrastructure/notification-log.repository';
import { NotificationDispatchContextRepository } from './infrastructure/notification-dispatch-context.repository';
import { FcmPushSender } from './infrastructure/fcm-push.sender';
import { NotificationService } from './application/dispatch/notification.service';
import { MembershipNotificationListener } from './application/listeners/membership-notification.listener';
@Module({
  imports: [TypeOrmModule.forFeature([DeviceTokenTypeOrmEntity])],
  controllers: [NotificationsController],
  providers: [
    {
      provide: DEVICE_TOKEN_REPOSITORY,
      useClass: DeviceTokenRepository,
    },
    DeviceTokenRepository,
    // F-NOT-02: own-scope resolution for DELETE /devices/{id} (API-049),
    // consumed by its route-specific ScopeGuard (SA §14, TS §15.2).
    {
      provide: DEVICE_TOKEN_SCOPE,
      useClass: DeviceTokenScope,
    },
    OwnDeviceScopeGuard,
    RegisterDeviceUseCase,
    UnregisterDeviceUseCase,
    // F-NOT-03/F-NOT-04: E-10 preference resolution for API-050/051.
    {
      provide: NOTIFICATION_PREFERENCE_REPOSITORY,
      useClass: NotificationPreferenceRepository,
    },
    GetNotificationPreferencesUseCase,
    SetNotificationPreferenceUseCase,
    // F-NOT-05: the SA §21 dispatch path — E-11 logging, the §22.3
    // re-check reads and the ADR-020 transport behind one service.
    {
      provide: NOTIFICATION_LOG_REPOSITORY,
      useClass: NotificationLogRepository,
    },
    {
      provide: NOTIFICATION_DISPATCH_CONTEXT_REPOSITORY,
      useClass: NotificationDispatchContextRepository,
    },
    {
      provide: PUSH_SENDER,
      useClass: FcmPushSender,
    },
    NotificationService,
    MembershipNotificationListener,
  ],
  exports: [DEVICE_TOKEN_REPOSITORY, DeviceTokenRepository],
})
export class NotificationsModule {}
