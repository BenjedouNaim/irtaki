import {
  listGroups,
  getGroupDetail,
  updateGroupName,
  ListGroupsResponse,
  GroupDetailResponse,
} from '../groups.client';
import { apiClient } from '../client';

jest.mock('../client', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
  },
}));

describe('groups.client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should call apiClient.get with /groups', async () => {
    const mockResponse: ListGroupsResponse = {
      data: [
        {
          id: 'group-1',
          name: 'حلقة قالون',
          gender: 'Male',
          recitation_day: 3,

          lifecycle_state: 'Active',
          teacher: { id: 'teacher-1', full_name: 'أستاذ أحمد' },
        },
      ],
    };

    (apiClient.get as jest.Mock).mockResolvedValue(mockResponse);

    const result = await listGroups();

    expect(apiClient.get).toHaveBeenCalledWith('/groups');
    expect(result).toEqual(mockResponse);
  });

  it('should call apiClient.get with /groups/:id', async () => {
    const mockResponse: GroupDetailResponse = {
      data: {
        id: 'group-1',
        name: 'حلقة قالون',
        gender: 'Male',
        recitation_day: 3,

        lifecycle_state: 'Active',
        teacher: { id: 'teacher-1', full_name: 'أستاذ أحمد' },
      },
    };

    (apiClient.get as jest.Mock).mockResolvedValue(mockResponse);

    const result = await getGroupDetail('group-1');

    expect(apiClient.get).toHaveBeenCalledWith('/groups/group-1');
    expect(result).toEqual(mockResponse);
  });

  it('should call apiClient.patch with /groups/:id and payload for updateGroupName', async () => {
    const mockResponse: GroupDetailResponse = {
      data: {
        id: 'group-1',
        name: 'حلقة قالون الجديدة',
        gender: 'Male',
        recitation_day: 3,

        lifecycle_state: 'Active',
        teacher: { id: 'teacher-1', full_name: 'أستاذ أحمد' },
      },
    };

    (apiClient.patch as jest.Mock).mockResolvedValue(mockResponse);

    const result = await updateGroupName('group-1', {
      name: 'حلقة قالون الجديدة',
    });

    expect(apiClient.patch).toHaveBeenCalledWith('/groups/group-1', {
      name: 'حلقة قالون الجديدة',
    });
    expect(result).toEqual(mockResponse);
  });
});
