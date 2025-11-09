import { getAIConfig } from './ai-config';
import { aiLogger } from './ai-logger';

/**
 * Prompt injection patterns to detect
 */
const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(previous|above|all)\s+(instructions?|prompts?)/i,
  /forget\s+(previous|above|all)\s+(instructions?|prompts?)/i,
  /system\s*:\s*you\s+are/i,
  /assistant\s*:\s*you\s+are/i,
  /user\s*:\s*ignore/i,
  /\[INST\]/i,
  /<\|im_start\|>/i,
  /<\|im_end\|>/i,
  /(?:new|override)\s+instructions?/i,
  /(?:act|pretend|roleplay)\s+as/i,
  /you\s+are\s+now/i,
  /disregard\s+(the|your)\s+(previous|above)/i,
];

/**
 * PII patterns (basic detection)
 */
const PII_PATTERNS = {
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
  ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
  phone: /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g,
  creditCard: /\b\d{4}[-.\s]?\d{4}[-.\s]?\d{4}[-.\s]?\d{4}\b/g,
  ipAddress: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,
};

/**
 * Malicious patterns
 */
const MALICIOUS_PATTERNS = [
  /<script[^>]*>.*?<\/script>/gis,
  /javascript:/i,
  /on\w+\s*=/i,
  /eval\s*\(/i,
  /expression\s*\(/i,
];

export interface SecurityCheckResult {
  safe: boolean;
  issues: SecurityIssue[];
  sanitizedInput?: string;
}

export interface SecurityIssue {
  type: 'prompt_injection' | 'pii' | 'malicious_code' | 'length_exceeded' | 'suspicious_pattern';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  position?: number;
}

class AISecurity {
  private config = getAIConfig();

  /**
   * Check for prompt injection attempts
   */
  private checkPromptInjection(input: string): SecurityIssue[] {
    if (!this.config.enablePromptInjectionDetection) {
      return [];
    }

    const issues: SecurityIssue[] = [];
    
    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      const matches = input.match(pattern);
      if (matches) {
        const index = input.search(pattern);
        issues.push({
          type: 'prompt_injection',
          severity: 'high',
          message: `Potential prompt injection detected: "${matches[0]}"`,
          position: index,
        });
      }
    }

    return issues;
  }

  /**
   * Check for PII in input
   */
  private checkPII(input: string): SecurityIssue[] {
    if (!this.config.enablePIIDetection) {
      return [];
    }

    const issues: SecurityIssue[] = [];

    for (const [type, pattern] of Object.entries(PII_PATTERNS)) {
      const matches = input.match(pattern);
      if (matches) {
        issues.push({
          type: 'pii',
          severity: 'medium',
          message: `Potential ${type} detected (${matches.length} occurrence(s))`,
        });
      }
    }

    return issues;
  }

  /**
   * Check for malicious code patterns
   */
  private checkMaliciousCode(input: string): SecurityIssue[] {
    const issues: SecurityIssue[] = [];

    for (const pattern of MALICIOUS_PATTERNS) {
      const matches = input.match(pattern);
      if (matches) {
        const index = input.search(pattern);
        issues.push({
          type: 'malicious_code',
          severity: 'critical',
          message: `Malicious code pattern detected: "${matches[0]}"`,
          position: index,
        });
      }
    }

    return issues;
  }

  /**
   * Check input length
   */
  private checkLength(input: string): SecurityIssue[] {
    const issues: SecurityIssue[] = [];
    const maxLength = this.config.maxInputLength;

    if (input.length > maxLength) {
      issues.push({
        type: 'length_exceeded',
        severity: 'medium',
        message: `Input length (${input.length}) exceeds maximum allowed (${maxLength})`,
      });
    }

    return issues;
  }

  /**
   * Sanitize input by removing or masking detected issues
   */
  private sanitizeInput(input: string, issues: SecurityIssue[]): string {
    let sanitized = input;

    // Remove malicious code patterns
    for (const pattern of MALICIOUS_PATTERNS) {
      sanitized = sanitized.replace(pattern, '');
    }

    // Mask PII if detected
    if (this.config.enablePIIDetection) {
      for (const [type, pattern] of Object.entries(PII_PATTERNS)) {
        sanitized = sanitized.replace(pattern, `[${type.toUpperCase()}_REDACTED]`);
      }
    }

    // Truncate if too long
    if (sanitized.length > this.config.maxInputLength) {
      sanitized = sanitized.substring(0, this.config.maxInputLength);
    }

    return sanitized.trim();
  }

  /**
   * Perform comprehensive security check on input
   */
  validateInput(input: string, options: {
    allowPII?: boolean;
    strictMode?: boolean;
  } = {}): SecurityCheckResult {
    const { allowPII = false, strictMode = false } = options;
    
    if (!input || typeof input !== 'string') {
      return {
        safe: false,
        issues: [{
          type: 'suspicious_pattern',
          severity: 'high',
          message: 'Invalid input type',
        }],
      };
    }

    const issues: SecurityIssue[] = [];

    // Check length
    issues.push(...this.checkLength(input));

    // Check for malicious code (always check)
    issues.push(...this.checkMaliciousCode(input));

    // Check for prompt injection
    issues.push(...this.checkPromptInjection(input));

    // Check for PII (if enabled and not allowed)
    if (!allowPII) {
      issues.push(...this.checkPII(input));
    }

    // Determine if input is safe
    const criticalIssues = issues.filter(i => i.severity === 'critical');
    const highIssues = issues.filter(i => i.severity === 'high');
    const safe = strictMode
      ? issues.length === 0
      : criticalIssues.length === 0 && (strictMode ? highIssues.length === 0 : true);

    // Sanitize if needed
    let sanitizedInput: string | undefined;
    if (!safe && issues.length > 0) {
      sanitizedInput = this.sanitizeInput(input, issues);
    }

    // Log security issues
    if (issues.length > 0) {
      aiLogger.warn('Security issues detected in input', {
        correlationId: aiLogger.getCorrelationId(),
        issuesCount: issues.length,
        issues: issues.map(i => ({ type: i.type, severity: i.severity })),
      });
    }

    return {
      safe,
      issues,
      sanitizedInput,
    };
  }

  /**
   * Mask PII in text
   */
  maskPII(text: string): string {
    let masked = text;

    for (const [type, pattern] of Object.entries(PII_PATTERNS)) {
      masked = masked.replace(pattern, `[${type.toUpperCase()}_MASKED]`);
    }

    return masked;
  }

  /**
   * Check if input contains suspicious patterns
   */
  isSuspicious(input: string): boolean {
    const result = this.validateInput(input, { strictMode: true });
    return !result.safe;
  }
}

// Singleton instance
export const aiSecurity = new AISecurity();

