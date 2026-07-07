import { Test, TestingModule } from '@nestjs/testing';
import { LogStateService } from './log-state.service';
import { LogStatus } from '@prisma/client';

describe('LogStateService (Finite State Machine)', () => {
  let service: LogStateService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [LogStateService],
    }).compile();
    service = module.get<LogStateService>(LogStateService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('isValidTransition() Matrix', () => {
    (it('should allow valid forward progression (QUEUED -> SENT'),
      () => {
        const isValid = service.isValidTransitions(
          LogStatus.QUEUED,
          LogStatus.SENT,
        );
        expect(isValid).toBe(true);
      });

    it('should allow valid failure paths (SENT ──► FAILED)', () => {
      const isValid = service.isValidTransitions(
        LogStatus.SENT,
        LogStatus.FAILED,
      );
      expect(isValid).toBe(true);
    });

    it('should block backward regression (DELIVERED ──► QUEUED)', () => {
      const isValid = service.isValidTransitions(
        LogStatus.DELIVERED,
        LogStatus.QUEUED,
      );
      expect(isValid).toBe(false);
    });

    it('should block illegal state jumps (QUEUED ──► CLICKED)', () => {
      const isValid = service.isValidTransitions(
        LogStatus.QUEUED,
        LogStatus.CLICKED,
      );
      expect(isValid).toBe(false);
    });

    it('should block terminal states from changing (UNSUBSCRIBED ──► DELIVERED)', () => {
      const isValid = service.isValidTransitions(
        LogStatus.UNSUBSCRIBED,
        LogStatus.DELIVERED,
      );
      expect(isValid).toBe(false);
    });
  });
});
