import { uuidv7 } from 'uuidv7';
import {
  PROMOTION_TARGET_ROLES,
  PromotionTargetRole,
  UserRole,
} from './user-role.enum';
import {
  InvalidPromotionTargetRoleError,
  SourceRoleNotUserError,
} from './user.errors';

export interface CreateUserProps {
  id?: string;
  email: string;
  firebaseUid: string;
  role?: UserRole;
  fullName?: string | null;
  gender?: 'Male' | 'Female' | null;
  timezone: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export class User {
  private readonly _id: string;
  private _email: string;
  private _firebaseUid: string;
  private _role: UserRole;
  private _fullName: string | null;
  private _gender: 'Male' | 'Female' | null;
  private _timezone: string;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  constructor(props: CreateUserProps) {
    this._id = props.id ?? uuidv7();
    this._email = props.email.toLowerCase().trim();
    this._firebaseUid = props.firebaseUid;
    this._role = props.role ?? UserRole.User;
    this._fullName = props.fullName ?? null;
    this._gender = props.gender ?? null;
    this._timezone = props.timezone;
    this._createdAt = props.createdAt ?? new Date();
    this._updatedAt = props.updatedAt ?? new Date();
  }

  get id(): string {
    return this._id;
  }

  get email(): string {
    return this._email;
  }

  get firebaseUid(): string {
    return this._firebaseUid;
  }

  get role(): UserRole {
    return this._role;
  }

  get fullName(): string | null {
    return this._fullName;
  }

  get gender(): 'Male' | 'Female' | null {
    return this._gender;
  }

  get timezone(): string {
    return this._timezone;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  get updatedAt(): Date {
    return this._updatedAt;
  }

  updateTimezone(timezone: string): void {
    this._timezone = timezone;
    this._updatedAt = new Date();
  }

  /**
   * UC-17 — promote this account to Teacher or Assistant (BR-R03).
   *
   * The source role must be exactly `User`; every other role is rejected,
   * which is what makes demotion and role reassignment impossible through
   * this transition rather than merely unimplemented (SAS §26 EC-22).
   */
  promoteTo(role: PromotionTargetRole): void {
    if (this._role !== UserRole.User) {
      throw new SourceRoleNotUserError();
    }
    if (!PROMOTION_TARGET_ROLES.includes(role)) {
      throw new InvalidPromotionTargetRoleError();
    }
    this._role = role;
    this._updatedAt = new Date();
  }
}
