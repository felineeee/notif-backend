import { TwilioWebhookGuard } from './twilio-webhook.guard';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { after } from 'node:test';
import * as twilio from 'twilio';
import { validateRequest } from 'twilio/lib/webhooks/webhooks';

jest.mock('twilio', () => ({
  validateRequest: jest.fn(),
}));

describe('TwilioWebhookGuard (Security)', () => {
  let guard: TwilioWebhookGuard;

  beforeEach(() => {
    guard = new TwilioWebhookGuard();
    jest.clearAllMocks();
  });

  const createMockContext = (
    headers: Record<string, string>,
    body: any = {},
  ): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers,
          body,
          protocol: 'http',
          get: (key: string) => (key === 'host' ? 'localhost:3000' : undefined),
          originalUrl: '/v1/webhooks/twilio',
        }),
      }),
    } as unknown as ExecutionContext;
  };

  describe('canActivate() validation', () => {
    it('should throw UnauthorizedException if the signature header is missing entirely', async () => {
      const context = createMockContext({});

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow(
        'Missing X-Twilio-Signature',
      );
    });

    it('should throw UnauthorizedException if the cryptographic signature is invalid', async () => {
      const context = createMockContext({
        'x-twilio-signature': 'fake_signature_123',
      });

      (twilio.validateRequest as jest.Mock).mockReturnValue(false);

      try {
        await guard.canActivate(context);
        fail('Guard should have thrown an exception');
      } catch (error) {
        expect(error).toBeInstanceOf(UnauthorizedException);
        expect((error as Error).message).toContain('Signature mismatch');
      }

      expect(twilio.validateRequest).toHaveBeenCalledTimes(1);
    });

    it('should return true(allow access) if the signature is mathematically valid', async () => {
      const context = createMockContext(
        {
          'x-twilio-signature': 'valid_signature_xyz',
        },
        { SmsStatus: 'delivered' },
      );

      (twilio.validateRequest as jest.Mock).mockReturnValue(true);

      const result = await guard.canActivate(context);

      expect(result).toBe(true);

      const calledArgumentsArray = (twilio.validateRequest as jest.Mock).mock
        .calls[0];
      expect(calledArgumentsArray[1]).toBe('valid_signature_xyz');
    });
  });
});
