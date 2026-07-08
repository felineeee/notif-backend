import { Test, TestingModule } from '@nestjs/testing';
import { TemplatesService } from './templates.service';
import { NotFoundException } from '@nestjs/common';

describe('TemplatesService (Handlebar Engine)', () => {
  let service: TemplatesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [TemplatesService],
    }).compile();

    service = module.get<TemplatesService>(TemplatesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined;
  });

  describe('compile() method', () => {
    it('should successfully compile a template and inject valid variables', () => {
      const mockVariables = { name: 'V', company: 'Arasaka' };
      const compiledString = service.compile('WELCOME_EMAIL', mockVariables);

      expect(compiledString).toContain('Alex');
      expect(typeof compiledString).toBe('string');
    });

    it('should throw a NotFoundException if an invalid templateId is requested', () => {
      expect(() => {
        service.compile('NON_EXISTENT_TEMPLATE', { name: 'Test' });
      }).toThrow(NotFoundException);
    });

    it('should gracefully handle missing variables without crashing', () => {
      const compiledString = service.compile('WELCOME_EMAIL', {});

      expect(typeof compiledString).toBe('string');
    });
  });
});
