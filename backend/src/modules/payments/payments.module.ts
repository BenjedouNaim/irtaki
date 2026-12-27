import { GROUP_PAYMENT_SCOPE } from './domain/group-payment-scope.interface';
import { GroupPaymentScope } from './infrastructure/group-payment-scope';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PAYMENT_REPOSITORY } from './domain/payment.repository.interface';
import { PaymentRecordTypeOrmEntity } from './infrastructure/payment-record.typeorm-entity';
import { PaymentRepository } from './infrastructure/payment.repository';
import { GetGroupPaymentLedgerUseCase } from './application/get-group-payment-ledger/get-group-payment-ledger.use-case';
import { GetOwnPaymentLedgerUseCase } from './application/get-own-payment-ledger/get-own-payment-ledger.use-case';
import { RecordPaymentCycleUseCase } from './application/record-payment-cycle/record-payment-cycle.use-case';

/** Deferred ledger services. No payment routes are exposed. */
@Module({
  imports: [TypeOrmModule.forFeature([PaymentRecordTypeOrmEntity])],
  providers: [
    { provide: GROUP_PAYMENT_SCOPE, useClass: GroupPaymentScope },
    {
      provide: PAYMENT_REPOSITORY,
      useClass: PaymentRepository,
    },
    PaymentRepository,
    GetOwnPaymentLedgerUseCase,
    GetGroupPaymentLedgerUseCase,
    RecordPaymentCycleUseCase,
  ],
  exports: [
    PAYMENT_REPOSITORY,
    PaymentRepository,
    GetOwnPaymentLedgerUseCase,
    GetGroupPaymentLedgerUseCase,
    RecordPaymentCycleUseCase,
  ],
})
export class PaymentsModule {}
