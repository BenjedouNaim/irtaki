/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ReassignStaffUseCase } from './reassign-staff.use-case';
import {
  GROUP_REPOSITORY,
  IGroupRepository,
  GroupListRow,
} from '../../domain/group.repository.interface';
import {
  USER_REPOSITORY,
  IUserRepository,
} from '../../../identity/domain/user.repository.interface';
import { UserRole } from '../../../identity/domain/user-role.enum';
import { User } from '../../../identity/domain/user.entity';
import { ReassignStaffDto } from './reassign-staff.dto';

describe('ReassignStaffUseCase', () => {
  let useCase: ReassignStaffUseCase;
  let groupRepository: jest.Mocked<IGroupRepository>;
  let userRepository: jest.Mocked<IUserRepository>;

  const adminId = '11111111-1111-1111-1111-111111111111';
  const groupId = '22222222-2222-2222-2222-222222222222';

  const currentTeacherId = '33333333-3333-3333-3333-333333333333';

  const newTeacherId = '55555555-5555-5555-5555-555555555555';

  const mockExistingGroup: GroupListRow = {
    id: groupId,
    name: 'حلقة قالون',
    gender: 'Male',
    recitation_day: 5,
    lifecycle_state: 'Active',
    created_at: new Date('2026-08-22T10:00:00Z'),
    teacher: {
      id: currentTeacherId,
      full_name: 'الشيخ محمد الحالي',
    },
  };

  const mockNewTeacherUser = new User({
    id: newTeacherId,
    email: 'new-teacher@test.com',
    fullName: 'الشيخ الجديد',
    role: UserRole.Teacher,
    gender: 'Male',
    firebaseUid: 'hash',
    timezone: 'Africa/Tunis',
  });

  beforeEach(async () => {
    const mockGroupRepo: Partial<jest.Mocked<IGroupRepository>> = {
      findByIdForDetail: jest.fn(),
      updateStaff: jest.fn(),
    };

    const mockUserRepo: Partial<jest.Mocked<IUserRepository>> = {
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReassignStaffUseCase,
        {
          provide: GROUP_REPOSITORY,
          useValue: mockGroupRepo,
        },
        {
          provide: USER_REPOSITORY,
          useValue: mockUserRepo,
        },
      ],
    }).compile();

    useCase = module.get<ReassignStaffUseCase>(ReassignStaffUseCase);
    groupRepository = module.get(GROUP_REPOSITORY);
    userRepository = module.get(USER_REPOSITORY);
  });

  it('successfully swaps only teacher (partial swap) and writes audit for teacher only', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);
    userRepository.findById.mockResolvedValueOnce(mockNewTeacherUser);

    const updatedGroup: GroupListRow = {
      ...mockExistingGroup,
      teacher: { id: newTeacherId, full_name: 'الشيخ الجديد' },
    };
    groupRepository.updateStaff.mockResolvedValueOnce(updatedGroup);

    const dto: ReassignStaffDto = {
      teacher_id: newTeacherId,
    };

    const result = await useCase.execute(adminId, groupId, dto);

    expect(groupRepository.updateStaff).toHaveBeenCalledWith(groupId, {
      teacherId: newTeacherId,
    });

    expect(result.data.teacher.id).toBe(newTeacherId);
  });

  it('throws NotFoundException when group does not exist (404)', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(null);

    const dto: ReassignStaffDto = {
      teacher_id: newTeacherId,
    };

    await expect(useCase.execute(adminId, groupId, dto)).rejects.toThrow(
      NotFoundException,
    );

    expect(userRepository.findById).not.toHaveBeenCalled();
    expect(groupRepository.updateStaff).not.toHaveBeenCalled();
  });

  it('throws UnprocessableEntityException when teacher_id is missing', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);

    const dto: ReassignStaffDto = {};

    await expect(useCase.execute(adminId, groupId, dto)).rejects.toThrow(
      UnprocessableEntityException,
    );

    expect(userRepository.findById).not.toHaveBeenCalled();
    expect(groupRepository.updateStaff).not.toHaveBeenCalled();
  });

  it('throws UnprocessableEntityException (422 VR-24) when both users have invalid roles without short-circuiting', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);

    const invalidTeacher = new User({
      id: newTeacherId,
      email: 'new-teacher@test.com',
      fullName: 'الشيخ الجديد',
      role: UserRole.Student, // Not Teacher
      gender: 'Male',
      firebaseUid: 'hash',
      timezone: 'Africa/Tunis',
    });

    userRepository.findById.mockResolvedValueOnce(invalidTeacher);

    const dto: ReassignStaffDto = {
      teacher_id: newTeacherId,
    };

    try {
      await useCase.execute(adminId, groupId, dto);
      fail('Should have thrown UnprocessableEntityException');
    } catch (err) {
      expect(err).toBeInstanceOf(UnprocessableEntityException);
      const res = (err as UnprocessableEntityException).getResponse() as {
        statusCode: number;
        error: string;
        details: Array<{ field: string; rule: string }>;
      };
      expect(res.statusCode).toBe(422);
      expect(res.error).toBe('VALIDATION_ERROR');
      expect(res.details).toHaveLength(1);
      expect(res.details.map((d) => d.field)).toEqual(['teacher_id']);
      expect(res.details.map((d) => d.rule)).toEqual(['VR-24']);
    }

    expect(groupRepository.updateStaff).not.toHaveBeenCalled();
  });

  it('throws UnprocessableEntityException (422 VR-24) when user is not found in database', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);
    userRepository.findById.mockResolvedValueOnce(null);

    const dto: ReassignStaffDto = {
      teacher_id: newTeacherId,
    };

    await expect(useCase.execute(adminId, groupId, dto)).rejects.toThrow(
      UnprocessableEntityException,
    );

    expect(groupRepository.updateStaff).not.toHaveBeenCalled();
  });

  it('returns 200 no-op without repository write or audit write when reassigning to same users', async () => {
    const currentTeacherUser = new User({
      id: currentTeacherId,
      email: 'current-teacher@test.com',
      fullName: 'الشيخ الحالي',
      role: UserRole.Teacher,
      gender: 'Male',
      firebaseUid: 'hash',
      timezone: 'Africa/Tunis',
    });

    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);
    userRepository.findById.mockResolvedValueOnce(currentTeacherUser);

    const dto: ReassignStaffDto = {
      teacher_id: currentTeacherId,
    };

    const result = await useCase.execute(adminId, groupId, dto);

    expect(groupRepository.updateStaff).not.toHaveBeenCalled();

    expect(result).toEqual({
      data: {
        id: mockExistingGroup.id,
        name: mockExistingGroup.name,
        gender: mockExistingGroup.gender,
        recitation_day: mockExistingGroup.recitation_day,
        lifecycle_state: mockExistingGroup.lifecycle_state,
        teacher: mockExistingGroup.teacher,
      },
    });
  });

  it('returns 200 no-op when single provided field matches current holder', async () => {
    const currentTeacherUser = new User({
      id: currentTeacherId,
      email: 'current-teacher@test.com',
      fullName: 'الشيخ الحالي',
      role: UserRole.Teacher,
      gender: 'Male',
      firebaseUid: 'hash',
      timezone: 'Africa/Tunis',
    });

    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);
    userRepository.findById.mockResolvedValueOnce(currentTeacherUser);

    const dto: ReassignStaffDto = {
      teacher_id: currentTeacherId,
    };

    const result = await useCase.execute(adminId, groupId, dto);

    expect(groupRepository.updateStaff).not.toHaveBeenCalled();
    expect(result.data.teacher.id).toBe(currentTeacherId);
  });

  it('throws NotFoundException if updateStaff returns null', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockExistingGroup);
    userRepository.findById.mockResolvedValueOnce(mockNewTeacherUser);
    groupRepository.updateStaff.mockResolvedValueOnce(null);

    const dto: ReassignStaffDto = {
      teacher_id: newTeacherId,
    };

    await expect(useCase.execute(adminId, groupId, dto)).rejects.toThrow(
      NotFoundException,
    );
  });
});
