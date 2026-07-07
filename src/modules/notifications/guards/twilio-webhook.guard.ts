import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { sign } from 'crypto';
import { Observable } from 'rxjs';
import * as twilio from 'twilio';

@Injectable()
export class TwilioWebhookGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    const signature = request.headers['x-twilio-signature'];
    const authToken = process.env.TWILIO_AUTH_TOKEN || 'mock_auth_token';

    const protocol = request.protocol;
    const host = request.get('host');
    const originalUrl = request.originalUrl;
    const absoluteUrl = `${protocol}://${host}${originalUrl}`;

    if (!signature) {
      throw new UnauthorizedException(
        'Security Breach: Missing X-Twilio-Signature header token',
      );
    }

    const params = request.body;
    const isValid = twilio.validateRequest(
      authToken,
      signature,
      absoluteUrl,
      params,
    );

    if (!isValid) {
      console.error(
        '[Security Guard Alert] Rejecting unauthenticated spoof webhook payload signature!',
      );
      throw new UnauthorizedException(
        'Crptographic Verification Failed: Signature mismatch',
      );
    }
    return true;
  }
}
