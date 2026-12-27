import { uuidv7 } from 'uuidv7';

export interface CreateGroupProps {
  id?: string;
  name: string;
  gender: 'Male' | 'Female';
  recitationDay: number;
  lifecycleState?: 'Active' | 'Archived';
  archivedAt?: Date | null;
  teacherId: string;
  createdBy: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * E-02 Group (DMS §7.1). Framework-free (TS §9).
 *
 * `recitationDay` and `gender` are `readonly` with no setter, so INV-05
 * ("a Group's `recitation_day` is immutable after creation", BR-12 / VR-25)
 * holds structurally in the domain, mirroring the DB-CHK-06 trigger that
 * enforces the same rule in the database.
 *
 */
export class Group {
  private readonly _id: string;
  private _name: string;
  private readonly _gender: 'Male' | 'Female';
  private readonly _recitationDay: number;
  private _lifecycleState: 'Active' | 'Archived';
  private _archivedAt: Date | null;
  private _teacherId: string;
  private readonly _createdBy: string;
  private readonly _createdAt: Date;
  private _updatedAt: Date;

  constructor(props: CreateGroupProps) {
    this._id = props.id ?? uuidv7();
    this._name = props.name.trim();
    this._gender = props.gender;
    this._recitationDay = props.recitationDay;
    this._lifecycleState = props.lifecycleState ?? 'Active';
    this._archivedAt = props.archivedAt ?? null;
    this._teacherId = props.teacherId;
    this._createdBy = props.createdBy;
    this._createdAt = props.createdAt ?? new Date();
    this._updatedAt = props.updatedAt ?? new Date();
  }

  get id(): string {
    return this._id;
  }

  get name(): string {
    return this._name;
  }

  get gender(): 'Male' | 'Female' {
    return this._gender;
  }

  get recitationDay(): number {
    return this._recitationDay;
  }

  get lifecycleState(): 'Active' | 'Archived' {
    return this._lifecycleState;
  }

  get archivedAt(): Date | null {
    return this._archivedAt;
  }

  get teacherId(): string {
    return this._teacherId;
  }

  get createdBy(): string {
    return this._createdBy;
  }

  get createdAt(): Date {
    return this._createdAt;
  }

  get updatedAt(): Date {
    return this._updatedAt;
  }
}
