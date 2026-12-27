import { uuidv7 } from 'uuidv7';
import {
  PROMOTION_TARGET_ROLES,
  SUPERVISOR_SCOPES,
  SupervisorScope,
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
  supervisorScope?: SupervisorScope | null;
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
  private _supervisorScope: SupervisorScope | null;
  get supervisorScope() {
    return this._supervisorScope;
  }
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
    this._supervisorScope = props.supervisorScope ?? null;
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

  // Student and Teacher share one exclusive slot. Supervision is additive.
  promoteTo(role: PromotionTargetRole, scope?: SupervisorScope): void {
    if (!PROMOTION_TARGET_ROLES.includes(role))
      throw new InvalidPromotionTargetRoleError();
    if (role === UserRole.Supervisor) {
      if (this._supervisorScope || this._role === UserRole.Supervisor)
        throw new SourceRoleNotUserError();
      if (!scope || !SUPERVISOR_SCOPES.includes(scope))
        throw new InvalidPromotionTargetRoleError();
      this._supervisorScope = scope;
      if (this._role === UserRole.User) this._role = role;
    } else {
      if (
        this._role !== UserRole.User &&
        !(this._role === UserRole.Supervisor && this._supervisorScope)
      )
        throw new SourceRoleNotUserError();
      if (scope !== undefined) throw new InvalidPromotionTargetRoleError();
      this._role = role;
    }
    this._updatedAt = new Date();
  }
}
