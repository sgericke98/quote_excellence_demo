# Quote Excellence - Salesforce Quote Validation Agent

An AI-powered quote management and validation system for Salesforce quotes. This application provides automated validation, approval workflows, and intelligent quote generation using OpenAI agents.

## Features

- **Quote Management**: View, manage, and track Salesforce quotes with detailed status tracking
- **AI Quote Generation Agent**: Generate quotes automatically using natural language prompts
- **Rule Authoring Agent**: Create and manage validation rules through an AI-powered interface
- **Automated Validation**: Comprehensive validation system with multiple rule categories
- **Excel Import/Export**: Import quote data from Excel templates and export quotes
- **Real-time Status Updates**: Track quote status changes and validation results
- **Analytics Dashboard**: Monitor quote performance and validation metrics

## Tech Stack

- **Framework**: Next.js 16.0.1
- **Language**: TypeScript
- **UI Library**: React 19.2.0
- **Styling**: Tailwind CSS 4
- **UI Components**: shadcn/ui (Radix UI primitives)
- **Database**: Supabase (PostgreSQL)
- **AI Integration**: OpenAI API
- **State Management**: TanStack Query (React Query)
- **Form Handling**: React Hook Form with Zod validation
- **File Processing**: Multer, XLSX

## Getting Started

### Prerequisites

