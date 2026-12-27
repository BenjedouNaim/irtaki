import type { SupervisorScope } from '../domain/user-role.enum';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('users')
export class UserTypeOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index('DB-UQ-01', { unique: true })
  @Column({ type: 'varchar' })
  email!: string;

  @Index('uq_users_firebase_uid', { unique: true })
  @Column({ name: 'firebase_uid', type: 'varchar' })
  firebaseUid!: string;

  @Column({
    type: 'varchar',
    default: 'User',
  })
  role!: string;
  @Column({ name: 'supervisor_scope', type: 'varchar', nullable: true })
  supervisorScope!: SupervisorScope | null;

  @Column({ name: 'full_name', type: 'varchar', nullable: true })
  fullName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  gender!: string | null;

  @Column({ type: 'varchar' })
  timezone!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
