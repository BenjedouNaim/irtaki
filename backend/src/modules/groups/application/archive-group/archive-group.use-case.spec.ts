/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ArchiveGroupUseCase } from './archive-group.use-case';
import {
  GROUP_REPOSITORY,
  IGroupRepository,
  GroupListRow,
} from '../../domain/group.repository.interface';

describe('ArchiveGroupUseCase', () => {
  let useCase: ArchiveGroupUseCase;
  let groupRepository: jest.Mocked<IGroupRepository>;

  const adminId = '11111111-1111-1111-1111-111111111111';
  const groupId = '44444444-4444-4444-4444-444444444444';

  const mockActiveGroup: GroupListRow = {
    id: groupId,
    name: 'حلقة قالون',
    gender: 'Male',
    recitation_day: 5,
    lifecycle_state: 'Active',
    created_at: new Date('2026-08-22T10:00:00Z'),
    teacher: {
      id: '22222222-2222-2222-2222-222222222222',
      full_name: 'الشيخ محمد',
    },
  };

  const mockArchivedGroup: GroupListRow = {
    ...mockActiveGroup,
    lifecycle_state: 'Archived',
  };

  beforeEach(async () => {
    const mockGroupRepo: Partial<jest.Mocked<IGroupRepository>> = {
      findByIdForDetail: jest.fn(),
      archive: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ArchiveGroupUseCase,
        {
          provide: GROUP_REPOSITORY,
          useValue: mockGroupRepo,
        },
      ],
    }).compile();

    useCase = module.get<ArchiveGroupUseCase>(ArchiveGroupUseCase);
    groupRepository = module.get(GROUP_REPOSITORY);
  });

  it('throws NotFoundException when group does not exist', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(null);

    await expect(useCase.execute(adminId, groupId)).rejects.toThrow(
      NotFoundException,
    );
    expect(groupRepository.findByIdForDetail).toHaveBeenCalledWith(groupId);
    expect(groupRepository.archive).not.toHaveBeenCalled();
  });

  it('returns current state without updating or emitting event when group is already Archived (BR-42 no-op)', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockArchivedGroup);

    const result = await useCase.execute(adminId, groupId);

    expect(groupRepository.findByIdForDetail).toHaveBeenCalledWith(groupId);
    expect(groupRepository.archive).not.toHaveBeenCalled();
    expect(result.data.lifecycle_state).toBe('Archived');
    expect(result.data.id).toBe(groupId);
  });

  it('successfully archives an Active group, and returns updated DTO', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockActiveGroup);
    groupRepository.archive.mockResolvedValueOnce({
      changed: true,
      group: mockArchivedGroup,
    });

    const result = await useCase.execute(adminId, groupId);

    expect(groupRepository.findByIdForDetail).toHaveBeenCalledWith(groupId);
    expect(groupRepository.archive).toHaveBeenCalledWith(
      groupId,
      expect.any(Date),
    );
    expect(result.data.lifecycle_state).toBe('Archived');
    expect(result.data.name).toBe('حلقة قالون');
  });

  it('emits nothing when a concurrent Supervisor won the guarded UPDATE (BR-42 no-op)', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockActiveGroup);
    groupRepository.archive.mockResolvedValueOnce({
      changed: false,
      group: mockArchivedGroup,
    });

    const result = await useCase.execute(adminId, groupId);

    expect(result.data.lifecycle_state).toBe('Archived');
  });

  it('throws NotFoundException when the group vanished before the archival transaction', async () => {
    groupRepository.findByIdForDetail.mockResolvedValueOnce(mockActiveGroup);
    groupRepository.archive.mockResolvedValueOnce({
      changed: false,
      group: null,
    });

    await expect(useCase.execute(adminId, groupId)).rejects.toThrow(
      NotFoundException,
    );
  });
});
