import { Injectable, NotFoundException } from '@nestjs/common';
import * as Handlebars from 'handlebars';

@Injectable()
export class TemplatesService {
  private readonly templateDatabase = new Map<string, string>([
    [
      'WELCOME_EMAIL',
      '<h1>Welcome to the Platform, {{name}}!</h1><p>Your account is ready. Log in using your email: <strong>{{email}}</strong>.</p>',
    ],
    [
      'MFA_CODE',
      'Your secure portfolio verification login code is: **{{code}}**. Do not share this text with anyone.',
    ],
  ]);

  compile(templateId: string, variables: Record<string, any> = {}): string {
    const rawBlueprint = this.templateDatabase.get(templateId);

    if (!rawBlueprint) {
      throw new NotFoundException(
        `Template validation error: ID ${templateId} does not exist.`,
      );
    }

    const compiledTemplate = Handlebars.compile(rawBlueprint);
    return compiledTemplate(variables);
  }
}
