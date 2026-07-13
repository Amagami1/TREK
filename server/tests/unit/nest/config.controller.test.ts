import { describe, it, expect } from 'vitest';
import { ConfigController } from '../../../src/nest/config/config.controller';
import { INSTANCE_DEFAULTS } from '../../../src/config/instanceDefaults';

describe('ConfigController', () => {
  it('returns the validated non-sensitive instance defaults', () => {
    expect(new ConfigController().getConfig()).toEqual(INSTANCE_DEFAULTS);
  });
});