- Node.js 18+ and npm (recommended: use [nvm](https://github.com/nvm-sh/nvm#installing-and-updating))
- Supabase account and project
- OpenAI API key

### Installation

1. **Clone the repository**
   ```sh
   git clone <YOUR_GIT_URL>
   cd quote-excellence-demo
   ```

2. **Install dependencies**
   ```sh
   npm install
   ```

3. **Set up environment variables**
   
   Create a `.env.local` file in the root directory:
   ```env
   # Supabase Configuration
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

   # OpenAI Configuration
   OPENAI_API_KEY=your_openai_api_key

   # Optional: Custom configuration
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

4. **Set up the database**
   
   Run the Supabase migrations located in `supabase/migrations/`:
   - `20241220_add_draft_status.sql`
   - `20250129_validation_rules_refactor.sql`

5. **Start the development server**
   ```sh
   npm run dev
   ```

6. **Open your browser**
   
   Navigate to [http://localhost:3000](http://localhost:3000)

## Available Scripts

- `npm run dev` - Start the development server with hot reload
- `npm run build` - Build the application for production
- `npm run start` - Start the production server
- `npm run lint` - Run ESLint to check code quality

## Project Structure

```
quote-excellence-demo/
├── app/                    # Next.js app router pages
│   ├── api/               # API routes
│   ├── quotes/           # Quotes listing page
│   ├── quote/[id]/       # Individual quote detail page
│   ├── new-quote/        # AI quote generation page
│   └── rule-authoring/   # Rule authoring agent page
├── components/           # React components
│   ├── ui/              # shadcn/ui components
│   └── ...              # Feature components
├── lib/                 # Utility libraries and services
│   ├── supabase-*.ts   # Supabase client and service
│   ├── openai-*.ts     # OpenAI integration
│   └── validation-service.ts
├── hooks/               # Custom React hooks
├── integrations/       # Third-party integrations
└── supabase/           # Database migrations
```

## Key Features Explained

### Quote Generation Agent

The AI-powered quote generation agent allows you to create quotes using natural language. Simply describe the quote requirements, and the agent will generate a properly formatted quote with all required fields.

### Rule Authoring Agent

Create and manage validation rules through an intuitive AI interface. The rule authoring agent helps you define complex validation logic for quotes, including:
- Customer and contract validation
- Product/SKU integrity checks
- Pricing and discount rules
- Regional and industry validations

### Validation System

The application includes a comprehensive validation system that checks quotes against multiple rule categories:
- Customer & Contract Basics
- Product/SKU Integrity
- Pricing & Discounts
- Regional & Industry Rules
- And more...

## Environment Variables

### Required Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Yes |
| `OPENAI_API_KEY` | OpenAI API key for AI features | Yes |
| `NEXT_PUBLIC_APP_URL` | Application URL (for development) | No |

### Enterprise AI Configuration (Optional)

The following environment variables configure enterprise-grade AI features. All have sensible defaults and are optional:

#### Model Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_MODEL` | Primary OpenAI model to use | `gpt-5` |
| `OPENAI_FALLBACK_MODEL` | Fallback model if primary fails | `gpt-5-mini` |

#### Retry & Timeout Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_MAX_RETRIES` | Maximum retry attempts (0-10) | `3` |
| `OPENAI_INITIAL_RETRY_DELAY` | Initial retry delay in ms | `1000` |
| `OPENAI_MAX_RETRY_DELAY` | Maximum retry delay in ms | `30000` |
| `OPENAI_RETRY_MULTIPLIER` | Exponential backoff multiplier | `2` |
| `OPENAI_REQUEST_TIMEOUT_MS` | Request timeout in milliseconds | `60000` |
| `OPENAI_CONNECTION_TIMEOUT_MS` | Connection timeout in milliseconds | `10000` |

#### Circuit Breaker Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_CIRCUIT_BREAKER_THRESHOLD` | Failures before opening circuit | `5` |
| `OPENAI_CIRCUIT_BREAKER_WINDOW_MS` | Time window for failure counting | `60000` |
| `OPENAI_CIRCUIT_BREAKER_RESET_TIMEOUT_MS` | Time before attempting reset | `30000` |

#### Rate Limiting Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_RATE_LIMIT_ENABLED` | Enable rate limiting (true/false) | `true` |
| `AI_RATE_LIMIT_PER_MINUTE` | Requests per minute | `60` |
| `AI_RATE_LIMIT_PER_HOUR` | Requests per hour | `1000` |
| `AI_RATE_LIMIT_PER_DAY` | Requests per day | `10000` |

#### Cost Control Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_DAILY_COST_LIMIT` | Daily cost limit in USD | `100` |
| `AI_MONTHLY_COST_LIMIT` | Monthly cost limit in USD | `3000` |
| `AI_COST_ALERT_THRESHOLD` | Alert when cost reaches this % of limit (0-1) | `0.8` |

#### Caching Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_CACHE_ENABLED` | Enable response caching (true/false) | `true` |
| `AI_CACHE_TTL_SECONDS` | Cache time-to-live in seconds | `3600` |
| `AI_CACHE_MAX_SIZE` | Maximum cache entries | `1000` |

#### Security Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_MAX_INPUT_LENGTH` | Maximum input length in characters | `10000` |
| `AI_ENABLE_PROMPT_INJECTION_DETECTION` | Enable prompt injection detection | `true` |
| `AI_ENABLE_PII_DETECTION` | Enable PII detection and masking | `false` |

#### Logging Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_LOG_LEVEL` | Log level: debug, info, warn, error | `info` |
| `AI_ENABLE_STRUCTURED_LOGGING` | Enable structured JSON logging | `true` |
| `AI_ENABLE_AUDIT_LOGGING` | Enable audit trail logging | `true` |

#### Feature Flags

| Variable | Description | Default |
|----------|-------------|---------|
| `AI_ENABLE_FALLBACK_MODEL` | Enable fallback to simpler model on failure | `true` |
| `AI_ENABLE_REQUEST_DEDUPLICATION` | Enable request deduplication | `true` |
| `AI_ENABLE_TOKEN_TRACKING` | Enable token usage and cost tracking | `true` |

### Example `.env.local` Configuration

```env
# Required
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
OPENAI_API_KEY=your_openai_api_key

# Optional: Enterprise AI Configuration
OPENAI_MODEL=gpt-5
OPENAI_MAX_RETRIES=3
AI_RATE_LIMIT_PER_MINUTE=60
AI_DAILY_COST_LIMIT=100
AI_CACHE_ENABLED=true
AI_ENABLE_AUDIT_LOGGING=true
```

## Database Schema

The application uses Supabase (PostgreSQL) with the following main tables:

### Core Tables
- `quotes` - Quote records
- `companies` - Company information
- `validation_rules` - Validation rule definitions
- `quote_validations` - Validation results

### Enterprise AI Tables
- `ai_operations` - Audit trail for all AI operations (compliance tracking)
- `ai_usage_metrics` - Token usage and cost metrics
- `ai_rate_limits` - Rate limiting state (optional persistent storage)

See `supabase/migrations/` for the complete schema.

## Enterprise AI Features

The application includes enterprise-grade AI functionality with the following features:

### Error Handling & Reliability
- **Exponential Backoff Retry Logic**: Automatic retries with configurable delays
- **Circuit Breaker Pattern**: Prevents cascading failures by temporarily stopping requests after repeated failures
- **Timeout Management**: Configurable timeouts for requests and connections
- **Fallback Mechanisms**: Automatic fallback to simpler models on failure

### Observability & Monitoring
- **Structured Logging**: JSON-formatted logs with correlation IDs for request tracking
- **Token Usage Tracking**: Real-time tracking of input/output tokens and costs
- **Performance Metrics**: Latency, success rates, and throughput monitoring
- **Audit Trail**: Complete audit log of all AI operations for compliance

### Security
- **Prompt Injection Prevention**: Detection and prevention of prompt injection attacks
- **Input Sanitization**: Automatic cleaning of malicious patterns
- **PII Detection**: Optional detection and masking of personally identifiable information
- **Input Validation**: Length limits and content filtering

### Performance & Cost Control
- **Intelligent Caching**: Response caching to reduce API calls and costs
- **Request Deduplication**: Prevents duplicate requests for identical inputs
- **Rate Limiting**: Per-user, per-organization, and per-IP rate limits
- **Cost Budgets**: Daily and monthly cost limits with alerts

### Configuration Management
- **Environment-Based Configuration**: Different settings for dev/staging/production
- **Prompt Versioning**: Versioned prompt templates for A/B testing
- **Feature Flags**: Runtime feature toggles for AI capabilities
- **Centralized Config**: Single source of truth for all AI settings

## Troubleshooting

### Common Issues

**Rate Limit Exceeded**
- Check your rate limit configuration in environment variables
- Review rate limit status using the rate limiter API
- Consider increasing limits for production workloads

**High Costs**
- Review cost limits in environment variables
- Check token usage metrics in the database
- Enable caching to reduce duplicate API calls
- Consider using fallback models for non-critical operations

**Circuit Breaker Open**
- Check OpenAI API status
- Review error logs for repeated failures
- Circuit breaker will automatically reset after the configured timeout

**Cache Not Working**
- Verify `AI_CACHE_ENABLED=true` in environment
- Check cache size limits
- Review cache TTL settings

### Debugging

Enable debug logging by setting:
```env
AI_LOG_LEVEL=debug
AI_ENABLE_STRUCTURED_LOGGING=true
```

All logs include correlation IDs for request tracking. Use the correlation ID to trace a request through the entire system.

## Development

### Code Style

- TypeScript strict mode enabled
- ESLint configured with Next.js rules
- Prettier formatting (if configured)

### Contributing

1. Create a feature branch
2. Make your changes
3. Ensure all tests pass (if applicable)
4. Submit a pull request

## Deployment

### Vercel (Recommended)

1. Push your code to GitHub
2. Import the project in Vercel
3. Add environment variables in Vercel dashboard
4. Deploy

### Other Platforms

The application can be deployed to any platform that supports Next.js:
- Netlify
- AWS Amplify
- Railway
- Or any Node.js hosting service

## License

Private project - All rights reserved

## Support

For issues or questions, please contact the development team.
