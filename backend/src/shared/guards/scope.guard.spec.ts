import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { ScopeGuard } from './scope.guard';

describe('Supervisor scope', () => {
  const query = jest.fn();
  const guard = new ScopeGuard(
    { get: () => 'group' } as unknown as Reflector,
    { query } as unknown as DataSource,
  );
  const id = '11111111-1111-4111-8111-111111111111';
  function context(scope?: string) {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          user: { role: 'Supervisor', supervisorScope: scope },
          params: { id },
        }),
      }),
      getHandler: () => () => {},
    } as unknown as ExecutionContext;
  }
  it('rejects absent or unknown scopes', async () => {
    await expect(guard.canActivate(context())).rejects.toThrow(
      ForbiddenException,
    );
    await expect(guard.canActivate(context('All'))).rejects.toThrow(
      ForbiddenException,
    );
  });
  it('requires a matching group for a gender-scoped supervisor', async () => {
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id }]);
    await expect(guard.canActivate(context('Male'))).rejects.toThrow(
      ForbiddenException,
    );
    expect(query).toHaveBeenCalledWith(expect.any(String), [id, 'Male']);
    await expect(guard.canActivate(context('Female'))).resolves.toBe(true);
  });
});
