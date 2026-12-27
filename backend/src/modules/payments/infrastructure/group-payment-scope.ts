import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { IGroupPaymentScope } from '../domain/group-payment-scope.interface';

@Injectable()
export class GroupPaymentScope implements IGroupPaymentScope {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async groupExists(groupId: string): Promise<boolean> {
    const rows = await this.dataSource.query<Array<{ ok: number }>>(
      `SELECT 1 AS ok
         FROM groups g
        WHERE g.id = $1
        LIMIT 1`,
      [groupId],
    );
    return Array.isArray(rows) && rows.length > 0;
  }
}
